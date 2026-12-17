import crypto from 'crypto';
import nodemailer from 'nodemailer';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app';
import { env, loadEnv } from '../config/env';
import { NotificationLog } from '../models/NotificationLog';
import { Order } from '../models/Order';
import { OtpVerification } from '../models/OtpVerification';
import { PendingOrderConfirmation } from '../models/PendingOrderConfirmation';
import { Product } from '../models/Product';
import { Review } from '../models/Review';
import { User, UserRole } from '../models/User';
import { hashPassword } from '../services/auth.service';
import {
  clearSmtpOAuthTokenCache,
  clearTestMailOutbox,
  emailChannel,
  getTestMailOutbox,
  resolveActiveSmtpAuthMode,
  sendOtpEmail,
  verifySmtpConnection,
} from '../services/mail.service';
import {
  notificationHub,
  notifyOrderCreated,
  notifyOrderStatusUpdated,
  notifyPaymentConfirmed,
  OrderNotificationContext,
} from '../services/notification.service';

function extractLatestOtp(): string {
  const otpMails = getTestMailOutbox().filter((m) =>
    m.subject.includes('Verification Code')
  );
  const last = otpMails[otpMails.length - 1];
  const match = last?.text.match(/is:\s*(\d{6})/);
  if (!match) {
    throw new Error(`No 6-digit OTP found in Email outbox (${otpMails.length} OTP emails)`);
  }
  return match[1];
}

async function getCsrfAgent(app: ReturnType<typeof createApp>) {
  const agent = request.agent(app);
  const csrfRes = await agent.get('/api/v1/auth/csrf-token');
  return { agent, csrfToken: csrfRes.body.data.csrfToken as string };
}

async function loginStaff(
  app: ReturnType<typeof createApp>,
  role: UserRole,
  email: string
) {
  const passwordHash = await hashPassword('StaffPass123!');
  await User.create({
    name: `${role} user`,
    email,
    passwordHash,
    role,
    isActive: true,
  });

  const agent = request.agent(app);
  const preRes = await agent.get('/api/v1/auth/csrf-token');
  const loginRes = await agent
    .post('/api/v1/admin/auth/login')
    .set('X-CSRF-Token', preRes.body.data.csrfToken as string)
    .send({ email, password: 'StaffPass123!' });
  expect(loginRes.status).toBe(200);
  const csrfRes = await agent.get('/api/v1/auth/csrf-token');
  return { agent, csrfToken: csrfRes.body.data.csrfToken as string };
}

describe('Phase 9: Security Boundary, Email-Only OTP Auth, Order Confirmation OTP & SMTP Notifications', () => {
  const originalSmtpHost = env.SMTP_HOST;
  const originalSmtpUser = env.SMTP_USER;
  const originalSmtpPass = env.SMTP_PASS;
  const originalSmtpFrom = env.SMTP_FROM;
  const originalSmtpAuthMode = env.SMTP_AUTH_MODE;
  const originalTenantId = env.SMTP_OAUTH_TENANT_ID;
  const originalClientId = env.SMTP_OAUTH_CLIENT_ID;
  const originalClientSecret = env.SMTP_OAUTH_CLIENT_SECRET;
  const originalThumbprint = env.SMTP_OAUTH_CERT_THUMBPRINT;
  const originalPrivateKey = env.SMTP_OAUTH_PRIVATE_KEY;
  const originalRefreshToken = env.SMTP_OAUTH_REFRESH_TOKEN;
  const originalNodeEnv = env.NODE_ENV;
  const originalFetch = globalThis.fetch;

  beforeEach(async () => {
    clearTestMailOutbox();
    clearSmtpOAuthTokenCache();
    await Promise.all([
      User.deleteMany({}),
      Product.deleteMany({}),
      Order.deleteMany({}),
      Review.deleteMany({}),
      OtpVerification.deleteMany({}),
      PendingOrderConfirmation.deleteMany({}),
      NotificationLog.deleteMany({}),
    ]);
  });

  afterEach(() => {
    env.SMTP_HOST = originalSmtpHost;
    env.SMTP_USER = originalSmtpUser;
    env.SMTP_PASS = originalSmtpPass;
    env.SMTP_FROM = originalSmtpFrom;
    env.SMTP_AUTH_MODE = originalSmtpAuthMode;
    env.SMTP_OAUTH_TENANT_ID = originalTenantId;
    env.SMTP_OAUTH_CLIENT_ID = originalClientId;
    env.SMTP_OAUTH_CLIENT_SECRET = originalClientSecret;
    env.SMTP_OAUTH_CERT_THUMBPRINT = originalThumbprint;
    env.SMTP_OAUTH_PRIVATE_KEY = originalPrivateKey;
    env.SMTP_OAUTH_REFRESH_TOKEN = originalRefreshToken;
    env.NODE_ENV = originalNodeEnv;
    globalThis.fetch = originalFetch;
    clearSmtpOAuthTokenCache();
    vi.restoreAllMocks();
  });

  it('allows public browsing without login while blocking every protected personal/transactional endpoint (401)', async () => {
    const product = await Product.create({
      name: 'Public Browse Phone',
      slug: 'public-browse-phone',
      brand: 'Apple',
      category: 'smartphones',
      price: 79999,
      stockCount: 5,
      inStock: true,
      status: 'published',
      description: 'Public smartphone specs',
      shortDescription: 'Public smartphone',
    });

    await Review.create({
      productId: product._id,
      productSlug: product.slug,
      productName: product.name,
      customerName: 'Verified Buyer',
      rating: 5,
      title: 'Great display',
      comment: 'Crisp OLED panel.',
      status: 'approved',
      verifiedPurchase: true,
    });

    const app = createApp();
    const { agent, csrfToken } = await getCsrfAgent(app);

    // Public browsing routes stay open
    expect((await request(app).get('/api/v1/cms/content')).status).toBe(200);
    expect((await request(app).get('/api/v1/cms/settings')).status).toBe(200);
    expect((await request(app).get('/api/v1/products?search=Public')).status).toBe(200);
    expect((await request(app).get(`/api/v1/products/${product.slug}`)).status).toBe(200);
    const pubReviews = await request(app).get(`/api/v1/products/${product.slug}/reviews`);
    expect(pubReviews.status).toBe(200);
    expect(pubReviews.body.data.reviews).toHaveLength(1);

    // All personal & transactional actions reject unauthenticated users with 401
    expect((await agent.get('/api/v1/cart')).status).toBe(401);
    expect(
      (
        await agent
          .put('/api/v1/cart')
          .set('X-CSRF-Token', csrfToken)
          .send({ items: [{ productId: product._id.toString(), quantity: 1 }] })
      ).status
    ).toBe(401);
    expect(
      (
        await agent
          .post('/api/v1/cart/quote')
          .set('X-CSRF-Token', csrfToken)
          .send({ items: [{ productId: product._id.toString(), quantity: 1 }] })
      ).status
    ).toBe(401);
    expect((await agent.get('/api/v1/wishlist')).status).toBe(401);
    expect(
      (
        await agent
          .post('/api/v1/wishlist/toggle')
          .set('X-CSRF-Token', csrfToken)
          .send({ productId: product._id.toString() })
      ).status
    ).toBe(401);
    expect((await agent.get('/api/v1/auth/addresses')).status).toBe(401);
    expect(
      (
        await agent
          .post('/api/v1/delivery/check')
          .set('X-CSRF-Token', csrfToken)
          .send({ address: 'GT Road', pincode: '712258' })
      ).status
    ).toBe(401);
    expect((await agent.get('/api/v1/orders/my')).status).toBe(401);
    expect(
      (
        await agent
          .post('/api/v1/orders/request-confirmation-otp')
          .set('X-CSRF-Token', csrfToken)
          .send({
            customerName: 'Anon',
            customerEmail: 'anon@example.com',
            fulfillmentType: 'pickup',
            shippingAddress: 'Showroom',
            paymentMethod: 'pay_at_store',
            items: [{ productId: product._id.toString(), quantity: 1 }],
          })
      ).status
    ).toBe(401);
    expect(
      (
        await agent
          .post('/api/v1/orders/confirm')
          .set('X-CSRF-Token', csrfToken)
          .send({ confirmationId: 'conf_fake', otp: '123456' })
      ).status
    ).toBe(401);
    expect(
      (
        await agent
          .post(`/api/v1/products/${product.slug}/reviews`)
          .set('X-CSRF-Token', csrfToken)
          .send({ rating: 5, title: 'Review', comment: 'Great product review!' })
      ).status
    ).toBe(401);
    expect(
      (
        await agent
          .post('/api/v1/payments/razorpay/create-order')
          .set('X-CSRF-Token', csrfToken)
          .send({ orderId: product._id.toString() })
      ).status
    ).toBe(401);

    // Removed SMS webhook returns 404 Not Found
    expect(
      (
        await agent
          .post('/api/v1/notifications/sms/webhook')
          .set('X-CSRF-Token', csrfToken)
      ).status
    ).toBe(404);
  });

  it('enforces Email OTP security during registration & login: invalid OTP, attempt limit, expiry, cooldown, reuse & rate limits', async () => {
    const app = createApp({ otpMax: 15 });
    const { agent, csrfToken } = await getCsrfAgent(app);

    // 1. Register triggers Email OTP without exposing raw OTP in response
    const regReq = await agent
      .post('/api/v1/auth/register')
      .set('X-CSRF-Token', csrfToken)
      .send({
        name: 'Email OTP User',
        email: 'otpuser@example.com',
        password: 'StrongPassword123!',
      });
    expect(regReq.status).toBe(200);
    expect(regReq.body.data.maskedEmail).toContain('@example.com');
    const firstOtp = extractLatestOtp();
    const firstVid = regReq.body.data.verificationId as string;
    expect(JSON.stringify(regReq.body)).not.toContain(firstOtp);

    // DB stores HMAC hash bound to email, never plaintext OTP
    const storedOtpDoc = await OtpVerification.findOne({ verificationId: firstVid }).select('+otpHash');
    expect(storedOtpDoc?.otpHash).toBeTruthy();
    expect(storedOtpDoc?.otpHash).not.toBe(firstOtp);
    expect(storedOtpDoc?.email).toBe('otpuser@example.com');

    // 2. Resend cooldown (60s) blocks immediate resend
    const immediateResend = await agent
      .post('/api/v1/auth/otp/resend')
      .set('X-CSRF-Token', csrfToken)
      .send({ verificationId: firstVid, purpose: 'registration' });
    expect(immediateResend.status).toBe(429);
    expect(immediateResend.body.error.code).toBe('OTP_COOLDOWN');

    // 3. Invalid OTP is rejected; 5 wrong attempts locks out challenge
    for (let i = 1; i <= 4; i++) {
      const badTry = await agent
        .post('/api/v1/auth/register/verify-otp')
        .set('X-CSRF-Token', csrfToken)
        .send({ verificationId: firstVid, otp: '000000' });
      expect(badTry.status).toBe(400);
      expect(badTry.body.error.code).toBe('INVALID_OTP');
    }
    const fifthTry = await agent
      .post('/api/v1/auth/register/verify-otp')
      .set('X-CSRF-Token', csrfToken)
      .send({ verificationId: firstVid, otp: '000000' });
    expect(fifthTry.status).toBe(429);
    expect(fifthTry.body.error.code).toBe('OTP_MAX_ATTEMPTS');

    // After cooldown passes, resend issues new Email OTP
    await OtpVerification.updateOne(
      { verificationId: firstVid },
      { $set: { cooldownUntil: new Date(Date.now() - 1000) } }
    );
    const resendOk = await agent
      .post('/api/v1/auth/otp/resend')
      .set('X-CSRF-Token', csrfToken)
      .send({ verificationId: firstVid, purpose: 'registration' });
    expect(resendOk.status).toBe(200);
    const secondVid = resendOk.body.data.verificationId as string;
    const secondOtp = extractLatestOtp();

    // 4. Expired OTP is rejected
    await OtpVerification.updateOne(
      { verificationId: secondVid },
      { $set: { expiresAt: new Date(Date.now() - 1000) } }
    );
    const expiredRes = await agent
      .post('/api/v1/auth/register/verify-otp')
      .set('X-CSRF-Token', csrfToken)
      .send({ verificationId: secondVid, otp: secondOtp });
    expect(expiredRes.status).toBe(400);
    expect(expiredRes.body.error.code).toBe('OTP_EXPIRED');

    // Restore expiry and verify cleanly -> user registered & cookie set
    await OtpVerification.updateOne(
      { verificationId: secondVid },
      { $set: { expiresAt: new Date(Date.now() + 300_000) } }
    );
    const okReg = await agent
      .post('/api/v1/auth/register/verify-otp')
      .set('X-CSRF-Token', csrfToken)
      .send({ verificationId: secondVid, otp: secondOtp });
    expect(okReg.status).toBe(201);
    expect(okReg.body.data.user.isEmailVerified).toBe(true);

    // Registration welcome email sent
    expect(
      getTestMailOutbox().some((m) => m.subject.includes('Welcome to Saitronics'))
    ).toBe(true);

    // 5. OTP reuse is rejected (rotate CSRF token issued on verification login)
    const freshCsrfRes = await agent.get('/api/v1/auth/csrf-token');
    const freshCsrf = freshCsrfRes.body.data.csrfToken as string;

    const reuseRes = await agent
      .post('/api/v1/auth/register/verify-otp')
      .set('X-CSRF-Token', freshCsrf)
      .send({ verificationId: secondVid, otp: secondOtp });
    expect(reuseRes.status).toBe(400);
    expect(reuseRes.body.error.code).toBe('OTP_ALREADY_USED');

    // Logout, then test Email OTP login flow (no session before OTP!)
    await agent.post('/api/v1/auth/logout').set('X-CSRF-Token', freshCsrf);

    const reqLogin = await agent
      .post('/api/v1/auth/login/request-otp')
      .set('X-CSRF-Token', freshCsrf)
      .send({ email: 'otpuser@example.com' });
    expect(reqLogin.status).toBe(200);
    const loginOtp = extractLatestOtp();
    const loginVid = reqLogin.body.data.verificationId as string;

    // Cross-purpose use of login OTP in register endpoint fails
    const crossPurpose = await agent
      .post('/api/v1/auth/register/verify-otp')
      .set('X-CSRF-Token', freshCsrf)
      .send({ verificationId: loginVid, otp: loginOtp });
    expect(crossPurpose.status).toBe(400);
    expect(crossPurpose.body.error.code).toBe('INVALID_OTP_SESSION');

    // Wrong email mismatch fails
    const wrongEmailRes = await agent
      .post('/api/v1/auth/login/verify-otp')
      .set('X-CSRF-Token', freshCsrf)
      .send({ verificationId: loginVid, email: 'attacker@example.com', otp: loginOtp });
    expect(wrongEmailRes.status).toBe(400);
    expect(wrongEmailRes.body.error.code).toBe('INVALID_OTP');

    // Before login OTP verification, /auth/me still returns 401
    expect((await agent.get('/api/v1/auth/me')).status).toBe(401);

    const okLogin = await agent
      .post('/api/v1/auth/login/verify-otp')
      .set('X-CSRF-Token', freshCsrf)
      .send({ verificationId: loginVid, otp: loginOtp });
    expect(okLogin.status).toBe(200);
    expect(okLogin.body.data.user.email).toBe('otpuser@example.com');

    // 6. Rate limiter on OTP endpoints enforces 429
    const limitedApp = createApp({ otpMax: 2 });
    const limSetup = await getCsrfAgent(limitedApp);
    await limSetup.agent
      .post('/api/v1/auth/login/request-otp')
      .set('X-CSRF-Token', limSetup.csrfToken)
      .send({ email: 'otpuser@example.com' });
    await OtpVerification.deleteMany({});
    await limSetup.agent
      .post('/api/v1/auth/login/request-otp')
      .set('X-CSRF-Token', limSetup.csrfToken)
      .send({ email: 'otpuser@example.com' });
    const blockedOtp = await limSetup.agent
      .post('/api/v1/auth/login/request-otp')
      .set('X-CSRF-Token', limSetup.csrfToken)
      .send({ email: 'otpuser@example.com' });
    expect(blockedOtp.status).toBe(429);
    expect(blockedOtp.body.error.code).toBe('RATE_LIMIT_EXCEEDED');
  });

  it('enforces separate Order Confirmation Email OTP, prevents duplicate orders & negative stock, and preserves paymentStatus=pending', async () => {
    const product = await Product.create({
      name: 'Order OTP Flagship',
      slug: 'order-otp-flagship',
      brand: 'Samsung',
      category: 'smartphones',
      price: 69999,
      stockCount: 2,
      reservedCount: 0,
      inStock: true,
      status: 'published',
      description: 'Order OTP flagship test device',
      shortDescription: 'Order OTP flagship',
    });

    const app = createApp();
    const { agent, csrfToken } = await getCsrfAgent(app);

    // Register & log in user
    const regReq = await agent
      .post('/api/v1/auth/register')
      .set('X-CSRF-Token', csrfToken)
      .send({
        name: 'Order Tester',
        email: 'ordertester@example.com',
        password: 'Password123!',
      });
    await agent
      .post('/api/v1/auth/register/verify-otp')
      .set('X-CSRF-Token', csrfToken)
      .send({ verificationId: regReq.body.data.verificationId, otp: extractLatestOtp() });

    const authedCsrf = (await agent.get('/api/v1/auth/csrf-token')).body.data.csrfToken as string;

    // Request a login OTP concurrently so we can prove a login OTP CANNOT confirm an order
    await OtpVerification.deleteMany({});
    const loginOtpRes = await agent
      .post('/api/v1/auth/login/request-otp')
      .set('X-CSRF-Token', authedCsrf)
      .send({ email: 'ordertester@example.com' });
    expect(loginOtpRes.status).toBe(200);
    const loginOtp = extractLatestOtp();

    // Request Order Confirmation Email OTP (UPI payment)
    const orderPayload = {
      customerName: 'Order Tester',
      customerEmail: 'ordertester@example.com',
      fulfillmentType: 'pickup',
      shippingAddress: 'Uttarpara Showroom',
      paymentMethod: 'upi',
      items: [{ productId: product._id.toString(), quantity: 1 }],
    };

    const confReq = await agent
      .post('/api/v1/orders/request-confirmation-otp')
      .set('X-CSRF-Token', authedCsrf)
      .send(orderPayload);
    expect(confReq.status).toBe(200);
    const confirmationId = confReq.body.data.confirmationId as string;
    const verificationId = confReq.body.data.verificationId as string;
    const orderOtp = extractLatestOtp();

    const verDoc = await OtpVerification.findOne({ verificationId });
    expect(verDoc?.purpose).toBe('order_confirmation');
    expect(verDoc?.email).toBe('ordertester@example.com');
    expect(verDoc?.checkoutSessionId).toBe(confirmationId);

    // Wrong OTP or login OTP fails without creating an order or deducting stock
    const wrongConfirm = await agent
      .post('/api/v1/orders/confirm')
      .set('X-CSRF-Token', authedCsrf)
      .send({ confirmationId, otp: loginOtp === orderOtp ? '000000' : loginOtp });
    expect(wrongConfirm.status).toBe(400);
    expect(await Order.countDocuments()).toBe(0);
    expect((await Product.findById(product._id))?.stockCount).toBe(2);

    // Expired order confirmation OTP fails
    await OtpVerification.updateOne(
      { verificationId },
      { $set: { expiresAt: new Date(Date.now() - 1000) } }
    );
    const expiredConfirm = await agent
      .post('/api/v1/orders/confirm')
      .set('X-CSRF-Token', authedCsrf)
      .send({ confirmationId, otp: orderOtp });
    expect(expiredConfirm.status).toBe(400);
    expect(expiredConfirm.body.error.code).toBe('OTP_EXPIRED');

    // Restore expiry -> Valid order OTP creates order with otpVerifiedAt set, paymentStatus still 'pending'
    await OtpVerification.updateOne(
      { verificationId },
      { $set: { expiresAt: new Date(Date.now() + 300_000) } }
    );
    const okConfirm = await agent
      .post('/api/v1/orders/confirm')
      .set('X-CSRF-Token', authedCsrf)
      .send({ confirmationId, otp: orderOtp });
    expect(okConfirm.status).toBe(201);
    const createdOrder = okConfirm.body.data.order;
    expect(createdOrder.status).toBe('pending_payment');
    expect(createdOrder.paymentStatus).toBe('pending');
    expect(createdOrder.otpVerifiedAt).toBeTruthy();

    // Replaying same confirmationId/OTP fails without creating a second order (409 Conflict)
    const replayConfirm = await agent
      .post('/api/v1/orders/confirm')
      .set('X-CSRF-Token', authedCsrf)
      .send({ confirmationId, otp: orderOtp });
    expect(replayConfirm.status).toBe(409);
    expect(await Order.countDocuments()).toBe(1);

    // Stock revalidation: request confirmation for 1 remaining unit, deplete stock externally, then confirm -> 409
    await OtpVerification.deleteMany({});
    const confReq2 = await agent
      .post('/api/v1/orders/request-confirmation-otp')
      .set('X-CSRF-Token', authedCsrf)
      .send(orderPayload);
    expect(confReq2.status).toBe(200);
    const otp2 = extractLatestOtp();

    await Product.updateOne({ _id: product._id }, { $set: { stockCount: 0, inStock: false } });

    const outOfStockConfirm = await agent
      .post('/api/v1/orders/confirm')
      .set('X-CSRF-Token', authedCsrf)
      .send({ confirmationId: confReq2.body.data.confirmationId, otp: otp2 });
    expect(outOfStockConfirm.status).toBe(409);
    expect(await Order.countDocuments()).toBe(1);
    expect((await Product.findById(product._id))?.stockCount).toBe(0);
  });

  it('resolves SMTP_FROM_NAME + SMTP_FROM_EMAIL, dispatches SMTP emails with retries/dedup, fails honestly on SMTP error, and confirms zero SMS active', async () => {
    // 1. Verify active channels = ['email'] only
    expect(notificationHub.getRegisteredChannels()).toEqual(['email']);

    // Verify env resolution supports SMTP_FROM_NAME + SMTP_FROM_EMAIL
    const resolvedEnv = loadEnv({
      ...process.env,
      MONGODB_URI: 'mongodb://127.0.0.1:27017/saitronics_test',
      JWT_SECRET: 'test-jwt-secret-must-be-at-least-32-chars-long',
      SMTP_HOST: 'smtp.office365.com',
      SMTP_PORT: '587',
      SMTP_SECURE: 'false',
      SMTP_USER: 'info@saitronics.in',
      SMTP_PASS: 'test-pass-never-logged',
      SMTP_FROM_NAME: 'Saitronics',
      SMTP_FROM_EMAIL: 'info@saitronics.in',
    });
    expect(resolvedEnv.SMTP_FROM).toBe('"Saitronics" <info@saitronics.in>');
    expect(resolvedEnv.integrations.smtpConfigured).toBe(true);

    const app = createApp();
    const { agent: ownerAgent } = await loginStaff(app, 'owner', 'owner-notif@saitronics.com');
    const { agent: staffAgent } = await loginStaff(app, 'order_staff', 'staff-notif@saitronics.com');

    // 2. Unconfigured SMTP in production rejects OTP delivery loudly (503) rather than mocking
    env.NODE_ENV = 'production';
    env.SMTP_HOST = '';
    env.SMTP_USER = '';
    env.SMTP_PASS = '';
    await expect(
      sendOtpEmail({
        to: 'customer@example.com',
        otp: '654321',
        purposeLabel: 'login verification',
        expiresInMinutes: 5,
      })
    ).rejects.toThrow(/missing in backend\/\.env/i);

    env.NODE_ENV = 'test';

    // 3. Configure SMTP and test transient retry (ETIMEDOUT -> accepted) via Nodemailer spy
    env.SMTP_HOST = 'smtp.office365.com';
    env.SMTP_USER = 'info@saitronics.in';
    env.SMTP_PASS = 'smtp_secret_test';
    env.SMTP_FROM = '"Saitronics" <info@saitronics.in>';

    const sendMailMock = vi
      .fn()
      .mockRejectedValueOnce(Object.assign(new Error('ETIMEDOUT'), { code: 'ETIMEDOUT' }))
      .mockResolvedValue({
        messageId: '<smtp-msg-001@saitronics.in>',
        accepted: ['notif@example.com'],
        rejected: [],
      });
    const verifyMock = vi.fn().mockResolvedValue(true);

    vi.spyOn(nodemailer, 'createTransport').mockReturnValue({
      sendMail: sendMailMock,
      verify: verifyMock,
    } as unknown as nodemailer.Transporter);

    const otpMailRes = await sendOtpEmail({
      to: 'notif@example.com',
      recipientName: 'Notif Customer',
      otp: '112233',
      purposeLabel: 'order confirmation',
      expiresInMinutes: 5,
    });
    expect(sendMailMock).toHaveBeenCalledTimes(2);
    expect(otpMailRes.delivered).toBe(true);
    expect(otpMailRes.mode).toBe('smtp');
    expect(otpMailRes.attempts).toBe(2);
    expect(sendMailMock.mock.calls[1][0].from).toBe('"Saitronics" <info@saitronics.in>');

    // 4. Transactional emails + idempotency deduplication across order lifecycle
    const fakeCtx: OrderNotificationContext = {
      orderId: new Product()._id.toString(),
      orderNumber: 'ST-EMAIL-900',
      customerName: 'Notif Customer',
      customerEmail: 'notif@example.com',
      status: 'placed',
      paymentMethod: 'upi',
      paymentStatus: 'paid',
      fulfillmentType: 'delivery',
      shippingAddress: '58 GT Road',
      subtotal: 79999,
      discount: 0,
      shipping: 0,
      grandTotal: 79999,
      items: [{ name: 'Pixel 9 Pro', quantity: 1, unitPrice: 79999, lineTotal: 79999 }],
    };

    const callsBeforeOrder = sendMailMock.mock.calls.length;
    await notifyOrderCreated(fakeCtx);
    expect(sendMailMock.mock.calls.length).toBe(callsBeforeOrder + 1);
    // Duplicate order email is deduplicated cleanly
    await notifyOrderCreated(fakeCtx);
    expect(sendMailMock.mock.calls.length).toBe(callsBeforeOrder + 1);

    await notifyPaymentConfirmed(fakeCtx, 'pay_test_email_01');
    await notifyOrderStatusUpdated({ ...fakeCtx, status: 'shipped' }, 'Order Shipped', 'BlueDart');
    await notifyOrderStatusUpdated({ ...fakeCtx, status: 'delivered' }, 'Order Delivered', 'Signed');
    await notifyOrderStatusUpdated({ ...fakeCtx, status: 'cancelled' }, 'Order Cancelled', 'Cancelled');

    const totalEmailLogs = await NotificationLog.countDocuments({
      channel: 'email',
      orderNumber: 'ST-EMAIL-900',
    });
    expect(totalEmailLogs).toBe(5);
    expect(await NotificationLog.countDocuments({ channel: 'sms' })).toBe(0);

    // 5. Permanent SMTP failure (535 Authentication failed) rejects OTP & reports failure honestly
    sendMailMock.mockRejectedValue(new Error('535 5.7.3 Authentication unsuccessful'));
    verifyMock.mockRejectedValue(new Error('535 5.7.3 Authentication unsuccessful'));

    const failedMail = await emailChannel.send({
      to: 'customer@example.com',
      subject: 'Order Confirmation',
      text: 'Test body',
      html: '<p>Test</p>',
    });
    expect(failedMail.delivered).toBe(false);
    expect(failedMail.status).toBe('failed');
    expect(failedMail.error).toContain('535 5.7.3 Authentication unsuccessful');

    await expect(
      sendOtpEmail({
        to: 'customer@example.com',
        otp: '998877',
        purposeLabel: 'login verification',
        expiresInMinutes: 5,
      })
    ).rejects.toThrow(/535 5\.7\.3 Authentication unsuccessful/);

    // 6. Admin notification health & audit logs endpoint RBAC check
    expect((await staffAgent.get('/api/v1/admin/notifications/status')).status).toBe(403);
    const healthRes = await ownerAgent.get('/api/v1/admin/notifications/status');
    expect(healthRes.status).toBe(200);
    expect(healthRes.body.data.smtp.verified).toBe(false);
    expect(healthRes.body.data.email.from).toBe('"Saitronics" <info@saitronics.in>');
    expect(healthRes.body.data.email.registeredChannels).toEqual(['email']);
    expect(Array.isArray(healthRes.body.data.logs)).toBe(true);
  });

  it('acquires Microsoft Entra ID OAuth2 SMTP tokens (client_secret & certificate assertion), caches/refreshes on EAUTH, and scrubs secrets', async () => {
    env.SMTP_HOST = 'smtp.office365.com';
    env.SMTP_PORT = 587;
    env.SMTP_SECURE = false;
    env.SMTP_USER = 'info@saitronics.in';
    env.SMTP_PASS = '';
    env.SMTP_AUTH_MODE = 'oauth2';
    env.SMTP_OAUTH_TENANT_ID = '11111111-2222-3333-4444-555555555555';
    env.SMTP_OAUTH_CLIENT_ID = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
    env.SMTP_OAUTH_CLIENT_SECRET = 'entra-super-secret-value';

    expect(resolveActiveSmtpAuthMode()).toBe('oauth2');

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        token_type: 'Bearer',
        expires_in: 3600,
        access_token: 'mock-entra-access-token-123456',
      }),
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const createTransportSpy = vi.spyOn(nodemailer, 'createTransport').mockReturnValue({
      verify: vi.fn().mockResolvedValue(true),
      sendMail: vi.fn().mockResolvedValue({
        messageId: '<oauth-msg-1@saitronics.in>',
        accepted: ['buyer@example.com'],
        rejected: [],
      }),
    } as unknown as nodemailer.Transporter);

    // 1. Verify connection authenticates using XOAUTH2 bearer token
    const verifyRes = await verifySmtpConnection();
    expect(verifyRes).toEqual({
      configured: true,
      verified: true,
      authMode: 'oauth2',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [tokenUrl, fetchOpts] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(tokenUrl).toBe(
      'https://login.microsoftonline.com/11111111-2222-3333-4444-555555555555/oauth2/v2.0/token'
    );
    expect(String(fetchOpts.body)).toContain('grant_type=client_credentials');
    expect(String(fetchOpts.body)).toContain(
      encodeURIComponent('https://outlook.office365.com/.default')
    );

    const transportConfig = createTransportSpy.mock.calls[0][0] as {
      auth: { type: string; user: string; accessToken: string };
    };
    expect(transportConfig.auth).toEqual({
      type: 'OAuth2',
      user: 'info@saitronics.in',
      accessToken: 'mock-entra-access-token-123456',
    });

    // 2. Subsequent send reuses cached token (still only 1 Entra request)
    const sendRes = await sendOtpEmail({
      to: 'buyer@example.com',
      otp: '445566',
      purposeLabel: 'login verification',
      expiresInMinutes: 5,
    });
    expect(sendRes.delivered).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // 3. On EAUTH 535, invalidates cached token, fetches a fresh token, and scrubs tokens from errors
    createTransportSpy.mockReturnValue({
      verify: vi.fn().mockRejectedValue(
        Object.assign(
          new Error('EAUTH 535 Bearer mock-entra-access-token-999999 entra-super-secret-value'),
          { code: 'EAUTH', responseCode: 535 }
        )
      ),
      sendMail: vi.fn(),
    } as unknown as nodemailer.Transporter);

    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        token_type: 'Bearer',
        expires_in: 3600,
        access_token: 'mock-entra-access-token-999999',
      }),
    });

    const failedVerify = await verifySmtpConnection();
    expect(failedVerify.verified).toBe(false);
    expect(failedVerify.error).not.toContain('mock-entra-access-token-999999');
    expect(failedVerify.error).not.toContain('entra-super-secret-value');
    expect(failedVerify.error).toContain('[REDACTED]');

    // 4. Certificate assertion flow (RS256 client_assertion JWT)
    clearSmtpOAuthTokenCache();
    env.SMTP_OAUTH_CLIENT_SECRET = '';
    const { privateKey } = crypto.generateKeyPairSync('rsa', {
      modulusLength: 2048,
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      publicKeyEncoding: { type: 'spki', format: 'pem' },
    });
    env.SMTP_OAUTH_CERT_THUMBPRINT = 'A1B2C3D4E5F60708090A0B0C0D0E0F1011121314';
    env.SMTP_OAUTH_PRIVATE_KEY = privateKey;

    fetchMock.mockClear();
    createTransportSpy.mockReturnValue({
      verify: vi.fn().mockResolvedValue(true),
      sendMail: vi.fn(),
    } as unknown as nodemailer.Transporter);

    const certVerify = await verifySmtpConnection();
    expect(certVerify.verified).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const certBody = String((fetchMock.mock.calls[0][1] as RequestInit).body);
    expect(certBody).toContain('client_assertion_type=');
    expect(certBody).toContain('client_assertion=');
  });
});
