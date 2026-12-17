import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app';
import { env } from '../config/env';
import { Cart } from '../models/Cart';
import { Coupon } from '../models/Coupon';
import { NotificationLog } from '../models/NotificationLog';
import { Order } from '../models/Order';
import { OtpVerification } from '../models/OtpVerification';
import { PendingOrderConfirmation } from '../models/PendingOrderConfirmation';
import { Product } from '../models/Product';
import { StockAdjustment } from '../models/StockAdjustment';
import { StoreSettings } from '../models/StoreSettings';
import { User, UserRole } from '../models/User';
import { Wishlist } from '../models/Wishlist';
import { seedOwnerFromEnv } from '../seed/seedOwner';
import { hashPassword } from '../services/auth.service';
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
  name = 'Customer User',
  phone = '9831250575'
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
  return {
    agent,
    csrfToken: csrfRes.body.data.csrfToken as string,
    userId: verifyRes.body.data.user.id as string,
  };
}

async function requestOrderConfirmation(
  cust: { agent: request.Agent; csrfToken: string },
  payload: Record<string, unknown>
) {
  const reqRes = await cust.agent
    .post('/api/v1/orders/request-confirmation-otp')
    .set('X-CSRF-Token', cust.csrfToken)
    .send(payload);
  return reqRes;
}

async function confirmOrderViaOtp(
  cust: { agent: request.Agent; csrfToken: string },
  payload: Record<string, unknown>
) {
  const reqRes = await requestOrderConfirmation(cust, payload);
  if (reqRes.status !== 200) return reqRes;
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
  if (role === 'owner') {
    await seedOwnerFromEnv();
  } else {
    const passwordHash = await hashPassword('StaffPass123!');
    await User.create({
      name: `${role} Staff`,
      email,
      passwordHash,
      role,
      isActive: true,
    });
  }

  const agent = request.agent(app);
  const preRes = await agent.get('/api/v1/auth/csrf-token');
  const loginRes = await agent
    .post('/api/v1/admin/auth/login')
    .set('X-CSRF-Token', preRes.body.data.csrfToken as string)
    .send({
      email: role === 'owner' ? env.SUPER_ADMIN_EMAIL : email,
      password: role === 'owner' ? env.SUPER_ADMIN_PASSWORD : 'StaffPass123!',
    });
  expect(loginRes.status).toBe(200);
  const csrfRes = await agent.get('/api/v1/auth/csrf-token');
  return { agent, csrfToken: csrfRes.body.data.csrfToken as string };
}

describe('Phase 5: Cart, Coupons, Delivery Radius, Orders & Stock Reservations', () => {
  beforeEach(async () => {
    env.ENABLE_COD = true;
    env.ENABLE_PAY_AT_STORE = true;

    clearTestMailOutbox();
    await Promise.all([
      User.deleteMany({}),
      Product.deleteMany({}),
      Coupon.deleteMany({}),
      Cart.deleteMany({}),
      Wishlist.deleteMany({}),
      Order.deleteMany({}),
      OtpVerification.deleteMany({}),
      PendingOrderConfirmation.deleteMany({}),
      NotificationLog.deleteMany({}),
      StockAdjustment.deleteMany({}),
      StoreSettings.deleteMany({}),
    ]);
  });

  it('calculates pricing, GST, and coupons strictly on the server and rejects expired/invalid coupons', async () => {
    const prod = await Product.create({
      name: 'Flagship Phone X',
      slug: 'flagship-phone-x',
      brand: 'Apple',
      category: 'smartphones',
      price: 100000,
      stockCount: 5,
      inStock: true,
      status: 'published',
      description: 'Desc',
      shortDescription: 'Short',
      variants: [
        { id: 'v-256', name: '256GB', storage: '256GB', price: 100000, sku: 'FPX-256', stockCount: 5 },
      ],
    });

    await Coupon.create([
      {
        code: 'SAVE10',
        type: 'percentage',
        value: 10,
        minOrder: 20000,
        maxDiscount: 5000,
        startDate: '2025-01-01',
        endDate: '2029-12-31',
        usageLimit: 10,
        usageCount: 0,
        isActive: true,
      },
      {
        code: 'EXPIRED50',
        type: 'flat',
        value: 5000,
        minOrder: 1000,
        startDate: '2020-01-01',
        endDate: '2021-01-01',
        usageLimit: 10,
        usageCount: 0,
        isActive: true,
      },
    ]);

    const app = createApp();
    const { agent, csrfToken } = await loginCustomer(app, 'quote@example.com', 'Quote Cust', '9831250101');

    // Server quote ignores client price & enforces maxDiscount cap of 5000
    const quoteRes = await agent
      .post('/api/v1/cart/quote')
      .set('X-CSRF-Token', csrfToken)
      .send({
        items: [{ productId: prod._id.toString(), variantId: 'v-256', quantity: 1 }],
        couponCode: 'SAVE10',
        fulfillmentType: 'delivery',
      });
    expect(quoteRes.status).toBe(200);
    expect(quoteRes.body.data.quote.subtotal).toBe(100000);
    expect(quoteRes.body.data.quote.discount).toBe(5000);
    expect(quoteRes.body.data.quote.shipping).toBe(0);
    expect(quoteRes.body.data.quote.grandTotal).toBe(95000);
    expect(quoteRes.body.data.quote.gstAmount).toBeGreaterThan(0);

    // Expired coupon check
    const expiredRes = await agent
      .post('/api/v1/coupons/validate')
      .set('X-CSRF-Token', csrfToken)
      .send({ code: 'EXPIRED50', subtotal: 100000 });
    expect(expiredRes.status).toBe(200);
    expect(expiredRes.body.data.valid).toBe(false);
  });

  it('prevents concurrent purchase of the last item in stock so stock never goes negative', async () => {
    const prod = await Product.create({
      name: 'Limited Edition Phone',
      slug: 'limited-edition-phone',
      brand: 'Samsung',
      category: 'smartphones',
      price: 89999,
      stockCount: 1,
      inStock: true,
      status: 'published',
      description: 'Last unit test',
      shortDescription: 'Last unit',
      variants: [
        { id: 'v-last', name: '256GB', storage: '256GB', price: 89999, sku: 'LEP-256', stockCount: 1 },
      ],
    });

    const app = createApp();
    const c1 = await loginCustomer(app, 'buyer1@example.com', 'Buyer 1', '9831250201');
    const c2 = await loginCustomer(app, 'buyer2@example.com', 'Buyer 2', '9831250202');

    const basePayload = {
      customerName: 'Buyer Test',
      customerEmail: 'buyer@example.com',
      fulfillmentType: 'delivery',
      shippingAddress: '58 New GT Road, Uttarpara',
      city: 'Uttarpara',
      state: 'West Bengal',
      pincode: '712258',
      paymentMethod: 'cod',
      items: [{ productId: prod._id.toString(), variantId: 'v-last', quantity: 1 }],
    };

    const req1 = await requestOrderConfirmation(c1, { ...basePayload, customerPhone: '9831250201' });
    const otp1 = extractLatestOtp();
    const req2 = await requestOrderConfirmation(c2, { ...basePayload, customerPhone: '9831250202' });
    const otp2 = extractLatestOtp();

    const [res1, res2] = await Promise.all([
      c1.agent
        .post('/api/v1/orders/confirm')
        .set('X-CSRF-Token', c1.csrfToken)
        .send({ confirmationId: req1.body.data.confirmationId, otp: otp1 }),
      c2.agent
        .post('/api/v1/orders/confirm')
        .set('X-CSRF-Token', c2.csrfToken)
        .send({ confirmationId: req2.body.data.confirmationId, otp: otp2 }),
    ]);

    const statuses = [res1.status, res2.status].sort();
    expect(statuses).toEqual([201, 409]);

    const freshProd = await Product.findById(prod._id);
    expect(freshProd?.stockCount).toBe(0);
    expect(freshProd?.variants[0].stockCount).toBe(0);
    expect(freshProd?.inStock).toBe(false);
  });

  it('enforces 10km delivery radius, allows out-of-radius approval by owner/manager only, and restores stock on rejection', async () => {
    const prod = await Product.create({
      name: 'Galaxy Flagship',
      slug: 'galaxy-flagship',
      brand: 'Samsung',
      category: 'smartphones',
      price: 75000,
      stockCount: 4,
      inStock: true,
      status: 'published',
      description: 'Radius test',
      shortDescription: 'Radius test',
    });

    const app = createApp();
    const guest = await loginCustomer(app, 'radcust@example.com', 'Far Buyer', '9831250203');
    const orderStaff = await loginStaff(app, 'order_staff', 'radstaff@saitronics.in');
    const manager = await loginStaff(app, 'manager', 'radmgr@saitronics.in');

    // Within 10km (Uttarpara 712258)
    const nearCheck = await guest.agent
      .post('/api/v1/delivery/check')
      .set('X-CSRF-Token', guest.csrfToken)
      .send({ address: 'New GT Road', city: 'Uttarpara', pincode: '712258' });
    expect(nearCheck.status).toBe(200);
    expect(nearCheck.body.data.withinRadius).toBe(true);
    expect(nearCheck.body.data.distanceKm).toBeLessThanOrEqual(10);

    // Outside 10km (Salt Lake 700091)
    const farCheck = await guest.agent
      .post('/api/v1/delivery/check')
      .set('X-CSRF-Token', guest.csrfToken)
      .send({ address: 'Sector V, Salt Lake', city: 'Kolkata', pincode: '700091' });
    expect(farCheck.status).toBe(200);
    expect(farCheck.body.data.withinRadius).toBe(false);
    expect(farCheck.body.data.distanceKm).toBeGreaterThan(10);

    // Ordering outside radius without requestDeliveryApproval fails
    const blockedOrder = await confirmOrderViaOtp(guest, {
      customerName: 'Far Buyer',
      customerEmail: 'far@example.com',
      customerPhone: '9831250203',
      fulfillmentType: 'delivery',
      shippingAddress: 'Sector V, Salt Lake',
      city: 'Kolkata',
      pincode: '700091',
      paymentMethod: 'cod',
      items: [{ productId: prod._id.toString(), quantity: 1 }],
    });
    expect(blockedOrder.status).toBe(400);
    expect(blockedOrder.body.error.code).toBe('OUTSIDE_DELIVERY_RADIUS');

    // Requesting out-of-radius delivery places order in pending_delivery_approval & reserves stock
    const reqOrder = await confirmOrderViaOtp(guest, {
      customerName: 'Far Buyer',
      customerEmail: 'far@example.com',
      customerPhone: '9831250203',
      fulfillmentType: 'delivery',
      shippingAddress: 'Sector V, Salt Lake',
      city: 'Kolkata',
      pincode: '700091',
      requestDeliveryApproval: true,
      paymentMethod: 'cod',
      items: [{ productId: prod._id.toString(), quantity: 1 }],
    });
    expect(reqOrder.status).toBe(201);
    expect(reqOrder.body.data.order.status).toBe('pending_delivery_approval');
    const orderId = reqOrder.body.data.order.id as string;

    // Order Staff cannot approve/reject out-of-radius delivery
    const staffAttempt = await orderStaff.agent
      .patch(`/api/v1/admin/delivery-requests/${orderId}`)
      .set('X-CSRF-Token', orderStaff.csrfToken)
      .send({ decision: 'approved' });
    expect(staffAttempt.status).toBe(403);

    // Manager rejects -> status delivery_rejected & stock restored to 4
    const rejectRes = await manager.agent
      .patch(`/api/v1/admin/delivery-requests/${orderId}`)
      .set('X-CSRF-Token', manager.csrfToken)
      .send({ decision: 'rejected', note: 'Courier unavailable' });
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.data.order.status).toBe('delivery_rejected');

    const freshProd = await Product.findById(prod._id);
    expect(freshProd?.stockCount).toBe(4);
  });

  it('handles online reservation expiry, pay_at_store, COD toggle, unauthenticated rejection, and customer isolation', async () => {
    const prod = await Product.create({
      name: 'Audio Flagship XM5',
      slug: 'audio-flagship-xm5',
      brand: 'Sony',
      category: 'audio',
      price: 29990,
      stockCount: 3,
      inStock: true,
      status: 'published',
      description: 'ANC headphones',
      shortDescription: 'ANC',
    });

    const app = createApp();
    const custA = await loginCustomer(app, 'a@example.com', 'Customer A', '9831250211');
    const custB = await loginCustomer(app, 'b@example.com', 'Customer B', '9831250212');

    // Unauthenticated visitors are rejected on personal & order routes
    expect((await request(app).get('/api/v1/orders/my')).status).toBe(401);

    // Online payment (UPI) reserves stock for 15 minutes
    const upiRes = await confirmOrderViaOtp(custA, {
      customerName: 'Customer A',
      customerEmail: 'a@example.com',
      customerPhone: '9831250211',
      fulfillmentType: 'delivery',
      shippingAddress: '58 GT Road',
      city: 'Uttarpara',
      pincode: '712258',
      paymentMethod: 'upi',
      items: [{ productId: prod._id.toString(), quantity: 2 }],
    });
    expect(upiRes.status).toBe(201);
    expect(upiRes.body.data.order.status).toBe('pending_payment');
    const upiOrderId = upiRes.body.data.order.id as string;

    let prodDoc = await Product.findById(prod._id);
    expect(prodDoc?.stockCount).toBe(1);
    expect(prodDoc?.reservedCount).toBe(2);

    // Simulate expired 15-min reservation -> stock released back to 3 & reservedCount 0
    await Order.findByIdAndUpdate(upiOrderId, {
      $set: { reservationExpiresAt: new Date(Date.now() - 60_000) },
    });
    const released = await releaseExpiredReservations();
    expect(released).toBe(1);

    prodDoc = await Product.findById(prod._id);
    expect(prodDoc?.stockCount).toBe(3);
    expect(prodDoc?.reservedCount).toBe(0);

    // Pay at Store creates ready_for_pickup (clear cooldown to place immediate second order)
    await OtpVerification.deleteMany({});
    const pickupRes = await confirmOrderViaOtp(custA, {
      customerName: 'Customer A',
      customerEmail: 'a@example.com',
      customerPhone: '9831250211',
      fulfillmentType: 'pickup',
      shippingAddress: 'Showroom Pickup',
      paymentMethod: 'pay_at_store',
      items: [{ productId: prod._id.toString(), quantity: 1 }],
    });
    expect(pickupRes.status).toBe(201);
    expect(pickupRes.body.data.order.status).toBe('ready_for_pickup');
    const custAOrderId = pickupRes.body.data.order.id as string;

    // Customer B cannot read Customer A's order
    const otherRead = await custB.agent.get(`/api/v1/orders/${custAOrderId}`);
    expect(otherRead.status).toBe(403);

    // Customer A cancels own order -> stock restored to 3
    const cancelRes = await custA.agent
      .post(`/api/v1/orders/${custAOrderId}/cancel`)
      .set('X-CSRF-Token', custA.csrfToken)
      .send({ reason: 'Changed mind' });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.order.status).toBe('cancelled');
    expect((await Product.findById(prod._id))?.stockCount).toBe(3);

    // Disabled COD blocks COD checkout
    env.ENABLE_COD = false;
    await OtpVerification.deleteMany({});
    const codDisabledRes = await requestOrderConfirmation(custA, {
      customerName: 'Customer A',
      customerEmail: 'a@example.com',
      customerPhone: '9831250211',
      fulfillmentType: 'delivery',
      shippingAddress: '58 GT Road',
      city: 'Uttarpara',
      pincode: '712258',
      paymentMethod: 'cod',
      items: [{ productId: prod._id.toString(), quantity: 1 }],
    });
    expect(codDisabledRes.status).toBe(400);
    expect(codDisabledRes.body.error.code).toBe('PAYMENT_METHOD_DISABLED');
  });

  it('syncs cart & wishlist for logged-in customer and supports admin order fulfillment & return progression', async () => {
    const prod = await Product.create({
      name: 'Pixel Flagship 9',
      slug: 'pixel-flagship-9',
      brand: 'Google',
      category: 'smartphones',
      price: 79999,
      stockCount: 5,
      inStock: true,
      status: 'published',
      description: 'AI Camera phone',
      shortDescription: 'Pixel 9',
    });

    const app = createApp();
    const cust = await loginCustomer(app, 'shopper@example.com', 'Shopper', '9831250215');
    const staff = await loginStaff(app, 'order_staff', 'fulfill@saitronics.in');

    // Persistent wishlist & cart
    const wishRes = await cust.agent
      .post('/api/v1/wishlist/toggle')
      .set('X-CSRF-Token', cust.csrfToken)
      .send({ productId: prod._id.toString() });
    expect(wishRes.status).toBe(200);
    expect(wishRes.body.data.added).toBe(true);
    expect(wishRes.body.data.items).toHaveLength(1);

    const cartRes = await cust.agent
      .put('/api/v1/cart')
      .set('X-CSRF-Token', cust.csrfToken)
      .send({ items: [{ productId: prod._id.toString(), quantity: 2 }] });
    expect(cartRes.status).toBe(200);
    expect(cartRes.body.data.items).toHaveLength(1);
    expect(cartRes.body.data.items[0].quantity).toBe(2);

    // Place order & progress through admin fulfillment
    const orderRes = await confirmOrderViaOtp(cust, {
      customerName: 'Shopper',
      customerEmail: 'shopper@example.com',
      customerPhone: '9831250215',
      fulfillmentType: 'delivery',
      shippingAddress: '58 GT Road',
      city: 'Uttarpara',
      pincode: '712258',
      paymentMethod: 'cod',
      items: [{ productId: prod._id.toString(), quantity: 1 }],
    });
    expect(orderRes.status).toBe(201);
    const orderId = orderRes.body.data.order.id as string;

    const shipRes = await staff.agent
      .patch(`/api/v1/admin/orders/${orderId}/status`)
      .set('X-CSRF-Token', staff.csrfToken)
      .send({ status: 'shipped', note: 'Dispatched via BlueDart' });
    expect(shipRes.status).toBe(200);

    const deliverRes = await staff.agent
      .patch(`/api/v1/admin/orders/${orderId}/status`)
      .set('X-CSRF-Token', staff.csrfToken)
      .send({ status: 'delivered' });
    expect(deliverRes.status).toBe(200);

    // Customer cannot cancel delivered order, can request return
    const failCancel = await cust.agent
      .post(`/api/v1/orders/${orderId}/cancel`)
      .set('X-CSRF-Token', cust.csrfToken)
      .send({});
    expect(failCancel.status).toBe(400);

    const returnRes = await cust.agent
      .post(`/api/v1/orders/${orderId}/return`)
      .set('X-CSRF-Token', cust.csrfToken)
      .send({ reason: 'Display dead pixel noticed on unboxing' });
    expect(returnRes.status).toBe(200);
    expect(returnRes.body.data.order.status).toBe('return_requested');
  });

  it('uses Google Maps Geocoding API for live GPS coordinates and address lookup when configured', async () => {
    const originalMapsKey = env.GOOGLE_MAPS_API_KEY;
    const originalMapsConfigured = env.integrations.googleMapsConfigured;
    const originalFetch = globalThis.fetch;

    try {
      const app = createApp();
      const { agent, csrfToken } = await loginCustomer(app, 'maps@example.com', 'Maps User', '9831250219');

      env.GOOGLE_MAPS_API_KEY = 'test_google_maps_api_key';
      env.integrations.googleMapsConfigured = true;

      // 1. Live GPS reverse geocoding within 10km (Konnagar ~4.9 km north of Uttarpara showroom)
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          status: 'OK',
          results: [
            {
              formatted_address: '12 GT Road, Konnagar, West Bengal 712235, India',
              geometry: { location: { lat: 22.7005, lng: 88.3481 } },
              address_components: [
                { long_name: '12', short_name: '12', types: ['street_number'] },
                { long_name: 'GT Road', short_name: 'GT Road', types: ['route'] },
                { long_name: 'Konnagar', short_name: 'Konnagar', types: ['locality'] },
                { long_name: 'West Bengal', short_name: 'WB', types: ['administrative_area_level_1'] },
                { long_name: '712235', short_name: '712235', types: ['postal_code'] },
              ],
            },
          ],
        }),
      }) as unknown as typeof fetch;

      const liveRes = await agent
        .post('/api/v1/delivery/check')
        .set('X-CSRF-Token', csrfToken)
        .send({ lat: 22.7005, lng: 88.3481 });

      expect(liveRes.status).toBe(200);
      expect(liveRes.body.data.withinRadius).toBe(true);
      expect(liveRes.body.data.geocodeSource).toBe('google-maps');
      expect(liveRes.body.data.googleMapsConfigured).toBe(true);
      expect(liveRes.body.data.addressComponents.city).toBe('Konnagar');
      expect(liveRes.body.data.addressComponents.pincode).toBe('712235');
      expect(liveRes.body.data.googleMapsUrl).toContain('destination=22.7005,88.3481');

      // 2. Address forward geocoding outside 10km (Salt Lake ~12.6 km)
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          status: 'OK',
          results: [
            {
              formatted_address: 'Sector V, Salt Lake, Kolkata, West Bengal 700091, India',
              geometry: { location: { lat: 22.5726, lng: 88.431 } },
              address_components: [
                { long_name: 'Kolkata', short_name: 'Kolkata', types: ['locality'] },
                { long_name: '700091', short_name: '700091', types: ['postal_code'] },
              ],
            },
          ],
        }),
      }) as unknown as typeof fetch;

      const farRes = await agent
        .post('/api/v1/delivery/check')
        .set('X-CSRF-Token', csrfToken)
        .send({ address: 'Sector V, Salt Lake', city: 'Kolkata', pincode: '700091' });

      expect(farRes.status).toBe(200);
      expect(farRes.body.data.withinRadius).toBe(false);
      expect(farRes.body.data.distanceKm).toBeGreaterThan(10);
      expect(farRes.body.data.geocodeSource).toBe('google-maps');
    } finally {
      env.GOOGLE_MAPS_API_KEY = originalMapsKey;
      env.integrations.googleMapsConfigured = originalMapsConfigured;
      globalThis.fetch = originalFetch;
      vi.restoreAllMocks();
    }
  });
});
