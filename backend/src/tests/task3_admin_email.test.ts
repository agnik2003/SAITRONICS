import crypto from 'crypto';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app';
import { env } from '../config/env';
import { AUTH_COOKIE_NAME } from '../middleware/auth';
import { NotificationLog } from '../models/NotificationLog';
import { Order } from '../models/Order';
import { PaymentEvent } from '../models/PaymentEvent';
import { PendingOrderConfirmation } from '../models/PendingOrderConfirmation';
import { Product } from '../models/Product';
import { User, UserRole } from '../models/User';
import { hashPassword, signAuthToken } from '../services/auth.service';
import { clearTestMailOutbox, emailChannel, getTestMailOutbox } from '../services/mail.service';
import {
  buildAdminOrderEmailContent,
  buildGoogleMapsUrl,
  processPendingAdminOrderNotifications,
  resolveAdminOrderRecipients,
} from '../services/notification.service';
import {
  computeRazorpaySignature,
  computeWebhookSignature,
  MOCK_RAZORPAY_SECRET,
} from '../services/payment.service';

async function createAuthedUser(app: ReturnType<typeof createApp>, role: UserRole, email: string) {
  const passwordHash = await hashPassword('SecurePass123!');
  const user = await User.create({
    name: role === 'customer' ? 'Test Buyer' : 'Showroom Owner',
    email,
    phone: '9876543210',
    passwordHash,
    role,
    isActive: true,
    isEmailVerified: true,
    tokenVersion: 0,
  });

  const token = signAuthToken(user._id.toString(), user.role, user.tokenVersion);
  const authCookie = `${AUTH_COOKIE_NAME}=${token}`;
  const csrfRes = await request(app).get('/api/v1/auth/csrf-token').set('Cookie', authCookie);
  const csrfToken = csrfRes.body.data.csrfToken as string;
  const setCookies = (csrfRes.headers['set-cookie'] || []) as string[];
  const csrfCookie = setCookies
    .map((c) => c.split(';')[0])
    .find((c) => c.startsWith('saitronics_csrf='));
  const cookie = csrfCookie ? `${authCookie}; ${csrfCookie}` : authCookie;

  return { user, cookie, csrfToken };
}

async function seedProduct(price = 45000, stockCount = 10) {
  return Product.create({
    name: 'Admin Alert Flagship',
    slug: `admin-alert-flagship-${crypto.randomBytes(3).toString('hex')}`,
    brand: 'Apple',
    category: 'Smartphones',
    price,
    inStock: true,
    stockCount,
    reservedCount: 0,
    status: 'published',
    description: 'Flagship phone',
    shortDescription: 'Flagship phone',
    images: [{ id: '1', url: '/test.webp', alt: 'Test', angle: 'front' }],
    variants: [],
  });
}

describe('Task 3: Automated Admin Order Notification Emails (Mocked SMTP)', () => {
  const origAdminOrderEmails = env.ADMIN_ORDER_EMAILS;
  const origSuperAdminEmail = env.SUPER_ADMIN_EMAIL;
  const origRzpId = env.RAZORPAY_KEY_ID;
  const origRzpSecret = env.RAZORPAY_KEY_SECRET;
  const origRzpWh = env.RAZORPAY_WEBHOOK_SECRET;
  const origRzpConfigured = env.integrations.razorpayConfigured;
  const origEnableCod = env.ENABLE_COD;
  const origEnablePayAtStore = env.ENABLE_PAY_AT_STORE;

  beforeEach(async () => {
    clearTestMailOutbox();
    env.NODE_ENV = 'test';
    env.ADMIN_ORDER_EMAILS = 'admin1@saitronics.test, orders@saitronics.test';
    env.SUPER_ADMIN_EMAIL = 'fallback@saitronics.test';
    env.RAZORPAY_KEY_ID = '';
    env.RAZORPAY_KEY_SECRET = '';
    env.RAZORPAY_WEBHOOK_SECRET = 'wh_admin_test_secret';
    env.integrations.razorpayConfigured = false;
    env.ENABLE_COD = true;
    env.ENABLE_PAY_AT_STORE = true;

    await Promise.all([
      User.deleteMany({}),
      Product.deleteMany({}),
      Order.deleteMany({}),
      PaymentEvent.deleteMany({}),
      NotificationLog.deleteMany({}),
      PendingOrderConfirmation.deleteMany({}),
    ]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    env.ADMIN_ORDER_EMAILS = origAdminOrderEmails;
    env.SUPER_ADMIN_EMAIL = origSuperAdminEmail;
    env.RAZORPAY_KEY_ID = origRzpId;
    env.RAZORPAY_KEY_SECRET = origRzpSecret;
    env.RAZORPAY_WEBHOOK_SECRET = origRzpWh;
    env.integrations.razorpayConfigured = origRzpConfigured;
    env.ENABLE_COD = origEnableCod;
    env.ENABLE_PAY_AT_STORE = origEnablePayAtStore;
  });

  it('1, 2, 6, 7. sends admin email exactly once per recipient on paid online order (not pending; dedup verify + webhook)', async () => {
    const app = createApp();
    const { cookie, csrfToken } = await createAuthedUser(app, 'customer', 'buyer@example.com');
    const product = await seedProduct(35000, 5);

    const createRes = await request(app)
      .post('/api/v1/orders/direct')
      .set('Cookie', cookie)
      .set('x-csrf-token', csrfToken)
      .send({
        customerName: 'Test Buyer',
        customerEmail: 'buyer@example.com',
        customerPhone: '9876543210',
        fulfillmentType: 'pickup',
        shippingAddress: 'Showroom Pickup — Uttarpara',
        paymentMethod: 'online',
        items: [{ productId: product._id.toString(), quantity: 1 }],
      });

    expect(createRes.status).toBe(201);
    const orderId = createRes.body.data.order.id as string;
    const orderNumber = createRes.body.data.order.orderNumber as string;
    const rzpOrderId = createRes.body.data.razorpay.razorpayOrderId as string;

    // Pending online order must NOT trigger admin confirmed email
    expect(await NotificationLog.countDocuments({ eventType: 'admin_order_confirmed' })).toBe(0);

    const paymentId = 'pay_admin_001';
    const sig = computeRazorpaySignature(rzpOrderId, paymentId, MOCK_RAZORPAY_SECRET);

    const verifyRes = await request(app)
      .post('/api/v1/payments/razorpay/verify')
      .set('Cookie', cookie)
      .set('x-csrf-token', csrfToken)
      .send({
        orderId,
        razorpayOrderId: rzpOrderId,
        razorpayPaymentId: paymentId,
        razorpaySignature: sig,
      });
    expect(verifyRes.status).toBe(200);

    const webhookBody = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: paymentId,
            order_id: rzpOrderId,
            amount: 3500000,
            currency: 'INR',
            method: 'upi',
          },
        },
      },
    });
    const whSig = computeWebhookSignature(Buffer.from(webhookBody, 'utf8'), 'wh_admin_test_secret');
    await request(app)
      .post('/api/v1/payments/razorpay/webhook')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', whSig)
      .set('x-razorpay-event-id', 'evt_admin_dup_1')
      .send(webhookBody);
    await request(app)
      .post('/api/v1/payments/razorpay/webhook')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', whSig)
      .set('x-razorpay-event-id', 'evt_admin_dup_1')
      .send(webhookBody);

    const adminLogs = await NotificationLog.find({ eventType: 'admin_order_confirmed', orderId });
    expect(adminLogs.length).toBe(2); // 1 per configured admin recipient
    expect(adminLogs.every((l) => l.status === 'sent')).toBe(true);

    const adminMails = getTestMailOutbox().filter((m) =>
      m.subject.includes(`New Confirmed Order - #${orderNumber}`)
    );
    expect(adminMails.length).toBe(2);
  });

  it('3. failed online order does not trigger admin confirmed email', async () => {
    const app = createApp();
    const { cookie, csrfToken } = await createAuthedUser(app, 'customer', 'failbuyer@example.com');
    const product = await seedProduct();

    const createRes = await request(app)
      .post('/api/v1/orders/direct')
      .set('Cookie', cookie)
      .set('x-csrf-token', csrfToken)
      .send({
        fulfillmentType: 'pickup',
        shippingAddress: 'Showroom Pickup — Uttarpara',
        paymentMethod: 'online',
        items: [{ productId: product._id.toString(), quantity: 1 }],
      });

    await request(app)
      .post('/api/v1/payments/razorpay/fail')
      .set('Cookie', cookie)
      .set('x-csrf-token', csrfToken)
      .send({ orderId: createRes.body.data.order.id, reason: 'Declined' });

    expect(await NotificationLog.countDocuments({ eventType: 'admin_order_confirmed' })).toBe(0);
  });

  it('4 & 5. sends admin email after OTP confirmation for COD and Pay at Store', async () => {
    const app = createApp();
    const { cookie, csrfToken } = await createAuthedUser(app, 'customer', 'otpbuyer@example.com');
    const product = await seedProduct(15000, 10);

    for (const method of ['cod', 'pay_at_store'] as const) {
      clearTestMailOutbox();
      const otpReq = await request(app)
        .post('/api/v1/orders/request-confirmation-otp')
        .set('Cookie', cookie)
        .set('x-csrf-token', csrfToken)
        .send({
          fulfillmentType: method === 'pay_at_store' ? 'pickup' : 'pickup',
          shippingAddress: 'Showroom Pickup — Uttarpara',
          paymentMethod: method,
          items: [{ productId: product._id.toString(), quantity: 1 }],
        });
      expect(otpReq.status).toBe(200);
      const confirmationId = otpReq.body.data.confirmationId as string;

      const otpMail = getTestMailOutbox().find((m) => m.to === 'otpbuyer@example.com');
      const otpMatch = otpMail?.text.match(/\b(\d{6})\b/);
      expect(otpMatch).toBeTruthy();

      const confirmRes = await request(app)
        .post('/api/v1/orders/confirm')
        .set('Cookie', cookie)
        .set('x-csrf-token', csrfToken)
        .send({ confirmationId, otp: otpMatch![1] });

      expect(confirmRes.status).toBe(201);
      const orderId = confirmRes.body.data.order.id as string;
      const adminLogs = await NotificationLog.find({ eventType: 'admin_order_confirmed', orderId });
      expect(adminLogs.length).toBe(2);
      expect(adminLogs.every((l) => l.status === 'sent')).toBe(true);
    }
  });

  it('8-14. builds email with complete product/financial/address info, Maps URLs, admin link, and HTML escaping', () => {
    const withCoords = buildGoogleMapsUrl({ lat: 22.6685, lng: 88.3471 });
    expect(withCoords).toBe('https://www.google.com/maps?q=22.6685%2C88.3471');

    const withAddress = buildGoogleMapsUrl({
      shippingAddress: '12 GT Road, Near Station',
      city: 'Uttarpara',
      state: 'West Bengal',
      pincode: '712258',
    });
    expect(withAddress).toContain('https://www.google.com/maps/search/?api=1&query=');
    expect(withAddress).toContain('Uttarpara');

    const built = buildAdminOrderEmailContent({
      orderId: '507f1f77bcf86cd799439011',
      orderNumber: 'ST-777001',
      createdAt: new Date('2026-12-20T01:00:00Z'),
      customerName: '<script>alert("xss")</script> Rahul',
      customerEmail: 'rahul@example.com',
      customerPhone: '9876543210',
      status: 'placed',
      paymentMethod: 'online',
      paymentMethodDetail: 'upi',
      paymentStatus: 'paid',
      razorpayPaymentId: 'pay_test_777',
      fulfillmentType: 'delivery',
      shippingAddress: '42 Main Road <b>Block A</b>',
      city: 'Uttarpara',
      state: 'West Bengal',
      pincode: '712258',
      lat: 22.6685,
      lng: 88.3471,
      subtotal: 50000,
      discount: 5000,
      couponCode: 'SAVE5K',
      gstAmount: 6864,
      gstRatePercent: 18,
      gstInclusive: true,
      shipping: 0,
      grandTotal: 45000,
      items: [
        {
          productId: '507f1f77bcf86cd799439022',
          sku: 'APL-16PRO',
          name: 'iPhone 16 Pro',
          quantity: 1,
          unitPrice: 50000,
          lineTotal: 50000,
        },
      ],
    });

    expect(built.subject).toBe('New Confirmed Order - #ST-777001');
    expect(built.html).toContain('iPhone 16 Pro');
    expect(built.html).toContain('APL-16PRO');
    expect(built.html).toContain('SAVE5K');
    expect(built.html).toContain('45,000');
    expect(built.html).toContain('22.6685%2C88.3471');
    expect(built.html).toContain('/admin?tab=orders&amp;orderId=507f1f77bcf86cd799439011');
    expect(built.html).not.toContain('<script>');
    expect(built.html).toContain('&lt;script&gt;');
  });

  it('15. resolves fallback SUPER_ADMIN_EMAIL and handles empty config safely', () => {
    env.ADMIN_ORDER_EMAILS = '';
    env.SUPER_ADMIN_EMAIL = 'owner-fallback@saitronics.test';
    expect(resolveAdminOrderRecipients()).toEqual(['owner-fallback@saitronics.test']);

    env.ADMIN_ORDER_EMAILS = '';
    env.SUPER_ADMIN_EMAIL = '';
    expect(resolveAdminOrderRecipients()).toEqual([]);
  });

  it('16, 17, 18. SMTP failure does not break order confirmation, retries succeed, and no duplicates occur', async () => {
    const app = createApp();
    const { cookie, csrfToken } = await createAuthedUser(app, 'customer', 'retry@example.com');
    const product = await seedProduct(25000, 5);

    const createRes = await request(app)
      .post('/api/v1/orders/direct')
      .set('Cookie', cookie)
      .set('x-csrf-token', csrfToken)
      .send({
        fulfillmentType: 'pickup',
        shippingAddress: 'Showroom Pickup — Uttarpara',
        paymentMethod: 'online',
        items: [{ productId: product._id.toString(), quantity: 1 }],
      });

    const orderId = createRes.body.data.order.id as string;
    const rzpOrderId = createRes.body.data.razorpay.razorpayOrderId as string;
    const paymentId = 'pay_smtp_fail_001';
    const sig = computeRazorpaySignature(rzpOrderId, paymentId, MOCK_RAZORPAY_SECRET);

    const sendSpy = vi.spyOn(emailChannel, 'send').mockResolvedValue({
      delivered: false,
      status: 'failed',
      mode: 'live',
      attempts: 1,
      error: 'Temporary SMTP 421',
    });

    const verifyRes = await request(app)
      .post('/api/v1/payments/razorpay/verify')
      .set('Cookie', cookie)
      .set('x-csrf-token', csrfToken)
      .send({
        orderId,
        razorpayOrderId: rzpOrderId,
        razorpayPaymentId: paymentId,
        razorpaySignature: sig,
      });

    // Payment confirmation MUST succeed even though SMTP failed
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.order.paymentStatus).toBe('paid');

    const failedLogs = await NotificationLog.find({ eventType: 'admin_order_confirmed', orderId });
    expect(failedLogs.length).toBe(2);
    expect(failedLogs.every((l) => l.status === 'failed')).toBe(true);

    // Simulate backoff elapsed and SMTP recovering
    await NotificationLog.updateMany(
      { eventType: 'admin_order_confirmed', orderId },
      { $set: { nextRetryAt: new Date(Date.now() - 1000) } }
    );
    sendSpy.mockResolvedValue({
      delivered: true,
      status: 'delivered',
      mode: 'live',
      attempts: 1,
      messageId: '<msg-recovered@titan.email>',
    });

    const retriedCount = await processPendingAdminOrderNotifications();
    expect(retriedCount).toBe(2);

    const recoveredLogs = await NotificationLog.find({ eventType: 'admin_order_confirmed', orderId });
    expect(recoveredLogs.every((l) => l.status === 'sent')).toBe(true);

    // Calling sweeper again does NOT resend
    expect(await processPendingAdminOrderNotifications()).toBe(0);
  });

  it('protects POST /admin/notifications/test-email for Owner/Manager only', async () => {
    const app = createApp();
    const customer = await createAuthedUser(app, 'customer', 'cust-denied@example.com');
    const owner = await createAuthedUser(app, 'owner', 'owner-ok@example.com');

    const denied = await request(app)
      .post('/api/v1/admin/notifications/test-email')
      .set('Cookie', customer.cookie)
      .set('x-csrf-token', customer.csrfToken);
    expect(denied.status).toBe(403);

    const allowed = await request(app)
      .post('/api/v1/admin/notifications/test-email')
      .set('Cookie', owner.cookie)
      .set('x-csrf-token', owner.csrfToken);
    expect(allowed.status).toBe(200);
    expect(allowed.body.data.recipients).toEqual([
      'admin1@saitronics.test',
      'orders@saitronics.test',
    ]);
  });
});
