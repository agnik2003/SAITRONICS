import crypto from 'crypto';
import mongoose from 'mongoose';
import { env } from '../config/env';
import { AuthUser } from '../middleware/auth';
import { IOrder, Order } from '../models/Order';
import { PaymentEvent } from '../models/PaymentEvent';
import { Product } from '../models/Product';
import { broadcastRealtimeEvent } from '../realtime/wsServer';
import {
  authorizeOrderAccess,
  makeTimelineEvent,
  releaseExpiredReservations,
  releaseOrderStock,
  toNotificationContext,
  toOrderDto,
} from './order.service';
import {
  notifyAdminOrderConfirmed,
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
  if (env.integrations.razorpayConfigured) {
    return env.RAZORPAY_KEY_SECRET;
  }
  if (env.NODE_ENV === 'production') {
    throw new AppError(
      'Payment gateway credentials are not configured on server',
      503,
      'PAYMENT_NOT_CONFIGURED'
    );
  }
  return MOCK_RAZORPAY_SECRET;
}

function getActiveWebhookSecret(): string {
  if (env.RAZORPAY_WEBHOOK_SECRET) {
    return env.RAZORPAY_WEBHOOK_SECRET;
  }
  if (env.NODE_ENV !== 'test') {
    throw new AppError(
      'Razorpay webhook secret is not configured on server',
      503,
      'WEBHOOK_NOT_CONFIGURED'
    );
  }
  return MOCK_WEBHOOK_SECRET;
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
      await Product.updateOne(
        { _id: item.productId, 'variants.id': item.variantId },
        {
          $inc: {
            reservedCount: -item.quantity,
            'variants.$.reservedCount': -item.quantity,
          },
        }
      );
      await Product.updateOne(
        { _id: item.productId, reservedCount: { $lt: 0 } },
        { $set: { reservedCount: 0 } }
      );
      await Product.updateOne(
        { _id: item.productId, 'variants.id': item.variantId, 'variants.reservedCount': { $lt: 0 } },
        { $set: { 'variants.$.reservedCount': 0 } }
      );
    } else {
      await Product.updateOne(
        { _id: item.productId },
        { $inc: { reservedCount: -item.quantity } }
      );
      await Product.updateOne(
        { _id: item.productId, reservedCount: { $lt: 0 } },
        { $set: { reservedCount: 0 } }
      );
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
  if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0) {
    throw new BadRequestError('Order total must be a valid positive amount for online payment');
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
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      const errBody = await response.text().catch(() => '');
      throw new AppError(
        `Failed to create Razorpay order (${response.status}): ${errBody.slice(0, 120)}`,
        502,
        'PAYMENT_GATEWAY_ERROR'
      );
    }

    const rzpData = (await response.json()) as { id?: string; amount?: number; currency?: string };
    if (!rzpData.id || typeof rzpData.id !== 'string') {
      throw new AppError(
        'Razorpay returned an invalid order response',
        502,
        'PAYMENT_GATEWAY_ERROR'
      );
    }
    razorpayOrderId = rzpData.id;
  } else {
    if (env.NODE_ENV === 'production') {
      throw new AppError(
        'Payment gateway credentials are not configured on server',
        503,
        'PAYMENT_NOT_CONFIGURED'
      );
    }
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
    const refundedOrder = await Order.findOneAndUpdate(
      { _id: order._id, paymentStatus: { $nin: ['paid', 'refunded'] } },
      {
        $set: {
          status: 'cancelled',
          paymentStatus: 'refunded',
          razorpayPaymentId,
          ...(razorpaySignature ? { razorpaySignature } : {}),
        },
        $push: {
          timeline: makeTimelineEvent(
            'refunded',
            'Late Payment Captured After Expiry',
            `Payment ${razorpayPaymentId} arrived after the 15-minute stock lock expired and has been flagged for automatic refund.`
          ),
        },
      },
      { new: true }
    );
    if (!refundedOrder) {
      const current = await Order.findById(order._id);
      return {
        alreadyProcessed: true,
        latePaymentRefundFlagged: current?.paymentStatus === 'refunded',
        order: toOrderDto(current || order),
      };
    }

    await PaymentEvent.updateOne(
      { eventKey },
      { $set: { note: 'Late payment captured after expiry; flagged for refund' } }
    );
    await notifyOrderStatusUpdated(
      toNotificationContext(refundedOrder),
      'Late Payment Captured After Expiry',
      `Payment ${razorpayPaymentId} arrived after the 15-minute reservation expired and has been queued for automatic refund.`
    );

    return {
      alreadyProcessed: false,
      latePaymentRefundFlagged: true,
      order: toOrderDto(refundedOrder),
    };
  }

  // Atomically claim the payment transition so concurrent verify + webhook cannot double-commit reserved stock
  const claimedPaidOrder = await Order.findOneAndUpdate(
    {
      _id: order._id,
      paymentStatus: { $nin: ['paid', 'refunded'] },
      stockReleased: false,
      status: { $nin: ['cancelled', 'delivery_rejected'] },
    },
    {
      $set: {
        paymentStatus: 'paid',
        razorpayPaymentId,
        ...(razorpaySignature ? { razorpaySignature } : {}),
        ...(methodDetail ? { paymentMethodDetail: methodDetail } : {}),
        paidAt: new Date(),
        status: 'placed',
      },
      $unset: { reservationExpiresAt: '' },
      $push: {
        timeline: makeTimelineEvent(
          'placed',
          'Online Payment Confirmed',
          `Verified ${(methodDetail || order.paymentMethod).toUpperCase()} payment (${razorpayPaymentId}).`
        ),
      },
    },
    { new: true }
  );

  if (!claimedPaidOrder) {
    const freshOrder = await Order.findById(order._id);
    return {
      alreadyProcessed: true,
      latePaymentRefundFlagged: false,
      order: toOrderDto(freshOrder || order),
    };
  }

  await commitReservedStockSale(claimedPaidOrder);
  const notificationCtx = toNotificationContext(claimedPaidOrder);
  await notifyPaymentConfirmed(notificationCtx, razorpayPaymentId).catch(() => {});
  await notifyAdminOrderConfirmed(notificationCtx).catch(() => {});

  broadcastRealtimeEvent({
    domain: 'orders',
    action: 'payment_confirmed',
    scope: 'admin',
    entityId: claimedPaidOrder._id.toString(),
  });
  broadcastRealtimeEvent({ domain: 'customers', action: 'updated', scope: 'admin' });
  broadcastRealtimeEvent({ domain: 'products', action: 'stock_committed', scope: 'public' });
  broadcastRealtimeEvent({ domain: 'inventory', action: 'stock_committed', scope: 'admin' });

  return {
    alreadyProcessed: false,
    latePaymentRefundFlagged: false,
    order: toOrderDto(claimedPaidOrder),
  };
}

async function fetchTrustedRazorpayPayment(razorpayPaymentId: string): Promise<{
  id?: string;
  order_id?: string;
  amount?: number;
  currency?: string;
  status?: string;
  method?: string;
} | null> {
  if (!env.integrations.razorpayConfigured) return null;

  const authHeader = Buffer.from(
    `${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`
  ).toString('base64');

  const response = await fetch(
    `https://api.razorpay.com/v1/payments/${encodeURIComponent(razorpayPaymentId)}`,
    {
      method: 'GET',
      headers: { Authorization: `Basic ${authHeader}` },
      signal: AbortSignal.timeout(10000),
    }
  );

  if (!response.ok) {
    throw new AppError(
      `Unable to verify payment details with Razorpay (${response.status})`,
      502,
      'PAYMENT_GATEWAY_ERROR'
    );
  }

  return (await response.json()) as {
    id?: string;
    order_id?: string;
    amount?: number;
    currency?: string;
    status?: string;
    method?: string;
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

  const expectedAmountPaise = Math.round(order.grandTotal * 100);
  let trustedMethodDetail: string | undefined = env.integrations.razorpayConfigured
    ? undefined
    : params.method;

  if (env.integrations.razorpayConfigured) {
    const trustedPayment = await fetchTrustedRazorpayPayment(params.razorpayPaymentId);
    if (!trustedPayment) {
      throw new AppError(
        'Could not fetch trusted payment record from Razorpay',
        502,
        'PAYMENT_GATEWAY_ERROR'
      );
    }
    if (trustedPayment.order_id && trustedPayment.order_id !== order.razorpayOrderId) {
      throw new BadRequestError(
        'Razorpay payment does not belong to this order',
        undefined,
        'RAZORPAY_ORDER_MISMATCH'
      );
    }
    if (
      typeof trustedPayment.currency === 'string' &&
      trustedPayment.currency.toUpperCase() !== 'INR'
    ) {
      throw new BadRequestError(
        'Unexpected payment currency',
        undefined,
        'PAYMENT_CURRENCY_MISMATCH'
      );
    }
    if (
      typeof trustedPayment.amount === 'number' &&
      trustedPayment.amount !== expectedAmountPaise
    ) {
      throw new BadRequestError(
        'Payment amount does not match server-calculated order total',
        undefined,
        'PAYMENT_AMOUNT_MISMATCH'
      );
    }
    if (
      trustedPayment.status &&
      !['captured', 'authorized'].includes(trustedPayment.status.toLowerCase())
    ) {
      throw new BadRequestError(
        `Payment is not in a payable state (${trustedPayment.status})`,
        undefined,
        'PAYMENT_NOT_CAPTURED'
      );
    }
    if (typeof trustedPayment.method === 'string' && trustedPayment.method.trim()) {
      trustedMethodDetail = trustedPayment.method.trim().toLowerCase();
    }
  }

  const outcome = await finalizePaymentOnOrder({
    order,
    razorpayOrderId: params.razorpayOrderId,
    razorpayPaymentId: params.razorpayPaymentId,
    razorpaySignature: params.razorpaySignature,
    methodDetail: trustedMethodDetail,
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

  const failureReason = params.reason || 'Payment failed';
  const updatedOrder = await Order.findOneAndUpdate(
    {
      _id: order._id,
      paymentStatus: { $nin: ['paid', 'refunded'] },
      status: { $nin: ['cancelled', 'delivery_rejected'] },
    },
    {
      $set: {
        status: 'cancelled',
        paymentStatus: 'failed',
        cancellationReason: failureReason,
      },
      $unset: { reservationExpiresAt: '' },
      $push: {
        timeline: makeTimelineEvent(
          'cancelled',
          'Online Payment Failed',
          params.reason || 'Payment failed; reserved stock released.'
        ),
      },
    },
    { new: true }
  );

  if (!updatedOrder) {
    const fresh = await Order.findById(order._id);
    if (fresh?.paymentStatus === 'paid') {
      throw new ConflictError('Cannot mark a paid order as failed', 'ORDER_ALREADY_PAID');
    }
    return toOrderDto(fresh || order);
  }

  await releaseOrderStock(
    updatedOrder._id.toString(),
    'Payment Failed',
    params.reason || 'Online payment failed or cancelled by user',
    params.user ? { id: params.user.id, name: params.user.name } : undefined
  );

  await notifyOrderStatusUpdated(
    toNotificationContext(updatedOrder),
    'Online Payment Failed',
    updatedOrder.cancellationReason
  );

  broadcastRealtimeEvent({
    domain: 'orders',
    action: 'payment_failed',
    scope: 'admin',
    entityId: updatedOrder._id.toString(),
  });
  broadcastRealtimeEvent({ domain: 'products', action: 'stock_released', scope: 'public' });
  broadcastRealtimeEvent({ domain: 'inventory', action: 'stock_released', scope: 'admin' });

  return toOrderDto(updatedOrder);
}

interface RazorpayWebhookBody {
  event?: string;
  payload?: {
    payment?: {
      entity?: {
        id?: string;
        order_id?: string;
        amount?: number;
        currency?: string;
        method?: string;
        status?: string;
        error_description?: string;
        notes?: Record<string, string>;
      };
    };
    order?: {
      entity?: {
        id?: string;
        amount?: number;
        currency?: string;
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
    const expectedAmountPaise = Math.round(order.grandTotal * 100);
    const webhookAmount =
      typeof paymentEntity?.amount === 'number'
        ? paymentEntity.amount
        : typeof orderEntity?.amount === 'number'
        ? orderEntity.amount
        : undefined;
    const webhookCurrency = paymentEntity?.currency || orderEntity?.currency;

    if (
      order.razorpayOrderId &&
      razorpayOrderId &&
      razorpayOrderId !== order.razorpayOrderId
    ) {
      await PaymentEvent.create({
        eventKey,
        eventType,
        orderId: order._id,
        razorpayOrderId,
        razorpayPaymentId,
        status: 'ignored',
        note: `Order ID mismatch (expected ${order.razorpayOrderId}, got ${razorpayOrderId})`,
      }).catch(() => {});
      return { received: true, duplicate: false, ignored: true, eventType };
    }

    if (
      (typeof webhookCurrency === 'string' && webhookCurrency.toUpperCase() !== 'INR') ||
      (typeof webhookAmount === 'number' && webhookAmount !== expectedAmountPaise)
    ) {
      await PaymentEvent.create({
        eventKey,
        eventType,
        orderId: order._id,
        razorpayOrderId,
        razorpayPaymentId,
        status: 'ignored',
        note: `Amount/currency mismatch (expected ${expectedAmountPaise} INR, got ${webhookAmount} ${webhookCurrency || 'unknown'})`,
      }).catch(() => {});
      return { received: true, duplicate: false, ignored: true, eventType };
    }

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

    const failureReason = paymentEntity?.error_description || 'Payment failed';
    const failedOrder = await Order.findOneAndUpdate(
      {
        _id: order._id,
        paymentStatus: { $nin: ['paid', 'refunded'] },
        status: { $nin: ['cancelled', 'delivery_rejected'] },
      },
      {
        $set: {
          status: 'cancelled',
          paymentStatus: 'failed',
          cancellationReason: failureReason,
        },
        $unset: { reservationExpiresAt: '' },
        $push: {
          timeline: makeTimelineEvent(
            'cancelled',
            'Payment Failed (Webhook)',
            failureReason
          ),
        },
      },
      { new: true }
    );

    if (failedOrder) {
      await releaseOrderStock(
        failedOrder._id.toString(),
        'Payment Failed',
        paymentEntity?.error_description || 'Razorpay webhook payment.failed'
      );
      return {
        received: true,
        duplicate: false,
        orderStatus: failedOrder.status,
        paymentStatus: failedOrder.paymentStatus,
      };
    }

    const freshOrder = await Order.findById(order._id);
    return {
      received: true,
      duplicate: false,
      orderStatus: freshOrder?.status || order.status,
      paymentStatus: freshOrder?.paymentStatus || order.paymentStatus,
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
