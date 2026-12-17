import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app';
import { env } from '../config/env';
import { Brand } from '../models/Brand';
import { Category } from '../models/Category';
import { NotificationLog } from '../models/NotificationLog';
import { Order } from '../models/Order';
import { OtpVerification } from '../models/OtpVerification';
import { PaymentEvent } from '../models/PaymentEvent';
import { PendingOrderConfirmation } from '../models/PendingOrderConfirmation';
import { Product } from '../models/Product';
import { Review } from '../models/Review';
import { User, UserRole } from '../models/User';
import { hashPassword } from '../services/auth.service';
import { clearTestMailOutbox, getTestMailOutbox } from '../services/mail.service';
import { notificationHub } from '../services/notification.service';
import { clearTestSmsOutbox, getTestSmsOutbox } from '../services/sms.service';

function extractLatestOtp(): string {
  const outbox = getTestSmsOutbox();
  const last = outbox[outbox.length - 1];
  const match = last?.body.match(/(\d{6})/);
  if (!match) throw new Error('No 6-digit OTP found in SMS outbox');
  return match[1];
}

async function loginCustomer(
  app: ReturnType<typeof createApp>,
  email: string,
  name = 'Customer User',
  phone = '9831250401'
) {
  const agent = request.agent(app);
  const preRes = await agent.get('/api/v1/auth/csrf-token');
  const preCsrf = preRes.body.data.csrfToken as string;
  const regReq = await agent
    .post('/api/v1/auth/register')
    .set('X-CSRF-Token', preCsrf)
    .send({ name, email, phone, password: 'Password123!' });
  expect(regReq.status).toBe(200);
  const regRes = await agent
    .post('/api/v1/auth/register/verify-otp')
    .set('X-CSRF-Token', preCsrf)
    .send({
      verificationId: regReq.body.data.verificationId,
      otp: extractLatestOtp(),
    });
  expect(regRes.status).toBe(201);
  const csrfRes = await agent.get('/api/v1/auth/csrf-token');
  return {
    agent,
    csrfToken: csrfRes.body.data.csrfToken as string,
    userId: regRes.body.data.user.id as string,
  };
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
  return {
    agent,
    csrfToken: csrfRes.body.data.csrfToken as string,
  };
}

describe('Phase 7: Notifications, Invoices, Packing Slips, Reviews, Customers & Reports', () => {
  beforeEach(async () => {
    clearTestMailOutbox();
    clearTestSmsOutbox();
    env.RAZORPAY_KEY_ID = '';
    env.RAZORPAY_KEY_SECRET = '';
    env.integrations.razorpayConfigured = false;

    await Promise.all([
      User.deleteMany({}),
      Product.deleteMany({}),
      Category.deleteMany({}),
      Brand.deleteMany({}),
      Order.deleteMany({}),
      PaymentEvent.deleteMany({}),
      Review.deleteMany({}),
      OtpVerification.deleteMany({}),
      PendingOrderConfirmation.deleteMany({}),
      NotificationLog.deleteMany({}),
    ]);
  });

  it('dispatches order confirmation, payment confirmation, status emails, and extensible channel alerts', async () => {
    const product = await Product.create({
      name: 'Notify Flagship 5G',
      slug: 'notify-flagship-5g',
      brand: 'Apple',
      category: 'smartphones',
      price: 89999,
      shortDescription: 'Flagship smartphone',
      description: 'Flagship smartphone with official warranty.',
      stockCount: 5,
      status: 'published',
      inStock: true,
      variants: [{ id: 'v1', name: '256GB', price: 89999, sku: 'APL-NF5G-256', stockCount: 5 }],
    });

    const smsLog: string[] = [];
    notificationHub.registerChannel({
      channel: 'sms',
      isConfigured: () => true,
      async dispatch(payload) {
        if (payload.recipient.phone) {
          smsLog.push(`${payload.eventType}:${payload.recipient.phone}`);
        }
        return { channel: 'sms', delivered: true, mode: 'test-mock' };
      },
    });

    const app = createApp();
    const { agent: custAgent, csrfToken: custCsrf } = await loginCustomer(
      app,
      'arjun.sen@example.com',
      'Arjun Sen',
      '9831250410'
    );
    const { agent: managerAgent, csrfToken: managerCsrf } = await loginStaff(
      app,
      'manager',
      'mgr-notify@saitronics.com'
    );

    const createRes = await placeOrderViaOtp(
      { agent: custAgent, csrfToken: custCsrf },
      {
        customerName: 'Arjun Sen',
        customerEmail: 'arjun.sen@example.com',
        customerPhone: '9831250410',
        fulfillmentType: 'delivery',
        shippingAddress: '58/3 New GT Road, Uttarpara',
        lat: 22.656358,
        lng: 88.3483971,
        paymentMethod: 'upi',
        items: [{ productId: product._id.toString(), variantId: 'v1', quantity: 1 }],
      }
    );

    expect(createRes.status).toBe(201);
    const order = createRes.body.data.order;

    // 1. Order created notification sent
    let outbox = getTestMailOutbox();
    expect(outbox.some((m) => m.subject.includes(`Order Confirmation #${order.orderNumber}`))).toBe(true);
    expect(smsLog).toContain('order_created:+919831250410');

    // 2. Payment captured sends payment confirmation email
    const payRes = await custAgent
      .post('/api/v1/payments/razorpay/mock-complete')
      .set('X-CSRF-Token', custCsrf)
      .send({ orderId: order.id, method: 'upi' });
    expect(payRes.status).toBe(200);

    outbox = getTestMailOutbox();
    expect(outbox.some((m) => m.subject.includes(`Payment Confirmed for Order #${order.orderNumber}`))).toBe(true);
    expect(smsLog).toContain('payment_confirmed:+919831250410');

    // 3. Admin status update sends status update email
    const shipRes = await managerAgent
      .patch(`/api/v1/admin/orders/${order.id}/status`)
      .set('X-CSRF-Token', managerCsrf)
      .send({ status: 'shipped', note: 'Dispatched via BlueDart' });
    expect(shipRes.status).toBe(200);

    outbox = getTestMailOutbox();
    expect(
      outbox.some((m) => m.subject.includes(`Order #${order.orderNumber} Update: SHIPPED`))
    ).toBe(true);
  });

  it('serves printable tax invoices and packing slips with strict authorization', async () => {
    const product = await Product.create({
      name: 'Invoice Phone Pro',
      slug: 'invoice-phone-pro',
      brand: 'Samsung',
      category: 'smartphones',
      price: 75000,
      shortDescription: 'Invoice flagship device',
      description: 'Invoice flagship device with GST billing.',
      stockCount: 4,
      status: 'published',
      inStock: true,
      variants: [{ id: 'v1', name: '512GB', price: 75000, sku: 'SAM-INV-512', stockCount: 4 }],
    });

    const app = createApp();
    const { agent: custA, csrfToken: csrfA } = await loginCustomer(app, 'custA@example.com', 'Customer A', '9831250421');
    const { agent: custB } = await loginCustomer(app, 'custB@example.com', 'Customer B', '9831250422');
    const { agent: staffAgent } = await loginStaff(app, 'order_staff', 'staff-inv@saitronics.com');

    const orderRes = await placeOrderViaOtp(
      { agent: custA, csrfToken: csrfA },
      {
        customerName: 'Customer A',
        customerEmail: 'custA@example.com',
        customerPhone: '9831250421',
        fulfillmentType: 'delivery',
        shippingAddress: '58/3 New GT Road, Uttarpara',
        lat: 22.656358,
        lng: 88.3483971,
        paymentMethod: 'cod',
        items: [{ productId: product._id.toString(), variantId: 'v1', quantity: 1 }],
      }
    );
    expect(orderRes.status).toBe(201);
    const order = orderRes.body.data.order;

    // Owner customer can fetch invoice HTML
    const custInvoice = await custA.get(`/api/v1/orders/${order.id}/invoice`);
    expect(custInvoice.status).toBe(200);
    expect(custInvoice.headers['content-type']).toContain('text/html');
    expect(custInvoice.text).toContain('Tax Invoice');
    expect(custInvoice.text).toContain(order.orderNumber);
    expect(custInvoice.text).toContain('SAM-INV-512');

    // Unauthenticated invoice access is blocked
    const anonInvoice = await request(app).get(`/api/v1/orders/${order.id}/invoice`);
    expect(anonInvoice.status).toBe(401);

    // Other customer blocked
    const forbiddenInvoice = await custB.get(`/api/v1/orders/${order.id}/invoice`);
    expect(forbiddenInvoice.status).toBe(403);

    // Order staff can fetch Packing Slip HTML
    const packingSlip = await staffAgent.get(`/api/v1/admin/orders/${order.id}/packing-slip`);
    expect(packingSlip.status).toBe(200);
    expect(packingSlip.headers['content-type']).toContain('text/html');
    expect(packingSlip.text).toContain('Packing Slip');
    expect(packingSlip.text).toContain('SAM-INV-512');
    expect(packingSlip.text).toContain('Invoice Phone Pro');
  });

  it('queues customer reviews for moderation, enforces RBAC, and updates product rating summary', async () => {
    const product = await Product.create({
      name: 'Reviewed Phone X',
      slug: 'reviewed-phone-x',
      brand: 'Xiaomi',
      category: 'smartphones',
      price: 59999,
      shortDescription: 'Camera flagship phone',
      description: 'Camera flagship phone for customer review test.',
      stockCount: 6,
      status: 'published',
      inStock: true,
      rating: 0,
      reviewCount: 0,
    });

    const app = createApp();
    const { agent: custAgent, csrfToken: custCsrf } = await loginCustomer(
      app,
      'reviewer@example.com',
      'Rhea Kapoor',
      '9831250430'
    );
    const { agent: staffAgent, csrfToken: staffCsrf } = await loginStaff(
      app,
      'order_staff',
      'staff-rev@saitronics.com'
    );
    const { agent: managerAgent, csrfToken: managerCsrf } = await loginStaff(
      app,
      'manager',
      'mgr-rev@saitronics.com'
    );

    // Place an order via OTP so verifiedPurchase becomes true
    await placeOrderViaOtp(
      { agent: custAgent, csrfToken: custCsrf },
      {
        customerName: 'Rhea Kapoor',
        customerEmail: 'reviewer@example.com',
        customerPhone: '9831250430',
        fulfillmentType: 'pickup',
        shippingAddress: 'Uttarpara Showroom',
        paymentMethod: 'pay_at_store',
        items: [{ productId: product._id.toString(), quantity: 1 }],
      }
    );

    // Submit review -> pending, not visible publicly yet
    const submitRes = await custAgent
      .post(`/api/v1/products/${product.slug}/reviews`)
      .set('X-CSRF-Token', custCsrf)
      .send({
        customerName: 'Rhea Kapoor',
        rating: 5,
        title: 'Superb camera & fast display',
        comment: 'Very happy with pickup experience and camera detail.',
      });
    expect(submitRes.status).toBe(201);
    const reviewId = submitRes.body.data.review.id as string;
    expect(submitRes.body.data.review.status).toBe('pending');
    expect(submitRes.body.data.review.verifiedPurchase).toBe(true);

    const beforeApprovePublic = await request(app).get(`/api/v1/products/${product.slug}/reviews`);
    expect(beforeApprovePublic.status).toBe(200);
    expect(beforeApprovePublic.body.data.reviews).toHaveLength(0);

    // order_staff cannot moderate
    const staffBlock = await staffAgent
      .patch(`/api/v1/admin/reviews/${reviewId}/status`)
      .set('X-CSRF-Token', staffCsrf)
      .send({ status: 'approved' });
    expect(staffBlock.status).toBe(403);

    // manager approves -> visible publicly + updates product rating & reviewCount
    const approveRes = await managerAgent
      .patch(`/api/v1/admin/reviews/${reviewId}/status`)
      .set('X-CSRF-Token', managerCsrf)
      .send({ status: 'approved' });
    expect(approveRes.status).toBe(200);

    const afterApprovePublic = await request(app).get(`/api/v1/products/${product.slug}/reviews`);
    expect(afterApprovePublic.body.data.reviews).toHaveLength(1);
    expect(afterApprovePublic.body.data.summary).toEqual({ average: 5, count: 1 });

    const updatedProduct = await Product.findById(product._id);
    expect(updatedProduct?.rating).toBe(5);
    expect(updatedProduct?.reviewCount).toBe(1);

    // delete removes it and resets summary cleanly
    const deleteRes = await managerAgent
      .delete(`/api/v1/admin/reviews/${reviewId}`)
      .set('X-CSRF-Token', managerCsrf);
    expect(deleteRes.status).toBe(200);

    const refreshedProduct = await Product.findById(product._id);
    expect(refreshedProduct?.reviewCount).toBe(0);
    expect(refreshedProduct?.rating).toBe(0);
  });

  it('aggregates customer directory & sales/stock reports and blocks order_staff from exporting CSVs', async () => {
    await Category.create({ name: 'Smartphones', slug: 'smartphones', order: 1, isVisible: true });
    await Brand.create({ name: 'Apple', slug: 'apple', order: 1, isActive: true });

    const product = await Product.create({
      name: 'Report Device 15',
      slug: 'report-device-15',
      brand: 'Apple',
      category: 'smartphones',
      price: 100000,
      shortDescription: 'Analytics flagship phone',
      description: 'Analytics flagship phone for sales and stock report test.',
      stockCount: 4,
      lowStockThreshold: 5,
      status: 'published',
      inStock: true,
      variants: [{ id: 'v1', name: '256GB', price: 100000, sku: 'APL-REP-256', stockCount: 4 }],
    });

    const app = createApp();
    const { agent: custAgent, csrfToken: custCsrf, userId: custUserId } = await loginCustomer(
      app,
      'vip@example.com',
      '=FormulaName',
      '9831250440'
    );
    const { agent: staffAgent } = await loginStaff(app, 'order_staff', 'staff-rep@saitronics.com');
    const { agent: ownerAgent } = await loginStaff(app, 'owner', 'owner-rep@saitronics.com');

    const ordRes = await placeOrderViaOtp(
      { agent: custAgent, csrfToken: custCsrf },
      {
        customerName: '=FormulaName',
        customerEmail: 'vip@example.com',
        customerPhone: '9831250440',
        fulfillmentType: 'pickup',
        shippingAddress: 'Uttarpara Showroom',
        paymentMethod: 'pay_at_store',
        items: [{ productId: product._id.toString(), variantId: 'v1', quantity: 2 }],
      }
    );
    expect(ordRes.status).toBe(201);

    // Customer directory works for staff
    const dirRes = await staffAgent.get('/api/v1/admin/customers');
    expect(dirRes.status).toBe(200);
    expect(dirRes.body.data.customers).toHaveLength(1);
    expect(dirRes.body.data.customers[0].totalOrders).toBe(1);
    expect(dirRes.body.data.customers[0].totalSpend).toBe(200000);

    // Customer detail works cleanly
    const detailRes = await staffAgent.get(`/api/v1/admin/customers/${custUserId}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.orders).toHaveLength(1);

    // order_staff blocked on customer CSV, sales CSV, and stock CSV
    expect((await staffAgent.get('/api/v1/admin/customers/export')).status).toBe(403);
    expect((await staffAgent.get('/api/v1/admin/reports/sales/export')).status).toBe(403);
    expect((await staffAgent.get('/api/v1/admin/reports/stock/export')).status).toBe(403);

    // Owner gets CSV exports (with Excel formula injection neutralized!)
    const custCsvRes = await ownerAgent.get('/api/v1/admin/customers/export');
    expect(custCsvRes.status).toBe(200);
    expect(custCsvRes.headers['content-type']).toContain('text/csv');
    expect(custCsvRes.text).toContain("'=FormulaName");

    // Sales & Stock summary
    const summaryRes = await ownerAgent.get('/api/v1/admin/reports/summary');
    expect(summaryRes.status).toBe(200);
    expect(summaryRes.body.data.summary.totalRevenue).toBe(200000);
    expect(summaryRes.body.data.summary.totalUnitsSold).toBe(2);
    expect(summaryRes.body.data.summary.inventoryValuation).toBe(200000); // 2 remaining * 100000
    expect(summaryRes.body.data.summary.lowStockCount).toBe(1);

    const salesCsvRes = await ownerAgent.get('/api/v1/admin/reports/sales/export');
    expect(salesCsvRes.status).toBe(200);
    expect(salesCsvRes.headers['content-type']).toContain('text/csv');
    expect(salesCsvRes.text).toContain('APL-REP-256');

    const stockCsvRes = await ownerAgent.get('/api/v1/admin/reports/stock/export');
    expect(stockCsvRes.status).toBe(200);
    expect(stockCsvRes.headers['content-type']).toContain('text/csv');
    expect(stockCsvRes.text).toContain('low_stock');
  });
});
