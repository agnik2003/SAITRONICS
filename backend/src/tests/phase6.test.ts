import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app';
import { env } from '../config/env';
import { NotificationLog } from '../models/NotificationLog';
import { Order } from '../models/Order';
import { OtpVerification } from '../models/OtpVerification';
import { PaymentEvent } from '../models/PaymentEvent';
import { PendingOrderConfirmation } from '../models/PendingOrderConfirmation';
import { Product } from '../models/Product';
import { User } from '../models/User';
import {
  computeRazorpaySignature,
  computeWebhookSignature,
  MOCK_RAZORPAY_SECRET,
} from '../services/payment.service';
import { releaseExpiredReservations } from '../services/order.service';
import { clearTestMailOutbox, getTestMailOutbox } from '../services/mail.service';

function extractLatestOtp(): string {
  const otpMails = getTestMailOutbox().filter((m) =>
    m.subject.includes('Verification Code')
  );
  const last = otpMails[otpMails.length - 1];
  const match = last?.text.match(/is:\s*(\d{6})/);
  if (!match) throw new Error('No 6-digit OTP found in Email outbox');
  return match[1];
}

async function loginCustomer(
  app: ReturnType<typeof createApp>,
  email: string,
  phone: string,
  name = 'Payment Buyer'
) {
  const agent = request.agent(app);
  const preRes = await agent.get('/api/v1/auth/csrf-token');
  const preCsrf = preRes.body.data.csrfToken as string;
  const regReq = await agent
    .post('/api/v1/auth/register')
    .set('X-CSRF-Token', preCsrf)
    .send({ name, email, phone, password: 'Password123!' });
  expect(regReq.status).toBe(200);
  const verifyRes = await agent
    .post('/api/v1/auth/register/verify-otp')
    .set('X-CSRF-Token', preCsrf)
    .send({
      verificationId: regReq.body.data.verificationId,
      otp: extractLatestOtp(),
    });
  expect(verifyRes.status).toBe(201);
  const csrfRes = await agent.get('/api/v1/auth/csrf-token');
  return { agent, csrfToken: csrfRes.body.data.csrfToken as string };
}

async function placeOrderViaOtp(
  cust: { agent: request.Agent; csrfToken: string },
  payload: Record<string, unknown>
) {
  await OtpVerification.deleteMany({});
  const reqRes = await cust.agent
    .post('/api/v1/orders/request-confirmation-otp')
    .set('X-CSRF-Token', cust.csrfToken)
    .send(payload);
  expect(reqRes.status).toBe(200);
  const otp = extractLatestOtp();
  return cust.agent
    .post('/api/v1/orders/confirm')
    .set('X-CSRF-Token', cust.csrfToken)
    .send({ confirmationId: reqRes.body.data.confirmationId, otp });
}

describe('Phase 6: Razorpay Payments, HMAC Signatures, Webhooks & Idempotency', () => {
  const originalRzpId = env.RAZORPAY_KEY_ID;
  const originalRzpSecret = env.RAZORPAY_KEY_SECRET;
  const originalRzpWh = env.RAZORPAY_WEBHOOK_SECRET;
  const originalRzpConfigured = env.integrations.razorpayConfigured;

  beforeEach(async () => {
    env.RAZORPAY_KEY_ID = '';
    env.RAZORPAY_KEY_SECRET = '';
    env.RAZORPAY_WEBHOOK_SECRET = 'test_webhook_secret_123';
    env.integrations.razorpayConfigured = false;

    clearTestMailOutbox();
    await Promise.all([
      User.deleteMany({}),
      Product.deleteMany({}),
      Order.deleteMany({}),
      PaymentEvent.deleteMany({}),
      OtpVerification.deleteMany({}),
      PendingOrderConfirmation.deleteMany({}),
      NotificationLog.deleteMany({}),
    ]);
  });

  afterEach(() => {
    env.RAZORPAY_KEY_ID = originalRzpId;
    env.RAZORPAY_KEY_SECRET = originalRzpSecret;
    env.RAZORPAY_WEBHOOK_SECRET = originalRzpWh;
    env.integrations.razorpayConfigured = originalRzpConfigured;
  });

  it('creates Razorpay payment order, verifies HMAC signature, clears reservedCount, and handles duplicate verify safely', async () => {
    const prod = await Product.create({
      name: 'Payment Test Phone',
      slug: 'payment-test-phone',
      brand: 'Apple',
      category: 'smartphones',
      price: 79999,
      stockCount: 5,
      reservedCount: 0,
      inStock: true,
      status: 'published',
      description: 'Payment test',
      shortDescription: 'Payment test',
    });

    const app = createApp();
    const { agent, csrfToken } = await loginCustomer(app, 'riya@example.com', '9831250301', 'Riya Bose');

    const checkoutRes = await placeOrderViaOtp(
      { agent, csrfToken },
      {
        customerName: 'Riya Bose',
        customerEmail: 'riya@example.com',
        customerPhone: '9831250301',
        fulfillmentType: 'delivery',
        shippingAddress: '58 New GT Road, Uttarpara',
        city: 'Uttarpara',
        pincode: '712258',
        paymentMethod: 'upi',
        items: [{ productId: prod._id.toString(), quantity: 2 }],
      }
    );
    expect(checkoutRes.status).toBe(201);
    const orderId = checkoutRes.body.data.order.id as string;

    // Reserved stock held before payment
    let prodDoc = await Product.findById(prod._id);
    expect(prodDoc?.stockCount).toBe(3);
    expect(prodDoc?.reservedCount).toBe(2);

    // Initialize Razorpay order
    const initRes = await agent
      .post('/api/v1/payments/razorpay/create-order')
      .set('X-CSRF-Token', csrfToken)
      .send({ orderId });
    expect(initRes.status).toBe(201);
    expect(initRes.body.data.mode).toBe('mock');
    expect(initRes.body.data.amountPaise).toBe(79999 * 2 * 100);
    expect(initRes.body.data.supportedMethods).toEqual(['upi', 'card', 'netbanking', 'wallet']);
    const rzpOrderId = initRes.body.data.razorpayOrderId as string;

    // Re-calling create-order returns same razorpayOrderId idempotently
    const initAgain = await agent
      .post('/api/v1/payments/razorpay/create-order')
      .set('X-CSRF-Token', csrfToken)
      .send({ orderId });
    expect(initAgain.body.data.razorpayOrderId).toBe(rzpOrderId);

    // Tampered HMAC signature is rejected
    const badVerify = await agent
      .post('/api/v1/payments/razorpay/verify')
      .set('X-CSRF-Token', csrfToken)
      .send({
        orderId,
        razorpayOrderId: rzpOrderId,
        razorpayPaymentId: 'pay_valid_123',
        razorpaySignature: '0'.repeat(64),
        method: 'upi',
      });
    expect(badVerify.status).toBe(400);
    expect(badVerify.body.error.code).toBe('INVALID_PAYMENT_SIGNATURE');

    // Valid HMAC signature confirms order & clears reservedCount cleanly
    const validSig = computeRazorpaySignature(rzpOrderId, 'pay_valid_123', MOCK_RAZORPAY_SECRET);
    const okVerify = await agent
      .post('/api/v1/payments/razorpay/verify')
      .set('X-CSRF-Token', csrfToken)
      .send({
        orderId,
        razorpayOrderId: rzpOrderId,
        razorpayPaymentId: 'pay_valid_123',
        razorpaySignature: validSig,
        method: 'upi',
      });
    expect(okVerify.status).toBe(200);
    expect(okVerify.body.data.order.status).toBe('placed');
    expect(okVerify.body.data.order.paymentStatus).toBe('paid');

    prodDoc = await Product.findById(prod._id);
    expect(prodDoc?.stockCount).toBe(3);
    expect(prodDoc?.reservedCount).toBe(0);

    // Duplicate verify does not double-process or alter stock
    const dupVerify = await agent
      .post('/api/v1/payments/razorpay/verify')
      .set('X-CSRF-Token', csrfToken)
      .send({
        orderId,
        razorpayOrderId: rzpOrderId,
        razorpayPaymentId: 'pay_valid_123',
        razorpaySignature: validSig,
        method: 'upi',
      });
    expect(dupVerify.status).toBe(200);
    expect(dupVerify.body.data.alreadyProcessed).toBe(true);
    expect((await Product.findById(prod._id))?.stockCount).toBe(3);
  });

  it('releases reserved stock on payment failure and supports mock-complete only when unconfigured', async () => {
    const prod = await Product.create({
      name: 'Mock & Fail Phone',
      slug: 'mock-fail-phone',
      brand: 'Samsung',
      category: 'smartphones',
      price: 50000,
      stockCount: 3,
      reservedCount: 0,
      inStock: true,
      status: 'published',
      description: 'Test',
      shortDescription: 'Test',
    });

    const app = createApp();
    const { agent, csrfToken } = await loginCustomer(app, 'card@example.com', '9831250302', 'Card Buyer');

    // Order 1 -> mock-complete with card
    const o1 = await placeOrderViaOtp(
      { agent, csrfToken },
      {
        customerName: 'Card Buyer',
        customerEmail: 'card@example.com',
        customerPhone: '9831250302',
        fulfillmentType: 'delivery',
        shippingAddress: '58 GT Road',
        city: 'Uttarpara',
        pincode: '712258',
        paymentMethod: 'card',
        items: [{ productId: prod._id.toString(), quantity: 1 }],
      }
    );
    expect(o1.status).toBe(201);

    const mockRes = await agent
      .post('/api/v1/payments/razorpay/mock-complete')
      .set('X-CSRF-Token', csrfToken)
      .send({
        orderId: o1.body.data.order.id,
        method: 'card',
      });
    expect(mockRes.status).toBe(200);
    expect(mockRes.body.data.order.paymentStatus).toBe('paid');
    expect((await Product.findById(prod._id))?.stockCount).toBe(2);

    // Order 2 -> fails -> restores stock to 2
    const o2 = await placeOrderViaOtp(
      { agent, csrfToken },
      {
        customerName: 'Card Buyer',
        customerEmail: 'card@example.com',
        customerPhone: '9831250302',
        fulfillmentType: 'delivery',
        shippingAddress: '58 GT Road',
        city: 'Uttarpara',
        pincode: '712258',
        paymentMethod: 'netbanking',
        items: [{ productId: prod._id.toString(), quantity: 2 }],
      }
    );
    expect(o2.status).toBe(201);
    expect((await Product.findById(prod._id))?.stockCount).toBe(0);

    const failRes = await agent
      .post('/api/v1/payments/razorpay/fail')
      .set('X-CSRF-Token', csrfToken)
      .send({
        orderId: o2.body.data.order.id,
        reason: 'Bank declined authorization',
      });
    expect(failRes.status).toBe(200);
    expect(failRes.body.data.order.status).toBe('cancelled');
    expect(failRes.body.data.order.paymentStatus).toBe('failed');
    expect((await Product.findById(prod._id))?.stockCount).toBe(2);
    expect((await Product.findById(prod._id))?.reservedCount).toBe(0);

    // mock-complete rejected when real Razorpay keys are configured
    env.RAZORPAY_KEY_ID = 'rzp_test_real';
    env.RAZORPAY_KEY_SECRET = 'rzp_secret_real';
    env.integrations.razorpayConfigured = true;
    const disabledMock = await agent
      .post('/api/v1/payments/razorpay/mock-complete')
      .set('X-CSRF-Token', csrfToken)
      .send({ orderId: o1.body.data.order.id, method: 'wallet' });
    expect(disabledMock.status).toBe(403);
    expect(disabledMock.body.error.code).toBe('MOCK_DISABLED');
  });

  it('verifies webhook raw-body HMAC, enforces idempotency on replays, and flags late payments safely', async () => {
    const prod = await Product.create({
      name: 'Webhook Phone',
      slug: 'webhook-phone',
      brand: 'OnePlus',
      category: 'smartphones',
      price: 64999,
      stockCount: 4,
      reservedCount: 0,
      inStock: true,
      status: 'published',
      description: 'Webhook test',
      shortDescription: 'Webhook',
    });

    const app = createApp();
    const { agent, csrfToken } = await loginCustomer(app, 'wh@example.com', '9831250303', 'Webhook Cust');

    // 1. Order captured via webhook (netbanking)
    const o1 = await placeOrderViaOtp(
      { agent, csrfToken },
      {
        customerName: 'Webhook Cust',
        customerEmail: 'wh@example.com',
        customerPhone: '9831250303',
        fulfillmentType: 'delivery',
        shippingAddress: '58 GT Road',
        city: 'Uttarpara',
        pincode: '712258',
        paymentMethod: 'netbanking',
        items: [{ productId: prod._id.toString(), quantity: 1 }],
      }
    );
    const order1Id = o1.body.data.order.id as string;
    const init1 = await agent
      .post('/api/v1/payments/razorpay/create-order')
      .set('X-CSRF-Token', csrfToken)
      .send({ orderId: order1Id });
    const rzpOrd1 = init1.body.data.razorpayOrderId as string;

    const capturedPayload = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_wh_001',
            order_id: rzpOrd1,
            method: 'netbanking',
            status: 'captured',
          },
        },
      },
    });
    const badWh = await request(app)
      .post('/api/v1/payments/razorpay/webhook')
      .set('Content-Type', 'application/json')
      .set('X-Razorpay-Signature', 'bad_sig_000')
      .send(capturedPayload);
    expect(badWh.status).toBe(400);
    expect(badWh.body.error.code).toBe('INVALID_WEBHOOK_SIGNATURE');

    const validWhSig = computeWebhookSignature(
      Buffer.from(capturedPayload, 'utf8'),
      'test_webhook_secret_123'
    );
    const okWh = await request(app)
      .post('/api/v1/payments/razorpay/webhook')
      .set('Content-Type', 'application/json')
      .set('X-Razorpay-Signature', validWhSig)
      .set('X-Razorpay-Event-Id', 'evt_capture_001')
      .send(capturedPayload);
    expect(okWh.status).toBe(200);
    expect(okWh.body.data.paymentStatus).toBe('paid');
    expect(okWh.body.data.orderStatus).toBe('placed');
    expect((await Product.findById(prod._id))?.reservedCount).toBe(0);

    // Replay same webhook event -> safely ignored as duplicate
    const replayWh = await request(app)
      .post('/api/v1/payments/razorpay/webhook')
      .set('Content-Type', 'application/json')
      .set('X-Razorpay-Signature', validWhSig)
      .set('X-Razorpay-Event-Id', 'evt_capture_001')
      .send(capturedPayload);
    expect(replayWh.status).toBe(200);
    expect(replayWh.body.data.duplicate).toBe(true);

    // 2. Late payment webhook AFTER 15-min reservation expiry
    const o2 = await placeOrderViaOtp(
      { agent, csrfToken },
      {
        customerName: 'Webhook Cust',
        customerEmail: 'wh@example.com',
        customerPhone: '9831250303',
        fulfillmentType: 'delivery',
        shippingAddress: '58 GT Road',
        city: 'Uttarpara',
        pincode: '712258',
        paymentMethod: 'wallet',
        items: [{ productId: prod._id.toString(), quantity: 2 }],
      }
    );
    const order2Id = o2.body.data.order.id as string;
    const init2 = await agent
      .post('/api/v1/payments/razorpay/create-order')
      .set('X-CSRF-Token', csrfToken)
      .send({ orderId: order2Id });
    const rzpOrd2 = init2.body.data.razorpayOrderId as string;

    // Expire reservation & run releaseExpiredReservations -> stock goes back to 3
    await Order.findByIdAndUpdate(order2Id, {
      $set: { reservationExpiresAt: new Date(Date.now() - 60_000) },
    });
    await releaseExpiredReservations();
    expect((await Product.findById(prod._id))?.stockCount).toBe(3);

    // Late webhook arrives -> does NOT deduct released stock; flags order for refund
    const latePayload = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_late_002',
            order_id: rzpOrd2,
            method: 'wallet',
            status: 'captured',
          },
        },
      },
    });
    const lateSig = computeWebhookSignature(
      Buffer.from(latePayload, 'utf8'),
      'test_webhook_secret_123'
    );
    const lateWhRes = await request(app)
      .post('/api/v1/payments/razorpay/webhook')
      .set('Content-Type', 'application/json')
      .set('X-Razorpay-Signature', lateSig)
      .set('X-Razorpay-Event-Id', 'evt_late_002')
      .send(latePayload);
    expect(lateWhRes.status).toBe(200);
    expect(lateWhRes.body.data.latePaymentRefundFlagged).toBe(true);
    expect(lateWhRes.body.data.paymentStatus).toBe('refunded');
    expect((await Product.findById(prod._id))?.stockCount).toBe(3);
  });
});
