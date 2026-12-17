import crypto from 'crypto';
import mongoose from 'mongoose';
import { env } from '../config/env';
import { NotificationLog } from '../models/NotificationLog';
import { IOtpVerification, OtpPurpose, OtpVerification } from '../models/OtpVerification';
import { AppError, BadRequestError } from '../utils/appError';
import { maskPhoneNumber, normalizePhoneNumber } from '../utils/phone';
import { sendOtpSms } from './sms.service';

export function hashOtpCode(
  purpose: OtpPurpose,
  phone: string,
  otp: string,
  checkoutSessionId?: string
): string {
  return crypto
    .createHmac('sha256', env.JWT_SECRET)
    .update(`${purpose}:${phone}:${checkoutSessionId || ''}:${otp}`)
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
  maskedPhone: string;
  expiresInSeconds: number;
  resendCooldownSeconds: number;
}

/**
 * Generates and dispatches a single-use, purpose-bound SMS OTP while enforcing
 * resend cooldowns, HMAC hashing, and provider failure checks.
 */
export async function issueOtpChallenge(params: {
  phone: string;
  purpose: OtpPurpose;
  userId?: string;
  checkoutSessionId?: string;
  pendingData?: Record<string, unknown>;
  bypassCooldownForFreshSession?: boolean;
}): Promise<IssueOtpChallengeResult> {
  const normalizedPhone = normalizePhoneNumber(params.phone);
  const now = Date.now();
  const ttlMinutes = env.OTP_EXPIRES_MINUTES || 5;
  const cooldownSeconds = env.OTP_RESEND_COOLDOWN_SECONDS || 60;
  const maxAttempts = env.OTP_MAX_ATTEMPTS || 5;

  if (!params.bypassCooldownForFreshSession) {
    const recent = await OtpVerification.findOne({
      phone: normalizedPhone,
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

  // Invalidate prior unused OTPs for the same (phone, purpose[, checkoutSessionId])
  await OtpVerification.updateMany(
    {
      phone: normalizedPhone,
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
    normalizedPhone,
    rawOtp,
    params.checkoutSessionId
  );

  const challenge = await OtpVerification.create({
    verificationId,
    phone: normalizedPhone,
    purpose: params.purpose,
    userId: params.userId ? new mongoose.Types.ObjectId(params.userId) : undefined,
    checkoutSessionId: params.checkoutSessionId,
    otpHash,
    pendingData: params.pendingData,
    expiresAt: new Date(now + ttlMinutes * 60 * 1000),
    cooldownUntil: new Date(now + cooldownSeconds * 1000),
    attempts: 0,
    maxAttempts,
    smsDeliveryStatus: 'pending',
  });

  try {
    const smsRes = await sendOtpSms({
      phone: normalizedPhone,
      otp: rawOtp,
      purposeLabel: purposeDisplayLabel(params.purpose),
      expiresInMinutes: ttlMinutes,
    });

    challenge.smsMessageId = smsRes.messageId;
    challenge.smsDeliveryStatus = smsRes.status;
    await challenge.save();

    await NotificationLog.create({
      eventType: `otp_${params.purpose}`,
      channel: 'sms',
      recipient: maskPhoneNumber(normalizedPhone),
      userId: params.userId ? new mongoose.Types.ObjectId(params.userId) : undefined,
      provider: smsRes.provider,
      providerMessageId: smsRes.messageId,
      status: smsRes.status,
      attempts: smsRes.attempts,
    }).catch(() => {});
  } catch (err) {
    challenge.smsDeliveryStatus = 'failed';
    challenge.invalidatedAt = new Date();
    await challenge.save();

    await NotificationLog.create({
      eventType: `otp_${params.purpose}`,
      channel: 'sms',
      recipient: maskPhoneNumber(normalizedPhone),
      userId: params.userId ? new mongoose.Types.ObjectId(params.userId) : undefined,
      provider: 'sms',
      status: 'failed',
      attempts: 1,
      errorMessage: err instanceof Error ? err.message : 'OTP SMS failed',
    }).catch(() => {});

    throw err;
  }

  return {
    verificationId,
    purpose: params.purpose,
    maskedPhone: maskPhoneNumber(normalizedPhone),
    expiresInSeconds: ttlMinutes * 60,
    resendCooldownSeconds: cooldownSeconds,
  };
}

/**
 * Verifies and atomically consumes a single-use OTP bound to exact purpose, phone, user, and optional checkout session.
 */
export async function verifyAndConsumeOtp(params: {
  verificationId: string;
  otp: string;
  expectedPurpose: OtpPurpose;
  expectedPhone?: string;
  expectedUserId?: string;
  expectedCheckoutSessionId?: string;
}): Promise<IOtpVerification> {
  const challenge = await OtpVerification.findOne({
    verificationId: params.verificationId,
  }).select('+otpHash +pendingData');

  if (!challenge || challenge.purpose !== params.expectedPurpose) {
    throw new BadRequestError('Invalid verification session', undefined, 'INVALID_OTP_SESSION');
  }

  if (params.expectedPhone) {
    const normalizedExpected = normalizePhoneNumber(params.expectedPhone);
    if (challenge.phone !== normalizedExpected) {
      throw new BadRequestError('Phone number does not match this verification session', undefined, 'INVALID_OTP');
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
    challenge.phone,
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
