import mongoose, { Document, Schema } from 'mongoose';

export type NotificationChannelType = string;
export type NotificationDeliveryStatus =
  | 'pending'
  | 'processing'
  | 'sent'
  | 'accepted'
  | 'delivered'
  | 'failed';

export interface INotificationLog extends Document {
  eventType: string;
  channel: NotificationChannelType;
  recipient: string;
  userId?: mongoose.Types.ObjectId;
  orderId?: mongoose.Types.ObjectId;
  orderNumber?: string;
  inquiryId?: mongoose.Types.ObjectId;
  inquiryReference?: string;
  idempotencyKey?: string;
  provider: string;
  providerMessageId?: string;
  status: NotificationDeliveryStatus;
  attempts: number;
  maxAttempts?: number;
  nextRetryAt?: Date;
  errorMessage?: string;
  deliveredAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const notificationLogSchema = new Schema<INotificationLog>(
  {
    eventType: { type: String, required: true, trim: true, index: true },
    channel: {
      type: String,
      default: 'email',
      required: true,
      index: true,
    },
    recipient: { type: String, required: true, trim: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', index: true },
    orderNumber: { type: String, trim: true, index: true },
    inquiryId: { type: Schema.Types.ObjectId, ref: 'Inquiry', index: true },
    inquiryReference: { type: String, trim: true, index: true },
    idempotencyKey: { type: String, trim: true, unique: true, sparse: true, index: true },
    provider: { type: String, required: true, trim: true },
    providerMessageId: { type: String, trim: true, index: true },
    status: {
      type: String,
      enum: ['pending', 'processing', 'sent', 'accepted', 'delivered', 'failed'],
      required: true,
      index: true,
    },
    attempts: { type: Number, default: 1, min: 0 },
    maxAttempts: { type: Number, default: 3, min: 1 },
    nextRetryAt: { type: Date, index: true },
    errorMessage: { type: String, trim: true },
    deliveredAt: { type: Date },
  },
  { timestamps: true }
);

notificationLogSchema.index({ createdAt: -1 });

export const NotificationLog = mongoose.model<INotificationLog>(
  'NotificationLog',
  notificationLogSchema
);
