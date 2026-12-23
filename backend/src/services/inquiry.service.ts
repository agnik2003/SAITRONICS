import crypto from 'crypto';
import mongoose from 'mongoose';
import { env } from '../config/env';
import { AuthUser } from '../middleware/auth';
import { getNextSequence } from '../models/Counter';
import {
  IInquiry,
  Inquiry,
  InquiryEmailDeliveryStatus,
  InquiryPriority,
  InquiryStatus,
  InquiryType,
} from '../models/Inquiry';
import { NotificationLog } from '../models/NotificationLog';
import { Product } from '../models/Product';
import { STAFF_ROLES, User } from '../models/User';
import { broadcastRealtimeEvent } from '../realtime/wsServer';
import { BadRequestError, ConflictError, NotFoundError } from '../utils/appError';
import { csvCell } from './adminAnalytics.service';
import { emailChannel, isSmtpConfigured } from './mail.service';

export const INQUIRY_TYPE_LABELS: Record<InquiryType, string> = {
  general_message: 'General Message',
  product_inquiry: 'Product Inquiry',
  demo_request: 'Demo Request',
  stock_reservation: 'Stock Reservation',
  other: 'Other Inquiry',
};

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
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

function makeActivity(action: string, description: string, actor?: AuthUser) {
  return {
    id: crypto.randomUUID(),
    action,
    description,
    actorId: actor ? new mongoose.Types.ObjectId(actor.id) : undefined,
    actorName: actor?.name,
    createdAt: new Date(),
  };
}

function wrapInquiryEmailShell(title: string, bodyHtml: string): string {
  const baseUrl = (env.corsOrigins[0] || 'http://localhost:3000').replace(/\/+$/, '');
  return `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #252525; background: #FFFFFF; border: 1px solid #E9E9E9; border-radius: 10px; overflow: hidden;">
      <div style="background: #B5122A; color: #FFFFFF; padding: 18px 24px;">
        <div style="font-size: 11px; letter-spacing: 2px; text-transform: uppercase; opacity: 0.9;">Saitronics Inquiry Desk</div>
        <h2 style="margin: 4px 0 0 0; font-size: 20px;">${escapeHtml(title)}</h2>
      </div>
      <div style="padding: 24px;">
        ${bodyHtml}
        <hr style="border: none; border-top: 1px solid #E9E9E9; margin: 24px 0 16px;" />
        <p style="font-size: 11px; color: #666666; margin: 0;">
          Saitronics Retail Showroom &bull; <a href="${escapeHtml(baseUrl)}" style="color: #B5122A;">Visit Storefront</a>
        </p>
      </div>
    </div>
  `;
}

/**
 * Resolves admin inquiry notification recipients:
 * 1. ADMIN_INQUIRY_EMAILS
 * 2. ADMIN_ORDER_EMAILS
 * 3. SUPER_ADMIN_EMAIL
 */
export function resolveAdminInquiryRecipients(): string[] {
  const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  const fromInquiryEnv = (env.ADMIN_INQUIRY_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter((e) => emailRe.test(e));
  if (fromInquiryEnv.length > 0) return Array.from(new Set(fromInquiryEnv));

  const fromOrderEnv = (env.ADMIN_ORDER_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter((e) => emailRe.test(e));
  if (fromOrderEnv.length > 0) return Array.from(new Set(fromOrderEnv));

  const fallback = (env.SUPER_ADMIN_EMAIL || '').trim().toLowerCase();
  if (fallback && emailRe.test(fallback)) return [fallback];

  return [];
}

function buildAdminInquiryEmailContent(inquiry: IInquiry): {
  subject: string;
  text: string;
  html: string;
  adminUrl: string;
  productUrl?: string;
} {
  const baseUrl = (env.corsOrigins[0] || 'http://localhost:3000').replace(/\/+$/, '');
  const adminUrl = `${baseUrl}/admin?tab=inquiries&inquiryId=${encodeURIComponent(inquiry._id.toString())}`;
  const productUrl = inquiry.product?.slug
    ? `${baseUrl}/products/${encodeURIComponent(inquiry.product.slug)}`
    : undefined;
  const typeLabel = INQUIRY_TYPE_LABELS[inquiry.type] || 'Customer Inquiry';
  const submittedIst = formatIstDateTime(inquiry.createdAt);
  const subject = `[New ${typeLabel}] ${inquiry.referenceNumber} - ${inquiry.customerName}`;

  const text = [
    `NEW ${typeLabel.toUpperCase()} — ${inquiry.referenceNumber}`,
    '',
    `Reference: ${inquiry.referenceNumber}`,
    `Type: ${typeLabel}`,
    `Submitted (Asia/Kolkata): ${submittedIst}`,
    `Source: ${inquiry.sourcePage || 'Website'}`,
    '',
    'Customer Details',
    `Name: ${inquiry.customerName}`,
    `Email: ${inquiry.customerEmail}`,
    `Phone: ${inquiry.customerPhone}`,
    '',
    inquiry.product
      ? `Product: ${inquiry.product.name} (${formatInr(inquiry.product.priceAtInquiry)})\nProduct Link: ${productUrl || 'N/A'}`
      : '',
    inquiry.preferredDemoDate || inquiry.preferredDemoTime
      ? `Preferred Demo: ${[inquiry.preferredDemoDate, inquiry.preferredDemoTime].filter(Boolean).join(' at ')}`
      : '',
    inquiry.reservationQuantity ? `Reservation Quantity: ${inquiry.reservationQuantity}` : '',
    '',
    'Message:',
    inquiry.message,
    '',
    `Open in Admin Portal: ${adminUrl}`,
  ]
    .filter((line) => line !== undefined)
    .join('\n');

  const detailsRows = [
    `<tr><td style="padding: 6px 10px; color: #666666;">Reference</td><td style="padding: 6px 10px; font-family: monospace; font-weight: bold;">${escapeHtml(inquiry.referenceNumber)}</td></tr>`,
    `<tr><td style="padding: 6px 10px; color: #666666;">Inquiry Type</td><td style="padding: 6px 10px; font-weight: bold;">${escapeHtml(typeLabel)}</td></tr>`,
    `<tr><td style="padding: 6px 10px; color: #666666;">Submitted</td><td style="padding: 6px 10px;">${escapeHtml(submittedIst)} (IST)</td></tr>`,
    `<tr><td style="padding: 6px 10px; color: #666666;">Source Page</td><td style="padding: 6px 10px;">${escapeHtml(inquiry.sourcePage || 'Website')}</td></tr>`,
    inquiry.product
      ? `<tr><td style="padding: 6px 10px; color: #666666;">Product</td><td style="padding: 6px 10px;"><a href="${escapeHtml(productUrl || baseUrl)}" style="color: #B5122A; font-weight: bold; text-decoration: none;">${escapeHtml(inquiry.product.name)}</a> &mdash; ${formatInr(inquiry.product.priceAtInquiry)}</td></tr>`
      : '',
    inquiry.preferredDemoDate || inquiry.preferredDemoTime
      ? `<tr><td style="padding: 6px 10px; color: #666666;">Preferred Demo</td><td style="padding: 6px 10px; font-weight: bold;">${escapeHtml([inquiry.preferredDemoDate, inquiry.preferredDemoTime].filter(Boolean).join(' at '))}</td></tr>`
      : '',
    inquiry.reservationQuantity
      ? `<tr><td style="padding: 6px 10px; color: #666666;">Reservation Qty</td><td style="padding: 6px 10px; font-weight: bold;">${inquiry.reservationQuantity}</td></tr>`
      : '',
  ]
    .filter(Boolean)
    .join('');

  const html = wrapInquiryEmailShell(
    `New ${typeLabel}: ${inquiry.referenceNumber}`,
    `
      <div style="background: #FFF1F2; border: 1px solid #B5122A; border-radius: 8px; padding: 12px 14px; margin-bottom: 16px; font-size: 13px;">
        <strong>${escapeHtml(inquiry.customerName)}</strong> submitted a <strong>${escapeHtml(typeLabel)}</strong>.
      </div>

      <h3 style="font-size: 12px; text-transform: uppercase; color: #B5122A; margin: 14px 0 6px;">Request Details</h3>
      <table style="width: 100%; border-collapse: collapse; font-size: 12px; background: #F9F9F9; border: 1px solid #E9E9E9;">
        ${detailsRows}
      </table>

      <h3 style="font-size: 12px; text-transform: uppercase; color: #B5122A; margin: 16px 0 6px;">Customer Contact</h3>
      <div style="font-size: 13px; line-height: 1.6; background: #F9F9F9; border: 1px solid #E9E9E9; border-radius: 6px; padding: 10px 12px;">
        <div><strong>${escapeHtml(inquiry.customerName)}</strong></div>
        <div>Email: <a href="mailto:${escapeHtml(inquiry.customerEmail)}" style="color: #B5122A;">${escapeHtml(inquiry.customerEmail)}</a></div>
        <div>Phone: <a href="tel:${escapeHtml(inquiry.customerPhone)}" style="color: #B5122A;">${escapeHtml(inquiry.customerPhone)}</a></div>
      </div>

      <h3 style="font-size: 12px; text-transform: uppercase; color: #B5122A; margin: 16px 0 6px;">Message</h3>
      <div style="font-size: 13px; line-height: 1.6; background: #FFFFFF; border: 1px solid #E9E9E9; border-radius: 6px; padding: 12px 14px; white-space: pre-wrap;">${escapeHtml(inquiry.message)}</div>

      <p style="margin: 22px 0 6px;">
        <a href="${escapeHtml(adminUrl)}" style="display: inline-block; background: #B5122A; color: #FFFFFF; padding: 11px 20px; border-radius: 6px; text-decoration: none; font-weight: bold; font-size: 13px;">
          Open Inquiry in Admin Portal &rarr;
        </a>
      </p>
      <p style="font-size: 11px; color: #666666; margin-top: 8px;">Tip: Reply directly to this email to respond to ${escapeHtml(inquiry.customerEmail)}.</p>
    `
  );

  return { subject, text, html, adminUrl, productUrl };
}

function buildCustomerConfirmationEmail(inquiry: IInquiry): {
  subject: string;
  text: string;
  html: string;
} {
  const typeLabel = INQUIRY_TYPE_LABELS[inquiry.type] || 'Inquiry';
  const subject = `We received your ${typeLabel} (${inquiry.referenceNumber}) — Saitronics`;
  const text = [
    `Hello ${inquiry.customerName},`,
    '',
    `Thank you for contacting Saitronics. We have received your ${typeLabel.toLowerCase()}.`,
    `Reference Number: ${inquiry.referenceNumber}`,
    inquiry.product ? `Product: ${inquiry.product.name}` : '',
    '',
    'Our showroom team will review your request and get in touch with you shortly.',
  ]
    .filter((l) => l !== undefined)
    .join('\n');

  const html = wrapInquiryEmailShell(
    `Thank You for Your ${typeLabel}`,
    `
      <p style="font-size: 14px; margin-top: 0;">Hello <strong>${escapeHtml(inquiry.customerName)}</strong>,</p>
      <p style="font-size: 13px; color: #444444; line-height: 1.6;">
        We have received your <strong>${escapeHtml(typeLabel.toLowerCase())}</strong>. Our showroom team will review your request and contact you soon.
      </p>
      <div style="margin: 18px 0; padding: 14px; background: #FFF1F2; border: 1px solid #B5122A; border-radius: 8px; text-align: center;">
        <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 1px; color: #666666;">Your Reference Number</div>
        <div style="font-family: monospace; font-size: 20px; font-weight: bold; color: #B5122A; margin-top: 4px;">${escapeHtml(inquiry.referenceNumber)}</div>
      </div>
      ${inquiry.product ? `<p style="font-size: 12px; color: #555555;">Regarding: <strong>${escapeHtml(inquiry.product.name)}</strong></p>` : ''}
      <p style="font-size: 12px; color: #666666;">Please quote your reference number if you call or email us about this request.</p>
    `
  );

  return { subject, text, html };
}

export function toInquiryDto(doc: IInquiry) {
  return {
    id: doc._id.toString(),
    referenceNumber: doc.referenceNumber,
    type: doc.type,
    customerName: doc.customerName,
    customerEmail: doc.customerEmail,
    customerPhone: doc.customerPhone,
    message: doc.message,
    userId: doc.userId?.toString(),
    product: doc.product
      ? {
          productId: doc.product.productId.toString(),
          name: doc.product.name,
          slug: doc.product.slug,
          priceAtInquiry: doc.product.priceAtInquiry,
          image: doc.product.image,
        }
      : undefined,
    preferredDemoDate: doc.preferredDemoDate,
    preferredDemoTime: doc.preferredDemoTime,
    reservationQuantity: doc.reservationQuantity,
    sourcePage: doc.sourcePage,
    metadata: doc.metadata,
    status: doc.status,
    priority: doc.priority,
    internalNotes: (doc.internalNotes || []).map((n) => ({
      id: n.id,
      authorId: n.authorId.toString(),
      authorName: n.authorName,
      authorRole: n.authorRole,
      content: n.content,
      createdAt: n.createdAt.toISOString(),
    })),
    assignedTo: doc.assignedTo?.toString(),
    assignedToName: doc.assignedToName,
    isRead: doc.isRead,
    readAt: doc.readAt?.toISOString(),
    readByName: doc.readByName,
    activityHistory: (doc.activityHistory || []).map((a) => ({
      id: a.id,
      action: a.action,
      description: a.description,
      actorName: a.actorName,
      createdAt: a.createdAt.toISOString(),
    })),
    resolvedAt: doc.resolvedAt?.toISOString(),
    emailTracking: {
      adminNotificationStatus: doc.emailTracking?.adminNotificationStatus || 'pending',
      customerConfirmationStatus: doc.emailTracking?.customerConfirmationStatus || 'pending',
      attemptCount: doc.emailTracking?.attemptCount || 0,
      lastAttemptAt: doc.emailTracking?.lastAttemptAt?.toISOString(),
      lastFailureReason: doc.emailTracking?.lastFailureReason,
      deliveredAt: doc.emailTracking?.deliveredAt?.toISOString(),
    },
    isArchived: Boolean(doc.isArchived),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

/**
 * Delivers a single persistent admin inquiry notification row (safe for retries & concurrency).
 */
async function deliverAdminInquiryNotificationRow(
  logId: string,
  inquiry: IInquiry
): Promise<boolean> {
  const claimed = await NotificationLog.findOneAndUpdate(
    {
      _id: logId,
      status: { $in: ['pending', 'failed'] },
    },
    {
      $set: { status: 'processing', provider: isSmtpConfigured() ? 'smtp' : 'unconfigured' },
      $inc: { attempts: 1 },
    },
    { new: true }
  );

  if (!claimed) return false;

  const { subject, text, html } = buildAdminInquiryEmailContent(inquiry);
  const res = await emailChannel.send({
    to: claimed.recipient,
    replyTo: inquiry.customerEmail,
    subject,
    text,
    html,
  });

  const maxAttempts = claimed.maxAttempts || 3;
  const now = new Date();
  const nextRetryDelayMs = Math.min(30 * 60 * 1000, Math.pow(2, claimed.attempts) * 60 * 1000);

  await NotificationLog.updateOne(
    { _id: claimed._id },
    {
      $set: {
        provider: res.mode,
        providerMessageId: res.messageId,
        status: res.delivered ? 'sent' : 'failed',
        errorMessage: res.delivered ? undefined : res.error || 'SMTP delivery failed',
        deliveredAt: res.delivered ? now : undefined,
        nextRetryAt:
          !res.delivered && claimed.attempts < maxAttempts
            ? new Date(now.getTime() + nextRetryDelayMs)
            : undefined,
      },
    }
  );

  await Inquiry.updateOne(
    { _id: inquiry._id },
    {
      $set: {
        'emailTracking.adminNotificationStatus': res.delivered ? 'sent' : 'failed',
        'emailTracking.lastAttemptAt': now,
        'emailTracking.lastFailureReason': res.delivered
          ? undefined
          : res.error || 'SMTP delivery failed',
        ...(res.delivered ? { 'emailTracking.deliveredAt': now } : {}),
      },
      $inc: { 'emailTracking.attemptCount': 1 },
    }
  );

  return res.delivered;
}

/**
 * Triggers exactly-once logical admin notification + optional customer confirmation email.
 * Never throws back to the customer submission handler.
 */
export async function dispatchInquiryEmails(inquiry: IInquiry): Promise<void> {
  const recipients = resolveAdminInquiryRecipients();

  if (recipients.length === 0) {
    await Inquiry.updateOne(
      { _id: inquiry._id },
      {
        $set: {
          'emailTracking.adminNotificationStatus': 'skipped',
          'emailTracking.lastFailureReason':
            'No admin inquiry recipients configured (set ADMIN_INQUIRY_EMAILS, ADMIN_ORDER_EMAILS, or SUPER_ADMIN_EMAIL)',
        },
      }
    );
  } else {
    for (const recipient of recipients) {
      const idempotencyKey = `admin_inquiry_new:${inquiry._id.toString()}:${recipient}`;
      let logDoc;
      try {
        logDoc = await NotificationLog.create({
          eventType: 'admin_inquiry_new',
          channel: 'email',
          recipient,
          inquiryId: inquiry._id,
          inquiryReference: inquiry.referenceNumber,
          idempotencyKey,
          provider: isSmtpConfigured() ? 'live' : 'unconfigured',
          status: 'pending',
          attempts: 0,
          maxAttempts: 3,
        });
      } catch (err) {
        if ((err as { code?: number })?.code === 11000) {
          continue;
        }
        console.error('[INQUIRY ADMIN EMAIL SCHEDULE ERROR]', err);
        continue;
      }

      await deliverAdminInquiryNotificationRow(logDoc._id.toString(), inquiry);
    }
  }

  // Optional customer confirmation email
  if (!env.INQUIRY_CUSTOMER_CONFIRMATION_ENABLED) {
    await Inquiry.updateOne(
      { _id: inquiry._id },
      { $set: { 'emailTracking.customerConfirmationStatus': 'disabled' } }
    );
    return;
  }

  const customerKey = `inquiry_customer_confirm:${inquiry._id.toString()}:email`;
  let customerLog;
  try {
    customerLog = await NotificationLog.create({
      eventType: 'inquiry_customer_confirm',
      channel: 'email',
      recipient: inquiry.customerEmail,
      inquiryId: inquiry._id,
      inquiryReference: inquiry.referenceNumber,
      idempotencyKey: customerKey,
      provider: isSmtpConfigured() ? 'live' : 'unconfigured',
      status: 'pending',
      attempts: 0,
      maxAttempts: 2,
    });
  } catch (err) {
    if ((err as { code?: number })?.code === 11000) return;
    console.error('[INQUIRY CUSTOMER EMAIL SCHEDULE ERROR]', err);
    return;
  }

  const { subject, text, html } = buildCustomerConfirmationEmail(inquiry);
  const res = await emailChannel.send({
    to: inquiry.customerEmail,
    subject,
    text,
    html,
  });

  await NotificationLog.updateOne(
    { _id: customerLog._id },
    {
      $set: {
        provider: res.mode,
        providerMessageId: res.messageId,
        status: res.delivered ? 'sent' : 'failed',
        attempts: res.attempts,
        errorMessage: res.delivered ? undefined : res.error,
        deliveredAt: res.delivered ? new Date() : undefined,
      },
    }
  );

  await Inquiry.updateOne(
    { _id: inquiry._id },
    {
      $set: {
        'emailTracking.customerConfirmationStatus': res.delivered ? 'sent' : 'failed',
      },
    }
  );
}

/**
 * Background sweeper to retry due pending/failed admin inquiry notifications.
 */
export async function processPendingInquiryNotifications(now = new Date()): Promise<number> {
  const due = await NotificationLog.find({
    eventType: 'admin_inquiry_new',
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
    if (!log.inquiryId) continue;
    const inquiry = await Inquiry.findById(log.inquiryId);
    if (!inquiry) continue;
    const ok = await deliverAdminInquiryNotificationRow(log._id.toString(), inquiry);
    if (ok) sentCount += 1;
  }
  return sentCount;
}

/**
 * Public inquiry creation: validates product from MongoDB, detects duplicates,
 * saves atomically with generated INQ-XXXXXX reference, and dispatches emails.
 */
export async function createInquiry(params: {
  input: {
    type: InquiryType;
    name: string;
    email: string;
    phone: string;
    message: string;
    productId?: string;
    productSlug?: string;
    preferredDemoDate?: string;
    preferredDemoTime?: string;
    reservationQuantity?: number;
    sourcePage?: string;
    website?: string;
    metadata?: Record<string, string | number | boolean>;
  };
  user?: AuthUser;
  ipAddress?: string;
  userAgent?: string;
}) {
  const { input } = params;

  // Honeypot spam trap — silently reject bots with a generic bad request or fake success
  if (input.website && input.website.trim().length > 0) {
    throw new BadRequestError('Unable to process inquiry submission', undefined, 'SPAM_DETECTED');
  }

  // Duplicate check within configurable window
  const windowMs = (env.INQUIRY_DUPLICATE_WINDOW_MINUTES || 10) * 60 * 1000;
  const since = new Date(Date.now() - windowMs);
  const existingDuplicate = await Inquiry.findOne({
    customerEmail: input.email.toLowerCase(),
    message: input.message.trim(),
    createdAt: { $gte: since },
  }).select('referenceNumber');

  if (existingDuplicate) {
    throw new ConflictError(
      `A duplicate inquiry was already received recently (Ref: ${existingDuplicate.referenceNumber}). Please wait before submitting again.`,
      'DUPLICATE_INQUIRY'
    );
  }

  // Resolve trusted product snapshot from MongoDB if referenced
  let productSnapshot: IInquiry['product'] | undefined;
  const rawProductId = input.productId?.trim();
  const rawProductSlug = input.productSlug?.trim();

  if (rawProductId || rawProductSlug) {
    const productDoc = rawProductId
      ? await Product.findById(rawProductId).select('name slug price images status')
      : await Product.findOne({ slug: rawProductSlug }).select('name slug price images status');

    if (!productDoc) {
      throw new NotFoundError('Referenced product could not be found');
    }

    productSnapshot = {
      productId: productDoc._id,
      name: productDoc.name,
      slug: productDoc.slug,
      priceAtInquiry: productDoc.price,
      image: productDoc.images?.[0]?.url,
    };
  }

  const seq = await getNextSequence('inquiry_reference');
  const referenceNumber = `INQ-${String(seq).padStart(6, '0')}`;

  const inquiry = await Inquiry.create({
    referenceNumber,
    type: input.type,
    customerName: input.name,
    customerEmail: input.email.toLowerCase(),
    customerPhone: input.phone,
    message: input.message,
    userId: params.user ? new mongoose.Types.ObjectId(params.user.id) : undefined,
    product: productSnapshot,
    preferredDemoDate: input.preferredDemoDate || undefined,
    preferredDemoTime: input.preferredDemoTime || undefined,
    reservationQuantity: input.reservationQuantity,
    sourcePage: input.sourcePage || undefined,
    metadata: input.metadata,
    status: 'new',
    priority: input.type === 'stock_reservation' ? 'high' : 'normal',
    isRead: false,
    activityHistory: [
      makeActivity(
        'created',
        `Inquiry ${referenceNumber} submitted (${INQUIRY_TYPE_LABELS[input.type]})`,
        params.user
      ),
    ],
    emailTracking: {
      adminNotificationStatus: 'pending',
      customerConfirmationStatus: env.INQUIRY_CUSTOMER_CONFIRMATION_ENABLED ? 'pending' : 'disabled',
      attemptCount: 0,
    },
    ipAddress: params.ipAddress,
    userAgent: params.userAgent,
  });

  broadcastRealtimeEvent({
    domain: 'inquiries',
    action: 'created',
    scope: 'admin',
    entityId: inquiry._id.toString(),
  });

  // Fire-and-forget email delivery so SMTP errors never block or fail customer submission
  void dispatchInquiryEmails(inquiry).catch((err) => {
    console.error('[INQUIRY EMAIL DISPATCH ERROR]', err);
  });

  return {
    referenceNumber: inquiry.referenceNumber,
    type: inquiry.type,
    status: inquiry.status,
    createdAt: inquiry.createdAt.toISOString(),
  };
}

export interface InquiryListQuery {
  page: number;
  limit: number;
  search?: string;
  type: InquiryType | 'all';
  status: InquiryStatus | 'all';
  priority: InquiryPriority | 'all';
  product?: string;
  dateFrom?: string;
  dateTo?: string;
  sortBy: 'createdAt' | 'updatedAt' | 'status' | 'priority' | 'referenceNumber';
  sortOrder: 'asc' | 'desc';
  includeArchived: boolean;
}

function buildAdminInquiryFilter(query: Partial<InquiryListQuery>): Record<string, unknown> {
  const filter: Record<string, unknown> = {};
  if (!query.includeArchived) {
    filter.isArchived = { $ne: true };
  }
  if (query.type && query.type !== 'all') {
    filter.type = query.type;
  }
  if (query.status && query.status !== 'all') {
    filter.status = query.status;
  }
  if (query.priority && query.priority !== 'all') {
    filter.priority = query.priority;
  }
  if (query.product && query.product.trim()) {
    const prodRe = new RegExp(escapeRegex(query.product.trim()), 'i');
    filter.$or = [{ 'product.name': prodRe }, { 'product.slug': prodRe }];
  }
  if (query.search && query.search.trim()) {
    const re = new RegExp(escapeRegex(query.search.trim()), 'i');
    const searchClause = [
      { referenceNumber: re },
      { customerName: re },
      { customerEmail: re },
      { customerPhone: re },
      { message: re },
      { 'product.name': re },
    ];
    if (filter.$or) {
      filter.$and = [{ $or: filter.$or }, { $or: searchClause }];
      delete filter.$or;
    } else {
      filter.$or = searchClause;
    }
  }
  if (query.dateFrom || query.dateTo) {
    const range: Record<string, Date> = {};
    if (query.dateFrom) {
      const fromDate = new Date(query.dateFrom);
      if (!Number.isNaN(fromDate.getTime())) range.$gte = fromDate;
    }
    if (query.dateTo) {
      const toDate = new Date(query.dateTo);
      if (!Number.isNaN(toDate.getTime())) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(query.dateTo)) {
          toDate.setHours(23, 59, 59, 999);
        }
        range.$lte = toDate;
      }
    }
    if (Object.keys(range).length > 0) {
      filter.createdAt = range;
    }
  }
  return filter;
}

export async function listAdminInquiries(query: InquiryListQuery) {
  const filter = buildAdminInquiryFilter(query);
  const sortDirection = query.sortOrder === 'asc' ? 1 : -1;
  const sort: Record<string, 1 | -1> = { [query.sortBy]: sortDirection };
  if (query.sortBy !== 'createdAt') {
    sort.createdAt = -1;
  }

  const skip = (query.page - 1) * query.limit;

  const [docs, total, counts] = await Promise.all([
    Inquiry.find(filter).sort(sort).skip(skip).limit(query.limit),
    Inquiry.countDocuments(filter),
    getAdminInquiryCounts(),
  ]);

  return {
    items: docs.map(toInquiryDto),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
    counts,
  };
}

export async function getAdminInquiryCounts() {
  const [statusAgg, unreadCount] = await Promise.all([
    Inquiry.aggregate<{ _id: InquiryStatus; count: number }>([
      { $match: { isArchived: { $ne: true } } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Inquiry.countDocuments({ isArchived: { $ne: true }, isRead: false }),
  ]);

  const map: Record<InquiryStatus, number> = {
    new: 0,
    in_progress: 0,
    resolved: 0,
    closed: 0,
  };
  let total = 0;
  for (const row of statusAgg) {
    if (row._id in map) {
      map[row._id] = row.count;
      total += row.count;
    }
  }

  return {
    ...map,
    total,
    unread: unreadCount,
  };
}

export async function getAdminInquiryById(id: string, actor: AuthUser, autoMarkRead = true) {
  const inquiry = await Inquiry.findById(id);
  if (!inquiry) {
    throw new NotFoundError('Inquiry not found');
  }

  if (autoMarkRead && !inquiry.isRead) {
    inquiry.isRead = true;
    inquiry.readAt = new Date();
    inquiry.readBy = new mongoose.Types.ObjectId(actor.id);
    inquiry.readByName = actor.name;
    inquiry.activityHistory.push(makeActivity('read', `Marked as read by ${actor.name}`, actor));
    await inquiry.save();

    broadcastRealtimeEvent({
      domain: 'inquiries',
      action: 'read',
      scope: 'admin',
      entityId: inquiry._id.toString(),
    });
  }

  return toInquiryDto(inquiry);
}

export async function updateAdminInquiry(params: {
  id: string;
  actor: AuthUser;
  updates: {
    status?: InquiryStatus;
    priority?: InquiryPriority;
    assignedTo?: string | null;
    isRead?: boolean;
  };
}) {
  const inquiry = await Inquiry.findById(params.id);
  if (!inquiry) {
    throw new NotFoundError('Inquiry not found');
  }

  const { updates, actor } = params;
  const changes: string[] = [];

  if (updates.status !== undefined && updates.status !== inquiry.status) {
    const prev = inquiry.status;
    inquiry.status = updates.status;
    if (updates.status === 'resolved' || updates.status === 'closed') {
      inquiry.resolvedAt = inquiry.resolvedAt || new Date();
    } else {
      inquiry.resolvedAt = undefined;
    }
    changes.push(`status: ${prev} → ${updates.status}`);
  }

  if (updates.priority !== undefined && updates.priority !== inquiry.priority) {
    const prev = inquiry.priority;
    inquiry.priority = updates.priority;
    changes.push(`priority: ${prev} → ${updates.priority}`);
  }

  if (updates.assignedTo !== undefined) {
    if (!updates.assignedTo) {
      inquiry.assignedTo = undefined;
      inquiry.assignedToName = undefined;
      changes.push('unassigned');
    } else {
      const staff = await User.findById(updates.assignedTo).select('name role isActive');
      if (!staff || !STAFF_ROLES.includes(staff.role) || !staff.isActive) {
        throw new BadRequestError('Assigned staff user is not valid or active');
      }
      inquiry.assignedTo = staff._id;
      inquiry.assignedToName = staff.name;
      changes.push(`assigned to ${staff.name}`);
    }
  }

  if (updates.isRead !== undefined && updates.isRead !== inquiry.isRead) {
    inquiry.isRead = updates.isRead;
    if (updates.isRead) {
      inquiry.readAt = new Date();
      inquiry.readBy = new mongoose.Types.ObjectId(actor.id);
      inquiry.readByName = actor.name;
      changes.push('marked as read');
    } else {
      inquiry.readAt = undefined;
      inquiry.readBy = undefined;
      inquiry.readByName = undefined;
      changes.push('marked as unread');
    }
  }

  if (changes.length > 0) {
    inquiry.activityHistory.push(
      makeActivity('updated', `Updated (${changes.join(', ')}) by ${actor.name}`, actor)
    );
    await inquiry.save();

    broadcastRealtimeEvent({
      domain: 'inquiries',
      action: 'updated',
      scope: 'admin',
      entityId: inquiry._id.toString(),
    });
  }

  return toInquiryDto(inquiry);
}

export async function addAdminInquiryNote(params: {
  id: string;
  actor: AuthUser;
  content: string;
}) {
  const inquiry = await Inquiry.findById(params.id);
  if (!inquiry) {
    throw new NotFoundError('Inquiry not found');
  }

  const note = {
    id: crypto.randomUUID(),
    authorId: new mongoose.Types.ObjectId(params.actor.id),
    authorName: params.actor.name,
    authorRole: params.actor.role,
    content: params.content.trim(),
    createdAt: new Date(),
  };

  inquiry.internalNotes.push(note);
  inquiry.activityHistory.push(
    makeActivity('note_added', `Internal note added by ${params.actor.name}`, params.actor)
  );
  await inquiry.save();

  broadcastRealtimeEvent({
    domain: 'inquiries',
    action: 'note_added',
    scope: 'admin',
    entityId: inquiry._id.toString(),
  });

  return toInquiryDto(inquiry);
}

export async function resendInquiryAdminEmail(params: { id: string; actor: AuthUser }) {
  const inquiry = await Inquiry.findById(params.id);
  if (!inquiry) {
    throw new NotFoundError('Inquiry not found');
  }

  const recipients = resolveAdminInquiryRecipients();
  if (recipients.length === 0) {
    throw new BadRequestError(
      'No admin inquiry recipients configured. Set ADMIN_INQUIRY_EMAILS, ADMIN_ORDER_EMAILS, or SUPER_ADMIN_EMAIL.',
      undefined,
      'ADMIN_EMAIL_NOT_CONFIGURED'
    );
  }

  const results: Array<{ recipient: string; delivered: boolean; status: string; error?: string }> = [];
  const { subject, text, html } = buildAdminInquiryEmailContent(inquiry);
  let anyDelivered = false;
  let lastError: string | undefined;

  for (const recipient of recipients) {
    const res = await emailChannel.send({
      to: recipient,
      replyTo: inquiry.customerEmail,
      subject,
      text,
      html,
    });

    await NotificationLog.create({
      eventType: 'admin_inquiry_resend',
      channel: 'email',
      recipient,
      inquiryId: inquiry._id,
      inquiryReference: inquiry.referenceNumber,
      provider: res.mode,
      providerMessageId: res.messageId,
      status: res.delivered ? 'sent' : 'failed',
      attempts: res.attempts,
      errorMessage: res.delivered ? undefined : res.error,
      deliveredAt: res.delivered ? new Date() : undefined,
    }).catch(() => {});

    if (res.delivered) anyDelivered = true;
    else lastError = res.error || 'Delivery failed';

    results.push({
      recipient,
      delivered: res.delivered,
      status: res.delivered ? 'sent' : 'failed',
      error: res.delivered ? undefined : res.error,
    });
  }

  const now = new Date();
  const nextStatus: InquiryEmailDeliveryStatus = anyDelivered ? 'sent' : 'failed';
  inquiry.emailTracking.adminNotificationStatus = nextStatus;
  inquiry.emailTracking.attemptCount = (inquiry.emailTracking.attemptCount || 0) + 1;
  inquiry.emailTracking.lastAttemptAt = now;
  inquiry.emailTracking.lastFailureReason = anyDelivered ? undefined : lastError;
  if (anyDelivered) {
    inquiry.emailTracking.deliveredAt = now;
  }

  inquiry.activityHistory.push(
    makeActivity(
      'email_resent',
      `Admin email resend attempted by ${params.actor.name} (${anyDelivered ? 'sent' : 'failed'})`,
      params.actor
    )
  );
  await inquiry.save();

  broadcastRealtimeEvent({
    domain: 'inquiries',
    action: 'updated',
    scope: 'admin',
    entityId: inquiry._id.toString(),
  });

  return {
    inquiry: toInquiryDto(inquiry),
    recipients,
    results,
  };
}

export async function archiveAdminInquiry(params: { id: string; actor: AuthUser }) {
  const inquiry = await Inquiry.findById(params.id);
  if (!inquiry) {
    throw new NotFoundError('Inquiry not found');
  }

  inquiry.isArchived = true;
  inquiry.activityHistory.push(
    makeActivity('archived', `Inquiry archived by ${params.actor.name}`, params.actor)
  );
  await inquiry.save();

  broadcastRealtimeEvent({
    domain: 'inquiries',
    action: 'archived',
    scope: 'admin',
    entityId: inquiry._id.toString(),
  });

  return toInquiryDto(inquiry);
}

export async function exportInquiriesCsv(query: Partial<InquiryListQuery>): Promise<string> {
  const filter = buildAdminInquiryFilter(query);
  const docs = await Inquiry.find(filter).sort({ createdAt: -1 }).limit(5000);

  const headers = [
    'Reference Number',
    'Type',
    'Status',
    'Priority',
    'Read',
    'Customer Name',
    'Customer Email',
    'Customer Phone',
    'Product Name',
    'Product Price (INR)',
    'Preferred Demo Date',
    'Preferred Demo Time',
    'Reservation Quantity',
    'Source Page',
    'Assigned To',
    'Admin Email Status',
    'Submitted At (IST)',
    'Message',
  ];

  const rows = docs.map((doc) =>
    [
      csvCell(doc.referenceNumber),
      csvCell(INQUIRY_TYPE_LABELS[doc.type] || doc.type),
      csvCell(doc.status),
      csvCell(doc.priority),
      csvCell(doc.isRead ? 'Yes' : 'No'),
      csvCell(doc.customerName),
      csvCell(doc.customerEmail),
      csvCell(doc.customerPhone),
      csvCell(doc.product?.name || ''),
      csvCell(doc.product?.priceAtInquiry ?? ''),
      csvCell(doc.preferredDemoDate || ''),
      csvCell(doc.preferredDemoTime || ''),
      csvCell(doc.reservationQuantity ?? ''),
      csvCell(doc.sourcePage || ''),
      csvCell(doc.assignedToName || ''),
      csvCell(doc.emailTracking?.adminNotificationStatus || ''),
      csvCell(formatIstDateTime(doc.createdAt)),
      csvCell(doc.message),
    ].join(',')
  );

  return [headers.map(csvCell).join(','), ...rows].join('\n');
}

export async function listAssignableStaff() {
  const staff = await User.find({
    role: { $in: STAFF_ROLES },
    isActive: true,
  })
    .select('name email role')
    .sort({ name: 1 });

  return staff.map((s) => ({
    id: s._id.toString(),
    name: s.name,
    email: s.email,
    role: s.role,
  }));
}

export async function sendAdminTestInquiryEmail(): Promise<{
  recipients: string[];
  results: Array<{ recipient: string; delivered: boolean; status: string; error?: string }>;
}> {
  const recipients = resolveAdminInquiryRecipients();
  if (recipients.length === 0) {
    return { recipients: [], results: [] };
  }

  const timestampIst = formatIstDateTime(new Date());
  const results: Array<{ recipient: string; delivered: boolean; status: string; error?: string }> = [];

  for (const recipient of recipients) {
    const res = await emailChannel.send({
      to: recipient,
      subject: '[TEST] Saitronics Inquiry Notification Check',
      text: `This is a test inquiry notification email from Saitronics sent at ${timestampIst} (Asia/Kolkata). No customer inquiry was created.`,
      html: wrapInquiryEmailShell(
        'Test Inquiry Notification',
        `<p style="font-size: 14px;">This is a <strong>test email</strong> confirming that your Saitronics Titan SMTP inquiry notification delivery is working.</p>
         <p style="font-size: 12px; color: #666666;">No fake customer inquiry was created in the database. No email was sent to any customer.</p>
         <p style="font-size: 12px; color: #666666;">Sent at: ${escapeHtml(timestampIst)} (Asia/Kolkata)</p>`
      ),
    });

    await NotificationLog.create({
      eventType: 'admin_inquiry_test_email',
      channel: 'email',
      recipient,
      provider: res.mode,
      providerMessageId: res.messageId,
      status: res.delivered ? 'sent' : 'failed',
      attempts: res.attempts,
      errorMessage: res.delivered ? undefined : res.error,
      deliveredAt: res.delivered ? new Date() : undefined,
    }).catch(() => {});

    results.push({
      recipient,
      delivered: res.delivered,
      status: res.delivered ? 'sent' : 'failed',
      error: res.delivered ? undefined : res.error || 'Delivery failed',
    });
  }

  return { recipients, results };
}
