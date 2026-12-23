import mongoose, { Document, Schema } from 'mongoose';

export type OrderStatus =
  | 'pending_payment'
  | 'pending_delivery_approval'
  | 'delivery_rejected'
  | 'ready_for_pickup'
  | 'placed'
  | 'processing'
  | 'shipped'
  | 'delivered'
  | 'cancelled'
  | 'return_requested'
  | 'returned'
  | 'refunded';

export type PaymentMethod =
  | 'online'
  | 'cod'
  | 'pay_at_store'
  | 'upi'
  | 'card'
  | 'netbanking'
  | 'wallet';

export interface IOrderLineItem {
  productId: mongoose.Types.ObjectId;
  slug: string;
  name: string;
  brand: string;
  sku?: string;
  image?: string;
  variantId?: string;
  selectedColor?: string;
  selectedStorage?: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface IOrderTimelineEvent {
  id: string;
  date: string;
  time: string;
  status: string;
  title: string;
  description: string;
}

export interface IDeliveryCheckInfo {
  address: string;
  lat: number;
  lng: number;
  distanceKm: number;
  radiusKm: number;
  withinRadius: boolean;
  requestedOutOfRadiusDelivery: boolean;
  approvalStatus: 'not_required' | 'pending' | 'approved' | 'rejected';
  approvedBy?: mongoose.Types.ObjectId;
  decisionNote?: string;
  decidedAt?: Date;
}

export interface IOrder extends Document {
  orderNumber: string;
  userId?: mongoose.Types.ObjectId;
  guestAccessTokenHash?: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  fulfillmentType: 'delivery' | 'pickup';
  shippingAddress: string;
  city: string;
  state: string;
  pincode: string;
  deliveryCheck?: IDeliveryCheckInfo;
  items: IOrderLineItem[];
  subtotal: number;
  taxableAmount: number;
  gstAmount: number;
  gstRatePercent: number;
  gstInclusive: boolean;
  discount: number;
  couponCode?: string;
  shipping: number;
  grandTotal: number;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: 'pending' | 'paid' | 'failed' | 'refunded';
  paymentMethodDetail?: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  razorpaySignature?: string;
  paidAt?: Date;
  otpVerifiedAt?: Date;
  otpVerificationId?: string;
  reservationExpiresAt?: Date;
  stockReserved: boolean;
  stockReleased: boolean;
  isNewOrder: boolean;
  courierName?: string;
  trackingNumber?: string;
  internalNotes?: string;
  cancellationReason?: string;
  returnReason?: string;
  timeline: IOrderTimelineEvent[];
  createdAt: Date;
  updatedAt: Date;
}

const orderLineItemSchema = new Schema<IOrderLineItem>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    slug: { type: String, required: true },
    name: { type: String, required: true },
    brand: { type: String, required: true },
    sku: { type: String },
    image: { type: String },
    variantId: { type: String },
    selectedColor: { type: String },
    selectedStorage: { type: String },
    unitPrice: { type: Number, required: true, min: 0 },
    quantity: { type: Number, required: true, min: 1 },
    lineTotal: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const timelineSchema = new Schema<IOrderTimelineEvent>(
  {
    id: { type: String, required: true },
    date: { type: String, required: true },
    time: { type: String, required: true },
    status: { type: String, required: true },
    title: { type: String, required: true },
    description: { type: String, required: true },
  },
  { _id: false }
);

const orderSchema = new Schema<IOrder>(
  {
    orderNumber: { type: String, required: true, unique: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    guestAccessTokenHash: { type: String, select: false },
    customerName: { type: String, required: true, trim: true },
    customerEmail: { type: String, required: true, lowercase: true, trim: true, index: true },
    customerPhone: { type: String, required: true, trim: true },
    fulfillmentType: {
      type: String,
      enum: ['delivery', 'pickup'],
      default: 'delivery',
    },
    shippingAddress: { type: String, required: true, trim: true },
    city: { type: String, default: '' },
    state: { type: String, default: '' },
    pincode: { type: String, default: '' },
    deliveryCheck: {
      address: String,
      lat: Number,
      lng: Number,
      distanceKm: Number,
      radiusKm: Number,
      withinRadius: Boolean,
      requestedOutOfRadiusDelivery: Boolean,
      approvalStatus: {
        type: String,
        enum: ['not_required', 'pending', 'approved', 'rejected'],
        default: 'not_required',
      },
      approvedBy: { type: Schema.Types.ObjectId, ref: 'User' },
      decisionNote: String,
      decidedAt: Date,
    },
    items: { type: [orderLineItemSchema], required: true },
    subtotal: { type: Number, required: true, min: 0 },
    taxableAmount: { type: Number, required: true, min: 0, default: 0 },
    gstAmount: { type: Number, required: true, min: 0, default: 0 },
    gstRatePercent: { type: Number, required: true, min: 0, default: 18 },
    gstInclusive: { type: Boolean, default: true },
    discount: { type: Number, required: true, min: 0, default: 0 },
    couponCode: { type: String, uppercase: true, trim: true },
    shipping: { type: Number, required: true, min: 0, default: 0 },
    grandTotal: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: [
        'pending_payment',
        'pending_delivery_approval',
        'delivery_rejected',
        'ready_for_pickup',
        'placed',
        'processing',
        'shipped',
        'delivered',
        'cancelled',
        'return_requested',
        'returned',
        'refunded',
      ],
      required: true,
      index: true,
    },
    paymentMethod: {
      type: String,
      enum: ['online', 'cod', 'pay_at_store', 'upi', 'card', 'netbanking', 'wallet'],
      required: true,
    },
    paymentStatus: {
      type: String,
      enum: ['pending', 'paid', 'failed', 'refunded'],
      default: 'pending',
    },
    paymentMethodDetail: { type: String, trim: true },
    razorpayOrderId: { type: String, trim: true, index: true },
    razorpayPaymentId: { type: String, trim: true },
    razorpaySignature: { type: String, trim: true, select: false },
    paidAt: { type: Date },
    otpVerifiedAt: { type: Date },
    otpVerificationId: { type: String, trim: true },
    reservationExpiresAt: { type: Date, index: true },
    stockReserved: { type: Boolean, default: false },
    stockReleased: { type: Boolean, default: false },
    isNewOrder: { type: Boolean, default: true },
    courierName: { type: String, trim: true },
    trackingNumber: { type: String, trim: true },
    internalNotes: { type: String, trim: true },
    cancellationReason: { type: String, trim: true },
    returnReason: { type: String, trim: true },
    timeline: { type: [timelineSchema], default: [] },
  },
  { timestamps: true }
);

orderSchema.index({ userId: 1, createdAt: -1 });
orderSchema.index({ status: 1, stockReserved: 1, stockReleased: 1, reservationExpiresAt: 1 });
orderSchema.index({ 'items.productId': 1 });
orderSchema.index({ createdAt: -1 });

export const Order = mongoose.model<IOrder>('Order', orderSchema);
