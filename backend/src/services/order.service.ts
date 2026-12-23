import crypto from 'crypto';
import mongoose from 'mongoose';
import { env } from '../config/env';
import { Coupon } from '../models/Coupon';
import { IOrder, IOrderLineItem, Order, OrderStatus, PaymentMethod } from '../models/Order';
import { PendingOrderConfirmation } from '../models/PendingOrderConfirmation';
import { Product } from '../models/Product';
import { StockAdjustment } from '../models/StockAdjustment';
import { AuthUser } from '../middleware/auth';
import { broadcastRealtimeEvent } from '../realtime/wsServer';
import { getStoreSettings } from './cms.service';
import { checkDeliveryRadius } from './delivery.service';
import { calculateOrderQuote, PricedLineItem } from './pricing.service';
import {
  notifyAdminOrderConfirmed,
  notifyOrderCreated,
  notifyOrderStatusUpdated,
  OrderNotificationContext,
} from './notification.service';
import { issueOtpChallenge, verifyAndConsumeOtp } from './otp.service';
import { normalizeEmailAddress } from '../utils/email';
import { INDIAN_PHONE_ERROR_MESSAGE, normalizeIndianPhone } from '../utils/phone';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from '../utils/appError';

export const RESERVATION_TTL_MS = 15 * 60 * 1000; // 15 minutes

function hashGuestToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function timingSafeHexEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function makeTimelineEvent(status: string, title: string, description: string) {
  const now = new Date();
  return {
    id: `t-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    date: now.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
    time: now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
    status,
    title,
    description,
  };
}

export function toNotificationContext(doc: IOrder): OrderNotificationContext {
  return {
    orderId: doc._id.toString(),
    userId: doc.userId ? doc.userId.toString() : undefined,
    orderNumber: doc.orderNumber,
    createdAt: doc.createdAt,
    customerName: doc.customerName,
    customerEmail: doc.customerEmail,
    customerPhone: doc.customerPhone,
    status: doc.status,
    paymentMethod: doc.paymentMethod,
    paymentMethodDetail: doc.paymentMethodDetail,
    paymentStatus: doc.paymentStatus,
    razorpayPaymentId: doc.razorpayPaymentId,
    fulfillmentType: doc.fulfillmentType,
    shippingAddress: doc.shippingAddress,
    city: doc.city,
    state: doc.state,
    pincode: doc.pincode,
    lat: doc.deliveryCheck?.lat,
    lng: doc.deliveryCheck?.lng,
    subtotal: doc.subtotal,
    taxableAmount: doc.taxableAmount,
    gstAmount: doc.gstAmount,
    gstRatePercent: doc.gstRatePercent,
    gstInclusive: doc.gstInclusive,
    discount: doc.discount,
    couponCode: doc.couponCode,
    shipping: doc.shipping,
    grandTotal: doc.grandTotal,
    courierName: doc.courierName,
    trackingNumber: doc.trackingNumber,
    cancellationReason: doc.cancellationReason,
    items: (doc.items || []).map((it) => ({
      productId: it.productId.toString(),
      sku: it.sku,
      name: it.name,
      quantity: it.quantity,
      selectedColor: it.selectedColor,
      selectedStorage: it.selectedStorage,
      unitPrice: it.unitPrice,
      lineTotal: it.lineTotal,
    })),
  };
}

export function toOrderDto(doc: IOrder) {
  const obj = doc.toObject();
  return {
    id: doc._id.toString(),
    orderNumber: obj.orderNumber,
    date: doc.createdAt.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }),
    createdAt: doc.createdAt.toISOString(),
    userId: obj.userId ? obj.userId.toString() : undefined,
    customerName: obj.customerName,
    customerEmail: obj.customerEmail,
    customerPhone: obj.customerPhone,
    fulfillmentType: obj.fulfillmentType,
    shippingAddress: obj.shippingAddress,
    city: obj.city,
    state: obj.state,
    pincode: obj.pincode,
    deliveryCheck: obj.deliveryCheck,
    items: (obj.items || []).map((it: IOrderLineItem) => ({
      productId: it.productId.toString(),
      quantity: it.quantity,
      selectedColor: it.selectedColor,
      selectedStorage: it.selectedStorage,
      variantId: it.variantId,
      unitPrice: it.unitPrice,
      lineTotal: it.lineTotal,
      sku: it.sku,
      product: {
        id: it.productId.toString(),
        name: it.name,
        slug: it.slug,
        brand: it.brand,
        category: '',
        price: it.unitPrice,
        rating: 5,
        reviewCount: 0,
        inStock: true,
        stockCount: it.quantity,
        description: '',
        shortDescription: '',
        features: [],
        specifications: {},
        images: it.image ? [{ id: 'img-1', url: it.image, alt: it.name, angle: 'front' as const }] : [],
        tags: [],
      },
    })),
    total: obj.subtotal,
    subtotal: obj.subtotal,
    taxableAmount: obj.taxableAmount,
    gstAmount: obj.gstAmount,
    gstRatePercent: obj.gstRatePercent,
    gstInclusive: obj.gstInclusive,
    discount: obj.discount,
    couponCode: obj.couponCode,
    shipping: obj.shipping,
    grandTotal: obj.grandTotal,
    status: obj.status,
    paymentMethod: obj.paymentMethod,
    paymentStatus: obj.paymentStatus,
    paymentMethodDetail: obj.paymentMethodDetail,
    razorpayOrderId: obj.razorpayOrderId,
    razorpayPaymentId: obj.razorpayPaymentId,
    paidAt: obj.paidAt ? obj.paidAt.toISOString() : undefined,
    otpVerifiedAt: obj.otpVerifiedAt ? obj.otpVerifiedAt.toISOString() : undefined,
    reservationExpiresAt: obj.reservationExpiresAt ? obj.reservationExpiresAt.toISOString() : undefined,
    isNew: obj.isNewOrder,
    courierName: obj.courierName,
    trackingNumber: obj.trackingNumber,
    internalNotes: obj.internalNotes,
    cancellationReason: obj.cancellationReason,
    returnReason: obj.returnReason,
    timeline: obj.timeline || [],
  };
}

/**
 * Releases stock held by expired pending_payment reservations cleanly and idempotently.
 */
export async function releaseExpiredReservations(now = new Date()): Promise<number> {
  const expiredOrders = await Order.find({
    status: 'pending_payment',
    stockReserved: true,
    stockReleased: false,
    reservationExpiresAt: { $lte: now },
  })
    .select('_id orderNumber')
    .limit(50);

  let releasedCount = 0;
  for (const ord of expiredOrders) {
    const released = await releaseOrderStock(
      ord._id.toString(),
      'Reservation Expired',
      'Online payment window (15 minutes) expired; stock restored automatically.'
    );
    if (released) {
      const updatedExpired = await Order.findByIdAndUpdate(
        ord._id,
        {
          $set: { status: 'cancelled', paymentStatus: 'failed' },
          $push: {
            timeline: makeTimelineEvent(
              'cancelled',
              'Payment Reservation Expired',
              '15-minute online payment window elapsed; reserved stock has been released.'
            ),
          },
        },
        { new: true }
      );
      if (updatedExpired) {
        // Dispatch expiration notification non-blocking so SMTP timeouts never stall read/checkout requests
        void notifyOrderStatusUpdated(
          toNotificationContext(updatedExpired),
          'Payment Reservation Expired',
          '15-minute online payment window elapsed; reserved stock has been released.'
        ).catch(() => {});
      }
      releasedCount += 1;
    }
  }
  if (releasedCount > 0) {
    broadcastRealtimeEvent({ domain: 'orders', action: 'reservations_expired', scope: 'admin' });
    broadcastRealtimeEvent({ domain: 'products', action: 'stock_released', scope: 'public' });
    broadcastRealtimeEvent({ domain: 'inventory', action: 'stock_released', scope: 'admin' });
  }
  return releasedCount;
}

/**
 * Atomically decrements sellable stock for each item and rolls back all prior
 * deductions if any later item lacks stock.
 */
async function reserveOrderStock(
  pricedItems: PricedLineItem[],
  isOnlineReservation: boolean,
  orderNumber: string,
  actor?: { id: string; name: string }
): Promise<void> {
  const reserved: Array<{ productId: string; variantId?: string; qty: number }> = [];

  try {
    for (const item of pricedItems) {
      let resultingStockCount = 0;
      if (item.variantId) {
        const updated = await Product.findOneAndUpdate(
          {
            _id: item.productId,
            status: 'published',
            stockCount: { $gte: item.quantity },
            variants: {
              $elemMatch: {
                id: item.variantId,
                stockCount: { $gte: item.quantity },
              },
            },
          },
          {
            $inc: {
              'variants.$.stockCount': -item.quantity,
              stockCount: -item.quantity,
              ...(isOnlineReservation
                ? {
                    reservedCount: item.quantity,
                    'variants.$.reservedCount': item.quantity,
                  }
                : {}),
            },
          },
          { new: true }
        );

        if (!updated) {
          throw new ConflictError(
            `Insufficient stock for ${item.name} (${item.selectedStorage || 'selected variant'})`,
            'INSUFFICIENT_STOCK'
          );
        }

        resultingStockCount = updated.stockCount;
        if (updated.stockCount <= 0 && updated.inStock) {
          await Product.updateOne(
            { _id: item.productId, stockCount: { $lte: 0 } },
            { $set: { inStock: false } }
          );
        }
      } else {
        const updated = await Product.findOneAndUpdate(
          {
            _id: item.productId,
            status: 'published',
            stockCount: { $gte: item.quantity },
          },
          {
            $inc: {
              stockCount: -item.quantity,
              ...(isOnlineReservation ? { reservedCount: item.quantity } : {}),
            },
          },
          { new: true }
        );

        if (!updated) {
          throw new ConflictError(
            `Insufficient stock for ${item.name}`,
            'INSUFFICIENT_STOCK'
          );
        }

        resultingStockCount = updated.stockCount;
        if (updated.stockCount <= 0 && updated.inStock) {
          await Product.updateOne(
            { _id: item.productId, stockCount: { $lte: 0 } },
            { $set: { inStock: false } }
          );
        }
      }

      reserved.push({
        productId: item.productId,
        variantId: item.variantId,
        qty: item.quantity,
      });

      await StockAdjustment.create({
        productId: item.productId,
        productName: item.name,
        variantId: item.variantId,
        sku: item.sku,
        change: -item.quantity,
        reason: isOnlineReservation ? 'Online Payment Reservation' : 'Order Placed',
        resultingQuantity: resultingStockCount,
        note: `Order #${orderNumber}`,
        actorId: actor ? new mongoose.Types.ObjectId(actor.id) : undefined,
        actorName: actor?.name || 'Customer Checkout',
      });
    }
  } catch (error) {
    // Compensating rollback for any already-decremented items in this batch
    for (const r of reserved) {
      await restoreSingleProductStock({
        productId: r.productId,
        variantId: r.variantId,
        qty: r.qty,
        releaseReservationCount: isOnlineReservation,
        reason: 'Correction',
        note: `Rollback failed checkout #${orderNumber}`,
      });
    }
    throw error;
  }
}

async function restoreSingleProductStock(params: {
  productId: string;
  variantId?: string;
  qty: number;
  releaseReservationCount: boolean;
  reason: string;
  note: string;
  actor?: { id: string; name: string };
}): Promise<void> {
  const { productId, variantId, qty, releaseReservationCount, reason, note, actor } = params;

  if (variantId) {
    const updated = await Product.findOneAndUpdate(
      { _id: productId, 'variants.id': variantId },
      {
        $inc: {
          'variants.$.stockCount': qty,
          stockCount: qty,
          ...(releaseReservationCount
            ? { reservedCount: -qty, 'variants.$.reservedCount': -qty }
            : {}),
        },
      },
      { new: true }
    );
    if (updated) {
      const targetVar = updated.variants.find((v) => v.id === variantId);
      if (updated.reservedCount < 0) {
        await Product.updateOne({ _id: productId, reservedCount: { $lt: 0 } }, { $set: { reservedCount: 0 } });
      }
      if (targetVar && (targetVar.reservedCount ?? 0) < 0) {
        await Product.updateOne(
          { _id: productId, 'variants.id': variantId, 'variants.reservedCount': { $lt: 0 } },
          { $set: { 'variants.$.reservedCount': 0 } }
        );
      }
      if (updated.stockCount > 0 && !updated.inStock) {
        await Product.updateOne({ _id: productId, stockCount: { $gt: 0 } }, { $set: { inStock: true } });
      }

      await StockAdjustment.create({
        productId: updated._id,
        productName: updated.name,
        variantId,
        sku: targetVar?.sku,
        change: qty,
        reason,
        resultingQuantity: updated.stockCount,
        note,
        actorId: actor ? new mongoose.Types.ObjectId(actor.id) : undefined,
        actorName: actor?.name || 'System',
      });
    }
    return;
  }

  const updated = await Product.findOneAndUpdate(
    { _id: productId },
    {
      $inc: {
        stockCount: qty,
        ...(releaseReservationCount ? { reservedCount: -qty } : {}),
      },
    },
    { new: true }
  );
  if (updated) {
    if (updated.reservedCount < 0) {
      await Product.updateOne({ _id: productId, reservedCount: { $lt: 0 } }, { $set: { reservedCount: 0 } });
    }
    if (updated.stockCount > 0 && !updated.inStock) {
      await Product.updateOne({ _id: productId, stockCount: { $gt: 0 } }, { $set: { inStock: true } });
    }

    await StockAdjustment.create({
      productId: updated._id,
      productName: updated.name,
      change: qty,
      reason,
      resultingQuantity: updated.stockCount,
      note,
      actorId: actor ? new mongoose.Types.ObjectId(actor.id) : undefined,
      actorName: actor?.name || 'System',
    });
  }
}

/**
 * Atomically releases reserved/deducted stock for an order at most once.
 */
export async function releaseOrderStock(
  orderId: string,
  reason: string,
  note: string,
  actor?: { id: string; name: string }
): Promise<boolean> {
  const claimed = await Order.findOneAndUpdate(
    { _id: orderId, stockReserved: true, stockReleased: false },
    { $set: { stockReleased: true } },
    { new: true }
  );

  if (!claimed) {
    return false;
  }

  const wasOnlineReservation =
    claimed.paymentMethod !== 'cod' && claimed.paymentMethod !== 'pay_at_store';

  for (const item of claimed.items) {
    await restoreSingleProductStock({
      productId: item.productId.toString(),
      variantId: item.variantId,
      qty: item.quantity,
      releaseReservationCount: wasOnlineReservation && claimed.paymentStatus !== 'paid',
      reason,
      note: `${note} (Order #${claimed.orderNumber})`,
      actor,
    });
  }

  if (claimed.couponCode && claimed.paymentStatus !== 'paid') {
    await Coupon.updateOne(
      { code: claimed.couponCode, usageCount: { $gt: 0 } },
      { $inc: { usageCount: -1 } }
    );
  }

  return true;
}

export async function getCheckoutConfig() {
  const settings = await getStoreSettings();
  const isProd = env.NODE_ENV === 'production';
  const razorpayConfigured = env.integrations.razorpayConfigured;
  return {
    enableCod: env.ENABLE_COD,
    enablePayAtStore: env.ENABLE_PAY_AT_STORE,
    razorpayConfigured,
    razorpayMode: razorpayConfigured
      ? ('razorpay' as const)
      : isProd
      ? ('unconfigured' as const)
      : ('mock' as const),
    razorpayKeyId: razorpayConfigured
      ? env.RAZORPAY_KEY_ID
      : isProd
      ? ''
      : 'rzp_test_mock_key',
    reservationTtlMinutes: 15,
    deliveryRadiusKm: settings.deliveryRadiusKm,
    gst: settings.gst,
    showroom: {
      storeName: settings.storeName,
      address: `${settings.address}, ${settings.city}, ${settings.state} - ${settings.pincode}`,
      phone: settings.phone,
      hours: settings.hours,
      lat: settings.showroomLat,
      lng: settings.showroomLng,
    },
  };
}

export interface CreateOrderInput {
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  fulfillmentType: 'delivery' | 'pickup';
  shippingAddress: string;
  city?: string;
  state?: string;
  pincode?: string;
  lat?: number;
  lng?: number;
  requestDeliveryApproval?: boolean;
  paymentMethod: PaymentMethod;
  couponCode?: string;
  items: Array<{
    productId: string;
    variantId?: string;
    selectedColor?: string;
    selectedStorage?: string;
    quantity: number;
  }>;
}

/**
 * Step 1 of Order Confirmation: validates stock, pricing, coupons, payment toggles, and delivery radius,
 * creates a short-lived PendingOrderConfirmation, and sends a separate order_confirmation Email OTP
 * to the authenticated customer's registered email address.
 */
export async function requestOrderConfirmationOtp(
  input: CreateOrderInput,
  user: AuthUser
) {
  await releaseExpiredReservations();

  if (!user.email) {
    throw new BadRequestError(
      'A registered email address is required to confirm orders via OTP',
      undefined,
      'EMAIL_REQUIRED_FOR_OTP'
    );
  }

  if (input.paymentMethod === 'cod' && !env.ENABLE_COD) {
    throw new BadRequestError('Cash on Delivery is currently disabled', undefined, 'PAYMENT_METHOD_DISABLED');
  }
  if (input.paymentMethod === 'pay_at_store' && !env.ENABLE_PAY_AT_STORE) {
    throw new BadRequestError('Pay at Store is currently disabled', undefined, 'PAYMENT_METHOD_DISABLED');
  }

  const fulfillmentType: 'delivery' | 'pickup' =
    input.paymentMethod === 'pay_at_store' ? 'pickup' : input.fulfillmentType;

  let deliveryCheckPreview: Awaited<ReturnType<typeof checkDeliveryRadius>> | undefined;
  if (fulfillmentType === 'delivery') {
    const check = await checkDeliveryRadius({
      address: input.shippingAddress,
      city: input.city,
      state: input.state,
      pincode: input.pincode,
      lat: input.lat,
      lng: input.lng,
    });

    if (!check.withinRadius && !input.requestDeliveryApproval) {
      throw new BadRequestError(
        `Address is ${check.distanceKm} km from the showroom (outside ${check.radiusKm} km radius). Request out-of-radius delivery or choose Store Pickup.`,
        [
          {
            field: 'shippingAddress',
            message: `Distance ${check.distanceKm} km exceeds ${check.radiusKm} km radius`,
          },
        ],
        'OUTSIDE_DELIVERY_RADIUS'
      );
    }
    deliveryCheckPreview = check;
  }

  const quote = await calculateOrderQuote({
    items: input.items,
    couponCode: input.couponCode,
    fulfillmentType,
    strictCoupon: true,
  });

  // Pre-verify stock before issuing confirmation OTP (revalidated atomically upon confirmation)
  for (const line of quote.items) {
    if (line.availableStock < line.quantity) {
      throw new ConflictError(
        `Insufficient stock for ${line.name} (${line.selectedStorage || 'selected variant'})`,
        'INSUFFICIENT_STOCK'
      );
    }
  }

  const normalizedEmail = normalizeEmailAddress(user.email);
  const confirmationId = `ordconf_${crypto.randomBytes(12).toString('hex')}`;

  const challenge = await issueOtpChallenge({
    email: normalizedEmail,
    recipientName: input.customerName?.trim() || user.name,
    purpose: 'order_confirmation',
    userId: user.id,
    checkoutSessionId: confirmationId,
  });

  await PendingOrderConfirmation.create({
    confirmationId,
    userId: new mongoose.Types.ObjectId(user.id),
    email: normalizedEmail,
    verificationId: challenge.verificationId,
    payloadSnapshot: {
      customerName: input.customerName?.trim() || user.name,
      customerEmail: normalizedEmail,
      customerPhone: input.customerPhone?.trim() || user.phone || 'Not provided',
      fulfillmentType,
      shippingAddress: input.shippingAddress,
      city: input.city,
      state: input.state,
      pincode: input.pincode,
      lat: input.lat ?? deliveryCheckPreview?.lat,
      lng: input.lng ?? deliveryCheckPreview?.lng,
      requestDeliveryApproval: input.requestDeliveryApproval,
      paymentMethod: input.paymentMethod,
      couponCode: quote.couponCode,
      items: input.items,
    },
    quotedGrandTotal: quote.grandTotal,
    expiresAt: new Date(Date.now() + 10 * 60 * 1000),
  });

  return {
    confirmationId,
    verificationId: challenge.verificationId,
    maskedEmail: challenge.maskedEmail,
    expiresInSeconds: challenge.expiresInSeconds,
    resendCooldownSeconds: challenge.resendCooldownSeconds,
    quote: {
      subtotal: quote.subtotal,
      discount: quote.discount,
      shipping: quote.shipping,
      grandTotal: quote.grandTotal,
    },
  };
}

/**
 * Resends the Email OTP for an active unconsumed order confirmation session (enforces 60s cooldown).
 */
export async function resendOrderConfirmationOtp(params: {
  confirmationId: string;
  user: AuthUser;
}) {
  const pending = await PendingOrderConfirmation.findOne({
    confirmationId: params.confirmationId,
    userId: params.user.id,
  });
  if (!pending) {
    throw new NotFoundError('Order confirmation session not found');
  }
  if (pending.consumedAt) {
    throw new ConflictError('This order has already been confirmed', 'ORDER_ALREADY_CONFIRMED');
  }
  if (pending.expiresAt.getTime() <= Date.now()) {
    throw new BadRequestError('Order confirmation session expired; please initiate checkout again', undefined, 'CONFIRMATION_EXPIRED');
  }

  const challenge = await issueOtpChallenge({
    email: pending.email,
    recipientName: params.user.name,
    purpose: 'order_confirmation',
    userId: params.user.id,
    checkoutSessionId: pending.confirmationId,
  });

  pending.verificationId = challenge.verificationId;
  await pending.save();

  return {
    confirmationId: pending.confirmationId,
    ...challenge,
  };
}

/**
 * Step 2 of Order Confirmation: atomically verifies order_confirmation Email OTP, prevents duplicates,
 * revalidates & reserves inventory, and creates the Order (keeping paymentStatus = 'pending').
 */
export async function confirmOrderWithOtp(params: {
  confirmationId: string;
  otp: string;
  user: AuthUser;
}) {
  const pending = await PendingOrderConfirmation.findOne({
    confirmationId: params.confirmationId,
    userId: params.user.id,
  });
  if (!pending) {
    throw new NotFoundError('Order confirmation session not found');
  }
  if (pending.consumedAt) {
    throw new ConflictError('This order confirmation has already been processed', 'ORDER_ALREADY_CONFIRMED');
  }
  if (pending.expiresAt.getTime() <= Date.now()) {
    throw new BadRequestError('Order confirmation session has expired; please try again', undefined, 'CONFIRMATION_EXPIRED');
  }

  // Verify single-use order_confirmation OTP bound to user, email, and checkoutSessionId
  const consumedOtp = await verifyAndConsumeOtp({
    verificationId: pending.verificationId,
    otp: params.otp,
    expectedPurpose: 'order_confirmation',
    expectedEmail: pending.email,
    expectedUserId: params.user.id,
    expectedCheckoutSessionId: pending.confirmationId,
  });

  // Atomically claim the confirmation record to prevent duplicate orders
  const claimed = await PendingOrderConfirmation.findOneAndUpdate(
    {
      _id: pending._id,
      userId: params.user.id,
      consumedAt: null,
    },
    { $set: { consumedAt: new Date() } },
    { new: true }
  );

  if (!claimed) {
    throw new ConflictError('This order confirmation has already been processed', 'ORDER_ALREADY_CONFIRMED');
  }

  const result = await executeOrderCreation(claimed.payloadSnapshot, params.user, {
    otpVerificationId: consumedOtp.verificationId,
    otpVerifiedAt: consumedOtp.usedAt || new Date(),
  });

  await PendingOrderConfirmation.updateOne(
    { _id: claimed._id },
    { $set: { confirmedOrderId: new mongoose.Types.ObjectId(result.order.id) } }
  );

  return result;
}

export async function createOrder(
  input: CreateOrderInput,
  user: AuthUser,
  otpMeta?: { otpVerificationId: string; otpVerifiedAt: Date }
) {
  return executeOrderCreation(input, user, otpMeta);
}

function buildItemSignature(
  items: Array<{
    productId: string | mongoose.Types.ObjectId;
    variantId?: string;
    selectedColor?: string;
    selectedStorage?: string;
    quantity: number;
  }>
): string {
  return items
    .map((it) =>
      [
        it.productId.toString(),
        (it.variantId || '').trim(),
        (it.selectedColor || '').trim().toLowerCase(),
        (it.selectedStorage || '').trim().toLowerCase(),
        Math.floor(Number(it.quantity)),
      ].join('|')
    )
    .sort()
    .join(';;');
}

function roundCoord(val?: number): string {
  return typeof val === 'number' && Number.isFinite(val) ? val.toFixed(5) : '';
}

async function findReusablePendingOnlineOrder(params: {
  userId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  fulfillmentType: 'delivery' | 'pickup';
  shippingAddress: string;
  city: string;
  state: string;
  pincode: string;
  lat?: number;
  lng?: number;
  couponCode?: string;
  subtotal: number;
  discount: number;
  shipping: number;
  grandTotal: number;
  itemSignature: string;
}): Promise<IOrder | null> {
  const candidates = await Order.find({
    userId: new mongoose.Types.ObjectId(params.userId),
    status: 'pending_payment',
    paymentStatus: 'pending',
    stockReserved: true,
    stockReleased: false,
    reservationExpiresAt: { $gt: new Date() },
    paymentMethod: { $nin: ['cod', 'pay_at_store'] },
  })
    .sort({ createdAt: -1 })
    .limit(5);

  for (const ord of candidates) {
    const matchesCustomer =
      ord.customerName.trim() === params.customerName.trim() &&
      ord.customerEmail.trim().toLowerCase() === params.customerEmail.trim().toLowerCase() &&
      ord.customerPhone.trim() === params.customerPhone.trim();

    if (!matchesCustomer) continue;

    const matchesAddress =
      ord.fulfillmentType === params.fulfillmentType &&
      ord.shippingAddress.trim() === params.shippingAddress.trim() &&
      (ord.city || '').trim().toLowerCase() === params.city.trim().toLowerCase() &&
      (ord.state || '').trim().toLowerCase() === params.state.trim().toLowerCase() &&
      (ord.pincode || '').trim() === params.pincode.trim();

    if (!matchesAddress) continue;

    if (params.fulfillmentType === 'delivery') {
      const ordLat = roundCoord(ord.deliveryCheck?.lat);
      const ordLng = roundCoord(ord.deliveryCheck?.lng);
      const inLat = roundCoord(params.lat);
      const inLng = roundCoord(params.lng);
      if (inLat && inLng && (ordLat !== inLat || ordLng !== inLng)) {
        continue;
      }
    }

    const matchesTotals =
      (ord.couponCode || '').trim().toUpperCase() === (params.couponCode || '').trim().toUpperCase() &&
      ord.subtotal === params.subtotal &&
      ord.discount === params.discount &&
      ord.shipping === params.shipping &&
      ord.grandTotal === params.grandTotal;

    if (!matchesTotals) continue;

    if (buildItemSignature(ord.items) !== params.itemSignature) continue;

    return ord;
  }

  return null;
}

/**
 * Releases reserved stock and cancels a newly created pending_payment order
 * if initial Razorpay order creation fails.
 */
export async function rollbackFailedRazorpayOrderInit(
  orderId: string,
  reason: string
): Promise<boolean> {
  const claimed = await Order.findOneAndUpdate(
    {
      _id: orderId,
      status: 'pending_payment',
      paymentStatus: 'pending',
      razorpayOrderId: { $exists: false },
    },
    {
      $set: {
        status: 'cancelled',
        paymentStatus: 'failed',
        cancellationReason: reason.slice(0, 300),
      },
      $unset: { reservationExpiresAt: '' },
      $push: {
        timeline: makeTimelineEvent(
          'cancelled',
          'Payment Initialization Failed',
          'Could not initialize Razorpay payment order; reserved stock released.'
        ),
      },
    },
    { new: true }
  );

  if (!claimed) {
    return false;
  }

  await releaseOrderStock(
    claimed._id.toString(),
    'Payment Init Failed',
    reason.slice(0, 200)
  );
  return true;
}

/**
 * Direct checkout for online Razorpay payments (customer is already email-verified at login/registration;
 * payment authentication happens directly inside Razorpay Checkout).
 */
export async function createDirectOnlineOrder(input: CreateOrderInput, user: AuthUser) {
  if (input.paymentMethod === 'cod' || input.paymentMethod === 'pay_at_store') {
    throw new BadRequestError(
      'Cash on Delivery and Pay at Store require Email OTP confirmation',
      undefined,
      'PAYMENT_METHOD_MISMATCH'
    );
  }

  return executeOrderCreation(input, user, undefined, {
    skipOrderCreatedEmail: true,
    allowPendingOrderReuse: true,
  });
}

async function executeOrderCreation(
  input: CreateOrderInput,
  user: AuthUser,
  otpMeta?: { otpVerificationId: string; otpVerifiedAt: Date },
  options: { skipOrderCreatedEmail?: boolean; allowPendingOrderReuse?: boolean } = {}
) {
  await releaseExpiredReservations();

  if (input.paymentMethod === 'cod' && !env.ENABLE_COD) {
    throw new BadRequestError('Cash on Delivery is currently disabled', undefined, 'PAYMENT_METHOD_DISABLED');
  }
  if (input.paymentMethod === 'pay_at_store' && !env.ENABLE_PAY_AT_STORE) {
    throw new BadRequestError('Pay at Store is currently disabled', undefined, 'PAYMENT_METHOD_DISABLED');
  }

  const fulfillmentType: 'delivery' | 'pickup' =
    input.paymentMethod === 'pay_at_store' ? 'pickup' : input.fulfillmentType;

  let deliveryCheckData: IOrder['deliveryCheck'];
  let requiresDeliveryApproval = false;

  if (fulfillmentType === 'delivery') {
    const check = await checkDeliveryRadius({
      address: input.shippingAddress,
      city: input.city,
      state: input.state,
      pincode: input.pincode,
      lat: input.lat,
      lng: input.lng,
    });

    if (!check.withinRadius && !input.requestDeliveryApproval) {
      throw new BadRequestError(
        `Address is ${check.distanceKm} km from the showroom (outside ${check.radiusKm} km radius). Request out-of-radius delivery or choose Store Pickup.`,
        [
          {
            field: 'shippingAddress',
            message: `Distance ${check.distanceKm} km exceeds ${check.radiusKm} km radius`,
          },
        ],
        'OUTSIDE_DELIVERY_RADIUS'
      );
    }

    requiresDeliveryApproval = !check.withinRadius && Boolean(input.requestDeliveryApproval);
    deliveryCheckData = {
      address: check.resolvedAddress,
      lat: check.lat,
      lng: check.lng,
      distanceKm: check.distanceKm,
      radiusKm: check.radiusKm,
      withinRadius: check.withinRadius,
      requestedOutOfRadiusDelivery: requiresDeliveryApproval,
      approvalStatus: requiresDeliveryApproval ? 'pending' : 'not_required',
    };
  }

  const quote = await calculateOrderQuote({
    items: input.items,
    couponCode: input.couponCode,
    fulfillmentType,
    strictCoupon: true,
  });

  const settings = await getStoreSettings();
  const prefix = (settings.orderIdPrefix || 'ST-').trim();
  const resolvedCustomerName = input.customerName?.trim() || user.name;
  const resolvedCustomerEmail = input.customerEmail?.trim().toLowerCase() || user.email;
  const rawCustomerPhone = (input.customerPhone || user.phone || '').trim();
  const parsedPhone = normalizeIndianPhone(rawCustomerPhone);
  const isOnlinePayment =
    input.paymentMethod !== 'cod' && input.paymentMethod !== 'pay_at_store';
  if (isOnlinePayment && (!parsedPhone.valid || !parsedPhone.digits10)) {
    throw new BadRequestError(
      parsedPhone.error || INDIAN_PHONE_ERROR_MESSAGE,
      undefined,
      'INVALID_INDIAN_PHONE'
    );
  }
  const resolvedCustomerPhone = parsedPhone.digits10 || rawCustomerPhone;
  const resolvedShippingAddress =
    fulfillmentType === 'pickup'
      ? `Showroom Pickup — ${settings.address}, ${settings.city}`
      : input.shippingAddress;
  const resolvedCity = input.city || settings.city;
  const resolvedState = input.state || settings.state;
  const resolvedPincode = input.pincode || settings.pincode;

  if (options.allowPendingOrderReuse && isOnlinePayment && !requiresDeliveryApproval) {
    const reusable = await findReusablePendingOnlineOrder({
      userId: user.id,
      customerName: resolvedCustomerName,
      customerEmail: resolvedCustomerEmail,
      customerPhone: resolvedCustomerPhone,
      fulfillmentType,
      shippingAddress: resolvedShippingAddress,
      city: resolvedCity,
      state: resolvedState,
      pincode: resolvedPincode,
      lat: input.lat ?? deliveryCheckData?.lat,
      lng: input.lng ?? deliveryCheckData?.lng,
      couponCode: quote.couponCode,
      subtotal: quote.subtotal,
      discount: quote.discount,
      shipping: quote.shipping,
      grandTotal: quote.grandTotal,
      itemSignature: buildItemSignature(quote.items),
    });

    if (reusable) {
      return {
        order: toOrderDto(reusable),
        reused: true,
        guestAccessToken: undefined,
      };
    }
  }

  const orderNumber = `${prefix}${crypto.randomInt(100000, 999999)}`;

  await reserveOrderStock(
    quote.items,
    isOnlinePayment,
    orderNumber,
    user ? { id: user.id, name: user.name } : undefined
  );

  let couponClaimed = false;
  if (quote.couponCode) {
    const claimedCoupon = await Coupon.findOneAndUpdate(
      { code: quote.couponCode, $expr: { $lt: ['$usageCount', '$usageLimit'] } },
      { $inc: { usageCount: 1 } },
      { new: true }
    );
    if (!claimedCoupon) {
      for (const item of quote.items) {
        await restoreSingleProductStock({
          productId: item.productId,
          variantId: item.variantId,
          qty: item.quantity,
          releaseReservationCount: isOnlinePayment,
          reason: 'Correction',
          note: `Rollback coupon overrun #${orderNumber}`,
        });
      }
      throw new ConflictError(
        `Coupon "${quote.couponCode}" has reached its maximum usage limit`,
        'COUPON_USAGE_EXCEEDED'
      );
    }
    couponClaimed = true;
  }

  let initialStatus: OrderStatus = 'placed';
  let reservationExpiresAt: Date | undefined;

  if (requiresDeliveryApproval) {
    initialStatus = 'pending_delivery_approval';
    if (isOnlinePayment) {
      reservationExpiresAt = new Date(Date.now() + RESERVATION_TTL_MS);
    }
  } else if (input.paymentMethod === 'pay_at_store') {
    initialStatus = 'ready_for_pickup';
  } else if (isOnlinePayment) {
    initialStatus = 'pending_payment';
    reservationExpiresAt = new Date(Date.now() + RESERVATION_TTL_MS);
  } else {
    initialStatus = 'placed';
  }

  const rawGuestToken = crypto.randomBytes(24).toString('hex');
  const guestAccessTokenHash = hashGuestToken(rawGuestToken);

  const initialEventTitle: Record<OrderStatus, string> = {
    pending_payment: 'Awaiting Online Payment',
    pending_delivery_approval: 'Out-of-Radius Delivery Requested',
    ready_for_pickup: 'Reserved for Showroom Pickup',
    placed: 'Order Confirmed',
    processing: 'Processing',
    shipped: 'Shipped',
    delivered: 'Delivered',
    cancelled: 'Cancelled',
    delivery_rejected: 'Delivery Rejected',
    return_requested: 'Return Requested',
    returned: 'Returned',
    refunded: 'Refunded',
  };

  const initialDesc =
    initialStatus === 'pending_delivery_approval'
      ? `Address is ${deliveryCheckData?.distanceKm} km away; awaiting Owner/Manager approval.`
      : initialStatus === 'pending_payment'
      ? 'Stock reserved for 15 minutes pending online payment confirmation.'
      : initialStatus === 'ready_for_pickup'
      ? 'Devices reserved at Saitronics Uttarpara Showroom for Pay at Store pickup.'
      : `Confirmed via ${input.paymentMethod.toUpperCase()}.`;

  let created: IOrder;
  try {
    created = await Order.create({
      orderNumber,
      userId: new mongoose.Types.ObjectId(user.id),
      guestAccessTokenHash,
      customerName: input.customerName?.trim() || user.name,
      customerEmail: input.customerEmail?.trim().toLowerCase() || user.email,
      customerPhone: input.customerPhone || user.phone || '',
      fulfillmentType,
      shippingAddress:
        fulfillmentType === 'pickup'
          ? `Showroom Pickup — ${settings.address}, ${settings.city}`
          : input.shippingAddress,
      city: input.city || settings.city,
      state: input.state || settings.state,
      pincode: input.pincode || settings.pincode,
      deliveryCheck: deliveryCheckData,
      items: quote.items.map((it) => ({
        productId: new mongoose.Types.ObjectId(it.productId),
        slug: it.slug,
        name: it.name,
        brand: it.brand,
        sku: it.sku,
        image: it.image,
        variantId: it.variantId,
        selectedColor: it.selectedColor,
        selectedStorage: it.selectedStorage,
        unitPrice: it.unitPrice,
        quantity: it.quantity,
        lineTotal: it.lineTotal,
      })),
      subtotal: quote.subtotal,
      taxableAmount: quote.taxableAmount,
      gstAmount: quote.gstAmount,
      gstRatePercent: quote.gstRatePercent,
      gstInclusive: quote.gstInclusive,
      discount: quote.discount,
      couponCode: quote.couponCode,
      shipping: quote.shipping,
      grandTotal: quote.grandTotal,
      status: initialStatus,
      paymentMethod: input.paymentMethod,
      paymentStatus: 'pending',
      otpVerifiedAt: otpMeta?.otpVerifiedAt,
      otpVerificationId: otpMeta?.otpVerificationId,
      reservationExpiresAt,
      stockReserved: true,
      stockReleased: false,
      isNewOrder: true,
      timeline: [makeTimelineEvent(initialStatus, initialEventTitle[initialStatus], initialDesc)],
    });
  } catch (createErr) {
    for (const item of quote.items) {
      await restoreSingleProductStock({
        productId: item.productId,
        variantId: item.variantId,
        qty: item.quantity,
        releaseReservationCount: isOnlinePayment,
        reason: 'Correction',
        note: `Rollback failed Order.create #${orderNumber}`,
      });
    }
    if (couponClaimed && quote.couponCode) {
      await Coupon.updateOne(
        { code: quote.couponCode, usageCount: { $gt: 0 } },
        { $inc: { usageCount: -1 } }
      );
    }
    throw createErr;
  }

  if (!options.skipOrderCreatedEmail || initialStatus !== 'pending_payment') {
    await notifyOrderCreated(toNotificationContext(created));
  }

  // Trigger admin alert only for confirmed COD / Pay at Store orders (after OTP verification)
  if (
    !isOnlinePayment &&
    (initialStatus === 'placed' || initialStatus === 'ready_for_pickup')
  ) {
    await notifyAdminOrderConfirmed(toNotificationContext(created)).catch(() => {});
  }

  broadcastRealtimeEvent({ domain: 'orders', action: 'created', scope: 'admin', entityId: created._id.toString() });
  broadcastRealtimeEvent({ domain: 'customers', action: 'updated', scope: 'admin' });
  broadcastRealtimeEvent({ domain: 'products', action: 'stock_reserved', scope: 'public' });
  broadcastRealtimeEvent({ domain: 'inventory', action: 'stock_reserved', scope: 'admin' });
  if (couponClaimed) {
    broadcastRealtimeEvent({ domain: 'coupons', action: 'usage_updated', scope: 'admin' });
  }

  return {
    order: toOrderDto(created),
    reused: false,
    guestAccessToken: rawGuestToken,
  };
}

export async function listCustomerOrders(userId: string) {
  await releaseExpiredReservations();
  const docs = await Order.find({ userId }).sort({ createdAt: -1 });
  return docs.map(toOrderDto);
}

export async function trackGuestOrder(params: { orderNumber: string; token: string }) {
  await releaseExpiredReservations();
  const doc = await Order.findOne({ orderNumber: params.orderNumber.trim() }).select(
    '+guestAccessTokenHash'
  );
  if (!doc || !doc.guestAccessTokenHash) {
    throw new NotFoundError('Order not found');
  }

  const incomingHash = hashGuestToken(params.token.trim());
  if (!timingSafeHexEqual(incomingHash, doc.guestAccessTokenHash)) {
    throw new ForbiddenError('Invalid guest order access token', 'INVALID_ORDER_TOKEN');
  }

  return toOrderDto(doc);
}

export async function authorizeOrderAccess(
  orderId: string,
  user?: AuthUser,
  _guestToken?: string
): Promise<IOrder> {
  await releaseExpiredReservations();
  if (!user) {
    throw new UnauthorizedError('Authentication required to access order details');
  }

  const order = await Order.findById(orderId);
  if (!order) {
    throw new NotFoundError('Order not found');
  }

  if (['owner', 'manager', 'order_staff'].includes(user.role)) {
    return order;
  }

  if (order.userId && order.userId.toString() === user.id) {
    return order;
  }

  throw new ForbiddenError('You do not have access to this order');
}

export async function getAuthorizedOrder(
  orderId: string,
  user?: AuthUser,
  guestToken?: string
) {
  const order = await authorizeOrderAccess(orderId, user, guestToken);
  return toOrderDto(order);
}

export async function cancelCustomerOrder(params: {
  orderId: string;
  user?: AuthUser;
  guestToken?: string;
  reason?: string;
}) {
  const order = await authorizeOrderAccess(params.orderId, params.user, params.guestToken);

  const cancellable: OrderStatus[] = [
    'pending_payment',
    'pending_delivery_approval',
    'ready_for_pickup',
    'placed',
    'processing',
  ];
  if (!cancellable.includes(order.status)) {
    throw new BadRequestError(
      `Order in "${order.status}" state can no longer be cancelled`,
      undefined,
      'CANNOT_CANCEL_ORDER'
    );
  }

  await releaseOrderStock(
    order._id.toString(),
    'Order Cancelled',
    params.reason || 'Cancelled by customer',
    params.user ? { id: params.user.id, name: params.user.name } : undefined
  );

  order.status = 'cancelled';
  order.cancellationReason = params.reason || 'Cancelled by customer';
  const cancelEv = makeTimelineEvent(
    'cancelled',
    'Order Cancelled',
    order.cancellationReason
  );
  order.timeline.push(cancelEv);
  await order.save();
  await notifyOrderStatusUpdated(
    toNotificationContext(order),
    'Order Cancelled',
    order.cancellationReason,
    cancelEv.id
  );
  broadcastRealtimeEvent({ domain: 'orders', action: 'cancelled', scope: 'public', entityId: order._id.toString() });
  broadcastRealtimeEvent({ domain: 'products', action: 'stock_released', scope: 'public' });
  broadcastRealtimeEvent({ domain: 'inventory', action: 'stock_released', scope: 'admin' });
  return toOrderDto(order);
}

export async function requestOrderReturn(params: {
  orderId: string;
  user?: AuthUser;
  guestToken?: string;
  reason: string;
}) {
  const order = await authorizeOrderAccess(params.orderId, params.user, params.guestToken);
  if (order.status !== 'delivered') {
    throw new BadRequestError(
      'Only delivered orders are eligible for a return request',
      undefined,
      'RETURN_NOT_ELIGIBLE'
    );
  }

  order.status = 'return_requested';
  order.returnReason = params.reason;
  const retEv = makeTimelineEvent('return_requested', 'Return Requested', params.reason);
  order.timeline.push(retEv);
  await order.save();
  await notifyOrderStatusUpdated(
    toNotificationContext(order),
    'Return Request Received',
    params.reason,
    retEv.id
  );
  broadcastRealtimeEvent({ domain: 'orders', action: 'return_requested', scope: 'public', entityId: order._id.toString() });
  return toOrderDto(order);
}

// ---------------- Admin Operations ----------------

export async function listAdminOrders(params: { status?: string; search?: string }) {
  await releaseExpiredReservations();
  const filter: Record<string, unknown> = {};
  if (params.status && params.status !== 'all') {
    filter.status = params.status;
  }
  if (params.search && params.search.trim()) {
    const q = params.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(q, 'i');
    filter.$or = [
      { orderNumber: regex },
      { customerName: regex },
      { customerEmail: regex },
      { customerPhone: regex },
    ];
  }

  const docs = await Order.find(filter).sort({ createdAt: -1 }).limit(200);
  return docs.map(toOrderDto);
}

export async function decideDeliveryApproval(params: {
  orderId: string;
  decision: 'approved' | 'rejected';
  note?: string;
  actor: AuthUser;
}) {
  await releaseExpiredReservations();
  const order = await Order.findById(params.orderId);
  if (!order) {
    throw new NotFoundError('Order not found');
  }

  if (order.status !== 'pending_delivery_approval') {
    throw new BadRequestError(
      'Only orders awaiting delivery approval can be decided here',
      undefined,
      'NOT_PENDING_APPROVAL'
    );
  }

  if (order.deliveryCheck) {
    order.deliveryCheck.approvalStatus = params.decision;
    order.deliveryCheck.approvedBy = new mongoose.Types.ObjectId(params.actor.id);
    order.deliveryCheck.decisionNote = params.note;
    order.deliveryCheck.decidedAt = new Date();
  }

  if (params.decision === 'approved') {
    const nextStatus: OrderStatus =
      order.paymentMethod === 'cod' ? 'placed' : 'pending_payment';
    order.status = nextStatus;
    if (nextStatus === 'pending_payment') {
      order.reservationExpiresAt = new Date(Date.now() + RESERVATION_TTL_MS);
    }
    order.isNewOrder = false;
    order.timeline.push(
      makeTimelineEvent(
        nextStatus,
        'Out-of-Radius Delivery Approved',
        params.note || `Approved by ${params.actor.name}`
      )
    );
  } else {
    order.status = 'delivery_rejected';
    order.isNewOrder = false;
    await releaseOrderStock(
      order._id.toString(),
      'Delivery Rejected',
      params.note || 'Out-of-radius delivery request declined',
      { id: params.actor.id, name: params.actor.name }
    );
    order.timeline.push(
      makeTimelineEvent(
        'delivery_rejected',
        'Out-of-Radius Delivery Declined',
        params.note || 'Delivery outside radius could not be fulfilled; reserved stock released.'
      )
    );
  }

  await order.save();
  await notifyOrderStatusUpdated(
    toNotificationContext(order),
    params.decision === 'approved'
      ? 'Out-of-Radius Delivery Approved'
      : 'Out-of-Radius Delivery Declined',
    params.note,
    `decision-${params.decision}-${Date.now()}`
  );
  broadcastRealtimeEvent({ domain: 'orders', action: 'delivery_decision', scope: 'public', entityId: order._id.toString() });
  if (params.decision === 'rejected') {
    broadcastRealtimeEvent({ domain: 'products', action: 'stock_released', scope: 'public' });
    broadcastRealtimeEvent({ domain: 'inventory', action: 'stock_released', scope: 'admin' });
  }
  return toOrderDto(order);
}

export async function adminUpdateOrderStatus(params: {
  orderId: string;
  status: OrderStatus;
  note?: string;
  cancellationReason?: string;
  actor: AuthUser;
}) {
  await releaseExpiredReservations();
  const order = await Order.findById(params.orderId);
  if (!order) {
    throw new NotFoundError('Order not found');
  }

  if (order.status === 'pending_delivery_approval') {
    throw new BadRequestError(
      'Use Owner/Manager delivery approval action to approve or reject out-of-radius orders',
      undefined,
      'USE_DELIVERY_APPROVAL_ENDPOINT'
    );
  }

  const canRefundCancelledPaidOrder =
    order.status === 'cancelled' &&
    order.paymentStatus === 'paid' &&
    params.status === 'refunded';

  if (
    (order.status === 'cancelled' && !canRefundCancelledPaidOrder) ||
    order.status === 'delivery_rejected'
  ) {
    throw new BadRequestError('Cancelled or rejected orders cannot transition further');
  }

  if (params.status === 'refunded' && !['owner', 'manager'].includes(params.actor.role)) {
    throw new ForbiddenError('Only Showroom Owner or Manager can mark an order refunded');
  }

  const reasonText = (params.cancellationReason || params.note || '').trim();
  if (order.status === params.status && !reasonText) {
    if (order.isNewOrder) {
      order.isNewOrder = false;
      await order.save();
    }
    return toOrderDto(order);
  }

  if (params.status === 'cancelled' && order.paymentStatus === 'paid' && reasonText.length < 3) {
    throw new BadRequestError(
      'Payment is already received for this order. Please enter a cancellation reason (at least 3 characters) to email the customer.',
      undefined,
      'PAID_ORDER_CANCELLATION_REASON_REQUIRED'
    );
  }

  const forbiddenTransitions: Record<string, string[]> = {
    placed: ['pending_payment'],
    processing: ['pending_payment', 'placed'],
    shipped: ['pending_payment', 'placed', 'processing', 'ready_for_pickup'],
    return_requested: ['pending_payment', 'placed', 'processing', 'shipped'],
    returned: ['pending_payment', 'placed', 'processing', 'shipped', 'delivered', 'return_requested'],
    refunded: ['pending_payment', 'placed', 'processing', 'shipped', 'delivered'],
  };
  if (forbiddenTransitions[order.status]?.includes(params.status)) {
    throw new BadRequestError(`Cannot move order backward from "${order.status}" to "${params.status}"`);
  }

  if (
    order.status === 'delivered' &&
    !['delivered', 'return_requested', 'returned', 'refunded'].includes(params.status)
  ) {
    throw new BadRequestError('Delivered orders cannot be moved backward');
  }

  if (
    params.status === 'cancelled' ||
    params.status === 'returned' ||
    params.status === 'refunded'
  ) {
    await releaseOrderStock(
      order._id.toString(),
      params.status === 'cancelled' ? 'Order Cancelled' : 'Returned',
      reasonText || `Admin marked order as ${params.status}`,
      { id: params.actor.id, name: params.actor.name }
    );
  }

  if (params.status === 'refunded') {
    order.paymentStatus = 'refunded';
  } else if (params.status === 'delivered' && order.paymentStatus === 'pending') {
    order.paymentStatus = 'paid';
  }

  if (params.status === 'cancelled') {
    order.cancellationReason =
      reasonText || `Cancelled by showroom (${params.actor.name})`;
  } else if (params.status === 'returned' && reasonText) {
    order.returnReason = reasonText;
  }

  const eventDesc =
    params.status === 'cancelled'
      ? order.paymentStatus === 'paid'
        ? `Cancelled despite completed payment — Reason: ${order.cancellationReason}`
        : `Cancelled — ${order.cancellationReason}`
      : reasonText || `Updated by ${params.actor.name}`;

  const timelineEvent = makeTimelineEvent(
    params.status,
    `Status Updated: ${params.status.replace(/_/g, ' ').toUpperCase()}`,
    eventDesc
  );

  order.status = params.status;
  order.isNewOrder = false;
  order.timeline.push(timelineEvent);
  await order.save();

  await notifyOrderStatusUpdated(
    toNotificationContext(order),
    params.status === 'cancelled' && order.paymentStatus === 'paid'
      ? 'Order Cancelled (Payment Received — Refund & Support Notice)'
      : `Order ${params.status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}`,
    reasonText || undefined,
    timelineEvent.id
  );

  broadcastRealtimeEvent({
    domain: 'orders',
    action: 'status_updated',
    scope: 'public',
    entityId: order._id.toString(),
  });
  broadcastRealtimeEvent({ domain: 'customers', action: 'updated', scope: 'admin' });
  if (
    params.status === 'cancelled' ||
    params.status === 'returned' ||
    params.status === 'refunded'
  ) {
    broadcastRealtimeEvent({ domain: 'products', action: 'stock_released', scope: 'public' });
    broadcastRealtimeEvent({ domain: 'inventory', action: 'stock_released', scope: 'admin' });
  }
  return toOrderDto(order);
}

export async function adminUpdateOrderMeta(params: {
  orderId: string;
  courierName?: string;
  trackingNumber?: string;
  internalNotes?: string;
  markRead?: boolean;
}) {
  const updates: Record<string, unknown> = {};
  if (params.courierName !== undefined) updates.courierName = params.courierName;
  if (params.trackingNumber !== undefined) updates.trackingNumber = params.trackingNumber;
  if (params.internalNotes !== undefined) updates.internalNotes = params.internalNotes;
  if (params.markRead) updates.isNewOrder = false;

  const updated = await Order.findByIdAndUpdate(
    params.orderId,
    { $set: updates },
    { new: true }
  );
  if (!updated) {
    throw new NotFoundError('Order not found');
  }
  const scope =
    params.courierName !== undefined || params.trackingNumber !== undefined
      ? 'public'
      : 'admin';
  broadcastRealtimeEvent({ domain: 'orders', action: 'meta_updated', scope, entityId: updated._id.toString() });
  return toOrderDto(updated);
}
