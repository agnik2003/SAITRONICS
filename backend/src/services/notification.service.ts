import mongoose from 'mongoose';
import { env } from '../config/env';
import {
  NotificationChannelType,
  NotificationDeliveryStatus,
  NotificationLog,
} from '../models/NotificationLog';
import { Order } from '../models/Order';
import { StoreSettings } from '../models/StoreSettings';
import {
  emailChannel,
  isSmtpConfigured,
  resolveActiveSmtpAuthMode,
  sendRegistrationWelcomeEmail,
  verifySmtpConnection,
} from './mail.service';

export type NotificationEventType =
  | 'registration_welcome'
  | 'order_created'
  | 'payment_confirmed'
  | 'order_status_updated';

export interface NotificationRecipient {
  name: string;
  email: string;
  phone?: string;
}

export interface NotificationPayload {
  eventType: NotificationEventType;
  recipient: NotificationRecipient;
  subject: string;
  text: string;
  html: string;
  idempotencyBase?: string;
  userId?: string;
  orderId?: string;
  orderNumber?: string;
  metadata?: Record<string, string | number | undefined>;
}

export interface ChannelDispatchResult {
  channel: NotificationChannelType;
  delivered: boolean;
  status: NotificationDeliveryStatus | 'skipped_duplicate';
  provider: string;
  messageId?: string;
  error?: string;
}

export interface NotificationDispatcher {
  readonly channel: NotificationChannelType;
  isConfigured(): boolean;
  dispatch(payload: NotificationPayload): Promise<ChannelDispatchResult>;
}

function escapeHtml(value: string | undefined | null): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

async function claimNotificationLogSlot(params: {
  idempotencyKey?: string;
}): Promise<boolean> {
  if (!params.idempotencyKey) return true;
  const exists = await NotificationLog.exists({ idempotencyKey: params.idempotencyKey });
  return !exists;
}

async function recordNotificationLog(params: {
  eventType: string;
  channel: NotificationChannelType;
  recipient: string;
  userId?: string;
  orderId?: string;
  orderNumber?: string;
  idempotencyKey?: string;
  provider: string;
  providerMessageId?: string;
  status: NotificationDeliveryStatus;
  attempts: number;
  errorMessage?: string;
}): Promise<void> {
  try {
    await NotificationLog.create({
      eventType: params.eventType,
      channel: params.channel,
      recipient: params.recipient,
      userId: params.userId ? new mongoose.Types.ObjectId(params.userId) : undefined,
      orderId: params.orderId ? new mongoose.Types.ObjectId(params.orderId) : undefined,
      orderNumber: params.orderNumber,
      idempotencyKey: params.idempotencyKey,
      provider: params.provider,
      providerMessageId: params.providerMessageId,
      status: params.status,
      attempts: params.attempts,
      errorMessage: params.errorMessage,
      deliveredAt: params.status === 'delivered' ? new Date() : undefined,
    });
  } catch (err) {
    // Ignore duplicate idempotency race
    if ((err as { code?: number })?.code !== 11000) {
      console.error('[NOTIFICATION LOG ERROR]', err);
    }
  }
}

/**
 * Active Email channel adapter backed by Nodemailer SMTP.
 */
class EmailNotificationDispatcher implements NotificationDispatcher {
  public readonly channel = 'email' as const;

  isConfigured(): boolean {
    return isSmtpConfigured();
  }

  async dispatch(payload: NotificationPayload): Promise<ChannelDispatchResult> {
    const idempotencyKey = payload.idempotencyBase
      ? `${payload.idempotencyBase}:email`
      : undefined;

    if (!(await claimNotificationLogSlot({ idempotencyKey }))) {
      return {
        channel: 'email',
        delivered: true,
        status: 'skipped_duplicate',
        provider: 'deduplicated',
      };
    }

    const res = await emailChannel.send({
      to: payload.recipient.email,
      subject: payload.subject,
      text: payload.text,
      html: payload.html,
    });

    await recordNotificationLog({
      eventType: payload.eventType,
      channel: 'email',
      recipient: payload.recipient.email,
      userId: payload.userId,
      orderId: payload.orderId,
      orderNumber: payload.orderNumber,
      idempotencyKey,
      provider: res.mode,
      providerMessageId: res.messageId,
      status: res.status,
      attempts: res.attempts,
      errorMessage: res.error,
    });

    return {
      channel: 'email',
      delivered: res.delivered,
      status: res.status,
      provider: res.mode,
      messageId: res.messageId,
      error: res.error,
    };
  }
}

/**
 * Extensible multi-channel notification hub with Email as the active transactional channel.
 */
class NotificationHub {
  private readonly dispatchers: NotificationDispatcher[] = [
    new EmailNotificationDispatcher(),
  ];

  registerChannel(dispatcher: NotificationDispatcher): void {
    const idx = this.dispatchers.findIndex((d) => d.channel === dispatcher.channel);
    if (idx >= 0) {
      this.dispatchers[idx] = dispatcher;
    } else {
      this.dispatchers.push(dispatcher);
    }
  }

  getRegisteredChannels(): NotificationChannelType[] {
    return this.dispatchers.map((d) => d.channel);
  }

  async broadcast(payload: NotificationPayload): Promise<ChannelDispatchResult[]> {
    const results: ChannelDispatchResult[] = [];
    for (const dispatcher of this.dispatchers) {
      if (dispatcher.channel === 'email' && !payload.recipient.email) continue;

      try {
        results.push(await dispatcher.dispatch(payload));
      } catch (err) {
        results.push({
          channel: dispatcher.channel,
          delivered: false,
          status: 'failed',
          provider: dispatcher.isConfigured() ? 'live' : 'unconfigured',
          error: err instanceof Error ? err.message : 'Notification dispatch failed',
        });
      }
    }
    return results;
  }
}

export const notificationHub = new NotificationHub();

export interface OrderNotificationContext {
  orderId?: string;
  userId?: string;
  orderNumber: string;
  createdAt?: Date | string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  status: string;
  paymentMethod: string;
  paymentMethodDetail?: string;
  paymentStatus: string;
  razorpayPaymentId?: string;
  fulfillmentType: 'delivery' | 'pickup';
  shippingAddress?: string;
  city?: string;
  state?: string;
  pincode?: string;
  lat?: number;
  lng?: number;
  subtotal: number;
  taxableAmount?: number;
  gstAmount?: number;
  gstRatePercent?: number;
  gstInclusive?: boolean;
  discount: number;
  couponCode?: string;
  shipping: number;
  grandTotal: number;
  courierName?: string;
  trackingNumber?: string;
  cancellationReason?: string;
  items: Array<{
    productId?: string;
    sku?: string;
    name: string;
    quantity: number;
    selectedColor?: string;
    selectedStorage?: string;
    unitPrice: number;
    lineTotal: number;
  }>;
}

function buildItemsTableHtml(items: OrderNotificationContext['items']): string {
  const rows = items
    .map(
      (item) => `
      <tr>
        <td style="padding: 8px 0; border-bottom: 1px solid #EEEEEE; font-size: 13px; color: #252525;">
          <strong>${escapeHtml(item.name)}</strong>
          ${
            item.selectedStorage || item.selectedColor
              ? `<div style="font-size: 11px; color: #666666;">${escapeHtml(item.selectedStorage || 'Standard')} &bull; ${escapeHtml(item.selectedColor || 'Default')}</div>`
              : ''
          }
        </td>
        <td style="padding: 8px 8px; border-bottom: 1px solid #EEEEEE; font-size: 13px; text-align: center;">${item.quantity}</td>
        <td style="padding: 8px 0; border-bottom: 1px solid #EEEEEE; font-size: 13px; text-align: right; font-weight: bold;">${formatInr(item.lineTotal)}</td>
      </tr>`
    )
    .join('');

  return `
    <table style="width: 100%; border-collapse: collapse; margin: 16px 0;">
      <thead>
        <tr>
          <th style="text-align: left; font-size: 11px; text-transform: uppercase; color: #666666; border-bottom: 2px solid #E9E9E9; padding-bottom: 6px;">Device</th>
          <th style="text-align: center; font-size: 11px; text-transform: uppercase; color: #666666; border-bottom: 2px solid #E9E9E9; padding-bottom: 6px;">Qty</th>
          <th style="text-align: right; font-size: 11px; text-transform: uppercase; color: #666666; border-bottom: 2px solid #E9E9E9; padding-bottom: 6px;">Total</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  `;
}

function wrapEmailShell(title: string, bodyHtml: string): string {
  const baseUrl = env.corsOrigins[0] || 'http://localhost:3000';
  return `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #252525; background: #FFFFFF; border: 1px solid #E9E9E9; border-radius: 10px; overflow: hidden;">
      <div style="background: #B5122A; color: #FFFFFF; padding: 18px 24px;">
        <div style="font-size: 11px; letter-spacing: 2px; text-transform: uppercase; opacity: 0.9;">Saitronics Official Storefront</div>
        <h2 style="margin: 4px 0 0 0; font-size: 20px;">${escapeHtml(title)}</h2>
      </div>
      <div style="padding: 24px;">
        ${bodyHtml}
        <hr style="border: none; border-top: 1px solid #E9E9E9; margin: 24px 0 16px;" />
        <p style="font-size: 11px; color: #666666; margin: 0;">
          Saitronics Retail Showroom &bull; Prices inclusive of applicable GST &bull; Manage orders anytime at <a href="${escapeHtml(baseUrl)}/my-orders" style="color: #B5122A;">My Orders</a>
        </p>
      </div>
    </div>
  `;
}

export async function notifyRegistrationConfirmed(params: {
  userId: string;
  name: string;
  email: string;
}): Promise<void> {
  const res = await sendRegistrationWelcomeEmail({
    to: params.email,
    name: params.name,
  });

  await recordNotificationLog({
    eventType: 'registration_welcome',
    channel: 'email',
    recipient: params.email,
    userId: params.userId,
    idempotencyKey: `registration_welcome:${params.userId}:email`,
    provider: res.mode,
    providerMessageId: res.messageId,
    status: res.status,
    attempts: res.attempts,
    errorMessage: res.error,
  });
}

export async function notifyOrderCreated(
  order: OrderNotificationContext
): Promise<ChannelDispatchResult[]> {
  const statusLabel = order.status.replace(/_/g, ' ').toUpperCase();
  const trackLink = `${env.corsOrigins[0] || 'http://localhost:3000'}/my-orders`;
  const itemsText = order.items
    .map((it) => `- ${it.name} x${it.quantity}: ${formatInr(it.lineTotal)}`)
    .join('\n');

  const text = [
    `Hello ${order.customerName},`,
    '',
    `Thank you for your order #${order.orderNumber} with Saitronics.`,
    `Current Status: ${statusLabel} (${order.paymentMethod.toUpperCase()})`,
    '',
    'Items:',
    itemsText,
    '',
    `Grand Total: ${formatInr(order.grandTotal)}`,
    `Track your order: ${trackLink}`,
  ].join('\n');

  const html = wrapEmailShell(
    `Order Received #${order.orderNumber}`,
    `
      <p style="font-size: 14px;">Hello <strong>${escapeHtml(order.customerName)}</strong>,</p>
      <p style="font-size: 13px; color: #444444; line-height: 1.5;">
        We have recorded your order <strong>#${escapeHtml(order.orderNumber)}</strong>.
        Status: <strong style="color: #B5122A;">${escapeHtml(statusLabel)}</strong> &bull;
        Payment: <strong>${escapeHtml(order.paymentMethod.toUpperCase())} (${escapeHtml(order.paymentStatus.toUpperCase())})</strong>
      </p>
      ${buildItemsTableHtml(order.items)}
      <div style="background: #F7F7F7; border: 1px solid #E9E9E9; border-radius: 8px; padding: 14px; font-size: 13px;">
        <div style="display: flex; justify-content: space-between; margin-bottom: 4px;"><span>Subtotal:</span><strong>${formatInr(order.subtotal)}</strong></div>
        ${order.discount > 0 ? `<div style="display: flex; justify-content: space-between; margin-bottom: 4px; color: #198754;"><span>Discount:</span><strong>-${formatInr(order.discount)}</strong></div>` : ''}
        <div style="display: flex; justify-content: space-between; margin-bottom: 4px;"><span>Delivery:</span><strong>${order.shipping === 0 ? 'FREE' : formatInr(order.shipping)}</strong></div>
        <div style="display: flex; justify-content: space-between; border-top: 1px solid #E9E9E9; padding-top: 8px; margin-top: 8px; font-size: 15px;"><span>Grand Total:</span><strong style="color: #B5122A;">${formatInr(order.grandTotal)}</strong></div>
      </div>
      <p style="font-size: 12px; color: #666666; margin-top: 16px;">
        ${order.fulfillmentType === 'pickup' ? 'Showroom Pickup' : 'Delivery Address'}: ${escapeHtml(order.shippingAddress)}
      </p>
    `
  );

  return notificationHub.broadcast({
    eventType: 'order_created',
    recipient: {
      name: order.customerName,
      email: order.customerEmail,
      phone: order.customerPhone,
    },
    subject: `Saitronics Order Confirmation #${order.orderNumber}`,
    text,
    html,
    idempotencyBase: order.orderId ? `order_created:${order.orderId}` : undefined,
    orderId: order.orderId,
    orderNumber: order.orderNumber,
    userId: order.userId,
    metadata: { orderNumber: order.orderNumber, status: order.status },
  });
}

export async function notifyPaymentConfirmed(
  order: OrderNotificationContext,
  paymentId: string
): Promise<ChannelDispatchResult[]> {
  const text = [
    `Hello ${order.customerName},`,
    '',
    `Payment of ${formatInr(order.grandTotal)} for order #${order.orderNumber} was verified (Ref: ${paymentId}).`,
    `Your order is now CONFIRMED and queued for fulfillment.`,
  ].join('\n');

  const html = wrapEmailShell(
    `Payment Confirmed #${order.orderNumber}`,
    `
      <p style="font-size: 14px;">Hello <strong>${escapeHtml(order.customerName)}</strong>,</p>
      <p style="font-size: 13px; color: #444444; line-height: 1.5;">
        We received your online payment of <strong style="color: #198754;">${formatInr(order.grandTotal)}</strong>
        for order <strong>#${escapeHtml(order.orderNumber)}</strong>.
      </p>
      <div style="background: #E8F5EC; border: 1px solid #198754; border-radius: 8px; padding: 12px 14px; font-size: 12px; color: #155724;">
        Payment Reference: <strong>${escapeHtml(paymentId)}</strong> &bull; Order Status: <strong>PLACED</strong>
      </div>
      ${buildItemsTableHtml(order.items)}
    `
  );

  return notificationHub.broadcast({
    eventType: 'payment_confirmed',
    recipient: {
      name: order.customerName,
      email: order.customerEmail,
      phone: order.customerPhone,
    },
    subject: `Payment Confirmed for Order #${order.orderNumber}`,
    text,
    html,
    idempotencyBase: order.orderId ? `payment_confirmed:${order.orderId}:${paymentId}` : undefined,
    orderId: order.orderId,
    orderNumber: order.orderNumber,
    userId: order.userId,
    metadata: { orderNumber: order.orderNumber, paymentId },
  });
}

async function resolveSupportContact(): Promise<{
  storeName: string;
  phone: string;
  address: string;
}> {
  try {
    const settings = await StoreSettings.findOne({ singletonKey: 'default' })
      .select('storeName phone address city')
      .lean();
    if (settings) {
      return {
        storeName: settings.storeName || 'Saitronics Retail Showroom',
        phone: (settings.phone || '09831250575').trim(),
        address: [settings.address, settings.city].filter(Boolean).join(', '),
      };
    }
  } catch {
    // Fallback to showroom defaults
  }
  return {
    storeName: 'Saitronics Retail Showroom',
    phone: '09831250575',
    address: '58/3, New GT Road, Uttarpara',
  };
}

export async function notifyOrderStatusUpdated(
  order: OrderNotificationContext,
  headline: string,
  note?: string,
  eventKey?: string
): Promise<ChannelDispatchResult[]> {
  const statusLabel = order.status.replace(/_/g, ' ').toUpperCase();
  const support = await resolveSupportContact();
  const baseUrl = (env.corsOrigins[0] || 'http://localhost:3000').replace(/\/+$/, '');
  const trackLink = `${baseUrl}/my-orders`;
  const isPaidCancellation =
    order.status === 'cancelled' && order.paymentStatus === 'paid';
  const effectiveReason = (
    order.cancellationReason ||
    note ||
    ''
  ).trim();
  const trackingLine = order.trackingNumber
    ? `Tracking: ${order.trackingNumber}${order.courierName ? ` via ${order.courierName}` : ''}`
    : '';

  const text = [
    `Hello ${order.customerName},`,
    '',
    `Update for order #${order.orderNumber}: ${headline}`,
    `Current Status: ${statusLabel}`,
    isPaidCancellation
      ? `Payment Status: PAID (${formatInr(order.grandTotal)})${order.razorpayPaymentId ? ` • Ref: ${order.razorpayPaymentId}` : ''}`
      : '',
    isPaidCancellation
      ? `Reason for Cancellation: ${effectiveReason || 'Cancelled by showroom staff'}`
      : note
      ? `Details: ${note}`
      : '',
    isPaidCancellation
      ? `Your payment was received before cancellation. Please call our Showroom Helpline directly on ${support.phone} for immediate refund assistance or any questions.`
      : `Need help? Call Showroom Support: ${support.phone}`,
    trackingLine,
    `Track your order: ${trackLink}`,
  ]
    .filter(Boolean)
    .join('\n');

  const paidCancelBannerHtml = isPaidCancellation
    ? `
      <div style="margin-top: 14px; background: #FFF1F2; border: 1px solid #B5122A; border-radius: 8px; padding: 14px; font-size: 13px; color: #252525;">
        <div style="font-weight: bold; color: #B5122A; margin-bottom: 6px;">
          Payment Received (${formatInr(order.grandTotal)}) — Order Cancelled
        </div>
        ${
          order.razorpayPaymentId
            ? `<div style="font-size: 12px; color: #555555; margin-bottom: 6px;">Payment Reference: <strong style="font-family: monospace;">${escapeHtml(order.razorpayPaymentId)}</strong></div>`
            : ''
        }
        <div style="font-size: 13px; margin-bottom: 8px;">
          <strong>Cancellation Reason:</strong> ${escapeHtml(effectiveReason || 'Cancelled by showroom')}
        </div>
        <div style="font-size: 12px; color: #444444; line-height: 1.5;">
          Your payment was completed prior to cancellation. If your refund has not appeared yet or if you would like an immediate update, please call our showroom helpline directly.
        </div>
      </div>
    `
    : '';

  const supportCallBoxHtml = `
    <div style="margin-top: 14px; background: #FAFAFA; border: 1px solid #E9E9E9; border-radius: 8px; padding: 12px 14px; font-size: 13px;">
      <strong>Need help or refund support?</strong><br/>
      Call ${escapeHtml(support.storeName)}: <a href="tel:${escapeHtml(support.phone)}" style="color: #B5122A; font-weight: bold; text-decoration: none;">${escapeHtml(support.phone)}</a>
      <span style="margin-left: 12px;">&bull;</span>
      <a href="${escapeHtml(trackLink)}" style="color: #B5122A; font-weight: bold; margin-left: 8px;">View Order Tracker &rarr;</a>
    </div>
  `;

  const html = wrapEmailShell(
    isPaidCancellation
      ? `Order Cancelled (Paid) #${order.orderNumber}`
      : `Order Update #${order.orderNumber}`,
    `
      <p style="font-size: 14px;">Hello <strong>${escapeHtml(order.customerName)}</strong>,</p>
      <p style="font-size: 13px; color: #444444; line-height: 1.5;">
        <strong>${escapeHtml(headline)}</strong> for your order <strong>#${escapeHtml(order.orderNumber)}</strong>.
      </p>
      <div style="background: #F7F7F7; border: 1px solid #E9E9E9; border-radius: 8px; padding: 14px; font-size: 13px;">
        <div>Current Status: <strong style="color: #B5122A;">${escapeHtml(statusLabel)}</strong></div>
        ${!isPaidCancellation && note ? `<div style="margin-top: 6px; color: #555555;">${escapeHtml(note)}</div>` : ''}
        ${
          order.trackingNumber
            ? `<div style="margin-top: 8px; font-family: monospace;">Tracking: <strong>${escapeHtml(order.trackingNumber)}</strong>${order.courierName ? ` (${escapeHtml(order.courierName)})` : ''}</div>`
            : ''
        }
      </div>
      ${paidCancelBannerHtml}
      ${supportCallBoxHtml}
    `
  );

  const uniqueEventToken = eventKey || String(Date.now());
  return notificationHub.broadcast({
    eventType: 'order_status_updated',
    recipient: {
      name: order.customerName,
      email: order.customerEmail,
      phone: order.customerPhone,
    },
    subject: isPaidCancellation
      ? `Order #${order.orderNumber} Cancelled (Payment Received) — Support: ${support.phone}`
      : `Order #${order.orderNumber} Update: ${statusLabel}`,
    text,
    html,
    idempotencyBase: order.orderId
      ? `order_status:${order.orderId}:${order.status}:${uniqueEventToken}`
      : undefined,
    orderId: order.orderId,
    orderNumber: order.orderNumber,
    userId: order.userId,
    metadata: { orderNumber: order.orderNumber, status: order.status },
  });
}

export function resolveAdminOrderRecipients(): string[] {
  const fromEnv = (env.ADMIN_ORDER_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));

  if (fromEnv.length > 0) {
    return Array.from(new Set(fromEnv));
  }

  const fallback = (env.SUPER_ADMIN_EMAIL || '').trim().toLowerCase();
  if (fallback && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fallback)) {
    return [fallback];
  }

  return [];
}

export function buildGoogleMapsUrl(order: {
  lat?: number;
  lng?: number;
  shippingAddress?: string;
  city?: string;
  state?: string;
  pincode?: string;
}): string | null {
  if (
    typeof order.lat === 'number' &&
    typeof order.lng === 'number' &&
    Number.isFinite(order.lat) &&
    Number.isFinite(order.lng)
  ) {
    return `https://www.google.com/maps?q=${encodeURIComponent(`${order.lat},${order.lng}`)}`;
  }

  const addressParts = [
    order.shippingAddress,
    order.city,
    order.state,
    order.pincode,
  ]
    .map((p) => (p || '').trim())
    .filter(Boolean);

  if (addressParts.length === 0) return null;
  const fullAddress = Array.from(new Set(addressParts)).join(', ');
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(fullAddress)}`;
}

function formatPaymentCategoryForEmail(paymentMethod: string): string {
  const m = (paymentMethod || '').toLowerCase();
  if (m === 'online') return 'Online (Razorpay)';
  if (m === 'cod') return 'Cash on Delivery (COD)';
  if (m === 'pay_at_store') return 'Pay at Store';
  return m.replace(/_/g, ' ').toUpperCase();
}

function formatIstDateTime(input?: Date | string): string {
  const dt = input ? new Date(input) : new Date();
  if (Number.isNaN(dt.getTime())) return 'N/A';
  return dt.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'medium',
  });
}

export function buildAdminOrderEmailContent(order: OrderNotificationContext): {
  subject: string;
  text: string;
  html: string;
  mapsUrl: string | null;
  adminOrderUrl: string;
} {
  const baseUrl = (env.corsOrigins[0] || 'http://localhost:3000').replace(/\/+$/, '');
  const adminOrderUrl = order.orderId
    ? `${baseUrl}/admin?tab=orders&orderId=${encodeURIComponent(order.orderId)}`
    : `${baseUrl}/admin?tab=orders`;
  const mapsUrl = buildGoogleMapsUrl(order);
  const createdIst = formatIstDateTime(order.createdAt);
  const paymentCategory = formatPaymentCategoryForEmail(order.paymentMethod);
  const paymentDetail = order.paymentMethodDetail
    ? order.paymentMethodDetail.toUpperCase()
    : undefined;
  const fulfillmentLabel =
    order.fulfillmentType === 'pickup' ? 'Store Pickup' : 'Home Delivery';
  const fullAddressLine = [
    order.shippingAddress,
    order.city,
    order.state,
    order.pincode,
  ]
    .map((v) => (v || '').trim())
    .filter(Boolean)
    .join(', ');

  const subject = `New Confirmed Order - #${order.orderNumber}`;

  const itemLinesText = order.items
    .map(
      (it) =>
        `- ${it.name}${it.sku ? ` [SKU: ${it.sku}]` : it.productId ? ` [ID: ${it.productId}]` : ''} | Qty: ${it.quantity} | Unit: ${formatInr(it.unitPrice)} | Total: ${formatInr(it.lineTotal)}`
    )
    .join('\n');

  const text = [
    `NEW CONFIRMED ORDER - #${order.orderNumber}`,
    '',
    'A. Order Information',
    `Order Number: #${order.orderNumber}`,
    `Internal Order ID: ${order.orderId || 'N/A'}`,
    `Date & Time (Asia/Kolkata): ${createdIst}`,
    `Order Status: ${order.status.replace(/_/g, ' ').toUpperCase()}`,
    `Payment Status: ${order.paymentStatus.toUpperCase()}`,
    `Payment Category: ${paymentCategory}`,
    paymentDetail ? `Razorpay Payment Method: ${paymentDetail}` : '',
    order.razorpayPaymentId ? `Razorpay Payment ID: ${order.razorpayPaymentId}` : '',
    '',
    'B. Customer Information',
    `Name: ${order.customerName}`,
    `Email: ${order.customerEmail}`,
    `Phone: ${order.customerPhone || 'Not provided'}`,
    '',
    'C. Products',
    itemLinesText,
    '',
    'D. Financial Summary (INR)',
    `Subtotal: ${formatInr(order.subtotal)}`,
    order.discount > 0
      ? `Discount${order.couponCode ? ` (${order.couponCode})` : ''}: -${formatInr(order.discount)}`
      : '',
    typeof order.gstAmount === 'number' && order.gstAmount > 0
      ? `GST (${order.gstRatePercent ?? 0}%${order.gstInclusive ? ' incl.' : ''}): ${formatInr(order.gstAmount)}`
      : '',
    `Delivery Charges: ${order.shipping === 0 ? 'FREE' : formatInr(order.shipping)}`,
    `Grand Total: ${formatInr(order.grandTotal)} INR`,
    '',
    'E. Fulfillment Information',
    `Type: ${fulfillmentLabel}`,
    `Address: ${fullAddressLine || 'N/A'}`,
    mapsUrl ? `Google Maps: ${mapsUrl}` : '',
    '',
    `View Order in Admin Panel: ${adminOrderUrl}`,
  ]
    .filter((line) => line !== undefined)
    .join('\n');

  const itemRowsHtml = order.items
    .map(
      (it) => `
      <tr>
        <td style="padding: 8px; border-bottom: 1px solid #EEEEEE; font-size: 13px; color: #252525;">
          <strong>${escapeHtml(it.name)}</strong>
          ${it.sku || it.productId ? `<div style="font-size: 11px; color: #666666;">${it.sku ? `SKU: ${escapeHtml(it.sku)}` : `ID: ${escapeHtml(it.productId)}`}</div>` : ''}
          ${it.selectedStorage || it.selectedColor ? `<div style="font-size: 11px; color: #666666;">${escapeHtml(it.selectedStorage || '')}${it.selectedStorage && it.selectedColor ? ' &bull; ' : ''}${escapeHtml(it.selectedColor || '')}</div>` : ''}
        </td>
        <td style="padding: 8px; border-bottom: 1px solid #EEEEEE; font-size: 13px; text-align: center;">${it.quantity}</td>
        <td style="padding: 8px; border-bottom: 1px solid #EEEEEE; font-size: 13px; text-align: right;">${formatInr(it.unitPrice)}</td>
        <td style="padding: 8px; border-bottom: 1px solid #EEEEEE; font-size: 13px; text-align: right; font-weight: bold;">${formatInr(it.lineTotal)}</td>
      </tr>`
    )
    .join('');

  const html = wrapEmailShell(
    `New Confirmed Order #${order.orderNumber}`,
    `
      <div style="background: #FFF1F2; border: 1px solid #B5122A; border-radius: 8px; padding: 12px 14px; margin-bottom: 16px; font-size: 13px;">
        <strong>Order #${escapeHtml(order.orderNumber)}</strong> has been confirmed and is ready for fulfillment.
        <div style="font-size: 11px; color: #666666; margin-top: 4px;">Placed: ${escapeHtml(createdIst)} (Asia/Kolkata)</div>
      </div>

      <h3 style="font-size: 13px; text-transform: uppercase; color: #B5122A; margin: 16px 0 6px;">Order &amp; Payment</h3>
      <table style="width: 100%; border-collapse: collapse; font-size: 12px; background: #F9F9F9; border: 1px solid #E9E9E9; border-radius: 6px;">
        <tr><td style="padding: 6px 10px; color: #666666;">Internal Order ID</td><td style="padding: 6px 10px; font-family: monospace;">${escapeHtml(order.orderId || 'N/A')}</td></tr>
        <tr><td style="padding: 6px 10px; color: #666666;">Order Status</td><td style="padding: 6px 10px; font-weight: bold;">${escapeHtml(order.status.replace(/_/g, ' ').toUpperCase())}</td></tr>
        <tr><td style="padding: 6px 10px; color: #666666;">Payment Status</td><td style="padding: 6px 10px; font-weight: bold;">${escapeHtml(order.paymentStatus.toUpperCase())}</td></tr>
        <tr><td style="padding: 6px 10px; color: #666666;">Payment Category</td><td style="padding: 6px 10px;">${escapeHtml(paymentCategory)}</td></tr>
        ${paymentDetail ? `<tr><td style="padding: 6px 10px; color: #666666;">Actual Method</td><td style="padding: 6px 10px; font-weight: bold;">${escapeHtml(paymentDetail)}</td></tr>` : ''}
        ${order.razorpayPaymentId ? `<tr><td style="padding: 6px 10px; color: #666666;">Razorpay Payment ID</td><td style="padding: 6px 10px; font-family: monospace;">${escapeHtml(order.razorpayPaymentId)}</td></tr>` : ''}
      </table>

      <h3 style="font-size: 13px; text-transform: uppercase; color: #B5122A; margin: 16px 0 6px;">Customer</h3>
      <div style="font-size: 13px; line-height: 1.5; background: #F9F9F9; border: 1px solid #E9E9E9; border-radius: 6px; padding: 10px 12px;">
        <div><strong>${escapeHtml(order.customerName)}</strong></div>
        <div>Email: ${escapeHtml(order.customerEmail)}</div>
        <div>Phone: ${escapeHtml(order.customerPhone || 'Not provided')}</div>
      </div>

      <h3 style="font-size: 13px; text-transform: uppercase; color: #B5122A; margin: 16px 0 6px;">Products</h3>
      <table style="width: 100%; border-collapse: collapse; margin-bottom: 12px;">
        <thead>
          <tr>
            <th style="text-align: left; font-size: 11px; text-transform: uppercase; color: #666666; border-bottom: 2px solid #E9E9E9; padding: 6px 8px;">Product</th>
            <th style="text-align: center; font-size: 11px; text-transform: uppercase; color: #666666; border-bottom: 2px solid #E9E9E9; padding: 6px 8px;">Qty</th>
            <th style="text-align: right; font-size: 11px; text-transform: uppercase; color: #666666; border-bottom: 2px solid #E9E9E9; padding: 6px 8px;">Unit</th>
            <th style="text-align: right; font-size: 11px; text-transform: uppercase; color: #666666; border-bottom: 2px solid #E9E9E9; padding: 6px 8px;">Total</th>
          </tr>
        </thead>
        <tbody>${itemRowsHtml}</tbody>
      </table>

      <div style="background: #F7F7F7; border: 1px solid #E9E9E9; border-radius: 8px; padding: 12px 14px; font-size: 13px;">
        <div style="display: flex; justify-content: space-between; margin-bottom: 4px;"><span>Subtotal:</span><strong>${formatInr(order.subtotal)}</strong></div>
        ${order.discount > 0 ? `<div style="display: flex; justify-content: space-between; margin-bottom: 4px; color: #198754;"><span>Discount${order.couponCode ? ` (${escapeHtml(order.couponCode)})` : ''}:</span><strong>-${formatInr(order.discount)}</strong></div>` : ''}
        ${typeof order.gstAmount === 'number' && order.gstAmount > 0 ? `<div style="display: flex; justify-content: space-between; margin-bottom: 4px;"><span>GST (${order.gstRatePercent ?? 0}%${order.gstInclusive ? ' incl.' : ''}):</span><strong>${formatInr(order.gstAmount)}</strong></div>` : ''}
        <div style="display: flex; justify-content: space-between; margin-bottom: 4px;"><span>Delivery Charges:</span><strong>${order.shipping === 0 ? 'FREE' : formatInr(order.shipping)}</strong></div>
        <div style="display: flex; justify-content: space-between; border-top: 1px solid #E9E9E9; padding-top: 8px; margin-top: 8px; font-size: 15px;"><span>Grand Total (INR):</span><strong style="color: #B5122A;">${formatInr(order.grandTotal)}</strong></div>
      </div>

      <h3 style="font-size: 13px; text-transform: uppercase; color: #B5122A; margin: 16px 0 6px;">Fulfillment: ${escapeHtml(fulfillmentLabel)}</h3>
      <div style="font-size: 13px; line-height: 1.5; background: #F9F9F9; border: 1px solid #E9E9E9; border-radius: 6px; padding: 10px 12px;">
        <div><strong>Recipient:</strong> ${escapeHtml(order.customerName)} (${escapeHtml(order.customerPhone || 'Not provided')})</div>
        <div><strong>Address:</strong> ${escapeHtml(fullAddressLine || 'N/A')}</div>
        ${mapsUrl ? `<div style="margin-top: 8px;"><a href="${escapeHtml(mapsUrl)}" style="color: #B5122A; font-weight: bold;">Open Location in Google Maps &rarr;</a></div>` : ''}
      </div>

      <div style="text-align: center; margin-top: 20px;">
        <a href="${escapeHtml(adminOrderUrl)}" style="display: inline-block; background: #B5122A; color: #FFFFFF; text-decoration: none; font-weight: bold; font-size: 13px; padding: 12px 22px; border-radius: 6px;">
          View Order in Admin Panel
        </a>
      </div>
    `
  );

  return { subject, text, html, mapsUrl, adminOrderUrl };
}

async function deliverAdminNotificationRow(
  logId: string,
  order: OrderNotificationContext
): Promise<boolean> {
  const claimed = await NotificationLog.findOneAndUpdate(
    {
      _id: logId,
      status: { $in: ['pending', 'failed'] },
    },
    {
      $set: { status: 'processing' },
      $inc: { attempts: 1 },
    },
    { new: true }
  );

  if (!claimed) {
    return false;
  }

  const content = buildAdminOrderEmailContent(order);
  try {
    const res = await emailChannel.send({
      to: claimed.recipient,
      subject: content.subject,
      text: content.text,
      html: content.html,
    });

    if (res.delivered) {
      await NotificationLog.updateOne(
        { _id: claimed._id },
        {
          $set: {
            status: 'sent',
            provider: res.mode,
            providerMessageId: res.messageId,
            errorMessage: undefined,
            nextRetryAt: undefined,
            deliveredAt: new Date(),
          },
        }
      );
      return true;
    }

    const backoffMs = 60 * 1000 * Math.pow(2, Math.max(0, claimed.attempts - 1));
    await NotificationLog.updateOne(
      { _id: claimed._id },
      {
        $set: {
          status: 'failed',
          provider: res.mode,
          errorMessage: res.error || 'SMTP delivery failed',
          nextRetryAt:
            claimed.attempts < (claimed.maxAttempts ?? 3)
              ? new Date(Date.now() + backoffMs)
              : undefined,
        },
      }
    );
    return false;
  } catch (err) {
    const backoffMs = 60 * 1000 * Math.pow(2, Math.max(0, claimed.attempts - 1));
    await NotificationLog.updateOne(
      { _id: claimed._id },
      {
        $set: {
          status: 'failed',
          errorMessage: err instanceof Error ? err.message : 'Unexpected SMTP error',
          nextRetryAt:
            claimed.attempts < (claimed.maxAttempts ?? 3)
              ? new Date(Date.now() + backoffMs)
              : undefined,
        },
      }
    );
    return false;
  }
}

/**
 * Schedules and dispatches an admin alert email for every confirmed order exactly once per recipient.
 * Never throws or rolls back the order if SMTP fails.
 */
export async function notifyAdminOrderConfirmed(
  order: OrderNotificationContext
): Promise<{ scheduled: number; sent: number; skipped: boolean }> {
  const recipients = resolveAdminOrderRecipients();
  if (recipients.length === 0) {
    console.warn(
      `[ADMIN ORDER EMAIL] Neither ADMIN_ORDER_EMAILS nor SUPER_ADMIN_EMAIL is configured (order #${order.orderNumber})`
    );
    return { scheduled: 0, sent: 0, skipped: true };
  }

  let scheduled = 0;
  let sent = 0;

  for (const recipient of recipients) {
    const idempotencyKey = order.orderId
      ? `admin_order_confirmed:${order.orderId}:${recipient}`
      : `admin_order_confirmed:${order.orderNumber}:${recipient}`;

    let logDoc;
    try {
      logDoc = await NotificationLog.create({
        eventType: 'admin_order_confirmed',
        channel: 'email',
        recipient,
        orderId: order.orderId ? new mongoose.Types.ObjectId(order.orderId) : undefined,
        orderNumber: order.orderNumber,
        idempotencyKey,
        provider: isSmtpConfigured() ? 'live' : 'unconfigured',
        status: 'pending',
        attempts: 0,
        maxAttempts: 3,
      });
      scheduled += 1;
    } catch (err) {
      if ((err as { code?: number })?.code === 11000) {
        continue;
      }
      console.error('[ADMIN ORDER EMAIL SCHEDULE ERROR]', err);
      continue;
    }

    const ok = await deliverAdminNotificationRow(logDoc._id.toString(), order);
    if (ok) sent += 1;
  }

  return { scheduled, sent, skipped: false };
}

/**
 * Retries due pending/failed admin order confirmation emails safely from persistent NotificationLog rows.
 */
export async function processPendingAdminOrderNotifications(now = new Date()): Promise<number> {
  const due = await NotificationLog.find({
    eventType: 'admin_order_confirmed',
    $or: [
      { status: 'pending' },
      {
        status: 'failed',
        nextRetryAt: { $lte: now },
        $expr: { $lt: ['$attempts', { $ifNull: ['$maxAttempts', 3] }] },
      },
    ],
  })
    .limit(20)
    .exec();

  let sentCount = 0;
  for (const log of due) {
    if (!log.orderId) continue;
    const ord = await Order.findById(log.orderId);
    if (!ord) continue;

    const ctx: OrderNotificationContext = {
      orderId: ord._id.toString(),
      userId: ord.userId ? ord.userId.toString() : undefined,
      orderNumber: ord.orderNumber,
      createdAt: ord.createdAt,
      customerName: ord.customerName,
      customerEmail: ord.customerEmail,
      customerPhone: ord.customerPhone,
      status: ord.status,
      paymentMethod: ord.paymentMethod,
      paymentMethodDetail: ord.paymentMethodDetail,
      paymentStatus: ord.paymentStatus,
      razorpayPaymentId: ord.razorpayPaymentId,
      fulfillmentType: ord.fulfillmentType,
      shippingAddress: ord.shippingAddress,
      city: ord.city,
      state: ord.state,
      pincode: ord.pincode,
      lat: ord.deliveryCheck?.lat,
      lng: ord.deliveryCheck?.lng,
      subtotal: ord.subtotal,
      taxableAmount: ord.taxableAmount,
      gstAmount: ord.gstAmount,
      gstRatePercent: ord.gstRatePercent,
      gstInclusive: ord.gstInclusive,
      discount: ord.discount,
      couponCode: ord.couponCode,
      shipping: ord.shipping,
      grandTotal: ord.grandTotal,
      items: (ord.items || []).map((it) => ({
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

    const ok = await deliverAdminNotificationRow(log._id.toString(), ctx);
    if (ok) sentCount += 1;
  }

  return sentCount;
}

export async function sendAdminTestOrderEmail(): Promise<{
  recipients: string[];
  results: Array<{ recipient: string; delivered: boolean; status: string; error?: string }>;
}> {
  const recipients = resolveAdminOrderRecipients();
  if (recipients.length === 0) {
    return { recipients: [], results: [] };
  }

  const results: Array<{ recipient: string; delivered: boolean; status: string; error?: string }> = [];
  const timestampIst = formatIstDateTime(new Date());

  for (const recipient of recipients) {
    const res = await emailChannel.send({
      to: recipient,
      subject: '[TEST] Saitronics Admin Order Notification Check',
      text: `This is a test admin order alert email from Saitronics sent at ${timestampIst} (Asia/Kolkata).`,
      html: wrapEmailShell(
        'Test Admin Order Alert',
        `<p style="font-size: 14px;">This is a <strong>test email</strong> confirming that your Saitronics Titan SMTP admin order notification delivery is configured.</p>
         <p style="font-size: 12px; color: #666666;">Sent at: ${escapeHtml(timestampIst)} (Asia/Kolkata)</p>`
      ),
    });

    await recordNotificationLog({
      eventType: 'admin_test_email',
      channel: 'email',
      recipient,
      provider: res.mode,
      providerMessageId: res.messageId,
      status: res.delivered ? 'sent' : 'failed',
      attempts: res.attempts,
      errorMessage: res.error,
    });

    results.push({
      recipient,
      delivered: res.delivered,
      status: res.delivered ? 'sent' : 'failed',
      error: res.delivered ? undefined : res.error || 'Delivery failed',
    });
  }

  return { recipients, results };
}

export async function getNotificationsHealthAndLogs() {
  const [smtp, recentLogs] = await Promise.all([
    verifySmtpConnection(),
    NotificationLog.find()
      .sort({ createdAt: -1 })
      .limit(50)
      .select('eventType channel recipient orderNumber provider providerMessageId status attempts errorMessage deliveredAt createdAt'),
  ]);

  return {
    smtp,
    email: {
      configured: isSmtpConfigured(),
      authMode: resolveActiveSmtpAuthMode(),
      from: env.SMTP_FROM,
      registeredChannels: notificationHub.getRegisteredChannels(),
    },
    logs: recentLogs.map((l) => ({
      id: l._id.toString(),
      eventType: l.eventType,
      channel: l.channel,
      recipient: l.recipient,
      orderNumber: l.orderNumber,
      provider: l.provider,
      providerMessageId: l.providerMessageId,
      status: l.status,
      attempts: l.attempts,
      errorMessage: l.errorMessage,
      deliveredAt: l.deliveredAt?.toISOString(),
      createdAt: l.createdAt.toISOString(),
    })),
  };
}
