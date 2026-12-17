import mongoose, { Document, Schema } from 'mongoose';
import { PaymentMethod } from './Order';

export interface IPendingOrderConfirmation extends Document {
  confirmationId: string;
  userId: mongoose.Types.ObjectId;
  email: string;
  verificationId: string;
  payloadSnapshot: {
    customerName: string;
    customerEmail: string;
    customerPhone: string;
    fulfillmentType: 'delivery' | 'pickup';
    shippingAddress: string;
    city?: string;
    state?: string;
    pincode?: string;
    lat?: number;
    lng?: number;
    requestDeliveryApproval?: boolean;
    paymentMethod: PaymentMethod;
    couponCode?: string;
    items: Array<{
      productId: string;
      variantId?: string;
      selectedColor?: string;
      selectedStorage?: string;
      quantity: number;
    }>;
  };
  quotedGrandTotal: number;
  expiresAt: Date;
  consumedAt?: Date | null;
  confirmedOrderId?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const pendingOrderConfirmationSchema = new Schema<IPendingOrderConfirmation>(
  {
    confirmationId: { type: String, required: true, unique: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    verificationId: { type: String, required: true, index: true },
    payloadSnapshot: { type: Schema.Types.Mixed, required: true },
    quotedGrandTotal: { type: Number, required: true, min: 0 },
    expiresAt: { type: Date, required: true },
    consumedAt: { type: Date, default: null },
    confirmedOrderId: { type: Schema.Types.ObjectId, ref: 'Order' },
  },
  { timestamps: true }
);

pendingOrderConfirmationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 86400 });

export const PendingOrderConfirmation = mongoose.model<IPendingOrderConfirmation>(
  'PendingOrderConfirmation',
  pendingOrderConfirmationSchema
);
