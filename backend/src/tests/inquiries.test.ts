import crypto from 'crypto';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app';
import { env } from '../config/env';
import { AUTH_COOKIE_NAME } from '../middleware/auth';
import { Counter } from '../models/Counter';
import { Inquiry } from '../models/Inquiry';
import { NotificationLog } from '../models/NotificationLog';
import { Product } from '../models/Product';
import { User, UserRole } from '../models/User';
import { hashPassword, signAuthToken } from '../services/auth.service';
import {
  clearTestMailOutbox,
  emailChannel,
  getTestMailOutbox,
} from '../services/mail.service';
import {
  dispatchInquiryEmails,
  processPendingInquiryNotifications,
} from '../services/inquiry.service';

async function getCsrf(app: ReturnType<typeof createApp>) {
  const res = await request(app).get('/api/v1/auth/csrf-token');
  const csrfToken = res.body.data.csrfToken as string;
  const setCookies = (res.headers['set-cookie'] || []) as string[];
  const csrfCookie = setCookies
    .map((c) => c.split(';')[0])
    .find((c) => c.startsWith('saitronics_csrf='))!;
  return { csrfToken, csrfCookie };
}

async function createAgent(
  app: ReturnType<typeof createApp>,
  role: UserRole,
  email?: string
) {
  const passwordHash = await hashPassword('SecurePass123!');
  const user = await User.create({
    name: `Test ${role}`,
    email: email || `${role}-${crypto.randomBytes(3).toString('hex')}@example.com`,
    phone: '9876543210',
    passwordHash,
    role,
    isActive: true,
    isEmailVerified: true,
    tokenVersion: 0,
  });
  const token = signAuthToken(user._id.toString(), user.role, user.tokenVersion);
  const authCookie = `${AUTH_COOKIE_NAME}=${token}`;
  const { csrfToken, csrfCookie } = await getCsrf(app);
  return { user, cookie: `${authCookie}; ${csrfCookie}`, csrfToken };
}

async function seedProduct(price = 79999) {
  return Product.create({
    name: 'Test Flagship Phone',
    slug: `test-flagship-${crypto.randomBytes(3).toString('hex')}`,
    brand: 'Apple',
    category: 'Smartphones',
    price,
    inStock: true,
    stockCount: 8,
    reservedCount: 0,
    status: 'published',
    description: 'Test product',
    shortDescription: 'Test product',
    images: [{ id: '1', url: '/test.webp', alt: 'Test', angle: 'front' }],
    variants: [],
  });
}

async function waitForCondition(fn: () => Promise<boolean>, timeoutMs = 2000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await fn()) return;
    await new Promise((r) => setTimeout(r, 40));
  }
}

describe('Inquiry & Customer Request Management System', () => {
  const origInquiryEmails = env.ADMIN_INQUIRY_EMAILS;
  const origOrderEmails = env.ADMIN_ORDER_EMAILS;
  const origConfirmFlag = env.INQUIRY_CUSTOMER_CONFIRMATION_ENABLED;

  beforeEach(async () => {
    env.ADMIN_INQUIRY_EMAILS = 'inquiries-admin@saitronics.test';
    env.ADMIN_ORDER_EMAILS = 'orders-admin@saitronics.test';
    env.INQUIRY_CUSTOMER_CONFIRMATION_ENABLED = true;
    await NotificationLog.init();
    await Inquiry.init();
    await Counter.init();
    clearTestMailOutbox();
    await Promise.all([
      Inquiry.deleteMany({}),
      Counter.deleteMany({}),
      NotificationLog.deleteMany({}),
      Product.deleteMany({}),
      User.deleteMany({}),
    ]);
  });

  afterEach(async () => {
    // Allow any background fire-and-forget email dispatches from this test to settle before next test mocks
    await new Promise((r) => setTimeout(r, 150));
    vi.restoreAllMocks();
    env.ADMIN_INQUIRY_EMAILS = origInquiryEmails;
    env.ADMIN_ORDER_EMAILS = origOrderEmails;
    env.INQUIRY_CUSTOMER_CONFIRMATION_ENABLED = origConfirmFlag;
  });

  it('saves valid guest inquiry, generates unique reference, sends admin + customer emails once', async () => {
    const app = createApp();
    const { csrfToken, csrfCookie } = await getCsrf(app);

    const res = await request(app)
      .post('/api/v1/inquiries')
      .set('Cookie', csrfCookie)
      .set('x-csrf-token', csrfToken)
      .send({
        type: 'demo_request',
        name: 'Aarav Sen',
        email: 'aarav@example.com',
        phone: '9831250575',
        message: 'I would like to experience the showroom demo this weekend.',
        preferredDemoDate: '2026-12-27',
        preferredDemoTime: '4:00 PM',
        sourcePage: '/contact',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.referenceNumber).toMatch(/^INQ-\d{6}$/);

    await waitForCondition(async () => {
      const doc = await Inquiry.findOne({ referenceNumber: res.body.data.referenceNumber });
      return (
        doc?.emailTracking.adminNotificationStatus === 'sent' &&
        doc?.emailTracking.customerConfirmationStatus === 'sent'
      );
    });

    const saved = await Inquiry.findOne({ referenceNumber: res.body.data.referenceNumber });
    expect(saved).not.toBeNull();
    expect(saved?.customerEmail).toBe('aarav@example.com');
    expect(saved?.emailTracking.adminNotificationStatus).toBe('sent');
    expect(saved?.emailTracking.customerConfirmationStatus).toBe('sent');

    // Re-running dispatchInquiryEmails must remain idempotent (no duplicate emails)
    const beforeCount = getTestMailOutbox().length;
    await dispatchInquiryEmails(saved!);
    expect(getTestMailOutbox().length).toBe(beforeCount);
  });

  it('validates invalid email, invalid phone, missing fields, excessive lengths, and honeypot', async () => {
    const app = createApp();
    const { csrfToken, csrfCookie } = await getCsrf(app);

    const badEmail = await request(app)
      .post('/api/v1/inquiries')
      .set('Cookie', csrfCookie)
      .set('x-csrf-token', csrfToken)
      .send({
        type: 'general_message',
        name: 'Test User',
        email: 'not-an-email',
        phone: '9831250575',
        message: 'Hello there, valid message text.',
      });
    expect(badEmail.status).toBe(400);

    const badPhone = await request(app)
      .post('/api/v1/inquiries')
      .set('Cookie', csrfCookie)
      .set('x-csrf-token', csrfToken)
      .send({
        type: 'general_message',
        name: 'Test User',
        email: 'ok@example.com',
        phone: '12345',
        message: 'Hello there, valid message text.',
      });
    expect(badPhone.status).toBe(400);

    const tooLong = await request(app)
      .post('/api/v1/inquiries')
      .set('Cookie', csrfCookie)
      .set('x-csrf-token', csrfToken)
      .send({
        type: 'general_message',
        name: 'Test User',
        email: 'ok@example.com',
        phone: '9831250575',
        message: 'a'.repeat(3005),
      });
    expect(tooLong.status).toBe(400);

    const missingQty = await request(app)
      .post('/api/v1/inquiries')
      .set('Cookie', csrfCookie)
      .set('x-csrf-token', csrfToken)
      .send({
        type: 'stock_reservation',
        name: 'Test User',
        email: 'ok@example.com',
        phone: '9831250575',
        message: 'Please reserve this phone for me.',
      });
    expect(missingQty.status).toBe(400);

    const honeypot = await request(app)
      .post('/api/v1/inquiries')
      .set('Cookie', csrfCookie)
      .set('x-csrf-token', csrfToken)
      .send({
        type: 'general_message',
        name: 'Bot User',
        email: 'bot@example.com',
        phone: '9831250575',
        message: 'Spam message payload here.',
        website: 'http://spam.invalid',
      });
    expect(honeypot.status).toBe(400);
    expect(honeypot.body.error.code).toBe('SPAM_DETECTED');
  });

  it('blocks duplicates, enforces rate limit, associates authenticated user, and trusts DB product price', async () => {
    const app = createApp({ inquiryMax: 2 });
    const customer = await createAgent(app, 'customer', 'cust@example.com');
    const product = await seedProduct(88999);

    const first = await request(app)
      .post('/api/v1/inquiries')
      .set('Cookie', customer.cookie)
      .set('x-csrf-token', customer.csrfToken)
      .send({
        type: 'stock_reservation',
        name: 'Auth Customer',
        email: 'cust@example.com',
        phone: '9831250575',
        message: 'Reserve one unit for pickup tomorrow.',
        productId: product._id.toString(),
        reservationQuantity: 1,
        price: 1, // ignored
      });

    expect(first.status).toBe(201);
    const saved = await Inquiry.findOne({ referenceNumber: first.body.data.referenceNumber });
    expect(saved?.userId?.toString()).toBe(customer.user._id.toString());
    expect(saved?.product?.priceAtInquiry).toBe(88999);

    // Duplicate within window
    const dup = await request(app)
      .post('/api/v1/inquiries')
      .set('Cookie', customer.cookie)
      .set('x-csrf-token', customer.csrfToken)
      .send({
        type: 'stock_reservation',
        name: 'Auth Customer',
        email: 'cust@example.com',
        phone: '9831250575',
        message: 'Reserve one unit for pickup tomorrow.',
        productId: product._id.toString(),
        reservationQuantity: 1,
      });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('DUPLICATE_INQUIRY');

    // Rate limit triggered on 3rd request
    const third = await request(app)
      .post('/api/v1/inquiries')
      .set('Cookie', customer.cookie)
      .set('x-csrf-token', customer.csrfToken)
      .send({
        type: 'general_message',
        name: 'Auth Customer',
        email: 'cust@example.com',
        phone: '9831250575',
        message: 'Another distinct question about availability.',
      });
    expect(third.status).toBe(429);
    expect(third.body.error.code).toBe('RATE_LIMIT_EXCEEDED');
  });

  it('does not lose inquiry when SMTP fails, supports retry and customer confirmation toggle', async () => {
    env.INQUIRY_CUSTOMER_CONFIRMATION_ENABLED = false;
    const sendSpy = vi.spyOn(emailChannel, 'send').mockResolvedValueOnce({
      delivered: false,
      mode: 'smtp',
      status: 'failed',
      attempts: 2,
      error: 'Simulated SMTP outage',
    });

    const app = createApp();
    const { csrfToken, csrfCookie } = await getCsrf(app);

    const res = await request(app)
      .post('/api/v1/inquiries')
      .set('Cookie', csrfCookie)
      .set('x-csrf-token', csrfToken)
      .send({
        type: 'product_inquiry',
        name: 'Maya Das',
        email: 'maya@example.com',
        phone: '9831250575',
        message: 'Does this laptop include official Indian warranty?',
      });

    expect(res.status).toBe(201);
    await waitForCondition(async () => {
      const doc = await Inquiry.findOne({ referenceNumber: res.body.data.referenceNumber });
      return doc?.emailTracking.adminNotificationStatus === 'failed';
    });

    const failedDoc = await Inquiry.findOne({ referenceNumber: res.body.data.referenceNumber });
    expect(failedDoc?.emailTracking.adminNotificationStatus).toBe('failed');
    expect(failedDoc?.emailTracking.customerConfirmationStatus).toBe('disabled');
    expect(sendSpy).toHaveBeenCalledTimes(1);

    // Move nextRetryAt into the past and run retry sweeper with working SMTP
    await NotificationLog.updateMany(
      { inquiryId: failedDoc!._id },
      { $set: { nextRetryAt: new Date(Date.now() - 1000) } }
    );
    sendSpy.mockResolvedValueOnce({
      delivered: true,
      mode: 'smtp',
      status: 'accepted',
      messageId: 'retry-msg-1',
      attempts: 1,
    });

    const retried = await processPendingInquiryNotifications();
    expect(retried).toBe(1);

    const recovered = await Inquiry.findById(failedDoc!._id);
    expect(recovered?.emailTracking.adminNotificationStatus).toBe('sent');
  });

  it('enforces admin RBAC, filters, updates, notes, assignment, CSV formula safety, and owner-only archive', async () => {
    const app = createApp();
    const owner = await createAgent(app, 'owner', 'owner@saitronics.test');
    const staff = await createAgent(app, 'order_staff', 'staff@saitronics.test');
    const customer = await createAgent(app, 'customer', 'buyer@saitronics.test');

    const { csrfToken, csrfCookie } = await getCsrf(app);
    const submitRes = await request(app)
      .post('/api/v1/inquiries')
      .set('Cookie', csrfCookie)
      .set('x-csrf-token', csrfToken)
      .send({
        type: 'general_message',
        name: '=HYPERLINK("http://evil")',
        email: 'csvtest@example.com',
        phone: '9831250575',
        message: 'Testing admin inquiry workflow and CSV export.',
      });
    expect(submitRes.status).toBe(201);

    const inq = await Inquiry.findOne({ referenceNumber: submitRes.body.data.referenceNumber });
    const id = inq!._id.toString();

    // Customer denied admin API
    const custList = await request(app)
      .get('/api/v1/admin/inquiries')
      .set('Cookie', customer.cookie);
    expect(custList.status).toBe(403);

    // Order staff can list, filter, open (auto-marks read), update, add note
    const staffList = await request(app)
      .get('/api/v1/admin/inquiries?type=general_message&search=csvtest')
      .set('Cookie', staff.cookie);
    expect(staffList.status).toBe(200);
    expect(staffList.body.data.items.length).toBe(1);

    const detail = await request(app)
      .get(`/api/v1/admin/inquiries/${id}`)
      .set('Cookie', staff.cookie);
    expect(detail.status).toBe(200);
    expect(detail.body.data.inquiry.isRead).toBe(true);

    const patchRes = await request(app)
      .patch(`/api/v1/admin/inquiries/${id}`)
      .set('Cookie', staff.cookie)
      .set('x-csrf-token', staff.csrfToken)
      .send({
        status: 'in_progress',
        priority: 'high',
        assignedTo: staff.user._id.toString(),
      });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.inquiry.status).toBe('in_progress');
    expect(patchRes.body.data.inquiry.assignedTo).toBe(staff.user._id.toString());

    const noteRes = await request(app)
      .post(`/api/v1/admin/inquiries/${id}/notes`)
      .set('Cookie', staff.cookie)
      .set('x-csrf-token', staff.csrfToken)
      .send({ content: 'Called customer back, awaiting confirmation.' });
    expect(noteRes.status).toBe(201);
    expect(noteRes.body.data.inquiry.internalNotes.length).toBe(1);

    // CSV formula injection neutralized
    const csvRes = await request(app)
      .get('/api/v1/admin/inquiries/export?type=general_message')
      .set('Cookie', staff.cookie);
    expect(csvRes.status).toBe(200);
    expect(csvRes.text).toContain('"\'=HYPERLINK(""http://evil"")"');

    // Resend email works
    const resendRes = await request(app)
      .post(`/api/v1/admin/inquiries/${id}/resend-email`)
      .set('Cookie', staff.cookie)
      .set('x-csrf-token', staff.csrfToken);
    expect(resendRes.status).toBe(200);

    // Test inquiry email is owner/manager only
    const staffTestEmail = await request(app)
      .post('/api/v1/admin/notifications/test-inquiry-email')
      .set('Cookie', staff.cookie)
      .set('x-csrf-token', staff.csrfToken);
    expect(staffTestEmail.status).toBe(403);

    const ownerTestEmail = await request(app)
      .post('/api/v1/admin/notifications/test-inquiry-email')
      .set('Cookie', owner.cookie)
      .set('x-csrf-token', owner.csrfToken);
    expect(ownerTestEmail.status).toBe(200);

    // Archive is owner-only
    const staffArchive = await request(app)
      .delete(`/api/v1/admin/inquiries/${id}`)
      .set('Cookie', staff.cookie)
      .set('x-csrf-token', staff.csrfToken);
    expect(staffArchive.status).toBe(403);

    const ownerArchive = await request(app)
      .delete(`/api/v1/admin/inquiries/${id}`)
      .set('Cookie', owner.cookie)
      .set('x-csrf-token', owner.csrfToken);
    expect(ownerArchive.status).toBe(200);
    expect(ownerArchive.body.data.inquiry.isArchived).toBe(true);
  });
});
