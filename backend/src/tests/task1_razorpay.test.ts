import crypto from 'crypto';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app';
import { env } from '../config/env';
import { AUTH_COOKIE_NAME } from '../middleware/auth';
import { Coupon } from '../models/Coupon';
import { NotificationLog } from '../models/NotificationLog';
import { Order } from '../models/Order';
import { PaymentEvent } from '../models/PaymentEvent';
import { Product } from '../models/Product';
import { User } from '../models/User';
import { hashPassword, signAuthToken } from '../services/auth.service';
import { clearTestMailOutbox, getTestMailOutbox } from '../services/mail.service';
import { getCheckoutConfig, releaseExpiredReservations } from '../services/order.service';
import {
  computeRazorpaySignature,
  computeWebhookSignature,
  MOCK_RAZORPAY_SECRET,
} from '../services/payment.service';

async function createCustomerAgent(app: ReturnType<typeof createApp>, email = 'buyer@example.com') {
  const passwordHash = await hashPassword('SecurePass123!');
  const user = await User.create({
    name: 'Test Buyer',
    email,
    phone: '9876543210',
    passwordHash,
    role: 'customer',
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

async function seedProduct(overrides: Partial<{ price: number; stockCount: number }> = {}) {
  return Product.create({
    name: 'Razorpay Audit Phone',
    slug: `razorpay-audit-phone-${crypto.randomBytes(3).toString('hex')}`,
    brand: 'Apple',
    category: 'Smartphones',
    price: overrides.price ?? 50000,
    inStock: true,
    stockCount: overrides.stockCount ?? 10,
    reservedCount: 0,
    status: 'published',
    description: 'Test phone',
    shortDescription: 'Test phone',
    images: [{ id: '1', url: '/test.webp', alt: 'Test', angle: 'front' }],
    variants: [],
  });
}

function buildDirectPayload(productId: string, overrides: Record<string, unknown> = {}) {
  return {
    customerName: 'Test Buyer',
    customerEmail: 'buyer@example.com',
    customerPhone: '9876543210',
    fulfillmentType: 'pickup',
    shippingAddress: 'Showroom Pickup — Uttarpara',
    paymentMethod: 'upi',
    items: [{ productId, quantity: 1 }],
    ...overrides,
  };
}

describe('Task 1: Razorpay End-to-End Audit & Fixes (Mocked Gateway)', () => {
  const origNodeEnv = env.NODE_ENV;
  const origRzpId = env.RAZORPAY_KEY_ID;
  const origRzpSecret = env.RAZORPAY_KEY_SECRET;
  const origRzpWh = env.RAZORPAY_WEBHOOK_SECRET;
  const origRzpConfigured = env.integrations.razorpayConfigured;

  beforeEach(async () => {
    // Ensure automated tests never hit live/external Razorpay API unless explicitly mocked
    env.NODE_ENV = 'test';
    env.RAZORPAY_KEY_ID = '';
    env.RAZORPAY_KEY_SECRET = '';
    env.RAZORPAY_WEBHOOK_SECRET = '';
    env.integrations.razorpayConfigured = false;
    clearTestMailOutbox();
    await Promise.all([
      User.deleteMany({}),
      Product.deleteMany({}),
      Order.deleteMany({}),
      PaymentEvent.deleteMany({}),
      Coupon.deleteMany({}),
      NotificationLog.deleteMany({}),
    ]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    env.NODE_ENV = origNodeEnv;
    env.RAZORPAY_KEY_ID = origRzpId;
    env.RAZORPAY_KEY_SECRET = origRzpSecret;
    env.RAZORPAY_WEBHOOK_SECRET = origRzpWh;
    env.integrations.razorpayConfigured = origRzpConfigured;
  });

  it('1 & 12. accepts valid Razorpay signature and commits stock deduction exactly once', async () => {
    const app = createApp();
    const { cookie, csrfToken } = await createCustomerAgent(app);
    const product = await seedProduct({ price: 25000, stockCount: 5 });

    const createRes = await request(app)
      .post('/api/v1/orders/direct')
      .set('Cookie', cookie)
      .set('x-csrf-token', csrfToken)
      .send(buildDirectPayload(product._id.toString()));

    expect(createRes.status).toBe(201);
    const orderId = createRes.body.data.order.id as string;
    const rzpOrderId = createRes.body.data.razorpay.razorpayOrderId as string;
    const paymentId = 'pay_valid_001';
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
        method: 'upi',
      });

    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.order.paymentStatus).toBe('paid');
    expect(verifyRes.body.data.order.status).toBe('placed');

    const freshProduct = await Product.findById(product._id);
    expect(freshProduct?.stockCount).toBe(4);
    expect(freshProduct?.reservedCount).toBe(0);
  });

  it('2. rejects invalid Razorpay signature and never marks order paid', async () => {
    const app = createApp();
    const { cookie, csrfToken } = await createCustomerAgent(app);
    const product = await seedProduct();

    const createRes = await request(app)
      .post('/api/v1/orders/direct')
      .set('Cookie', cookie)
      .set('x-csrf-token', csrfToken)
      .send(buildDirectPayload(product._id.toString()));

    const orderId = createRes.body.data.order.id as string;
    const rzpOrderId = createRes.body.data.razorpay.razorpayOrderId as string;

    const verifyRes = await request(app)
      .post('/api/v1/payments/razorpay/verify')
      .set('Cookie', cookie)
      .set('x-csrf-token', csrfToken)
      .send({
        orderId,
        razorpayOrderId: rzpOrderId,
        razorpayPaymentId: 'pay_tampered_001',
        razorpaySignature: 'a'.repeat(64),
      });

    expect(verifyRes.status).toBe(400);
    expect(verifyRes.body.error.code).toBe('INVALID_PAYMENT_SIGNATURE');

    const order = await Order.findById(orderId);
    expect(order?.paymentStatus).toBe('pending');
    expect(order?.status).toBe('pending_payment');
  });

  it('3. ignores tampered browser-submitted amount and unit prices', async () => {
    const app = createApp();
    const { cookie, csrfToken } = await createCustomerAgent(app);
    const product = await seedProduct({ price: 42000, stockCount: 5 });

    const createRes = await request(app)
      .post('/api/v1/orders/direct')
      .set('Cookie', cookie)
      .set('x-csrf-token', csrfToken)
      .send(
        buildDirectPayload(product._id.toString(), {
          grandTotal: 1,
          total: 1,
          subtotal: 1,
          amount: 100,
          items: [{ productId: product._id.toString(), quantity: 2, unitPrice: 1, price: 1 }],
        })
      );

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.order.grandTotal).toBe(84000);
    expect(createRes.body.data.razorpay.amountPaise).toBe(8400000);
  });

  it('4. rejects verification with incorrect Razorpay order ID', async () => {
    const app = createApp();
    const { cookie, csrfToken } = await createCustomerAgent(app);
    const product = await seedProduct();

    const createRes = await request(app)
      .post('/api/v1/orders/direct')
      .set('Cookie', cookie)
      .set('x-csrf-token', csrfToken)
      .send(buildDirectPayload(product._id.toString()));

    const orderId = createRes.body.data.order.id as string;
    const wrongRzpOrderId = 'order_wrong_999';
    const paymentId = 'pay_wrong_order';
    const sig = computeRazorpaySignature(wrongRzpOrderId, paymentId, MOCK_RAZORPAY_SECRET);

    const verifyRes = await request(app)
      .post('/api/v1/payments/razorpay/verify')
      .set('Cookie', cookie)
      .set('x-csrf-token', csrfToken)
      .send({
        orderId,
        razorpayOrderId: wrongRzpOrderId,
        razorpayPaymentId: paymentId,
        razorpaySignature: sig,
      });

    expect(verifyRes.status).toBe(400);
    expect(verifyRes.body.error.code).toBe('RAZORPAY_ORDER_MISMATCH');
  });

  it('5 & 6. handles duplicate payment verification and duplicate webhooks idempotently', async () => {
    env.RAZORPAY_WEBHOOK_SECRET = 'wh_test_secret';
    const app = createApp();
    const { cookie, csrfToken } = await createCustomerAgent(app);
    const product = await seedProduct({ price: 30000, stockCount: 5 });

    const createRes = await request(app)
      .post('/api/v1/orders/direct')
      .set('Cookie', cookie)
      .set('x-csrf-token', csrfToken)
      .send(buildDirectPayload(product._id.toString()));

    const orderId = createRes.body.data.order.id as string;
    const rzpOrderId = createRes.body.data.razorpay.razorpayOrderId as string;
    const paymentId = 'pay_dup_001';
    const sig = computeRazorpaySignature(rzpOrderId, paymentId, MOCK_RAZORPAY_SECRET);

    const firstVerify = await request(app)
      .post('/api/v1/payments/razorpay/verify')
      .set('Cookie', cookie)
      .set('x-csrf-token', csrfToken)
      .send({
        orderId,
        razorpayOrderId: rzpOrderId,
        razorpayPaymentId: paymentId,
        razorpaySignature: sig,
      });
    expect(firstVerify.status).toBe(200);
    expect(firstVerify.body.data.alreadyProcessed).toBe(false);

    const secondVerify = await request(app)
      .post('/api/v1/payments/razorpay/verify')
      .set('Cookie', cookie)
      .set('x-csrf-token', csrfToken)
      .send({
        orderId,
        razorpayOrderId: rzpOrderId,
        razorpayPaymentId: paymentId,
        razorpaySignature: sig,
      });
    expect(secondVerify.status).toBe(200);
    expect(secondVerify.body.data.alreadyProcessed).toBe(true);

    const webhookPayload = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: paymentId,
            order_id: rzpOrderId,
            amount: 3000000,
            currency: 'INR',
            method: 'upi',
            status: 'captured',
          },
        },
      },
    });
    const whSig = computeWebhookSignature(Buffer.from(webhookPayload, 'utf8'), 'wh_test_secret');

    const wh1 = await request(app)
      .post('/api/v1/payments/razorpay/webhook')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', whSig)
      .set('x-razorpay-event-id', 'evt_dup_001')
      .send(webhookPayload);
    expect(wh1.status).toBe(200);
    expect(wh1.body.data.duplicate).toBe(true);

    const wh2 = await request(app)
      .post('/api/v1/payments/razorpay/webhook')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', whSig)
      .set('x-razorpay-event-id', 'evt_dup_001')
      .send(webhookPayload);
    expect(wh2.status).toBe(200);
    expect(wh2.body.data.duplicate).toBe(true);

    const freshProduct = await Product.findById(product._id);
    expect(freshProduct?.stockCount).toBe(4);
    const customerConfirmEmails = getTestMailOutbox().filter((m) =>
      m.subject.startsWith('Payment Confirmed for Order #')
    );
    expect(customerConfirmEmails.length).toBe(1);
    const adminConfirmEmails = getTestMailOutbox().filter((m) =>
      m.subject.startsWith('New Confirmed Order - #')
    );
    expect(adminConfirmEmails.length).toBeLessThanOrEqual(1);
  });

  it('7. rejects invalid webhook signature', async () => {
    env.RAZORPAY_WEBHOOK_SECRET = 'wh_real_secret';
    const app = createApp();
    const rawJson = JSON.stringify({ event: 'payment.captured', payload: {} });

    const res = await request(app)
      .post('/api/v1/payments/razorpay/webhook')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', 'bad_sig_hex')
      .send(rawJson);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_WEBHOOK_SIGNATURE');
  });

  it('8 & 11. records payment failure atomically and releases reserved inventory once', async () => {
    const app = createApp();
    const { cookie, csrfToken } = await createCustomerAgent(app);
    const product = await seedProduct({ price: 20000, stockCount: 5 });

    const createRes = await request(app)
      .post('/api/v1/orders/direct')
      .set('Cookie', cookie)
      .set('x-csrf-token', csrfToken)
      .send(buildDirectPayload(product._id.toString()));

    const orderId = createRes.body.data.order.id as string;
    expect((await Product.findById(product._id))?.stockCount).toBe(4);

    const fail1 = await request(app)
      .post('/api/v1/payments/razorpay/fail')
      .set('Cookie', cookie)
      .set('x-csrf-token', csrfToken)
      .send({ orderId, reason: 'Insufficient funds' });
    expect(fail1.status).toBe(200);
    expect(fail1.body.data.order.paymentStatus).toBe('failed');
    expect(fail1.body.data.order.status).toBe('cancelled');

    const fail2 = await request(app)
      .post('/api/v1/payments/razorpay/fail')
      .set('Cookie', cookie)
      .set('x-csrf-token', csrfToken)
      .send({ orderId, reason: 'Duplicate failure' });
    expect(fail2.status).toBe(200);

    const freshProduct = await Product.findById(product._id);
    expect(freshProduct?.stockCount).toBe(5);
    expect(freshProduct?.reservedCount).toBe(0);
  });

  it('9 & 10. keeps abandoned checkout pending until expiration, then releases inventory', async () => {
    const app = createApp();
    const { cookie, csrfToken } = await createCustomerAgent(app);
    const product = await seedProduct({ price: 15000, stockCount: 3 });

    const createRes = await request(app)
      .post('/api/v1/orders/direct')
      .set('Cookie', cookie)
      .set('x-csrf-token', csrfToken)
      .send(buildDirectPayload(product._id.toString()));

    const orderId = createRes.body.data.order.id as string;
    expect((await Order.findById(orderId))?.status).toBe('pending_payment');
    expect((await Product.findById(product._id))?.stockCount).toBe(2);

    // Before expiry, releaseExpiredReservations does nothing
    const releasedEarly = await releaseExpiredReservations();
    expect(releasedEarly).toBe(0);
    expect((await Order.findById(orderId))?.status).toBe('pending_payment');

    // Simulate 15+ minutes passing
    await Order.updateOne(
      { _id: orderId },
      { $set: { reservationExpiresAt: new Date(Date.now() - 1000) } }
    );
    const released = await releaseExpiredReservations();
    expect(released).toBe(1);

    const expiredOrder = await Order.findById(orderId);
    expect(expiredOrder?.status).toBe('cancelled');
    expect(expiredOrder?.paymentStatus).toBe('failed');
    expect((await Product.findById(product._id))?.stockCount).toBe(3);
  });

  it('13 & 14. cleans up failed Razorpay order creation and retries cleanly without duplicates', async () => {
    env.RAZORPAY_KEY_ID = 'rzp_test_fake_id';
    env.RAZORPAY_KEY_SECRET = 'rzp_test_fake_secret';
    env.integrations.razorpayConfigured = true;

    const app = createApp();
    const { cookie, csrfToken } = await createCustomerAgent(app);
    const product = await seedProduct({ price: 18000, stockCount: 4 });

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: { description: 'Gateway timeout' } }), {
          status: 502,
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: 'order_rzp_retry_ok' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );

    const failRes = await request(app)
      .post('/api/v1/orders/direct')
      .set('Cookie', cookie)
      .set('x-csrf-token', csrfToken)
      .send(buildDirectPayload(product._id.toString()));

    expect(failRes.status).toBe(502);
    expect((await Product.findById(product._id))?.stockCount).toBe(4);
    const failedOrders = await Order.find({ status: 'pending_payment' });
    expect(failedOrders.length).toBe(0);

    const retryRes = await request(app)
      .post('/api/v1/orders/direct')
      .set('Cookie', cookie)
      .set('x-csrf-token', csrfToken)
      .send(buildDirectPayload(product._id.toString()));

    expect(retryRes.status).toBe(201);
    expect(retryRes.body.data.razorpay.razorpayOrderId).toBe('order_rzp_retry_ok');
    expect((await Product.findById(product._id))?.stockCount).toBe(3);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it('15. reuses matching pending order, but creates a new order when customer details change', async () => {
    const app = createApp();
    const { cookie, csrfToken } = await createCustomerAgent(app);
    const product = await seedProduct({ price: 12000, stockCount: 5 });

    const first = await request(app)
      .post('/api/v1/orders/direct')
      .set('Cookie', cookie)
      .set('x-csrf-token', csrfToken)
      .send(buildDirectPayload(product._id.toString()));
    expect(first.status).toBe(201);

    // Exact same details -> safely reuses existing pending order
    const sameRetry = await request(app)
      .post('/api/v1/orders/direct')
      .set('Cookie', cookie)
      .set('x-csrf-token', csrfToken)
      .send(buildDirectPayload(product._id.toString()));
    expect(sameRetry.status).toBe(200);
    expect(sameRetry.body.data.reused).toBe(true);
    expect(sameRetry.body.data.order.id).toBe(first.body.data.order.id);

    // Changed customer phone -> must NOT reuse old pending order
    const changed = await request(app)
      .post('/api/v1/orders/direct')
      .set('Cookie', cookie)
      .set('x-csrf-token', csrfToken)
      .send(
        buildDirectPayload(product._id.toString(), {
          customerPhone: '9999900000',
        })
      );
    expect(changed.status).toBe(201);
    expect(changed.body.data.order.id).not.toBe(first.body.data.order.id);
    expect(changed.body.data.order.customerPhone).toBe('9999900000');
  });

  it('16. enforces rate limiting on POST /orders/direct', async () => {
    const app = createApp({ directOrderMax: 2 });
    const { cookie, csrfToken } = await createCustomerAgent(app);
    const product = await seedProduct({ price: 10000, stockCount: 10 });

    const r1 = await request(app)
      .post('/api/v1/orders/direct')
      .set('Cookie', cookie)
      .set('x-csrf-token', csrfToken)
      .send(buildDirectPayload(product._id.toString()));
    const r2 = await request(app)
      .post('/api/v1/orders/direct')
      .set('Cookie', cookie)
      .set('x-csrf-token', csrfToken)
      .send(buildDirectPayload(product._id.toString()));
    const r3 = await request(app)
      .post('/api/v1/orders/direct')
      .set('Cookie', cookie)
      .set('x-csrf-token', csrfToken)
      .send(buildDirectPayload(product._id.toString()));

    expect([200, 201]).toContain(r1.status);
    expect([200, 201]).toContain(r2.status);
    expect(r3.status).toBe(429);
    expect(r3.body.error.code).toBe('RATE_LIMIT_EXCEEDED');
  });

  it('17. protects against mock payment mode in production', async () => {
    env.NODE_ENV = 'production';
    env.RAZORPAY_KEY_ID = '';
    env.RAZORPAY_KEY_SECRET = '';
    env.integrations.razorpayConfigured = false;

    const cfg = await getCheckoutConfig();
    expect(cfg.razorpayMode).toBe('unconfigured');
    expect(cfg.razorpayKeyId).toBe('');

    const app = createApp();
    const { cookie, csrfToken } = await createCustomerAgent(app);
    const product = await seedProduct();

    const mockRes = await request(app)
      .post('/api/v1/payments/razorpay/mock-complete')
      .set('Cookie', cookie)
      .set('x-csrf-token', csrfToken)
      .send({ orderId: product._id.toString(), method: 'upi' });
    expect(mockRes.status).toBe(403);
    expect(mockRes.body.error.code).toBe('MOCK_DISABLED');
  });
});
