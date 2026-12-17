import mongoose, { Document, Schema } from 'mongoose';

export type OtpPurpose = 'registration' | 'login' | 'order_confirmation';

export interface IOtpVerification extends Document {
  verificationId: string;
  email: string;
  purpose: OtpPurpose;
  userId?: mongoose.Types.ObjectId;
  checkoutSessionId?: string;
  otpHash: string;
  pendingData?: Record<string, unknown>;
  expiresAt: Date;
  cooldownUntil: Date;
  attempts: number;
  maxAttempts: number;
  usedAt?: Date | null;
  invalidatedAt?: Date | null;
  emailMessageId?: string;
  emailDeliveryStatus: 'pending' | 'accepted' | 'failed';
  createdAt: Date;
  updatedAt: Date;
}

const otpVerificationSchema = new Schema<IOtpVerification>(
  {
    verificationId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    purpose: {
      type: String,
      enum: ['registration', 'login', 'order_confirmation'],
      required: true,
      index: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      index: true,
    },
    checkoutSessionId: {
      type: String,
      trim: true,
      index: true,
    },
    otpHash: {
      type: String,
      required: true,
      select: false,
    },
    pendingData: {
      type: Schema.Types.Mixed,
      select: false,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    cooldownUntil: {
      type: Date,
      required: true,
    },
    attempts: {
      type: Number,
      default: 0,
      min: 0,
    },
    maxAttempts: {
      type: Number,
      default: 5,
      min: 1,
    },
    usedAt: {
      type: Date,
      default: null,
    },
    invalidatedAt: {
      type: Date,
      default: null,
    },
    emailMessageId: {
      type: String,
      trim: true,
    },
    emailDeliveryStatus: {
      type: String,
      enum: ['pending', 'accepted', 'failed'],
      default: 'pending',
    },
  },
  { timestamps: true }
);

otpVerificationSchema.index({ email: 1, purpose: 1, createdAt: -1 });
otpVerificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 86400 }); // Auto-purge old challenges after 24h

export const OtpVerification = mongoose.model<IOtpVerification>(
  'OtpVerification',
  otpVerificationSchema
);
