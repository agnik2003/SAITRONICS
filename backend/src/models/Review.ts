import mongoose, { Document, Schema } from 'mongoose';

export type ReviewStatus = 'approved' | 'pending' | 'hidden';

export interface IReview extends Document {
  productId: mongoose.Types.ObjectId;
  productName: string;
  productSlug: string;
  userId?: mongoose.Types.ObjectId;
  customerName: string;
  rating: number;
  title: string;
  comment: string;
  status: ReviewStatus;
  verifiedPurchase: boolean;
  moderatedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const reviewSchema = new Schema<IReview>(
  {
    productId: {
      type: Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
      index: true,
    },
    productName: { type: String, required: true, trim: true },
    productSlug: { type: String, required: true, trim: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    customerName: { type: String, required: true, trim: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    title: { type: String, required: true, trim: true },
    comment: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ['approved', 'pending', 'hidden'],
      default: 'pending',
      index: true,
    },
    verifiedPurchase: { type: Boolean, default: false },
    moderatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

reviewSchema.index({ productId: 1, status: 1, createdAt: -1 });

export const Review = mongoose.model<IReview>('Review', reviewSchema);
