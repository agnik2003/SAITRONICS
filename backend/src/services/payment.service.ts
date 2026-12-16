import crypto from 'crypto';
import mongoose from 'mongoose';
import { env } from '../config/env';
import { AuthUser } from '../middleware/auth';
import { IOrder, Order } from '../models/Order';
import { PaymentEvent } from '../models/PaymentEvent';
import { Product } from '../models/Product';
import {
  authorizeOrderAccess,
  makeTimelineEvent,
  releaseExpiredReservations,
  releaseOrderStock,
  toNotificationContext,
  toOrderDto,
} from './order.service';
import {
  notifyOrderStatusUpdated,
  notifyPaymentConfirmed,
} from './notification.service';
import {
  AppError,
  BadRequestError,
  ConflictError,
  ForbiddenError,
} from '../utils/appError';

export const MOCK_RAZORPAY_SECRET = 'saitronics_mock_razorpay_secret';
export const MOCK_WEBHOOK_SECRET = 'saitronics_mock_webhook_secret';

function getActiveRazorpaySecret(): string {
  return env.integrations.razorpayConfigured
    ? env.RAZORPAY_KEY_SECRET
    : MOCK_RAZORPAY_SECRET;
}

function getActiveWebhookSecret(): string {
  return env.RAZORPAY_WEBHOOK_SECRET || MOCK_WEBHOOK_SECRET;
}

export function computeRazorpaySignature(
  razorpayOrderId: string,
  razorpayPaymentId: string,
  secret = getActiveRazorpaySecret()
): string {
  return crypto
    .createHmac('sha256', secret)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest('hex');
}

export function computeWebhookSignature(
  rawBody: Buffer,
  secret = getActiveWebhookSecret()
): string {
  return crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
}

function timingSafeHexMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Releases reservedCount counters on Product/Variants when a reserved online payment succeeds.
 */
async function commitReservedStockSale(order: IOrder): Promise<void> {
  for (const item of order.items) {
    if (item.variantId) {
      const updated = await Product.findOneAndUpdate(
        { _id: item.productId, 'variants.id': item.variantId },
        {
          $inc: {
            reservedCount: -item.quantity,
            'variants.$.reservedCount': -item.quantity,
          },
        },
        { new: true }
      );
      if (updated) {
        updated.reservedCount = Math.max(0, updated.reservedCount || 0);
        const variant = updated.variants.find((v) => v.id === item.variantId);
        if (variant) variant.reservedCount = Math.max(0, variant.reservedCount || 0);
        await updated.save();
      }
    } else {
      const updated = await Product.findOneAndUpdate(
        { _id: item.productId },
        { $inc: { reservedCount: -item.quantity } },
        { new: true }
      );
      if (updated) {
        updated.reservedCount = Math.max(0, updated.reservedCount || 0);
        await updated.save();
      }
    }
  }
}

/**
 * Creates (or reuses) a Razorpay Order for an eligible online order.
 * Uses Razorpay Orders API when credentials are present, or a clearly marked test mock otherwise.
 */
export async function createRazorpayOrder(params: {
  orderId: string;
  user?: AuthUser;
  guestToken?: string;
}) {
  await releaseExpiredReservations();
  const order = await authorizeOrderAccess(params.orderId, params.user, params.guestToken);

  if (order.paymentMethod === 'cod' || order.paymentMethod === 'pay_at_store') {
    throw new BadRequestError(
      'Offline orders do not use online Razorpay checkout',
      undefined,
      'PAYMENT_METHOD_MISMATCH'
    );
  }

  if (order.paymentStatus === 'paid') {
    throw new ConflictError('This order has already been paid', 'ORDER_ALREADY_PAID');
  }

  if (order.status === 'cancelled' || order.status === 'delivery_rejected' || order.stockReleased) {
    throw new ConflictError(
      'Payment reservation expired or order was cancelled. Please place a fresh order.',
      'RESERVATION_EXPIRED'
    );
  }

  if (order.status === 'pending_delivery_approval') {
    throw new BadRequestError(
      'Out-of-radius delivery must be approved by Showroom Manager/Owner before payment.',
      undefined,
      'DELIVERY_APPROVAL_PENDING'
    );
  }

  const amountPaise = Math.round(order.grandTotal * 100);
  if (amountPaise <= 0) {
    throw new BadRequestError('Order total must exceed ₹0 for online payment');
  }

  if (order.razorpayOrderId) {
    return {
      orderId: order._id.toString(),
      orderNumber: order.orderNumber,
      razorpayOrderId: order.razorpayOrderId,
      amountPaise,
      currency: 'INR',
      keyId: env.integrations.razorpayConfigured ? env.RAZORPAY_KEY_ID : 'rzp_test_mock_key',
      mode: env.integrations.razorpayConfigured ? ('razorpay' as const) : ('mock' as const),
      reservationExpiresAt: order.reservationExpiresAt?.toISOString(),
      supportedMethods: ['upi', 'card', 'netbanking', 'wallet'],
    };
  }

  let razorpayOrderId: string;

  if (env.integrations.razorpayConfigured) {
    const authHeader = Buffer.from(
      `${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`
    ).toString('base64');

    const response = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authHeader}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt: order.orderNumber,
        notes: {
          orderId: order._id.toString(),
          orderNumber: order.orderNumber,
        },
      }),
    });

    if (!response.ok) {
      const errBody = await response.text().catch(() => '');
      throw new AppError(
        `Failed to create Razorpay order (${response.status}): ${errBody.slice(0, 120)}`,
        502,
        'PAYMENT_GATEWAY_ERROR'
      );
    }

    const rzpData = (await response.json()) as { id: string };
    razorpayOrderId = rzpData.id;
  } else {
    razorpayOrderId = `order_mock_${crypto.randomBytes(8).toString('hex')}`;
    if (env.NODE_ENV !== 'test') {
      console.warn(
        `[TEST RAZORPAY MOCK] Razorpay keys not configured. Created simulated order ${razorpayOrderId} for ${order.orderNumber}`
      );
    }
  }

  order.razorpayOrderId = razorpayOrderId;
  await order.save();

  return {
    orderId: order._id.toString(),
    orderNumber: order.orderNumber,
    razorpayOrderId,
    amountPaise,
    currency: 'INR',
    keyId: env.integrations.razorpayConfigured ? env.RAZORPAY_KEY_ID : 'rzp_test_mock_key',
    mode: env.integrations.razorpayConfigured ? ('razorpay' as const) : ('mock' as const),
    reservationExpiresAt: order.reservationExpiresAt?.toISOString(),
    supportedMethods: ['upi', 'card', 'netbanking', 'wallet'],
  };
}

/**
 * Marks a valid reserved order as paid, or flags a late payment for refund if the reservation expired.
 */
async function finalizePaymentOnOrder(params: {
  order: IOrder;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature?: string;
  methodDetail?: string;
  eventKey: string;
  eventType: string;
}): Promise<{
  alreadyProcessed: boolean;
  latePaymentRefundFlagged: boolean;
  order: ReturnType<typeof toOrderDto>;
}> {
  const {
    order,
    razorpayOrderId,
    razorpayPaymentId,
    razorpaySignature,
    methodDetail,
    eventKey,
    eventType,
  } = params;

  try {
    await PaymentEvent.create({
      eventKey,
      eventType,
      orderId: order._id,
      razorpayOrderId,
      razorpayPaymentId,
      status: 'processed',
    });
  } catch (err) {
    if ((err as { code?: number })?.code === 11000) {
      return {
        alreadyProcessed: true,
        latePaymentRefundFlagged: false,
        order: toOrderDto(order),
      };
    }
    throw err;
  }

  if (order.paymentStatus === 'paid') {
    return {
      alreadyProcessed: true,
      latePaymentRefundFlagged: false,
      order: toOrderDto(order),
    };
  }

  const isExpiredOrCancelled =
    order.status === 'cancelled' ||
    order.status === 'delivery_rejected' ||
    order.stockReleased ||
    (order.reservationExpiresAt ? order.reservationExpiresAt.getTime() <= Date.now() : false);

  if (isExpiredOrCancelled) {
    // Late payment after 15-min reservation release -> mark refunded & append timeline note cleanly
    await releaseOrderStock(
      order._id.toString(),
      'Reservation Expired',
      'Late online payment received after expiry'
    );
    order.status = 'cancelled';
    order.paymentStatus = 'refunded';
    order.razorpayPaymentId = razorpayPaymentId;
    if (razorpaySignature) order.razorpaySignature = razorpaySignature;
    order.timeline.push(
      makeTimelineEvent(
        'refunded',
        'Late Payment Captured After Expiry',
        `Payment ${razorpayPaymentId} arrived after the 15-minute stock lock expired and has been flagged for automatic refund.`
      )
    );
    await order.save();
    await PaymentEvent.updateOne(
      { eventKey },
      { $set: { note: 'Late payment captured after expiry; flagged for refund' } }
    );
    await notifyOrderStatusUpdated(
      toNotificationContext(order),
      'Late Payment Captured After Expiry',
      `Payment ${razorpayPaymentId} arrived after the 15-minute reservation expired and has been queued for automatic refund.`
    );

    return {
      alreadyProcessed: false,
      latePaymentRefundFlagged: true,
      order: toOrderDto(order),
    };
  }

  await commitReservedStockSale(order);

  order.paymentStatus = 'paid';
  order.razorpayPaymentId = razorpayPaymentId;
  if (razorpaySignature) order.razorpaySignature = razorpaySignature;
  if (methodDetail) order.paymentMethodDetail = methodDetail;
  order.paidAt = new Date();
  order.reservationExpiresAt = undefined;
  order.status = 'placed';
  order.timeline.push(
    makeTimelineEvent(
      'placed',
      'Online Payment Confirmed',
      `Verified ${(methodDetail || order.paymentMethod).toUpperCase()} payment (${razorpayPaymentId}).`
    )
  );
  await order.save();
  await notifyPaymentConfirmed(toNotificationContext(order), razorpayPaymentId);

  return {
    alreadyProcessed: false,
    latePaymentRefundFlagged: false,
    order: toOrderDto(order),
  };
}

/**
 * Verifies client-returned Razorpay payment signature via timing-safe HMAC-SHA256.
 */
export async function verifyClientRazorpayPayment(params: {
  orderId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
  method?: 'upi' | 'card' | 'netbanking' | 'wallet';
  user?: AuthUser;
  guestToken?: string;
}) {
  const order = await authorizeOrderAccess(params.orderId, params.user, params.guestToken);

  if (!order.razorpayOrderId || order.razorpayOrderId !== params.razorpayOrderId) {
    throw new BadRequestError('Razorpay Order ID mismatch', undefined, 'RAZORPAY_ORDER_MISMATCH');
  }

  const expectedSignature = computeRazorpaySignature(
    params.razorpayOrderId,
    params.razorpayPaymentId
  );
  if (!timingSafeHexMatch(params.razorpaySignature, expectedSignature)) {
    throw new BadRequestError('Invalid payment HMAC signature', undefined, 'INVALID_PAYMENT_SIGNATURE');
  }

  const outcome = await finalizePaymentOnOrder({
    order,
    razorpayOrderId: params.razorpayOrderId,
    razorpayPaymentId: params.razorpayPaymentId,
    razorpaySignature: params.razorpaySignature,
    methodDetail: params.method,
    eventKey: `verify:${params.razorpayPaymentId}`,
    eventType: 'client.verify',
  });

  if (outcome.latePaymentRefundFlagged) {
    throw new ConflictError(
      'Stock reservation expired before payment completed. Payment has been flagged for automatic refund.',
      'PAYMENT_RESERVATION_EXPIRED'
    );
  }

  return outcome;
}

/**
 * Simulates Razorpay payment completion in non-production mock mode (no live keys configured).
 */
export async function completeMockPayment(params: {
  orderId: string;
  method: 'upi' | 'card' | 'netbanking' | 'wallet';
  user?: AuthUser;
  guestToken?: string;
}) {
  if (env.integrations.razorpayConfigured || env.NODE_ENV === 'production') {
    throw new ForbiddenError('Test mock payment endpoint is disabled', 'MOCK_DISABLED');
  }

  const created = await createRazorpayOrder({
    orderId: params.orderId,
    user: params.user,
    guestToken: params.guestToken,
  });

  const mockPaymentId = `pay_mock_${crypto.randomBytes(6).toString('hex')}`;
  const signature = computeRazorpaySignature(
    created.razorpayOrderId,
    mockPaymentId,
    MOCK_RAZORPAY_SECRET
  );

  return verifyClientRazorpayPayment({
    orderId: params.orderId,
    razorpayOrderId: created.razorpayOrderId,
    razorpayPaymentId: mockPaymentId,
    razorpaySignature: signature,
    method: params.method,
    user: params.user,
    guestToken: params.guestToken,
  });
}

/**
 * Releases reserved stock immediately when an online payment fails cleanly on checkout.
 */
export async function recordPaymentFailure(params: {
  orderId: string;
  reason?: string;
  user?: AuthUser;
  guestToken?: string;
}) {
  const order = await authorizeOrderAccess(params.orderId, params.user, params.guestToken);

  if (order.paymentStatus === 'paid') {
    throw new ConflictError('Cannot mark a paid order as failed', 'ORDER_ALREADY_PAID');
  }

  await releaseOrderStock(
    order._id.toString(),
    'Payment Failed',
    params.reason || 'Online payment failed or cancelled by user',
    params.user ? { id: params.user.id, name: params.user.name } : undefined
  );

  if (order.status !== 'cancelled') {
    order.status = 'cancelled';
    order.paymentStatus = 'failed';
    order.cancellationReason = params.reason || 'Payment failed';
    order.reservationExpiresAt = undefined;
    order.timeline.push(
      makeTimelineEvent(
        'cancelled',
        'Online Payment Failed',
        params.reason || 'Payment failed; reserved stock released.'
      )
    );
    await order.save();
    await notifyOrderStatusUpdated(
      toNotificationContext(order),
      'Online Payment Failed',
      order.cancellationReason
    );
  }

  return toOrderDto(order);
}

interface RazorpayWebhookBody {
  event?: string;
  payload?: {
    payment?: {
      entity?: {
        id?: string;
        order_id?: string;
        method?: string;
        status?: string;
        error_description?: string;
        notes?: Record<string, string>;
      };
    };
    order?: {
      entity?: {
        id?: string;
        receipt?: string;
        notes?: Record<string, string>;
      };
    };
  };
}

/**
 * Verifies Razorpay webhook HMAC against raw body bytes and processes payment events idempotently.
 */
export async function processRazorpayWebhook(params: {
  rawBody?: Buffer;
  signatureHeader?: string;
  eventIdHeader?: string;
}) {
  if (!params.rawBody || !params.signatureHeader) {
    throw new BadRequestError('Missing webhook raw body or signature', undefined, 'INVALID_WEBHOOK_SIGNATURE');
  }

  const expectedSig = computeWebhookSignature(params.rawBody);
  if (!timingSafeHexMatch(params.signatureHeader, expectedSig)) {
    throw new BadRequestError('Webhook HMAC signature mismatch', undefined, 'INVALID_WEBHOOK_SIGNATURE');
  }

  let parsed: RazorpayWebhookBody;
  try {
    parsed = JSON.parse(params.rawBody.toString('utf8')) as RazorpayWebhookBody;
  } catch {
    throw new BadRequestError('Invalid JSON webhook payload');
  }

  const eventType = parsed.event || 'unknown';
  const paymentEntity = parsed.payload?.payment?.entity;
  const orderEntity = parsed.payload?.order?.entity;
  const razorpayOrderId = paymentEntity?.order_id || orderEntity?.id;
  const razorpayPaymentId = paymentEntity?.id || '';
  const notedOrderId = paymentEntity?.notes?.orderId || orderEntity?.notes?.orderId;

  const eventKey = params.eventIdHeader
    ? `rzp-hdr:${params.eventIdHeader}`
    : `rzp-evt:${eventType}:${razorpayPaymentId || razorpayOrderId || crypto.randomBytes(6).toString('hex')}`;

  // Pre-check idempotency key for duplicate webhook deliveries
  const existingEvent = await PaymentEvent.findOne({ eventKey });
  if (existingEvent) {
    return { received: true, duplicate: true, eventType };
  }

  let order: IOrder | null = null;
  if (razorpayOrderId) {
    order = await Order.findOne({ razorpayOrderId });
  }
  if (!order && notedOrderId && mongoose.isValidObjectId(notedOrderId)) {
    order = await Order.findById(notedOrderId);
  }

  if (!order) {
    try {
      await PaymentEvent.create({
        eventKey,
        eventType,
        razorpayOrderId,
        razorpayPaymentId,
        status: 'ignored',
        note: 'Order not found for webhook payload',
      });
    } catch {
      return { received: true, duplicate: true, eventType };
    }
    return { received: true, duplicate: false, ignored: true, eventType };
  }

  if (eventType === 'payment.captured' || eventType === 'order.paid') {
    const result = await finalizePaymentOnOrder({
      order,
      razorpayOrderId: razorpayOrderId || order.razorpayOrderId || '',
      razorpayPaymentId: razorpayPaymentId || `pay_wh_${Date.now()}`,
      methodDetail: paymentEntity?.method,
      eventKey,
      eventType,
    });
    return {
      received: true,
      duplicate: result.alreadyProcessed,
      latePaymentRefundFlagged: result.latePaymentRefundFlagged,
      orderStatus: result.order.status,
      paymentStatus: result.order.paymentStatus,
    };
  }

  if (eventType === 'payment.failed') {
    try {
      await PaymentEvent.create({
        eventKey,
        eventType,
        orderId: order._id,
        razorpayOrderId,
        razorpayPaymentId,
        status: 'processed',
      });
    } catch (err) {
      if ((err as { code?: number })?.code === 11000) {
        return { received: true, duplicate: true, eventType };
      }
      throw err;
    }

    if (order.paymentStatus !== 'paid') {
      await releaseOrderStock(
        order._id.toString(),
        'Payment Failed',
        paymentEntity?.error_description || 'Razorpay webhook payment.failed'
      );
      order.status = 'cancelled';
      order.paymentStatus = 'failed';
      order.cancellationReason = paymentEntity?.error_description || 'Payment failed';
      order.reservationExpiresAt = undefined;
      order.timeline.push(
        makeTimelineEvent(
          'cancelled',
          'Payment Failed (Webhook)',
          order.cancellationReason
        )
      );
      await order.save();
    }

    return {
      received: true,
      duplicate: false,
      orderStatus: order.status,
      paymentStatus: order.paymentStatus,
    };
  }

  try {
    await PaymentEvent.create({
      eventKey,
      eventType,
      orderId: order._id,
      razorpayOrderId,
      razorpayPaymentId,
      status: 'ignored',
      note: `Unhandled event type ${eventType}`,
    });
  } catch {
    return { received: true, duplicate: true, eventType };
  }

  return { received: true, duplicate: false, ignored: true, eventType };
}
