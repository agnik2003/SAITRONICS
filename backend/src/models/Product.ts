import mongoose, { Document, Schema } from 'mongoose';

export interface IProductImage {
  id: string;
  url: string;
  publicId?: string;
  alt: string;
  angle: 'front' | 'back' | 'side' | 'camera' | 'detail' | 'lifestyle' | 'box';
  colorName?: string;
  isPrimary?: boolean;
}

export interface IColorVariant {
  name: string;
  hex: string;
  imageIds?: string[];
  images?: IProductImage[];
  stockCount?: number;
}

export interface IProductVariant {
  id: string;
  name: string;
  colorName?: string;
  storage?: string;
  price: number;
  originalPrice?: number;
  sku: string;
  stockCount: number;
  reservedCount?: number;
}

export interface IProduct extends Document {
  name: string;
  slug: string;
  brand: string;
  brandId?: mongoose.Types.ObjectId;
  category: string;
  categoryId?: mongoose.Types.ObjectId;
  subCategory?: string;
  price: number;
  originalPrice?: number;
  rating: number;
  reviewCount: number;
  inStock: boolean;
  stockCount: number;
  reservedCount: number;
  lowStockThreshold: number;
  status: 'published' | 'draft' | 'archived';
  taxNote?: string;
  description: string;
  shortDescription: string;
  features: string[];
  highlights: string[];
  specifications: Record<string, string>;
  images: IProductImage[];
  colorVariants: IColorVariant[];
  variants: IProductVariant[];
  storageVariants: string[];
  badge?: 'new' | 'sale' | 'hot' | 'bestseller';
  isNewLaunch: boolean;
  newLaunchDate?: string;
  isFeatured: boolean;
  isBestSeller: boolean;
  isPremium: boolean;
  isPremiumAudio: boolean;
  showInHero: boolean;
  heroSlideOrder?: number;
  collectionKey?: string;
  collectionOrder?: number;
  metaTitle?: string;
  metaDescription?: string;
  tags: string[];
  createdAt: Date;
  updatedAt: Date;
}

const productImageSchema = new Schema<IProductImage>(
  {
    id: { type: String, required: true },
    url: { type: String, required: true, trim: true },
    publicId: { type: String, trim: true },
    alt: { type: String, required: true, trim: true },
    angle: {
      type: String,
      enum: ['front', 'back', 'side', 'camera', 'detail', 'lifestyle', 'box'],
      default: 'front',
    },
    colorName: { type: String, trim: true },
    isPrimary: { type: Boolean, default: false },
  },
  { _id: false }
);

const colorVariantSchema = new Schema<IColorVariant>(
  {
    name: { type: String, required: true, trim: true },
    hex: { type: String, required: true, trim: true },
    imageIds: [{ type: String }],
    images: [productImageSchema],
    stockCount: { type: Number, min: 0 },
  },
  { _id: false }
);

const productVariantSchema = new Schema<IProductVariant>(
  {
    id: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    colorName: { type: String, trim: true },
    storage: { type: String, trim: true },
    price: { type: Number, required: true, min: 0 },
    originalPrice: { type: Number, min: 0 },
    sku: { type: String, required: true, trim: true, uppercase: true },
    stockCount: { type: Number, required: true, min: 0, default: 0 },
    reservedCount: { type: Number, min: 0, default: 0 },
  },
  { _id: false }
);

const productSchema = new Schema<IProduct>(
  {
    name: { type: String, required: true, trim: true, maxlength: 180 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    brand: { type: String, required: true, trim: true, index: true },
    brandId: { type: Schema.Types.ObjectId, ref: 'Brand', index: true },
    category: { type: String, required: true, lowercase: true, trim: true, index: true },
    categoryId: { type: Schema.Types.ObjectId, ref: 'Category', index: true },
    subCategory: { type: String, trim: true },
    price: { type: Number, required: true, min: 0, index: true },
    originalPrice: { type: Number, min: 0 },
    rating: { type: Number, min: 0, max: 5, default: 4.8, index: true },
    reviewCount: { type: Number, min: 0, default: 0 },
    inStock: { type: Boolean, default: true, index: true },
    stockCount: { type: Number, required: true, min: 0, default: 0 },
    reservedCount: { type: Number, min: 0, default: 0 },
    lowStockThreshold: { type: Number, min: 0, default: 5 },
    status: {
      type: String,
      enum: ['published', 'draft', 'archived'],
      default: 'published',
      index: true,
    },
    taxNote: { type: String, trim: true, default: 'Inclusive of 18% GST with Official Brand Warranty' },
    description: { type: String, required: true, trim: true },
    shortDescription: { type: String, required: true, trim: true },
    features: [{ type: String, trim: true }],
    highlights: [{ type: String, trim: true }],
    specifications: { type: Map, of: String, default: {} },
    images: { type: [productImageSchema], default: [] },
    colorVariants: { type: [colorVariantSchema], default: [] },
    variants: { type: [productVariantSchema], default: [] },
    storageVariants: [{ type: String, trim: true }],
    badge: { type: String, enum: ['new', 'sale', 'hot', 'bestseller'] },
    isNewLaunch: { type: Boolean, default: false, index: true },
    newLaunchDate: { type: String, trim: true },
    isFeatured: { type: Boolean, default: false, index: true },
    isBestSeller: { type: Boolean, default: false, index: true },
    isPremium: { type: Boolean, default: false, index: true },
    isPremiumAudio: { type: Boolean, default: false },
    showInHero: { type: Boolean, default: false },
    heroSlideOrder: { type: Number },
    collectionKey: { type: String, trim: true, index: true },
    collectionOrder: { type: Number },
    metaTitle: { type: String, trim: true },
    metaDescription: { type: String, trim: true },
    tags: [{ type: String, lowercase: true, trim: true }],
  },
  { timestamps: true }
);

productSchema.index({ name: 'text', brand: 'text', shortDescription: 'text', tags: 'text' });
productSchema.index({ status: 1, category: 1, isFeatured: -1, createdAt: -1 });
productSchema.index({ status: 1, inStock: 1, stockCount: 1 });
productSchema.index({ 'variants.sku': 1 });

export const Product = mongoose.model<IProduct>('Product', productSchema);
