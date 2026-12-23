import mongoose, { Document, Schema } from 'mongoose';

export type InquiryType =
  | 'general_message'
  | 'product_inquiry'
  | 'demo_request'
  | 'stock_reservation'
  | 'other';

export type InquiryStatus = 'new' | 'in_progress' | 'resolved' | 'closed';

export type InquiryPriority = 'low' | 'normal' | 'high' | 'urgent';

export type InquiryEmailDeliveryStatus =
  | 'pending'
  | 'sent'
  | 'failed'
  | 'skipped'
  | 'disabled';

export interface IInquiryInternalNote {
  id: string;
  authorId: mongoose.Types.ObjectId;
  authorName: string;
  authorRole: string;
  content: string;
  createdAt: Date;
}

export interface IInquiryActivityEntry {
  id: string;
  action: string;
  description: string;
  actorId?: mongoose.Types.ObjectId;
  actorName?: string;
  createdAt: Date;
}

export interface IInquiryProductSnapshot {
  productId: mongoose.Types.ObjectId;
  name: string;
  slug: string;
  priceAtInquiry: number;
  image?: string;
}

export interface IInquiryEmailTracking {
  adminNotificationStatus: InquiryEmailDeliveryStatus;
  customerConfirmationStatus: InquiryEmailDeliveryStatus;
  attemptCount: number;
  lastAttemptAt?: Date;
  lastFailureReason?: string;
  deliveredAt?: Date;
}

export interface IInquiry extends Document {
  referenceNumber: string;
  type: InquiryType;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  message: string;
  userId?: mongoose.Types.ObjectId;
  product?: IInquiryProductSnapshot;
  preferredDemoDate?: string;
  preferredDemoTime?: string;
  reservationQuantity?: number;
  sourcePage?: string;
  metadata?: Record<string, string | number | boolean>;
  status: InquiryStatus;
  priority: InquiryPriority;
  internalNotes: IInquiryInternalNote[];
  assignedTo?: mongoose.Types.ObjectId;
  assignedToName?: string;
  isRead: boolean;
  readAt?: Date;
  readBy?: mongoose.Types.ObjectId;
  readByName?: string;
  activityHistory: IInquiryActivityEntry[];
  resolvedAt?: Date;
  emailTracking: IInquiryEmailTracking;
  ipAddress?: string;
  userAgent?: string;
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const inquiryInternalNoteSchema = new Schema<IInquiryInternalNote>(
  {
    id: { type: String, required: true },
    authorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    authorName: { type: String, required: true, trim: true },
    authorRole: { type: String, required: true, trim: true },
    content: { type: String, required: true, trim: true },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const inquiryActivitySchema = new Schema<IInquiryActivityEntry>(
  {
    id: { type: String, required: true },
    action: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    actorId: { type: Schema.Types.ObjectId, ref: 'User' },
    actorName: { type: String, trim: true },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const inquiryProductSnapshotSchema = new Schema<IInquiryProductSnapshot>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, trim: true },
    priceAtInquiry: { type: Number, required: true, min: 0 },
    image: { type: String, trim: true },
  },
  { _id: false }
);

const inquiryEmailTrackingSchema = new Schema<IInquiryEmailTracking>(
  {
    adminNotificationStatus: {
      type: String,
      enum: ['pending', 'sent', 'failed', 'skipped', 'disabled'],
      default: 'pending',
    },
    customerConfirmationStatus: {
      type: String,
      enum: ['pending', 'sent', 'failed', 'skipped', 'disabled'],
      default: 'pending',
    },
    attemptCount: { type: Number, default: 0, min: 0 },
    lastAttemptAt: { type: Date },
    lastFailureReason: { type: String, trim: true },
    deliveredAt: { type: Date },
  },
  { _id: false }
);

const inquirySchema = new Schema<IInquiry>(
  {
    referenceNumber: { type: String, required: true, unique: true, trim: true },
    type: {
      type: String,
      enum: ['general_message', 'product_inquiry', 'demo_request', 'stock_reservation', 'other'],
      required: true,
      default: 'general_message',
    },
    customerName: { type: String, required: true, trim: true },
    customerEmail: { type: String, required: true, trim: true, lowercase: true },
    customerPhone: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    product: { type: inquiryProductSnapshotSchema },
    preferredDemoDate: { type: String, trim: true },
    preferredDemoTime: { type: String, trim: true },
    reservationQuantity: { type: Number, min: 1 },
    sourcePage: { type: String, trim: true },
    metadata: { type: Schema.Types.Mixed },
    status: {
      type: String,
      enum: ['new', 'in_progress', 'resolved', 'closed'],
      default: 'new',
    },
    priority: {
      type: String,
      enum: ['low', 'normal', 'high', 'urgent'],
      default: 'normal',
    },
    internalNotes: { type: [inquiryInternalNoteSchema], default: [] },
    assignedTo: { type: Schema.Types.ObjectId, ref: 'User' },
    assignedToName: { type: String, trim: true },
    isRead: { type: Boolean, default: false },
    readAt: { type: Date },
    readBy: { type: Schema.Types.ObjectId, ref: 'User' },
    readByName: { type: String, trim: true },
    activityHistory: { type: [inquiryActivitySchema], default: [] },
    resolvedAt: { type: Date },
    emailTracking: {
      type: inquiryEmailTrackingSchema,
      default: () => ({
        adminNotificationStatus: 'pending',
        customerConfirmationStatus: 'pending',
        attemptCount: 0,
      }),
    },
    ipAddress: { type: String, trim: true },
    userAgent: { type: String, trim: true },
    isArchived: { type: Boolean, default: false },
  },
  { timestamps: true }
);

inquirySchema.index({ isArchived: 1, status: 1, createdAt: -1 });
inquirySchema.index({ isArchived: 1, type: 1, createdAt: -1 });
inquirySchema.index({ createdAt: -1 });
inquirySchema.index({ customerEmail: 1, createdAt: -1 });
inquirySchema.index({ 'product.productId': 1 });
inquirySchema.index({ 'product.slug': 1 });

export const Inquiry = mongoose.model<IInquiry>('Inquiry', inquirySchema);
