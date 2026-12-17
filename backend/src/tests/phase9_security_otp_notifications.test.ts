import crypto from 'crypto';
import nodemailer from 'nodemailer';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app';
import { env } from '../config/env';
import { NotificationLog } from '../models/NotificationLog';
import { Order } from '../models/Order';
import { OtpVerification } from '../models/OtpVerification';
import { PendingOrderConfirmation } from '../models/PendingOrderConfirmation';
import { Product } from '../models/Product';
import { Review } from '../models/Review';
import { User, UserRole } from '../models/User';
import { hashPassword } from '../services/auth.service';
import { clearTestMailOutbox, emailChannel, getTestMailOutbox } from '../services/mail.service';
import {
  notifyOrderCreated,
  notifyOrderStatusUpdated,
  OrderNotificationContext,
} from '../services/notification.service';
import { clearTestSmsOutbox, getTestSmsOutbox, sendOtpSms } from '../services/sms.service';

function extractLatestOtp(): string {
  const outbox = getTestSmsOutbox();
  const last = outbox[outbox.length - 1];
  const match = last?.body.match(/(\d{6})/);
  if (!match) throw new Error(`No 6-digit OTP found in SMS outbox (${outbox.length})`);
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

describe('Phase 9: Security Boundary, Mandatory Phone OTP, Order Confirmation OTP, SMTP & SMS Notifications', () => {
  const originalSmsProvider = env.SMS_PROVIDER;
  const originalTwilioSid = env.TWILIO_ACCOUNT_SID;
  const originalTwilioToken = env.TWILIO_AUTH_TOKEN;
  const originalTwilioFrom = env.TWILIO_FROM_NUMBER;
  const originalSmtpHost = env.SMTP_HOST;
  const originalSmtpUser = env.SMTP_USER;
  const originalSmtpPass = env.SMTP_PASS;
  const originalNodeEnv = env.NODE_ENV;
  const originalDisableTestSms = process.env.DISABLE_TEST_SMS_MOCK;
  const originalFetch = globalThis.fetch;

  beforeEach(async () => {
    clearTestMailOutbox();
    clearTestSmsOutbox();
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
    env.SMS_PROVIDER = originalSmsProvider;
    env.TWILIO_ACCOUNT_SID = originalTwilioSid;
    env.TWILIO_AUTH_TOKEN = originalTwilioToken;
    env.TWILIO_FROM_NUMBER = originalTwilioFrom;
    env.SMTP_HOST = originalSmtpHost;
    env.SMTP_USER = originalSmtpUser;
    env.SMTP_PASS = originalSmtpPass;
    env.NODE_ENV = originalNodeEnv;
    if (originalDisableTestSms === undefined) {
      delete process.env.DISABLE_TEST_SMS_MOCK;
    } else {
      process.env.DISABLE_TEST_SMS_MOCK = originalDisableTestSms;
    }
    globalThis.fetch = originalFetch;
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
            customerPhone: '9831250575',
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
  });

  it('enforces phone OTP security during registration & login: invalid OTP, attempt limit, expiry, cooldown, reuse & rate limits', async () => {
    const app = createApp({ otpMax: 15 });
    const { agent, csrfToken } = await getCsrfAgent(app);

    // 1. Register triggers SMS OTP without logging/exposing raw OTP in response
    const regReq = await agent
      .post('/api/v1/auth/register')
      .set('X-CSRF-Token', csrfToken)
      .send({
        name: 'OTP Security User',
        email: 'otpuser@example.com',
        phone: '9831250901',
        password: 'StrongPassword123!',
      });
    expect(regReq.status).toBe(200);
    const firstOtp = extractLatestOtp();
    const firstVid = regReq.body.data.verificationId as string;
    expect(JSON.stringify(regReq.body)).not.toContain(firstOtp);

    // DB stores HMAC hash, never plaintext OTP
    const storedOtpDoc = await OtpVerification.findOne({ verificationId: firstVid }).select('+otpHash');
    expect(storedOtpDoc?.otpHash).toBeTruthy();
    expect(storedOtpDoc?.otpHash).not.toBe(firstOtp);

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

    // After cooldown passes, resend issues new OTP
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
    expect(okReg.body.data.user.phoneVerified).toBe(true);

    // Registration welcome email was queued/sent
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

    // Logout, then test phone login flow (no session before OTP!)
    await agent.post('/api/v1/auth/logout').set('X-CSRF-Token', freshCsrf);

    const reqLogin = await agent
      .post('/api/v1/auth/login/request-otp')
      .set('X-CSRF-Token', freshCsrf)
      .send({ phone: '9831250901' });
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

    // Before login OTP verification, /auth/me still returns 401
    expect((await agent.get('/api/v1/auth/me')).status).toBe(401);

    const okLogin = await agent
      .post('/api/v1/auth/login/verify-otp')
      .set('X-CSRF-Token', freshCsrf)
      .send({ verificationId: loginVid, otp: loginOtp });
    expect(okLogin.status).toBe(200);
    expect(okLogin.body.data.user.phone).toBe('+919831250901');

    // 6. Rate limiter on OTP endpoints enforces 429
    const limitedApp = createApp({ otpMax: 2 });
    const limSetup = await getCsrfAgent(limitedApp);
    await limSetup.agent
      .post('/api/v1/auth/login/request-otp')
      .set('X-CSRF-Token', limSetup.csrfToken)
      .send({ phone: '9831250901' });
    await OtpVerification.deleteMany({});
    await limSetup.agent
      .post('/api/v1/auth/login/request-otp')
      .set('X-CSRF-Token', limSetup.csrfToken)
      .send({ phone: '9831250901' });
    const blockedOtp = await limSetup.agent
      .post('/api/v1/auth/login/request-otp')
      .set('X-CSRF-Token', limSetup.csrfToken)
      .send({ phone: '9831250901' });
    expect(blockedOtp.status).toBe(429);
    expect(blockedOtp.body.error.code).toBe('RATE_LIMIT_EXCEEDED');
  });

  it('enforces separate Order Confirmation OTP, prevents duplicate orders & negative stock, and preserves paymentStatus=pending', async () => {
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
        phone: '9831250902',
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
      .send({ phone: '9831250902' });
    expect(loginOtpRes.status).toBe(200);
    const loginOtp = extractLatestOtp();

    // Request Order Confirmation OTP (UPI payment)
    const orderPayload = {
      customerName: 'Order Tester',
      customerEmail: 'ordertester@example.com',
      customerPhone: '9831250902',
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
    expect(verDoc?.checkoutSessionId).toBe(confirmationId);

    // Wrong OTP or login OTP fails without creating an order or deducting stock
    const wrongConfirm = await agent
      .post('/api/v1/orders/confirm')
      .set('X-CSRF-Token', authedCsrf)
      .send({ confirmationId, otp: loginOtp === orderOtp ? '000000' : loginOtp });
    expect(wrongConfirm.status).toBe(400);
    expect(await Order.countDocuments()).toBe(0);
    expect((await Product.findById(product._id))?.stockCount).toBe(2);

    // Valid order OTP creates order with otpVerifiedAt set, paymentStatus still 'pending'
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

  it('dispatches real Twilio SMS (with retries, idempotency & delivery webhook), checks SMTP delivery/failures, and enforces notification logs RBAC', async () => {
    const app = createApp();
    const { agent: ownerAgent } = await loginStaff(app, 'owner', 'owner-notif@saitronics.com');
    const { agent: staffAgent } = await loginStaff(app, 'order_staff', 'staff-notif@saitronics.com');

    // 1. In production/unconfigured mode without SMS gateway, sendOtpSms refuses to fake success
    env.NODE_ENV = 'production';
    process.env.DISABLE_TEST_SMS_MOCK = 'true';
    await expect(
      sendOtpSms({
        phone: '+919831250999',
        otp: '654321',
        purposeLabel: 'login verification',
        expiresInMinutes: 5,
      })
    ).rejects.toThrow(/not configured/i);

    env.NODE_ENV = 'test';
    delete process.env.DISABLE_TEST_SMS_MOCK;

    // 2. Configure Twilio and verify HTTP retry (500 then 201) + accepted status + Twilio webhook update
    env.SMS_PROVIDER = 'twilio';
    env.TWILIO_ACCOUNT_SID = 'AC_TEST_SID_123';
    env.TWILIO_AUTH_TOKEN = 'twilio_test_auth_token_123';
    env.TWILIO_FROM_NUMBER = '+15551234567';

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 500,
        json: async () => ({ message: 'Twilio temporary outage' }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: async () => ({ sid: 'SM_TWILIO_OK_001', status: 'queued' }),
      });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const smsResult = await sendOtpSms({
      phone: '+919831250905',
      otp: '112233',
      purposeLabel: 'order confirmation',
      expiresInMinutes: 5,
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(smsResult.delivered).toBe(true);
    expect(smsResult.provider).toBe('twilio');
    expect(smsResult.status).toBe('accepted');
    expect(smsResult.messageId).toBe('SM_TWILIO_OK_001');
    expect(smsResult.attempts).toBe(2);

    // Trigger NotificationHub order & status lifecycle with idempotency key deduplication
    const fakeCtx: OrderNotificationContext = {
      orderId: new Product()._id.toString(),
      orderNumber: 'ST-SMS-900',
      customerName: 'Notif Customer',
      customerEmail: 'notif@example.com',
      customerPhone: '+919831250905',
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

    fetchMock.mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({ sid: 'SM_ORDER_001', status: 'queued' }),
    });

    await notifyOrderCreated(fakeCtx);
    // Duplicate notification with same idempotencyKey does not call Twilio a second time
    const callsBeforeDup = fetchMock.mock.calls.length;
    await notifyOrderCreated(fakeCtx);
    expect(fetchMock.mock.calls.length).toBe(callsBeforeDup);

    // Shipped / Delivered / Cancelled notifications dispatch cleanly
    await notifyOrderStatusUpdated({ ...fakeCtx, status: 'shipped' }, 'Order Shipped', 'Dispatched');
    await notifyOrderStatusUpdated({ ...fakeCtx, status: 'delivered' }, 'Order Delivered', 'Delivered');
    await notifyOrderStatusUpdated({ ...fakeCtx, status: 'cancelled' }, 'Order Cancelled', 'Customer requested');

    const logCount = await NotificationLog.countDocuments({
      providerMessageId: 'SM_ORDER_001',
    });
    expect(logCount).toBeGreaterThanOrEqual(1);

    // Twilio delivery callback updates NotificationLog from accepted -> delivered (requires valid signature)
    const webhookPath = '/api/v1/notifications/sms/webhook';
    const cbBody = {
      MessageSid: 'SM_ORDER_001',
      MessageStatus: 'delivered',
    };
    const badCb = await request(app)
      .post(webhookPath)
      .type('form')
      .set('X-Twilio-Signature', 'invalid_sig')
      .send(cbBody);
    expect(badCb.status).toBe(403);

    const host = 'api.test.local';
    const fullUrl = `http://${host}${webhookPath}`;
    const sortedData = `${fullUrl}MessageSidSM_ORDER_001MessageStatusdelivered`;
    const validTwilioSig = crypto
      .createHmac('sha1', env.TWILIO_AUTH_TOKEN)
      .update(sortedData, 'utf8')
      .digest('base64');

    const okCb = await request(app)
      .post(webhookPath)
      .set('Host', host)
      .set('X-Twilio-Signature', validTwilioSig)
      .type('form')
      .send(cbBody);
    expect(okCb.status).toBe(200);
    expect(okCb.body.data.updated).toBe(true);
    const deliveredLog = await NotificationLog.findOne({ providerMessageId: 'SM_ORDER_001' });
    expect(deliveredLog?.status).toBe('delivered');

    // 3. SMTP failure returns delivered: false, status: 'failed' honestly (never silently succeeds)
    env.SMTP_HOST = 'smtp.test.local';
    env.SMTP_USER = 'mailer@saitronics.in';
    env.SMTP_PASS = 'smtp_secret';
    vi.spyOn(nodemailer, 'createTransport').mockReturnValue({
      sendMail: vi.fn().mockRejectedValue(new Error('535 Authentication failed')),
      verify: vi.fn().mockRejectedValue(new Error('535 Authentication failed')),
    } as unknown as nodemailer.Transporter);

    const failedMail = await emailChannel.send({
      to: 'customer@example.com',
      subject: 'Order Confirmation',
      text: 'Test body',
      html: '<p>Test</p>',
    });
    expect(failedMail.delivered).toBe(false);
    expect(failedMail.status).toBe('failed');
    expect(failedMail.error).toContain('535 Authentication failed');

    // 4. Admin notification health & audit logs endpoint RBAC check
    expect((await staffAgent.get('/api/v1/admin/notifications/status')).status).toBe(403);
    const healthRes = await ownerAgent.get('/api/v1/admin/notifications/status');
    expect(healthRes.status).toBe(200);
    expect(healthRes.body.data.sms.provider).toBe('twilio');
    expect(healthRes.body.data.smtp.verified).toBe(false);
    expect(Array.isArray(healthRes.body.data.logs)).toBe(true);
  });
});
