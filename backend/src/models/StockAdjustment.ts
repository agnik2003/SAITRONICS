import mongoose, { Document, Schema } from 'mongoose';

export interface IStockAdjustment extends Document {
  productId: mongoose.Types.ObjectId;
  productName: string;
  variantId?: string;
  sku?: string;
  change: number;
  reason: string;
  resultingQuantity: number;
  note?: string;
  actorId?: mongoose.Types.ObjectId;
  actorName?: string;
  createdAt: Date;
}

const stockAdjustmentSchema = new Schema<IStockAdjustment>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    productName: { type: String, required: true, trim: true },
    variantId: { type: String, trim: true },
    sku: { type: String, trim: true },
    change: { type: Number, required: true },
    reason: { type: String, required: true, trim: true },
    resultingQuantity: { type: Number, required: true, min: 0 },
    note: { type: String, trim: true, maxlength: 500 },
    actorId: { type: Schema.Types.ObjectId, ref: 'User' },
    actorName: { type: String, trim: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

stockAdjustmentSchema.index({ productId: 1, createdAt: -1 });
stockAdjustmentSchema.index({ createdAt: -1 });

export const StockAdjustment = mongoose.model<IStockAdjustment>(
  'StockAdjustment',
  stockAdjustmentSchema
);
