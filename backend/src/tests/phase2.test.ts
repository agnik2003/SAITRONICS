import mongoose from 'mongoose';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app';
import { env } from '../config/env';
import { NotificationLog } from '../models/NotificationLog';
import { Order } from '../models/Order';
import { OtpVerification } from '../models/OtpVerification';
import { PendingOrderConfirmation } from '../models/PendingOrderConfirmation';
import { User } from '../models/User';
import { seedOwnerFromEnv } from '../seed/seedOwner';
import { hashPassword, hashResetToken } from '../services/auth.service';
import { clearTestMailOutbox, getTestMailOutbox } from '../services/mail.service';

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
  const csrfToken = csrfRes.body.data.csrfToken as string;
  return { agent, csrfToken };
}

describe('Phase 2: Authentication, CSRF, Password Reset, Rate Limits & RBAC', () => {
  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      OtpVerification.deleteMany({}),
      PendingOrderConfirmation.deleteMany({}),
      NotificationLog.deleteMany({}),
    ]);
    clearTestMailOutbox();
  });

  it('enforces CSRF protection on state-changing routes', async () => {
    const app = createApp();
    const resNoCsrf = await request(app).post('/api/v1/auth/register').send({
      name: 'Alice',
      email: 'alice@example.com',
      phone: '9831250001',
      password: 'Password123!',
    });
    expect(resNoCsrf.status).toBe(403);
    expect(resNoCsrf.body.error.code).toBe('CSRF_TOKEN_INVALID');

    const { agent, csrfToken } = await getCsrfAgent(app);
    const resBadCsrf = await agent
      .post('/api/v1/auth/register')
      .set('X-CSRF-Token', 'wrong-token')
      .send({
        name: 'Alice',
        email: 'alice@example.com',
        phone: '9831250001',
        password: 'Password123!',
      });
    expect(resBadCsrf.status).toBe(403);
    expect(resBadCsrf.body.error.code).toBe('CSRF_TOKEN_INVALID');

    const resOk = await agent
      .post('/api/v1/auth/register')
      .set('X-CSRF-Token', csrfToken)
      .send({
        name: 'Alice',
        email: 'alice@example.com',
        phone: '9831250001',
        password: 'Password123!',
      });
    expect(resOk.status).toBe(200);
    expect(resOk.body.data.otpRequired).toBe(true);
  });

  it('registers customers via mandatory Email OTP, logs in with httpOnly cookie after OTP, fetches /me, and logs out', async () => {
    const app = createApp();
    const { agent, csrfToken } = await getCsrfAgent(app);

    // Public registration cannot elevate role
    const elevateAttempt = await agent
      .post('/api/v1/auth/register')
      .set('X-CSRF-Token', csrfToken)
      .send({
        name: 'Hacker',
        email: 'hacker@example.com',
        phone: '9831250002',
        password: 'Password123!',
        role: 'owner',
      });
    expect(elevateAttempt.status).toBe(400);

    // Valid customer registration step 1: request Email OTP
    const regReqRes = await agent
      .post('/api/v1/auth/register')
      .set('X-CSRF-Token', csrfToken)
      .send({
        name: 'Darina V.',
        email: 'darina@example.com',
        phone: '9831250575',
        password: 'Password123!',
      });

    expect(regReqRes.status).toBe(200);
    expect(regReqRes.body.data.otpRequired).toBe(true);
    expect(JSON.stringify(regReqRes.body)).not.toContain(extractLatestOtp());

    const regRes = await agent
      .post('/api/v1/auth/register/verify-otp')
      .set('X-CSRF-Token', csrfToken)
      .send({
        verificationId: regReqRes.body.data.verificationId,
        otp: extractLatestOtp(),
      });

    expect(regRes.status).toBe(201);
    expect(regRes.body.data.user.role).toBe('customer');
    expect(regRes.body.data.user.isEmailVerified).toBe(true);
    expect(regRes.body.data.user.passwordHash).toBeUndefined();

    const setCookies = regRes.headers['set-cookie'] as unknown as string[];
    const authCookie = setCookies.find((c) => c.startsWith('saitronics_token='));
    const csrfCookie = setCookies.find((c) => c.startsWith('saitronics_csrf='));
    expect(authCookie).toContain('HttpOnly');
    expect(authCookie).toContain('SameSite=Lax');

    const freshCsrf = decodeURIComponent(csrfCookie!.split(';')[0].split('=')[1]);

    // Authenticated /me succeeds
    const meRes = await agent.get('/api/v1/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.email).toBe('darina@example.com');

    // Logout clears cookie
    const logoutRes = await agent
      .post('/api/v1/auth/logout')
      .set('X-CSRF-Token', freshCsrf);
    expect(logoutRes.status).toBe(200);

    const meAfterLogout = await agent.get('/api/v1/auth/me');
    expect(meAfterLogout.status).toBe(401);

    // Wrong password fails
    const badLogin = await agent
      .post('/api/v1/auth/login')
      .set('X-CSRF-Token', freshCsrf)
      .send({ email: 'darina@example.com', password: 'WrongPassword!' });
    expect(badLogin.status).toBe(401);

    // Correct password issues login OTP challenge, then verify completes session
    await OtpVerification.deleteMany({});
    const loginChallenge = await agent
      .post('/api/v1/auth/login')
      .set('X-CSRF-Token', freshCsrf)
      .send({ email: 'darina@example.com', password: 'Password123!' });
    expect(loginChallenge.status).toBe(200);
    expect(loginChallenge.body.data.otpRequired).toBe(true);

    // Before verifying OTP, no session cookie yet
    expect((await agent.get('/api/v1/auth/me')).status).toBe(401);

    const goodLogin = await agent
      .post('/api/v1/auth/login/verify-otp')
      .set('X-CSRF-Token', freshCsrf)
      .send({
        verificationId: loginChallenge.body.data.verificationId,
        otp: extractLatestOtp(),
      });
    expect(goodLogin.status).toBe(200);
    expect(goodLogin.body.data.user.email).toBe('darina@example.com');
  });

  it('handles password reset securely: no email enumeration, hashed token, expiry, and single-use', async () => {
    const app = createApp();
    const { agent, csrfToken } = await getCsrfAgent(app);

    await User.create({
      name: 'Reset User',
      email: 'reset@example.com',
      phone: '+919831250099',
      isEmailVerified: true,
      passwordHash: await hashPassword('OldPass123!'),
      role: 'customer',
      isActive: true,
    });

    // Unregistered email returns identical 200 without sending email
    const unknownRes = await agent
      .post('/api/v1/auth/forgot-password')
      .set('X-CSRF-Token', csrfToken)
      .send({ email: 'nobody@example.com' });
    expect(unknownRes.status).toBe(200);
    expect(getTestMailOutbox().length).toBe(0);

    // Registered email sends mock email with token
    const knownRes = await agent
      .post('/api/v1/auth/forgot-password')
      .set('X-CSRF-Token', csrfToken)
      .send({ email: 'reset@example.com' });
    expect(knownRes.status).toBe(200);
    expect(knownRes.body.message).toBe(unknownRes.body.message);

    const outbox = getTestMailOutbox();
    expect(outbox.length).toBe(1);
    const tokenMatch = outbox[0].text.match(/token=([a-f0-9]+)/i);
    expect(tokenMatch).toBeTruthy();
    const rawToken = tokenMatch![1];

    // Stored hash is SHA-256, not raw token
    const dbUser = await User.findOne({ email: 'reset@example.com' }).select(
      '+resetTokenHash +resetTokenExpiresAt'
    );
    expect(dbUser!.resetTokenHash).toBe(hashResetToken(rawToken));
    expect(dbUser!.resetTokenHash).not.toBe(rawToken);

    // Force expiry check
    dbUser!.resetTokenExpiresAt = new Date(Date.now() - 1000);
    await dbUser!.save();
    const expiredRes = await agent
      .post('/api/v1/auth/reset-password')
      .set('X-CSRF-Token', csrfToken)
      .send({ token: rawToken, password: 'NewPassword123!' });
    expect(expiredRes.status).toBe(400);
    expect(expiredRes.body.error.code).toBe('EXPIRED_RESET_TOKEN');

    // Restore future expiry and reset successfully
    dbUser!.resetTokenExpiresAt = new Date(Date.now() + 10 * 60 * 1000);
    await dbUser!.save();
    const resetRes = await agent
      .post('/api/v1/auth/reset-password')
      .set('X-CSRF-Token', csrfToken)
      .send({ token: rawToken, password: 'NewPassword123!' });
    expect(resetRes.status).toBe(200);

    // Token cannot be reused
    const reuseRes = await agent
      .post('/api/v1/auth/reset-password')
      .set('X-CSRF-Token', csrfToken)
      .send({ token: rawToken, password: 'AnotherPassword123!' });
    expect(reuseRes.status).toBe(400);
    expect(reuseRes.body.error.code).toBe('INVALID_RESET_TOKEN');

    // New password logs in; old password fails
    const oldLogin = await agent
      .post('/api/v1/auth/login')
      .set('X-CSRF-Token', csrfToken)
      .send({ email: 'reset@example.com', password: 'OldPass123!' });
    expect(oldLogin.status).toBe(401);

    const newLogin = await agent
      .post('/api/v1/auth/login')
      .set('X-CSRF-Token', csrfToken)
      .send({ email: 'reset@example.com', password: 'NewPassword123!' });
    expect(newLogin.status).toBe(200);
  });

  it('rate-limits login and password reset endpoints', async () => {
    const app = createApp({ loginMax: 3, resetMax: 2 });
    const { agent, csrfToken } = await getCsrfAgent(app);

    for (let i = 0; i < 3; i++) {
      const r = await agent
        .post('/api/v1/auth/login')
        .set('X-CSRF-Token', csrfToken)
        .send({ email: 'test@example.com', password: 'bad' });
      expect(r.status).toBe(401);
    }
    const blockedLogin = await agent
      .post('/api/v1/auth/login')
      .set('X-CSRF-Token', csrfToken)
      .send({ email: 'test@example.com', password: 'bad' });
    expect(blockedLogin.status).toBe(429);
    expect(blockedLogin.body.error.code).toBe('RATE_LIMIT_EXCEEDED');

    for (let i = 0; i < 2; i++) {
      const r = await agent
        .post('/api/v1/auth/forgot-password')
        .set('X-CSRF-Token', csrfToken)
        .send({ email: 'test@example.com' });
      expect(r.status).toBe(200);
    }
    const blockedReset = await agent
      .post('/api/v1/auth/forgot-password')
      .set('X-CSRF-Token', csrfToken)
      .send({ email: 'test@example.com' });
    expect(blockedReset.status).toBe(429);
    expect(blockedReset.body.error.code).toBe('RATE_LIMIT_EXCEEDED');
  });

  it('enforces Owner, Manager, Order Staff, and Customer permissions and disables accounts immediately', async () => {
    env.SUPER_ADMIN_EMAIL = 'owner@saitronics.com';
    env.SUPER_ADMIN_PASSWORD = 'OwnerStrongPassword123!';
    await seedOwnerFromEnv({ strict: true });

    const app = createApp();

    // Customer cannot log into admin portal
    const custSetup = await getCsrfAgent(app);
    const custRegOtp = await custSetup.agent
      .post('/api/v1/auth/register')
      .set('X-CSRF-Token', custSetup.csrfToken)
      .send({
        name: 'Cust',
        email: 'cust@example.com',
        phone: '9831250088',
        password: 'Password123!',
      });
    await custSetup.agent
      .post('/api/v1/auth/register/verify-otp')
      .set('X-CSRF-Token', custSetup.csrfToken)
      .send({
        verificationId: custRegOtp.body.data.verificationId,
        otp: extractLatestOtp(),
      });
    const custAdminLogin = await custSetup.agent
      .post('/api/v1/admin/auth/login')
      .set('X-CSRF-Token', custSetup.csrfToken)
      .send({ email: 'cust@example.com', password: 'Password123!' });
    expect(custAdminLogin.status).toBe(403);

    // Owner logs into admin portal and creates Manager + Order Staff
    const ownerSetup = await getCsrfAgent(app);
    const ownerLogin = await ownerSetup.agent
      .post('/api/v1/admin/auth/login')
      .set('X-CSRF-Token', ownerSetup.csrfToken)
      .send({ email: 'owner@saitronics.com', password: 'OwnerStrongPassword123!' });
    expect(ownerLogin.status).toBe(200);
    expect(ownerLogin.body.data.user.role).toBe('owner');
    const ownerCsrf = decodeURIComponent(
      (ownerLogin.headers['set-cookie'] as unknown as string[])
        .find((c) => c.startsWith('saitronics_csrf='))!
        .split(';')[0]
        .split('=')[1]
    );

    const createManager = await ownerSetup.agent
      .post('/api/v1/admin/staff')
      .set('X-CSRF-Token', ownerCsrf)
      .send({
        name: 'Store Manager',
        email: 'manager@saitronics.com',
        password: 'Password123!',
        role: 'manager',
      });
    expect(createManager.status).toBe(201);

    const createOrderStaff = await ownerSetup.agent
      .post('/api/v1/admin/staff')
      .set('X-CSRF-Token', ownerCsrf)
      .send({
        name: 'Dispatch Staff',
        email: 'staff@saitronics.com',
        password: 'Password123!',
        role: 'order_staff',
      });
    expect(createOrderStaff.status).toBe(201);
    const orderStaffId = createOrderStaff.body.data.staff.id as string;

    await Order.deleteMany({});
    const dummyProdId = new mongoose.Types.ObjectId();
    const pendingOrder1 = await Order.create({
      orderNumber: 'ST-RBAC-1',
      customerName: 'Out Radius Cust 1',
      customerEmail: 'out1@example.com',
      customerPhone: '9831250575',
      fulfillmentType: 'delivery',
      shippingAddress: 'Salt Lake Kolkata',
      items: [{ productId: dummyProdId, slug: 'test', name: 'Test Phone', brand: 'Apple', unitPrice: 50000, quantity: 1, lineTotal: 50000 }],
      subtotal: 50000,
      grandTotal: 50000,
      status: 'pending_delivery_approval',
      paymentMethod: 'cod',
    });
    const pendingOrder2 = await Order.create({
      orderNumber: 'ST-RBAC-2',
      customerName: 'Out Radius Cust 2',
      customerEmail: 'out2@example.com',
      customerPhone: '9831250575',
      fulfillmentType: 'delivery',
      shippingAddress: 'Salt Lake Kolkata',
      items: [{ productId: dummyProdId, slug: 'test', name: 'Test Phone', brand: 'Apple', unitPrice: 50000, quantity: 1, lineTotal: 50000 }],
      subtotal: 50000,
      grandTotal: 50000,
      status: 'pending_delivery_approval',
      paymentMethod: 'cod',
    });

    // Owner permissions: staff list, delivery approval, customer export
    expect((await ownerSetup.agent.get('/api/v1/admin/staff')).status).toBe(200);
    expect(
      (
        await ownerSetup.agent
          .patch(`/api/v1/admin/delivery-requests/${pendingOrder1._id.toString()}`)
          .set('X-CSRF-Token', ownerCsrf)
          .send({ decision: 'approved' })
      ).status
    ).toBe(200);
    expect((await ownerSetup.agent.get('/api/v1/admin/customers/export')).status).toBe(200);

    // Manager permissions: NO staff management, YES delivery approval, YES customer export
    const mgrSetup = await getCsrfAgent(app);
    const mgrLogin = await mgrSetup.agent
      .post('/api/v1/admin/auth/login')
      .set('X-CSRF-Token', mgrSetup.csrfToken)
      .send({ email: 'manager@saitronics.com', password: 'Password123!' });
    expect(mgrLogin.status).toBe(200);
    const mgrCsrf = decodeURIComponent(
      (mgrLogin.headers['set-cookie'] as unknown as string[])
        .find((c) => c.startsWith('saitronics_csrf='))!
        .split(';')[0]
        .split('=')[1]
    );

    expect((await mgrSetup.agent.get('/api/v1/admin/staff')).status).toBe(403);
    expect(
      (
        await mgrSetup.agent
          .patch(`/api/v1/admin/delivery-requests/${pendingOrder2._id.toString()}`)
          .set('X-CSRF-Token', mgrCsrf)
          .send({ decision: 'rejected' })
      ).status
    ).toBe(200);
    const exportRes = await mgrSetup.agent.get('/api/v1/admin/customers/export');
    expect(exportRes.status).toBe(200);
    expect(exportRes.text).toContain('cust@example.com');

    // Order Staff permissions: NO staff management, NO delivery approval, NO customer export
    const staffSetup = await getCsrfAgent(app);
    const staffLogin = await staffSetup.agent
      .post('/api/v1/admin/auth/login')
      .set('X-CSRF-Token', staffSetup.csrfToken)
      .send({ email: 'staff@saitronics.com', password: 'Password123!' });
    expect(staffLogin.status).toBe(200);
    const staffCsrf = decodeURIComponent(
      (staffLogin.headers['set-cookie'] as unknown as string[])
        .find((c) => c.startsWith('saitronics_csrf='))!
        .split(';')[0]
        .split('=')[1]
    );

    expect((await staffSetup.agent.get('/api/v1/admin/staff')).status).toBe(403);
    expect(
      (
        await staffSetup.agent
          .patch(`/api/v1/admin/delivery-requests/${pendingOrder1._id.toString()}`)
          .set('X-CSRF-Token', staffCsrf)
          .send({ decision: 'approved' })
      ).status
    ).toBe(403);
    expect((await staffSetup.agent.get('/api/v1/admin/customers/export')).status).toBe(403);

    // Owner disables Order Staff -> existing JWT loses access immediately
    expect((await staffSetup.agent.get('/api/v1/auth/me')).status).toBe(200);
    const disableRes = await ownerSetup.agent
      .patch(`/api/v1/admin/staff/${orderStaffId}`)
      .set('X-CSRF-Token', ownerCsrf)
      .send({ isActive: false });
    expect(disableRes.status).toBe(200);

    const disabledMe = await staffSetup.agent.get('/api/v1/auth/me');
    expect(disabledMe.status).toBe(403);
    expect(disabledMe.body.error.code).toBe('ACCOUNT_DISABLED');

    const disabledLogin = await staffSetup.agent
      .post('/api/v1/admin/auth/login')
      .set('X-CSRF-Token', staffCsrf)
      .send({ email: 'staff@saitronics.com', password: 'Password123!' });
    expect(disabledLogin.status).toBe(403);
    expect(disabledLogin.body.error.code).toBe('ACCOUNT_DISABLED');
  });
});
