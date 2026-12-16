import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt, { SignOptions } from 'jsonwebtoken';
import { Response } from 'express';
import { env } from '../config/env';
import { IUser, STAFF_ROLES, User, UserRole } from '../models/User';
import { AUTH_COOKIE_NAME } from '../middleware/auth';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  UnauthorizedError,
} from '../utils/appError';
import { sendPasswordResetEmail } from './mail.service';

const RESET_TOKEN_TTL_MINUTES = 30;

export interface SafeUserDto {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: UserRole;
  isActive: boolean;
  createdAt?: string;
  lastLoginAt?: string;
}

export function toSafeUser(user: IUser): SafeUserDto {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    isActive: user.isActive,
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

export function signAuthToken(userId: string, role: UserRole): string {
  const options: SignOptions = {
    subject: userId,
    expiresIn: env.JWT_EXPIRES_IN as SignOptions['expiresIn'],
  };
  return jwt.sign({ role }, env.JWT_SECRET, options);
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

export function setAuthCookie(res: Response, token: string): void {
  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    path: '/',
    maxAge: parseDurationMs(env.JWT_EXPIRES_IN),
  });
}

export function clearAuthCookie(res: Response): void {
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    path: '/',
  });
}

/**
 * Registers a customer account only. Public registration cannot elevate roles.
 */
export async function registerCustomer(input: {
  name: string;
  email: string;
  phone?: string;
  password: string;
}): Promise<{ user: SafeUserDto; token: string }> {
  const existing = await User.findOne({ email: input.email.toLowerCase() });
  if (existing) {
    throw new ConflictError('An account with this email already exists', 'EMAIL_IN_USE');
  }

  const passwordHash = await hashPassword(input.password);
  const user = await User.create({
    name: input.name,
    email: input.email.toLowerCase(),
    phone: input.phone,
    passwordHash,
    role: 'customer',
    isActive: true,
    lastLoginAt: new Date(),
  });

  const token = signAuthToken(user._id.toString(), user.role);
  return { user: toSafeUser(user), token };
}

/**
 * Authenticates a user (customer portal or staff portal).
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

  const token = signAuthToken(user._id.toString(), user.role);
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
  user.resetTokenHash = undefined;
  user.resetTokenExpiresAt = undefined;
  user.resetTokenUsedAt = new Date();
  await user.save();
}
