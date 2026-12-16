import { env } from '../config/env';
import { emailChannel, NotificationChannel } from './mail.service';

export type NotificationEventType =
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
  metadata?: Record<string, string | number | undefined>;
}

export interface ChannelDispatchResult {
  channel: NotificationChannel['channelName'];
  delivered: boolean;
  mode: string;
  error?: string;
}

export interface NotificationDispatcher {
  readonly channel: NotificationChannel['channelName'];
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

/**
 * Active Email channel adapter backed by SMTP (or `[TEST MAILER]` outbox when SMTP is unconfigured).
 */
class EmailNotificationDispatcher implements NotificationDispatcher {
  public readonly channel = 'email' as const;

  isConfigured(): boolean {
    return env.integrations.smtpConfigured;
  }

  async dispatch(payload: NotificationPayload): Promise<ChannelDispatchResult> {
    const result = await emailChannel.send({
      to: payload.recipient.email,
      subject: payload.subject,
      text: payload.text,
      html: payload.html,
    });
    return {
      channel: 'email',
      delivered: result.delivered,
      mode: result.mode,
    };
  }
}

/**
 * Extensible registry so SMS or WhatsApp providers can be registered later
 * without touching order or payment business logic.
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

  getRegisteredChannels(): NotificationChannel['channelName'][] {
    return this.dispatchers.map((d) => d.channel);
  }

  async broadcast(payload: NotificationPayload): Promise<ChannelDispatchResult[]> {
    const results: ChannelDispatchResult[] = [];
    for (const dispatcher of this.dispatchers) {
      if (dispatcher.channel === 'email' && !payload.recipient.email) continue;
      if (
        (dispatcher.channel === 'sms' || dispatcher.channel === 'whatsapp') &&
        !payload.recipient.phone
      ) {
        continue;
      }

      try {
        results.push(await dispatcher.dispatch(payload));
      } catch (err) {
        results.push({
          channel: dispatcher.channel,
          delivered: false,
          mode: dispatcher.isConfigured() ? 'live' : 'test-mock',
          error: err instanceof Error ? err.message : 'Notification dispatch failed',
        });
      }
    }
    return results;
  }
}

export const notificationHub = new NotificationHub();

export interface OrderNotificationContext {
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
          Saitronics Retail Showroom &bull; Prices inclusive of applicable GST &bull; Manage orders anytime at <a href="${escapeHtml(env.CORS_ORIGIN)}/my-orders" style="color: #B5122A;">My Orders</a>
        </p>
      </div>
    </div>
  `;
}

export async function notifyOrderCreated(
  order: OrderNotificationContext
): Promise<ChannelDispatchResult[]> {
  const statusLabel = order.status.replace(/_/g, ' ').toUpperCase();
  const trackLink = `${env.CORS_ORIGIN}/my-orders`;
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
    metadata: { orderNumber: order.orderNumber, status: order.status },
  });
}
