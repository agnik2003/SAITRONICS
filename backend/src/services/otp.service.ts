import crypto from 'crypto';
import mongoose from 'mongoose';
import { env } from '../config/env';
import { NotificationLog } from '../models/NotificationLog';
import { IOtpVerification, OtpPurpose, OtpVerification } from '../models/OtpVerification';
import { AppError, BadRequestError } from '../utils/appError';
import { maskEmailAddress, normalizeEmailAddress } from '../utils/email';
import { sendOtpEmail } from './mail.service';

export function hashOtpCode(
  purpose: OtpPurpose,
  email: string,
  otp: string,
  checkoutSessionId?: string
): string {
  return crypto
    .createHmac('sha256', env.JWT_SECRET)
    .update(`${purpose}:${email}:${checkoutSessionId || ''}:${otp}`)
    .digest('hex');
}

function timingSafeHexMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function purposeDisplayLabel(purpose: OtpPurpose): string {
  switch (purpose) {
    case 'registration':
      return 'account registration';
    case 'login':
      return 'login verification';
    case 'order_confirmation':
      return 'order confirmation';
  }
}

export interface IssueOtpChallengeResult {
  verificationId: string;
  purpose: OtpPurpose;
  maskedEmail: string;
  expiresInSeconds: number;
  resendCooldownSeconds: number;
}

/**
 * Generates and dispatches a single-use, purpose-bound Email OTP while enforcing
 * resend cooldowns, HMAC hashing, and SMTP delivery checks.
 */
export async function issueOtpChallenge(params: {
  email: string;
  recipientName?: string;
  purpose: OtpPurpose;
  userId?: string;
  checkoutSessionId?: string;
  pendingData?: Record<string, unknown>;
  bypassCooldownForFreshSession?: boolean;
}): Promise<IssueOtpChallengeResult> {
  const normalizedEmail = normalizeEmailAddress(params.email);
  const now = Date.now();
  const ttlMinutes = env.OTP_EXPIRES_MINUTES || 5;
  const cooldownSeconds = env.OTP_RESEND_COOLDOWN_SECONDS || 60;
  const maxAttempts = env.OTP_MAX_ATTEMPTS || 5;

  if (!params.bypassCooldownForFreshSession) {
    const recent = await OtpVerification.findOne({
      email: normalizedEmail,
      purpose: params.purpose,
      usedAt: null,
      invalidatedAt: null,
    }).sort({ createdAt: -1 });

    if (recent && recent.cooldownUntil.getTime() > now) {
      const waitSeconds = Math.max(
        1,
        Math.ceil((recent.cooldownUntil.getTime() - now) / 1000)
      );
      throw new AppError(
        `Please wait ${waitSeconds} seconds before requesting another OTP`,
        429,
        'OTP_COOLDOWN'
      );
    }
  }

  // Invalidate prior unused OTPs for the same (email, purpose[, checkoutSessionId])
  await OtpVerification.updateMany(
    {
      email: normalizedEmail,
      purpose: params.purpose,
      ...(params.checkoutSessionId ? { checkoutSessionId: params.checkoutSessionId } : {}),
      usedAt: null,
      invalidatedAt: null,
    },
    { $set: { invalidatedAt: new Date(now) } }
  );

  const rawOtp = crypto.randomInt(100000, 1000000).toString();
  const verificationId = `otp_${crypto.randomBytes(12).toString('hex')}`;
  const otpHash = hashOtpCode(
    params.purpose,
    normalizedEmail,
    rawOtp,
    params.checkoutSessionId
  );

  const challenge = await OtpVerification.create({
    verificationId,
    email: normalizedEmail,
    purpose: params.purpose,
    userId: params.userId ? new mongoose.Types.ObjectId(params.userId) : undefined,
    checkoutSessionId: params.checkoutSessionId,
    otpHash,
    pendingData: params.pendingData,
    expiresAt: new Date(now + ttlMinutes * 60 * 1000),
    cooldownUntil: new Date(now + cooldownSeconds * 1000),
    attempts: 0,
    maxAttempts,
    emailDeliveryStatus: 'pending',
  });

  try {
    const mailRes = await sendOtpEmail({
      to: normalizedEmail,
      recipientName: params.recipientName,
      otp: rawOtp,
      purposeLabel: purposeDisplayLabel(params.purpose),
      expiresInMinutes: ttlMinutes,
    });

    challenge.emailMessageId = mailRes.messageId;
    challenge.emailDeliveryStatus = mailRes.status === 'failed' ? 'failed' : 'accepted';
    await Promise.all([
      challenge.save(),
      NotificationLog.create({
        eventType: `otp_${params.purpose}`,
        channel: 'email',
        recipient: maskEmailAddress(normalizedEmail),
        userId: params.userId ? new mongoose.Types.ObjectId(params.userId) : undefined,
        provider: mailRes.mode,
        providerMessageId: mailRes.messageId,
        status: mailRes.status,
        attempts: mailRes.attempts,
      }).catch(() => {}),
    ]);
  } catch (err) {
    challenge.emailDeliveryStatus = 'failed';
    challenge.invalidatedAt = new Date();
    await Promise.all([
      challenge.save(),
      NotificationLog.create({
        eventType: `otp_${params.purpose}`,
        channel: 'email',
        recipient: maskEmailAddress(normalizedEmail),
        userId: params.userId ? new mongoose.Types.ObjectId(params.userId) : undefined,
        provider: 'smtp',
        status: 'failed',
        attempts: 1,
        errorMessage: err instanceof Error ? err.message : 'OTP email delivery failed',
      }).catch(() => {}),
    ]);

    throw err;
  }

  return {
    verificationId,
    purpose: params.purpose,
    maskedEmail: maskEmailAddress(normalizedEmail),
    expiresInSeconds: ttlMinutes * 60,
    resendCooldownSeconds: cooldownSeconds,
  };
}

/**
 * Verifies and atomically consumes a single-use Email OTP bound to exact purpose,
 * email, user, and optional checkout session.
 */
export async function verifyAndConsumeOtp(params: {
  verificationId: string;
  otp: string;
  expectedPurpose: OtpPurpose;
  expectedEmail?: string;
  expectedUserId?: string;
  expectedCheckoutSessionId?: string;
}): Promise<IOtpVerification> {
  const challenge = await OtpVerification.findOne({
    verificationId: params.verificationId,
  }).select('+otpHash +pendingData');

  if (!challenge || challenge.purpose !== params.expectedPurpose) {
    throw new BadRequestError('Invalid verification session', undefined, 'INVALID_OTP_SESSION');
  }

  if (params.expectedEmail) {
    const normalizedExpected = normalizeEmailAddress(params.expectedEmail);
    if (challenge.email !== normalizedExpected) {
      throw new BadRequestError('Email address does not match this verification session', undefined, 'INVALID_OTP');
    }
  }

  if (params.expectedUserId) {
    if (!challenge.userId || challenge.userId.toString() !== params.expectedUserId) {
      throw new BadRequestError('Verification session does not belong to current user', undefined, 'INVALID_OTP_SESSION');
    }
  }

  if (params.expectedCheckoutSessionId) {
    if (challenge.checkoutSessionId !== params.expectedCheckoutSessionId) {
      throw new BadRequestError('OTP is not valid for this order confirmation', undefined, 'INVALID_OTP_SESSION');
    }
  }

  if (challenge.usedAt) {
    throw new BadRequestError('This OTP has already been used', undefined, 'OTP_ALREADY_USED');
  }

  if (challenge.invalidatedAt) {
    throw new BadRequestError('This OTP is no longer valid; please request a new code', undefined, 'OTP_INVALIDATED');
  }

  if (challenge.expiresAt.getTime() <= Date.now()) {
    throw new BadRequestError('OTP has expired; please request a new code', undefined, 'OTP_EXPIRED');
  }

  if (challenge.attempts >= challenge.maxAttempts) {
    throw new AppError(
      'Too many failed OTP attempts. Please request a new code.',
      429,
      'OTP_MAX_ATTEMPTS'
    );
  }

  const submittedHash = hashOtpCode(
    params.expectedPurpose,
    challenge.email,
    params.otp.trim(),
    challenge.checkoutSessionId
  );

  if (!timingSafeHexMatch(submittedHash, challenge.otpHash)) {
    const nextAttempts = challenge.attempts + 1;
    const exhausted = nextAttempts >= challenge.maxAttempts;
    await OtpVerification.updateOne(
      { _id: challenge._id },
      {
        $inc: { attempts: 1 },
        ...(exhausted ? { $set: { invalidatedAt: new Date() } } : {}),
      }
    );

    if (exhausted) {
      throw new AppError(
        'Too many failed OTP attempts. Please request a new code.',
        429,
        'OTP_MAX_ATTEMPTS'
      );
    }

    const remaining = challenge.maxAttempts - nextAttempts;
    throw new BadRequestError(
      `Invalid OTP. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
      undefined,
      'INVALID_OTP'
    );
  }

  // Atomic single-use claim prevents concurrent replay
  const claimed = await OtpVerification.findOneAndUpdate(
    {
      _id: challenge._id,
      usedAt: null,
      invalidatedAt: null,
    },
    { $set: { usedAt: new Date() } },
    { new: true }
  ).select('+pendingData');

  if (!claimed) {
    throw new BadRequestError('This OTP has already been used', undefined, 'OTP_ALREADY_USED');
  }

  return claimed;
}
