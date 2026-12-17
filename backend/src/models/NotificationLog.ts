import mongoose, { Document, Schema } from 'mongoose';

export type NotificationChannelType = 'email' | 'sms' | 'whatsapp';
export type NotificationDeliveryStatus = 'accepted' | 'delivered' | 'failed';

export interface INotificationLog extends Document {
  eventType: string;
  channel: NotificationChannelType;
  recipient: string;
  userId?: mongoose.Types.ObjectId;
  orderId?: mongoose.Types.ObjectId;
  orderNumber?: string;
  idempotencyKey?: string;
  provider: string;
  providerMessageId?: string;
  status: NotificationDeliveryStatus;
  attempts: number;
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
      enum: ['email', 'sms', 'whatsapp'],
      required: true,
      index: true,
    },
    recipient: { type: String, required: true, trim: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', index: true },
    orderNumber: { type: String, trim: true, index: true },
    idempotencyKey: { type: String, trim: true, unique: true, sparse: true, index: true },
    provider: { type: String, required: true, trim: true },
    providerMessageId: { type: String, trim: true, index: true },
    status: {
      type: String,
      enum: ['accepted', 'delivered', 'failed'],
      required: true,
      index: true,
    },
    attempts: { type: Number, default: 1, min: 1 },
    errorMessage: { type: String, trim: true },
    deliveredAt: { type: Date },
  },
  { timestamps: true }
);

export const NotificationLog = mongoose.model<INotificationLog>(
  'NotificationLog',
  notificationLogSchema
);
