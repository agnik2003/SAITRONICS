import mongoose from 'mongoose';
import { env } from '../config/env';
import {
  NotificationChannelType,
  NotificationDeliveryStatus,
  NotificationLog,
} from '../models/NotificationLog';
import { maskPhoneNumber } from '../utils/phone';
import {
  emailChannel,
  sendRegistrationWelcomeEmail,
  verifySmtpConnection,
} from './mail.service';
import { isSmsGatewayConfigured, sendSms } from './sms.service';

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
  smsText?: string;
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
    return Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS);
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
 * Active Mobile SMS channel adapter backed by Twilio / authenticated SMS webhook.
 */
class SmsNotificationDispatcher implements NotificationDispatcher {
  public readonly channel = 'sms' as const;

  isConfigured(): boolean {
    return isSmsGatewayConfigured();
  }

  async dispatch(payload: NotificationPayload): Promise<ChannelDispatchResult> {
    if (!payload.recipient.phone || !payload.smsText) {
      return {
        channel: 'sms',
        delivered: false,
        status: 'failed',
        provider: 'none',
        error: 'Missing phone or SMS text',
      };
    }

    const idempotencyKey = payload.idempotencyBase
      ? `${payload.idempotencyBase}:sms`
      : undefined;

    if (!(await claimNotificationLogSlot({ idempotencyKey }))) {
      return {
        channel: 'sms',
        delivered: true,
        status: 'skipped_duplicate',
        provider: 'deduplicated',
      };
    }

    const res = await sendSms({
      to: payload.recipient.phone,
      body: payload.smsText,
      isSensitiveOtp: false,
    });

    await recordNotificationLog({
      eventType: payload.eventType,
      channel: 'sms',
      recipient: maskPhoneNumber(payload.recipient.phone),
      userId: payload.userId,
      orderId: payload.orderId,
      orderNumber: payload.orderNumber,
      idempotencyKey,
      provider: res.provider,
      providerMessageId: res.messageId,
      status: res.status,
      attempts: res.attempts,
      errorMessage: res.error,
    });

    return {
      channel: 'sms',
      delivered: res.delivered,
      status: res.status,
      provider: res.provider,
      messageId: res.messageId,
      error: res.error,
    };
  }
}

/**
 * Extensible multi-channel notification hub (Email + SMS registered cleanly).
 */
class NotificationHub {
  private readonly dispatchers: NotificationDispatcher[] = [
    new EmailNotificationDispatcher(),
    new SmsNotificationDispatcher(),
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
      if (dispatcher.channel === 'sms' && (!payload.recipient.phone || !payload.smsText)) continue;
      if (dispatcher.channel === 'whatsapp' && !payload.recipient.phone) continue;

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
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  status: string;
  paymentMethod: string;
  paymentStatus: string;
  fulfillmentType: 'delivery' | 'pickup';
  shippingAddress?: string;
  subtotal: number;
  discount: number;
  shipping: number;
  grandTotal: number;
  courierName?: string;
  trackingNumber?: string;
  items: Array<{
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
  phone: string;
}): Promise<void> {
  const maskedPhone = maskPhoneNumber(params.phone);
  const res = await sendRegistrationWelcomeEmail({
    to: params.email,
    name: params.name,
    maskedPhone,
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

  const smsText = `Saitronics: Order #${order.orderNumber} placed for ${formatInr(
    order.grandTotal
  )}. Status: ${statusLabel}. Track at ${trackLink}`;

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
    smsText,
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

  const smsText = `Saitronics: Payment of ${formatInr(
    order.grandTotal
  )} confirmed for Order #${order.orderNumber} (Ref ${paymentId}). Your order is now queued for fulfillment.`;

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
    smsText,
    idempotencyBase: order.orderId ? `payment_confirmed:${order.orderId}:${paymentId}` : undefined,
    orderId: order.orderId,
    orderNumber: order.orderNumber,
    userId: order.userId,
    metadata: { orderNumber: order.orderNumber, paymentId },
  });
}

export async function notifyOrderStatusUpdated(
  order: OrderNotificationContext,
  headline: string,
  note?: string
): Promise<ChannelDispatchResult[]> {
  const statusLabel = order.status.replace(/_/g, ' ').toUpperCase();
  const trackingLine = order.trackingNumber
    ? `Tracking: ${order.trackingNumber}${order.courierName ? ` via ${order.courierName}` : ''}`
    : '';

  const text = [
    `Hello ${order.customerName},`,
    '',
    `Update for order #${order.orderNumber}: ${headline}`,
    `Current Status: ${statusLabel}`,
    note ? `Details: ${note}` : '',
    trackingLine,
  ]
    .filter(Boolean)
    .join('\n');

  const html = wrapEmailShell(
    `Order Update #${order.orderNumber}`,
    `
      <p style="font-size: 14px;">Hello <strong>${escapeHtml(order.customerName)}</strong>,</p>
      <p style="font-size: 13px; color: #444444; line-height: 1.5;">
        <strong>${escapeHtml(headline)}</strong> for your order <strong>#${escapeHtml(order.orderNumber)}</strong>.
      </p>
      <div style="background: #F7F7F7; border: 1px solid #E9E9E9; border-radius: 8px; padding: 14px; font-size: 13px;">
        <div>Current Status: <strong style="color: #B5122A;">${escapeHtml(statusLabel)}</strong></div>
        ${note ? `<div style="margin-top: 6px; color: #555555;">${escapeHtml(note)}</div>` : ''}
        ${
          order.trackingNumber
            ? `<div style="margin-top: 8px; font-family: monospace;">Tracking: <strong>${escapeHtml(order.trackingNumber)}</strong>${order.courierName ? ` (${escapeHtml(order.courierName)})` : ''}</div>`
            : ''
        }
      </div>
    `
  );

  const smsText =
    order.status === 'shipped'
      ? `Saitronics: Order #${order.orderNumber} has shipped.${
          order.trackingNumber ? ` Tracking: ${order.trackingNumber}.` : ''
        }`
      : order.status === 'delivered'
      ? `Saitronics: Order #${order.orderNumber} has been delivered. Thank you for shopping with us!`
      : order.status === 'cancelled'
      ? `Saitronics: Order #${order.orderNumber} was cancelled.${
          note ? ` Reason: ${note}` : ''
        }`
      : `Saitronics: Order #${order.orderNumber} status updated to ${statusLabel}.${
          note ? ` ${note}` : ''
        }`;

  return notificationHub.broadcast({
    eventType: 'order_status_updated',
    recipient: {
      name: order.customerName,
      email: order.customerEmail,
      phone: order.customerPhone,
    },
    subject: `Order #${order.orderNumber} Update: ${statusLabel}`,
    text,
    html,
    smsText,
    idempotencyBase: order.orderId
      ? `order_status:${order.orderId}:${order.status}`
      : undefined,
    orderId: order.orderId,
    orderNumber: order.orderNumber,
    userId: order.userId,
    metadata: { orderNumber: order.orderNumber, status: order.status },
  });
}

export async function updateSmsDeliveryWebhookStatus(params: {
  messageSid: string;
  messageStatus: string;
  errorMessage?: string;
}): Promise<boolean> {
  const normalized = params.messageStatus.toLowerCase();
  const status: NotificationDeliveryStatus =
    normalized === 'delivered'
      ? 'delivered'
      : ['failed', 'undelivered', 'canceled'].includes(normalized)
      ? 'failed'
      : 'accepted';

  const updated = await NotificationLog.findOneAndUpdate(
    { providerMessageId: params.messageSid, channel: 'sms' },
    {
      $set: {
        status,
        ...(status === 'delivered' ? { deliveredAt: new Date() } : {}),
        ...(params.errorMessage ? { errorMessage: params.errorMessage } : {}),
      },
    },
    { new: true }
  );

  return Boolean(updated);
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
    sms: {
      configured: isSmsGatewayConfigured(),
      provider: env.SMS_PROVIDER,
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
