import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app';
import { env } from '../config/env';
import { Coupon } from '../models/Coupon';
import { Order } from '../models/Order';
import { PaymentEvent } from '../models/PaymentEvent';
import { Product } from '../models/Product';
import { User, UserRole } from '../models/User';
import { seedOwnerFromEnv } from '../seed/seedOwner';
import {
  hashPassword,
  hashResetToken,
  signAuthToken,
  verifyPassword,
} from '../services/auth.service';
import { clearTestMailOutbox } from '../services/mail.service';
import { cancelCustomerOrder } from '../services/order.service';
import {
  computeRazorpaySignature,
  computeWebhookSignature,
  MOCK_RAZORPAY_SECRET,
} from '../services/payment.service';
import { AUTH_COOKIE_NAME } from '../middleware/auth';

async function createAuthedAgent(
  app: ReturnType<typeof createApp>,
  userData: { name: string; email: string; role: UserRole; password?: string }
) {
  const passwordHash = await hashPassword(userData.password || 'SecurePass123!');
  const user = await User.create({
    name: userData.name,
    email: userData.email,
    passwordHash,
    role: userData.role,
    isActive: true,
    isEmailVerified: true,
    tokenVersion: 0,
  });

  const token = signAuthToken(user._id.toString(), user.role, user.tokenVersion);
  const cookieHeader = `${AUTH_COOKIE_NAME}=${token}`;
  const csrfRes = await request(app).get('/api/v1/auth/csrf-token').set('Cookie', cookieHeader);
  const csrfToken = csrfRes.body.data.csrfToken as string;
  const setCookies = (csrfRes.headers['set-cookie'] || []) as string[];
  const csrfCookiePair = setCookies.map((c) => c.split(';')[0]).find((c) => c.startsWith('saitronics_csrf='));
  const combinedCookies = csrfCookiePair ? `${cookieHeader}; ${csrfCookiePair}` : cookieHeader;

  return { user, token, cookieHeader, combinedCookies, csrfToken };
}

describe('Phase 10: Master Security, Concurrency, Validation & RBAC Regression Suite', () => {
  const origNodeEnv = env.NODE_ENV;
  const origRzpId = env.RAZORPAY_KEY_ID;
  const origRzpSecret = env.RAZORPAY_KEY_SECRET;
  const origRzpWh = env.RAZORPAY_WEBHOOK_SECRET;
  const origRzpConfigured = env.integrations.razorpayConfigured;
  const origAdminEmail = env.SUPER_ADMIN_EMAIL;
  const origAdminPass = env.SUPER_ADMIN_PASSWORD;

  beforeEach(async () => {
    clearTestMailOutbox();
    await Promise.all([
      User.deleteMany({}),
      Product.deleteMany({}),
      Order.deleteMany({}),
      PaymentEvent.deleteMany({}),
      Coupon.deleteMany({}),
    ]);
  });

  afterEach(() => {
    env.NODE_ENV = origNodeEnv;
    env.RAZORPAY_KEY_ID = origRzpId;
    env.RAZORPAY_KEY_SECRET = origRzpSecret;
    env.RAZORPAY_WEBHOOK_SECRET = origRzpWh;
    env.integrations.razorpayConfigured = origRzpConfigured;
    env.SUPER_ADMIN_EMAIL = origAdminEmail;
    env.SUPER_ADMIN_PASSWORD = origAdminPass;
  });

  it('fails closed in production when RAZORPAY_WEBHOOK_SECRET or keys are missing and exempts trailing-slash webhook URL', async () => {
    const app = createApp();

    // Even with trailing slash, CSRF middleware must NOT reject webhook with 403
    env.RAZORPAY_WEBHOOK_SECRET = 'test_wh_secret';
    const rawJson = JSON.stringify({ event: 'payment.captured', payload: {} });
    const rawBody = Buffer.from(rawJson, 'utf8');
    const validSig = computeWebhookSignature(rawBody, 'test_wh_secret');

    const trailingRes = await request(app)
      .post('/api/v1/payments/razorpay/webhook/')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', validSig)
      .send(rawJson);
    expect(trailingRes.status).toBe(200);
    expect(trailingRes.body.data.ignored).toBe(true);

    // Production without webhook secret -> 503 WEBHOOK_NOT_CONFIGURED (never accepts mock secret)
    env.NODE_ENV = 'production';
    env.RAZORPAY_WEBHOOK_SECRET = '';
    const mockForgedSig = computeWebhookSignature(rawBody, 'saitronics_mock_webhook_secret');
    const prodWebhookRes = await request(app)
      .post('/api/v1/payments/razorpay/webhook')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', mockForgedSig)
      .send(rawJson);
    expect(prodWebhookRes.status).toBe(503);
    expect(prodWebhookRes.body.error.code).toBe('WEBHOOK_NOT_CONFIGURED');

    // Production without Razorpay keys rejects mock order creation -> 503
    const cust = await createAuthedAgent(app, {
      name: 'Prod Buyer',
      email: 'prodbuyer@example.com',
      role: 'customer',
    });
    const prodDoc = await Product.create({
      name: 'Regression Phone',
      slug: 'regression-phone',
      brand: 'Apple',
      category: 'smartphones',
      price: 50000,
      stockCount: 5,
      reservedCount: 1,
      inStock: true,
      status: 'published',
      description: 'Test phone',
      shortDescription: 'Test phone',
    });
    const order = await Order.create({
      orderNumber: 'ST-910001',
      userId: cust.user._id,
      customerName: cust.user.name,
      customerEmail: cust.user.email,
      customerPhone: '9831000001',
      fulfillmentType: 'delivery',
      shippingAddress: 'Uttarpara',
      items: [
        {
          productId: prodDoc._id,
          slug: prodDoc.slug,
          name: prodDoc.name,
          brand: prodDoc.brand,
          image: '/p.webp',
          unitPrice: 50000,
          quantity: 1,
          lineTotal: 50000,
        },
      ],
      subtotal: 50000,
      taxableAmount: 42373,
      gstAmount: 7627,
      gstRatePercent: 18,
      gstInclusive: true,
      discount: 0,
      shipping: 0,
      grandTotal: 50000,
      status: 'pending_payment',
      paymentMethod: 'upi',
      paymentStatus: 'pending',
      stockReserved: true,
      stockReleased: false,
      reservationExpiresAt: new Date(Date.now() + 10 * 60 * 1000),
      timeline: [],
    });

    env.integrations.razorpayConfigured = false;
    const initRes = await request(app)
      .post('/api/v1/payments/razorpay/create-order')
      .set('Cookie', cust.combinedCookies)
      .set('X-CSRF-Token', cust.csrfToken)
      .send({ orderId: order._id.toString() });
    expect(initRes.status).toBe(503);
    expect(initRes.body.error.code).toBe('PAYMENT_NOT_CONFIGURED');
  });

  it('prevents concurrent client-verify and webhook from double-decrementing reservedCount', async () => {
    const app = createApp();
    env.NODE_ENV = 'test';
    env.RAZORPAY_WEBHOOK_SECRET = 'wh_concurrent_secret';
    env.integrations.razorpayConfigured = false;

    const cust = await createAuthedAgent(app, {
      name: 'Race Buyer',
      email: 'race@example.com',
      role: 'customer',
    });

    const prod = await Product.create({
      name: 'Concurrent Reserve Phone',
      slug: 'concurrent-reserve-phone',
      brand: 'Samsung',
      category: 'smartphones',
      price: 60000,
      stockCount: 8,
      reservedCount: 2,
      inStock: true,
      status: 'published',
      description: 'Concurrency test',
      shortDescription: 'Concurrency test',
    });

    const rzpOrderId = 'order_mock_concurrent_1';
    const rzpPaymentId = 'pay_mock_concurrent_1';
    const order = await Order.create({
      orderNumber: 'ST-910002',
      userId: cust.user._id,
      customerName: cust.user.name,
      customerEmail: cust.user.email,
      customerPhone: '9831000002',
      fulfillmentType: 'delivery',
      shippingAddress: 'Uttarpara',
      items: [
        {
          productId: prod._id,
          slug: prod.slug,
          name: prod.name,
          brand: prod.brand,
          image: '/p.webp',
          unitPrice: 60000,
          quantity: 2,
          lineTotal: 120000,
        },
      ],
      subtotal: 120000,
      taxableAmount: 101695,
      gstAmount: 18305,
      gstRatePercent: 18,
      gstInclusive: true,
      discount: 0,
      shipping: 0,
      grandTotal: 120000,
      status: 'pending_payment',
      paymentMethod: 'upi',
      paymentStatus: 'pending',
      razorpayOrderId: rzpOrderId,
      stockReserved: true,
      stockReleased: false,
      reservationExpiresAt: new Date(Date.now() + 10 * 60 * 1000),
      timeline: [],
    });

    const clientSig = computeRazorpaySignature(rzpOrderId, rzpPaymentId, MOCK_RAZORPAY_SECRET);
    const whJson = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: { entity: { id: rzpPaymentId, order_id: rzpOrderId, method: 'upi' } },
      },
    });
    const whBody = Buffer.from(whJson, 'utf8');
    const whSig = computeWebhookSignature(whBody, 'wh_concurrent_secret');

    const [clientRes, whRes] = await Promise.all([
      request(app)
        .post('/api/v1/payments/razorpay/verify')
        .set('Cookie', cust.combinedCookies)
        .set('X-CSRF-Token', cust.csrfToken)
        .send({
          orderId: order._id.toString(),
          razorpayOrderId: rzpOrderId,
          razorpayPaymentId: rzpPaymentId,
          razorpaySignature: clientSig,
          method: 'upi',
        }),
      request(app)
        .post('/api/v1/payments/razorpay/webhook')
        .set('Content-Type', 'application/json')
        .set('x-razorpay-signature', whSig)
        .send(whJson),
    ]);

    expect(clientRes.status).toBe(200);
    expect(whRes.status).toBe(200);

    const updatedProd = await Product.findById(prod._id);
    // Must decrement by 2 only once (from 2 -> 0), never 4!
    expect(updatedProd?.reservedCount).toBe(0);
    expect(updatedProd?.stockCount).toBe(8);
  });

  it('invalidates prior JWTs immediately on logout and password reset', async () => {
    const app = createApp();
    const cust = await createAuthedAgent(app, {
      name: 'Token Buyer',
      email: 'tokens@example.com',
      role: 'customer',
    });

    const beforeLogout = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', cust.cookieHeader);
    expect(beforeLogout.status).toBe(200);

    // Logout increments tokenVersion in DB
    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Cookie', cust.combinedCookies)
      .set('X-CSRF-Token', cust.csrfToken);
    expect(logoutRes.status).toBe(200);

    // Replaying previously captured cookie fails with 401
    const afterLogout = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', cust.cookieHeader);
    expect(afterLogout.status).toBe(401);

    // Re-login & test password reset revocation
    const cust2 = await createAuthedAgent(app, {
      name: 'Reset Buyer',
      email: 'resetrev@example.com',
      role: 'customer',
    });
    const rawReset = 'a'.repeat(48);
    await User.findByIdAndUpdate(cust2.user._id, {
      $set: {
        resetTokenHash: hashResetToken(rawReset),
        resetTokenExpiresAt: new Date(Date.now() + 15 * 60 * 1000),
      },
    });

    const resetRes = await request(app)
      .post('/api/v1/auth/reset-password')
      .set('Cookie', cust2.combinedCookies)
      .set('X-CSRF-Token', cust2.csrfToken)
      .send({ token: rawReset, password: 'NewStrongPassword123!' });
    expect(resetRes.status).toBe(200);

    const replayAfterReset = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', cust2.cookieHeader);
    expect(replayAfterReset.status).toBe(401);
  });

  it('does not overwrite existing owner password on normal seedOwnerFromEnv startup', async () => {
    env.SUPER_ADMIN_EMAIL = 'owner@saitronics.com';
    env.SUPER_ADMIN_PASSWORD = 'InitialOwnerPassword1!';

    const created = await seedOwnerFromEnv();
    expect(created).toBe(true);

    const owner = await User.findOne({ email: 'owner@saitronics.com' }).select('+passwordHash');
    expect(owner).not.toBeNull();
    owner!.passwordHash = await hashPassword('RotatedOwnerPassword9!');
    await owner!.save();

    // Subsequent startup call must preserve rotated password
    const secondRun = await seedOwnerFromEnv();
    expect(secondRun).toBe(false);

    const reloaded = await User.findOne({ email: 'owner@saitronics.com' }).select('+passwordHash');
    expect(await verifyPassword('RotatedOwnerPassword9!', reloaded!.passwordHash)).toBe(true);
    expect(await verifyPassword('InitialOwnerPassword1!', reloaded!.passwordHash)).toBe(false);
  });

  it('enforces coupon percentage limits, restores usage on cancellation, blocks staff refunds, serves nonce CSP invoice, and validates CMS/catalog URLs', async () => {
    const app = createApp();
    const staff = await createAuthedAgent(app, {
      name: 'Desk Staff',
      email: 'desk@saitronics.com',
      role: 'order_staff',
    });
    const manager = await createAuthedAgent(app, {
      name: 'Store Manager',
      email: 'mgr@saitronics.com',
      role: 'manager',
    });
    const cust = await createAuthedAgent(app, {
      name: 'Alice',
      email: 'alice@example.com',
      role: 'customer',
    });

    // Percentage > 100 rejected
    const badCouponRes = await request(app)
      .post('/api/v1/admin/coupons')
      .set('Cookie', manager.combinedCookies)
      .set('X-CSRF-Token', manager.csrfToken)
      .send({
        code: 'OVER100',
        type: 'percentage',
        value: 150,
        startDate: '2026-01-01',
        endDate: '2026-12-31',
      });
    expect(badCouponRes.status).toBe(400);

    // Unsafe javascript: URL in CMS announcement rejected
    const xssCmsRes = await request(app)
      .patch('/api/v1/admin/cms/announcement')
      .set('Cookie', manager.combinedCookies)
      .set('X-CSRF-Token', manager.csrfToken)
      .send({ text: 'Promo', link: 'javascript:alert(1)' });
    expect(xssCmsRes.status).toBe(400);

    // Invalid ID in compareProducts returns 400 INVALID_ID
    const cmpRes = await request(app).get('/api/v1/products/compare?ids=not-an-objectid');
    expect(cmpRes.status).toBe(400);
    expect(cmpRes.body.error.code).toBe('INVALID_ID');

    // Draft product reviews return 404 publicly
    const draftProd = await Product.create({
      name: 'Hidden Draft Phone',
      slug: 'hidden-draft-phone',
      brand: 'Apple',
      category: 'smartphones',
      price: 90000,
      stockCount: 5,
      inStock: true,
      status: 'draft',
      description: 'Draft',
      shortDescription: 'Draft',
    });
    const draftRevRes = await request(app).get(`/api/v1/products/${draftProd.slug}/reviews`);
    expect(draftRevRes.status).toBe(404);

    // Invoice HTML uses nonce-based CSP and no inline onclick handler
    const pubProd = await Product.create({
      name: 'Invoice Phone',
      slug: 'invoice-phone',
      brand: 'Apple',
      category: 'smartphones',
      price: 40000,
      stockCount: 4,
      inStock: true,
      status: 'published',
      description: 'Live phone',
      shortDescription: 'Live phone',
    });
    await Coupon.create({
      code: 'SAVE10',
      type: 'percentage',
      value: 10,
      minOrder: 1000,
      startDate: '2026-01-01',
      endDate: '2099-12-31',
      usageLimit: 10,
      usageCount: 1,
      isActive: true,
    });
    const order = await Order.create({
      orderNumber: 'ST-910003',
      userId: cust.user._id,
      customerName: cust.user.name,
      customerEmail: cust.user.email,
      customerPhone: '9831000003',
      fulfillmentType: 'delivery',
      shippingAddress: 'Uttarpara',
      items: [
        {
          productId: pubProd._id,
          slug: pubProd.slug,
          name: pubProd.name,
          brand: pubProd.brand,
          image: '/p.webp',
          unitPrice: 40000,
          quantity: 1,
          lineTotal: 40000,
        },
      ],
      subtotal: 40000,
      taxableAmount: 30508,
      gstAmount: 5492,
      gstRatePercent: 18,
      gstInclusive: true,
      discount: 4000,
      couponCode: 'SAVE10',
      shipping: 0,
      grandTotal: 36000,
      status: 'placed',
      paymentMethod: 'cod',
      paymentStatus: 'pending',
      stockReserved: true,
      stockReleased: false,
      timeline: [],
    });

    const invRes = await request(app)
      .get(`/api/v1/orders/${order._id.toString()}/invoice`)
      .set('Cookie', cust.cookieHeader);
    expect(invRes.status).toBe(200);
    expect(invRes.headers['content-security-policy']).toMatch(/script-src 'nonce-/);
    expect(invRes.text).not.toContain('onclick="window.print()"');
    expect(invRes.text).toContain('id="print-doc-btn"');

    // order_staff cannot mark refunded (403)
    const staffRefundRes = await request(app)
      .patch(`/api/v1/admin/orders/${order._id.toString()}/status`)
      .set('Cookie', staff.combinedCookies)
      .set('X-CSRF-Token', staff.csrfToken)
      .send({ status: 'refunded' });
    expect(staffRefundRes.status).toBe(403);

    // Customer cancellation restores Coupon.usageCount from 1 -> 0
    await cancelCustomerOrder({
      orderId: order._id.toString(),
      user: {
        id: cust.user._id.toString(),
        name: cust.user.name,
        email: cust.user.email,
        role: 'customer',
        isActive: true,
      },
      reason: 'Changed mind',
    });
    const refreshedCoupon = await Coupon.findOne({ code: 'SAVE10' });
    expect(refreshedCoupon?.usageCount).toBe(0);
  });
});
