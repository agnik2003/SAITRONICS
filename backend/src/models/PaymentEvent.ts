import mongoose, { Document, Schema } from 'mongoose';

export interface IPaymentEvent extends Document {
  eventKey: string;
  eventType: string;
  orderId?: mongoose.Types.ObjectId;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  status: 'processed' | 'ignored';
  note?: string;
  processedAt: Date;
}

const paymentEventSchema = new Schema<IPaymentEvent>(
  {
    eventKey: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    eventType: {
      type: String,
      required: true,
      trim: true,
    },
    orderId: {
      type: Schema.Types.ObjectId,
      ref: 'Order',
      index: true,
    },
    razorpayOrderId: {
      type: String,
      trim: true,
      index: true,
    },
    razorpayPaymentId: {
      type: String,
      trim: true,
    },
    status: {
      type: String,
      enum: ['processed', 'ignored'],
      default: 'processed',
    },
    note: {
      type: String,
      trim: true,
    },
    processedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

export const PaymentEvent = mongoose.model<IPaymentEvent>('PaymentEvent', paymentEventSchema);
