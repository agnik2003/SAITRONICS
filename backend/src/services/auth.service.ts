import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt, { SignOptions } from 'jsonwebtoken';
import { Response } from 'express';
import { env } from '../config/env';
import { OtpVerification } from '../models/OtpVerification';
import { IUser, IUserAddress, STAFF_ROLES, User, UserRole } from '../models/User';
import { AUTH_COOKIE_NAME } from '../middleware/auth';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from '../utils/appError';
import { normalizeEmailAddress } from '../utils/email';
import { normalizeIndianPhone } from '../utils/phone';
import { sendPasswordResetEmail } from './mail.service';
import { notifyRegistrationConfirmed } from './notification.service';
import {
  issueOtpChallenge,
  IssueOtpChallengeResult,
  verifyAndConsumeOtp,
} from './otp.service';

const RESET_TOKEN_TTL_MINUTES = 30;

export interface SafeUserDto {
  id: string;
  name: string;
  email: string;
  phone?: string;
  isEmailVerified?: boolean;
  role: UserRole;
  isActive: boolean;
  addresses?: IUserAddress[];
  createdAt?: string;
  lastLoginAt?: string;
}

export function toSafeUser(user: IUser): SafeUserDto {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    phone: user.phone,
    isEmailVerified: user.isEmailVerified,
    role: user.role,
    isActive: user.isActive,
    addresses: user.addresses || [],
    createdAt: user.createdAt?.toISOString(),
    lastLoginAt: user.lastLoginAt?.toISOString(),
  };
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, env.BCRYPT_SALT_ROUNDS);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export function hashResetToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function signAuthToken(userId: string, role: UserRole, tokenVersion = 0): string {
  const options: SignOptions = {
    subject: userId,
    expiresIn: env.JWT_EXPIRES_IN as SignOptions['expiresIn'],
  };
  return jwt.sign({ role, tv: tokenVersion }, env.JWT_SECRET, options);
}

function parseDurationMs(expiresIn: string): number {
  const match = /^(\d+)([smhd])$/.exec(expiresIn.trim());
  if (!match) return 7 * 24 * 60 * 60 * 1000;
  const amount = Number(match[1]);
  const unit = match[2];
  const multipliers: Record<string, number> = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };
  return amount * multipliers[unit];
}

export function setAuthCookie(
  res: Response,
  token: string,
  cookieName: string = AUTH_COOKIE_NAME
): void {
  res.cookie(cookieName, token, {
    httpOnly: true,
    sameSite: env.cookieSameSite,
    secure: env.cookieSecure,
    path: '/',
    maxAge: parseDurationMs(env.JWT_EXPIRES_IN),
  });
}

export function clearAuthCookie(
  res: Response,
  cookieName: string = AUTH_COOKIE_NAME
): void {
  res.clearCookie(cookieName, {
    httpOnly: true,
    sameSite: env.cookieSameSite,
    secure: env.cookieSecure,
    path: '/',
  });
}

/**
 * Step 1 of Customer Registration: validates inputs & email uniqueness, hashes password,
 * dispatches mandatory Email OTP, and returns a challenge (does NOT issue session yet).
 */
export async function requestCustomerRegistrationOtp(input: {
  name: string;
  email: string;
  phone?: string;
  password: string;
}): Promise<IssueOtpChallengeResult & { otpRequired: true }> {
  const cleanEmail = normalizeEmailAddress(input.email);
  const [existingEmail, passwordHash] = await Promise.all([
    User.findOne({ email: cleanEmail }),
    hashPassword(input.password),
  ]);

  if (existingEmail) {
    throw new ConflictError('An account with this email already exists', 'EMAIL_IN_USE');
  }
  const challenge = await issueOtpChallenge({
    email: cleanEmail,
    recipientName: input.name,
    purpose: 'registration',
    pendingData: {
      name: input.name,
      email: cleanEmail,
      phone: input.phone?.trim() || undefined,
      passwordHash,
    },
  });

  return {
    otpRequired: true,
    ...challenge,
  };
}

/**
 * Step 2 of Customer Registration: atomically verifies Email OTP, creates customer user,
 * sends welcome email, and issues httpOnly JWT cookie.
 */
export async function verifyCustomerRegistrationOtp(params: {
  verificationId: string;
  email?: string;
  otp: string;
}): Promise<{ user: SafeUserDto; token: string }> {
  const consumed = await verifyAndConsumeOtp({
    verificationId: params.verificationId,
    otp: params.otp,
    expectedPurpose: 'registration',
    expectedEmail: params.email,
  });

  const pending = consumed.pendingData as
    | { name?: string; email?: string; phone?: string; passwordHash?: string }
    | undefined;

  if (!pending?.name || !pending?.email || !pending?.passwordHash) {
    throw new BadRequestError('Registration payload missing or expired; please register again', undefined, 'INVALID_OTP_SESSION');
  }

  const existingEmail = await User.findOne({ email: pending.email });
  if (existingEmail) {
    throw new ConflictError('An account with this email already exists', 'EMAIL_IN_USE');
  }

  const user = await User.create({
    name: pending.name,
    email: pending.email,
    phone: pending.phone,
    isEmailVerified: true,
    passwordHash: pending.passwordHash,
    role: 'customer',
    isActive: true,
    lastLoginAt: new Date(),
  });

  const welcomePromise = notifyRegistrationConfirmed({
    userId: user._id.toString(),
    name: user.name,
    email: user.email,
  }).catch(() => {});

  if (env.NODE_ENV === 'test') {
    await welcomePromise;
  }

  const token = signAuthToken(user._id.toString(), user.role, user.tokenVersion ?? 0);
  return { user: toSafeUser(user), token };
}

/**
 * Initiates Email-OTP Customer Login directly via registered email address.
 */
export async function requestCustomerLoginOtp(
  rawEmail: string
): Promise<IssueOtpChallengeResult & { otpRequired: true }> {
  const normalizedEmail = normalizeEmailAddress(rawEmail);
  const user = await User.findOne({ email: normalizedEmail });

  if (!user) {
    throw new UnauthorizedError(
      'No customer account found for this email address',
      'ACCOUNT_NOT_FOUND'
    );
  }
  if (!user.isActive) {
    throw new ForbiddenError('This account has been disabled', 'ACCOUNT_DISABLED');
  }
  if (STAFF_ROLES.includes(user.role)) {
    throw new ForbiddenError(
      'Staff members must sign in via the Admin portal',
      'STAFF_USE_ADMIN_PORTAL'
    );
  }

  const challenge = await issueOtpChallenge({
    email: normalizedEmail,
    recipientName: user.name,
    purpose: 'login',
    userId: user._id.toString(),
  });

  return {
    otpRequired: true,
    ...challenge,
  };
}

/**
 * Initiates Email+Password Customer Login, returning a mandatory Email OTP challenge
 * (never sets session before Email OTP verification).
 */
export async function initiateCustomerPasswordLogin(params: {
  email: string;
  password: string;
}): Promise<IssueOtpChallengeResult & { otpRequired: true }> {
  const normalizedEmail = normalizeEmailAddress(params.email);
  const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');

  if (!user) {
    throw new UnauthorizedError('Invalid email or password', 'INVALID_CREDENTIALS');
  }
  if (!user.isActive) {
    throw new ForbiddenError('This account has been disabled', 'ACCOUNT_DISABLED');
  }

  const valid = await verifyPassword(params.password, user.passwordHash);
  if (!valid) {
    throw new UnauthorizedError('Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const challenge = await issueOtpChallenge({
    email: normalizedEmail,
    recipientName: user.name,
    purpose: 'login',
    userId: user._id.toString(),
  });

  return {
    otpRequired: true,
    ...challenge,
  };
}

/**
 * Completes Customer Login after verifying single-use Email OTP.
 */
export async function verifyCustomerLoginOtp(params: {
  verificationId: string;
  email?: string;
  otp: string;
}): Promise<{ user: SafeUserDto; token: string }> {
  const consumed = await verifyAndConsumeOtp({
    verificationId: params.verificationId,
    otp: params.otp,
    expectedPurpose: 'login',
    expectedEmail: params.email,
  });

  const user = consumed.userId
    ? await User.findById(consumed.userId)
    : await User.findOne({ email: consumed.email });

  if (!user) {
    throw new UnauthorizedError('Account not found', 'INVALID_OTP_SESSION');
  }
  if (!user.isActive) {
    throw new ForbiddenError('This account has been disabled', 'ACCOUNT_DISABLED');
  }

  user.isEmailVerified = true;
  user.lastLoginAt = new Date();
  await user.save();

  const token = signAuthToken(user._id.toString(), user.role, user.tokenVersion ?? 0);
  return { user: toSafeUser(user), token };
}

/**
 * Resends registration or login Email OTP while obeying the 60-second cooldown.
 */
export async function resendAuthOtp(params: {
  verificationId?: string;
  email?: string;
  purpose: 'registration' | 'login';
}): Promise<IssueOtpChallengeResult & { otpRequired: true }> {
  if (params.purpose === 'registration') {
    if (!params.verificationId) {
      throw new BadRequestError(
        'verificationId is required to resend a registration OTP',
        undefined,
        'INVALID_OTP_SESSION'
      );
    }
    const existing = await OtpVerification.findOne({
      verificationId: params.verificationId,
      purpose: 'registration',
    }).select('+pendingData');

    if (!existing || !existing.pendingData) {
      throw new BadRequestError(
        'Registration verification session expired; please submit registration again',
        undefined,
        'INVALID_OTP_SESSION'
      );
    }

    const pendingName =
      typeof existing.pendingData.name === 'string' ? existing.pendingData.name : undefined;

    const challenge = await issueOtpChallenge({
      email: existing.email,
      recipientName: pendingName,
      purpose: 'registration',
      pendingData: existing.pendingData,
    });
    return { otpRequired: true, ...challenge };
  }

  // login resend
  let targetEmail = params.email ? normalizeEmailAddress(params.email) : undefined;
  let userId: string | undefined;

  if (params.verificationId) {
    const prev = await OtpVerification.findOne({
      verificationId: params.verificationId,
      purpose: 'login',
    });
    if (prev) {
      targetEmail = prev.email;
      userId = prev.userId?.toString();
    }
  }

  if (!targetEmail) {
    throw new BadRequestError('Provide email address or verificationId to resend OTP');
  }

  const user = userId
    ? await User.findById(userId).select('name isActive')
    : await User.findOne({ email: targetEmail }).select('name isActive');
  if (!user || !user.isActive) {
    throw new UnauthorizedError('Active customer account not found for email');
  }

  const challenge = await issueOtpChallenge({
    email: targetEmail,
    recipientName: user.name,
    purpose: 'login',
    userId: user._id.toString(),
  });
  return { otpRequired: true, ...challenge };
}

/**
 * Authenticates staff portal users (Owner, Manager, Order Staff) cleanly.
 */
export async function authenticateUser(params: {
  email: string;
  password: string;
  requireStaff?: boolean;
}): Promise<{ user: SafeUserDto; token: string }> {
  const user = await User.findOne({ email: params.email.toLowerCase() }).select('+passwordHash');

  if (!user) {
    throw new UnauthorizedError('Invalid email or password', 'INVALID_CREDENTIALS');
  }

  if (!user.isActive) {
    throw new ForbiddenError('This account has been disabled', 'ACCOUNT_DISABLED');
  }

  const valid = await verifyPassword(params.password, user.passwordHash);
  if (!valid) {
    throw new UnauthorizedError('Invalid email or password', 'INVALID_CREDENTIALS');
  }

  if (params.requireStaff && !STAFF_ROLES.includes(user.role)) {
    throw new ForbiddenError('Staff portal access requires a staff account', 'STAFF_ONLY');
  }

  user.lastLoginAt = new Date();
  await user.save();

  const token = signAuthToken(user._id.toString(), user.role, user.tokenVersion ?? 0);
  return { user: toSafeUser(user), token };
}

/**
 * Initiates a password reset without revealing whether the email exists.
 */
export async function requestPasswordReset(email: string): Promise<void> {
  const user = await User.findOne({ email: email.toLowerCase() });
  if (!user || !user.isActive) {
    return;
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  user.resetTokenHash = hashResetToken(rawToken);
  user.resetTokenExpiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MINUTES * 60 * 1000);
  user.resetTokenUsedAt = undefined;
  await user.save();

  const frontendOrigin = env.corsOrigins[0] || 'http://localhost:3000';
  const resetUrl = `${frontendOrigin}/reset-password?token=${rawToken}`;

  await sendPasswordResetEmail({
    to: user.email,
    name: user.name,
    resetUrl,
    expiresInMinutes: RESET_TOKEN_TTL_MINUTES,
  });
}

/**
 * Validates a single-use expiring reset token and updates the user's password.
 */
export async function resetPasswordWithToken(params: {
  token: string;
  newPassword: string;
}): Promise<void> {
  const tokenHash = hashResetToken(params.token);
  const user = await User.findOne({ resetTokenHash: tokenHash }).select(
    '+resetTokenHash +resetTokenExpiresAt +resetTokenUsedAt +passwordHash'
  );

  if (!user || !user.resetTokenExpiresAt || user.resetTokenUsedAt) {
    throw new BadRequestError('Invalid or already used password reset token', undefined, 'INVALID_RESET_TOKEN');
  }

  if (user.resetTokenExpiresAt.getTime() <= Date.now()) {
    throw new BadRequestError('Password reset token has expired', undefined, 'EXPIRED_RESET_TOKEN');
  }

  if (!user.isActive) {
    throw new ForbiddenError('This account has been disabled', 'ACCOUNT_DISABLED');
  }

  user.passwordHash = await hashPassword(params.newPassword);
  user.tokenVersion = (user.tokenVersion ?? 0) + 1;
  user.resetTokenHash = undefined;
  user.resetTokenExpiresAt = undefined;
  user.resetTokenUsedAt = new Date();
  await user.save();
}

// ---------------- Profile & Delivery Address Management ----------------

export async function updateUserProfile(
  userId: string,
  updates: { name?: string; phone?: string }
): Promise<SafeUserDto> {
  const user = await User.findById(userId);
  if (!user) throw new NotFoundError('User not found');

  if (updates.name !== undefined) {
    const trimmedName = updates.name.trim();
    if (trimmedName.length < 2) {
      throw new BadRequestError('Full name must be at least 2 characters');
    }
    user.name = trimmedName;
  }

  if (updates.phone !== undefined) {
    const trimmedPhone = updates.phone.trim();
    if (!trimmedPhone) {
      user.phone = undefined;
    } else {
      const parsed = normalizeIndianPhone(trimmedPhone);
      if (!parsed.valid || !parsed.digits10) {
        throw new BadRequestError(
          parsed.error || 'Enter a valid 10-digit Indian mobile number starting with 6–9',
          undefined,
          'INVALID_INDIAN_PHONE'
        );
      }
      user.phone = parsed.digits10;
    }
  }

  await user.save();
  return toSafeUser(user);
}

export async function listUserAddresses(userId: string): Promise<IUserAddress[]> {
  const user = await User.findById(userId).select('addresses');
  if (!user) throw new NotFoundError('User not found');
  return user.addresses || [];
}

export async function addUserAddress(
  userId: string,
  input: Omit<IUserAddress, 'id' | 'isDefault'> & { isDefault?: boolean }
): Promise<IUserAddress[]> {
  const user = await User.findById(userId);
  if (!user) throw new NotFoundError('User not found');
  if (user.addresses.length >= 20) {
    throw new BadRequestError('Maximum of 20 saved addresses allowed', undefined, 'ADDRESS_LIMIT_REACHED');
  }

  const normalizedPhone = input.phone.replace(/[\s()-]/g, '').trim();
  const makeDefault = Boolean(input.isDefault) || user.addresses.length === 0;

  if (makeDefault) {
    user.addresses.forEach((a) => {
      a.isDefault = false;
    });
  }

  user.addresses.push({
    id: `addr_${crypto.randomBytes(6).toString('hex')}`,
    label: input.label || 'Home',
    recipientName: input.recipientName,
    phone: normalizedPhone,
    streetAddress: input.streetAddress,
    city: input.city,
    state: input.state,
    pincode: input.pincode,
    lat: input.lat,
    lng: input.lng,
    isDefault: makeDefault,
  });

  await user.save();
  return user.addresses;
}

export async function updateUserAddress(
  userId: string,
  addressId: string,
  updates: Partial<Omit<IUserAddress, 'id'>>
): Promise<IUserAddress[]> {
  const user = await User.findById(userId);
  if (!user) throw new NotFoundError('User not found');
  if (user.addresses.length >= 20) {
    throw new BadRequestError('Maximum of 20 saved addresses allowed', undefined, 'ADDRESS_LIMIT_REACHED');
  }

  const idx = user.addresses.findIndex((a) => a.id === addressId);
  if (idx < 0) throw new NotFoundError('Address not found');

  if (updates.isDefault) {
    user.addresses.forEach((a) => {
      a.isDefault = false;
    });
  }

  const target = user.addresses[idx];
  if (updates.label !== undefined) target.label = updates.label;
  if (updates.recipientName !== undefined) target.recipientName = updates.recipientName;
  if (updates.phone !== undefined) target.phone = updates.phone.replace(/[\s()-]/g, '').trim();
  if (updates.streetAddress !== undefined) target.streetAddress = updates.streetAddress;
  if (updates.city !== undefined) target.city = updates.city;
  if (updates.state !== undefined) target.state = updates.state;
  if (updates.pincode !== undefined) target.pincode = updates.pincode;
  if (updates.lat !== undefined) target.lat = updates.lat;
  if (updates.lng !== undefined) target.lng = updates.lng;
  if (updates.isDefault !== undefined) target.isDefault = updates.isDefault;

  await user.save();
  return user.addresses;
}

export async function deleteUserAddress(userId: string, addressId: string): Promise<IUserAddress[]> {
  const user = await User.findById(userId);
  if (!user) throw new NotFoundError('User not found');
  if (user.addresses.length >= 20) {
    throw new BadRequestError('Maximum of 20 saved addresses allowed', undefined, 'ADDRESS_LIMIT_REACHED');
  }

  const beforeLen = user.addresses.length;
  user.addresses = user.addresses.filter((a) => a.id !== addressId);
  if (user.addresses.length === beforeLen) {
    throw new NotFoundError('Address not found');
  }

  if (user.addresses.length > 0 && !user.addresses.some((a) => a.isDefault)) {
    user.addresses[0].isDefault = true;
  }

  await user.save();
  return user.addresses;
}
