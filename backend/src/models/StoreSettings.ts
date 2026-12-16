import mongoose, { Document, Schema } from 'mongoose';

export interface IStoreSettings extends Document {
  singletonKey: string;
  storeName: string;
  tagline: string;
  logoUrl?: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  phone: string;
  email: string;
  hours: string;
  mapsDirectionsUrl: string;
  showroomLat: number;
  showroomLng: number;
  deliveryRadiusKm: number;
  gst: {
    enabled: boolean;
    ratePercent: number;
    gstin?: string;
    priceInclusive: boolean;
  };
  currencySymbol: string;
  currencyCode: string;
  defaultLowStockThreshold: number;
  orderIdPrefix: string;
  socialLinks: {
    facebook?: string;
    instagram?: string;
    twitter?: string;
    youtube?: string;
  };
  updatedAt: Date;
}

const storeSettingsSchema = new Schema<IStoreSettings>(
  {
    singletonKey: {
      type: String,
      required: true,
      unique: true,
      default: 'default',
    },
    storeName: { type: String, required: true, trim: true },
    tagline: { type: String, default: '' },
    logoUrl: { type: String, default: '/images/saitronics-logo.png' },
    address: { type: String, required: true, trim: true },
    city: { type: String, required: true, trim: true },
    state: { type: String, required: true, trim: true },
    pincode: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true },
    hours: { type: String, required: true, trim: true },
    mapsDirectionsUrl: { type: String, required: true, trim: true },
    showroomLat: { type: Number, default: 22.656358 },
    showroomLng: { type: Number, default: 88.3483971 },
    deliveryRadiusKm: { type: Number, default: 10, min: 1, max: 500 },
    gst: {
      enabled: { type: Boolean, default: true },
      ratePercent: { type: Number, default: 18, min: 0, max: 50 },
      gstin: { type: String, default: '' },
      priceInclusive: { type: Boolean, default: true },
    },
    currencySymbol: { type: String, default: '₹' },
    currencyCode: { type: String, default: 'INR' },
    defaultLowStockThreshold: { type: Number, default: 5, min: 0 },
    orderIdPrefix: { type: String, default: 'ST-' },
    socialLinks: {
      facebook: { type: String, default: '' },
      instagram: { type: String, default: '' },
      twitter: { type: String, default: '' },
      youtube: { type: String, default: '' },
    },
  },
  { timestamps: true }
);

export const StoreSettings = mongoose.model<IStoreSettings>('StoreSettings', storeSettingsSchema);
