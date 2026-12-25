import mongoose, { Document, Schema } from 'mongoose';

export interface IHeroSlide {
  id: string;
  eyebrow: string;
  brand: string;
  title: string;
  highlight: string;
  subtitle: string;
  description: string;
  price: string;
  originalPrice?: string;
  discount?: string;
  slug: string;
  image: string;
  badgeDisplay: string;
  badgeCamera: string;
  specs: string[];
  buttonText?: string;
  buttonLink?: string;
  glowColor?: string;
  stageTilt?: { x: number; y: number };
  callout?: { label: string; text: string; anchor?: 'camera' | 'screen' | 'side' };
  isActive: boolean;
  order: number;
}

export interface IFeaturedCollection {
  id: string;
  key: string;
  title: string;
  description: string;
  image: string;
  productIds: string[];
  order: number;
  isVisible: boolean;
}

export interface INavbarChildItem {
  id: string;
  label: string;
  href: string;
  desc?: string;
  categorySlug?: string;
}

export interface INavbarItem {
  id: string;
  label: string;
  href: string;
  kind: 'link' | 'category';
  categorySlug?: string;
  isVisible: boolean;
  order: number;
  children?: INavbarChildItem[];
}

export interface ITopBanner {
  isEnabled: boolean;
  title?: string;
  subtitle?: string;
  badgeText?: string;
  ctaText?: string;
  image: string;
  productIds: string[];
}

export interface ISiteContent extends Document {
  singletonKey: string;
  navbar?: INavbarItem[];
  topBanner?: ITopBanner;
  announcementBar: {
    text: string;
    link?: string;
    isVisible: boolean;
  };
  heroSlides: IHeroSlide[];
  sectionsVisibility: {
    topBanner?: boolean;
    announcementBar: boolean;
    hero: boolean;
    trustServices: boolean;
    categories: boolean;
    newLaunches: boolean;
    featured: boolean;
    collections: boolean;
    bestsellers: boolean;
    audioBanner: boolean;
    showroom: boolean;
  };
  newLaunchesHeading: {
    title: string;
    subtitle: string;
    label: string;
    productIds: string[];
  };
  featuredHeading: {
    title: string;
    subtitle: string;
    label: string;
    productIds: string[];
  };
  featuredCollections: IFeaturedCollection[];
  bestsellersHeading: {
    title: string;
    subtitle: string;
    productIds: string[];
  };
  audioBanner: {
    title: string;
    subtitle: string;
    highlight: string;
    link: string;
    specs: string[];
  };
  promoBlock: {
    title: string;
    desc: string;
    phone: string;
    location: string;
  };
  updatedAt: Date;
}

const heroSlideSchema = new Schema<IHeroSlide>(
  {
    id: { type: String, required: true },
    eyebrow: { type: String, default: '' },
    brand: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    highlight: { type: String, default: '' },
    subtitle: { type: String, default: '' },
    description: { type: String, default: '' },
    price: { type: String, required: true },
    originalPrice: { type: String },
    discount: { type: String },
    slug: { type: String, default: 'flagship' },
    image: { type: String, required: true },
    badgeDisplay: { type: String, default: '' },
    badgeCamera: { type: String, default: '' },
    specs: { type: [String], default: [] },
    buttonText: { type: String, default: 'Explore Flagship' },
    buttonLink: { type: String, default: '/products' },
    glowColor: { type: String, default: '#B5122A' },
    stageTilt: {
      x: { type: Number, default: -5 },
      y: { type: Number, default: 14 },
    },
    callout: {
      label: { type: String },
      text: { type: String },
      anchor: { type: String, enum: ['camera', 'screen', 'side'] },
    },
    isActive: { type: Boolean, default: true },
    order: { type: Number, default: 1 },
  },
  { _id: false }
);

const featuredCollectionSchema = new Schema<IFeaturedCollection>(
  {
    id: { type: String, required: true },
    key: { type: String, required: true },
    title: { type: String, required: true },
    description: { type: String, default: '' },
    image: { type: String, default: '' },
    productIds: { type: [String], default: [] },
    order: { type: Number, default: 1 },
    isVisible: { type: Boolean, default: true },
  },
  { _id: false }
);

const navbarChildSchema = new Schema<INavbarChildItem>(
  {
    id: { type: String, required: true },
    label: { type: String, required: true, trim: true },
    href: { type: String, required: true, trim: true },
    desc: { type: String, trim: true },
    categorySlug: { type: String, trim: true, lowercase: true },
  },
  { _id: false }
);

const navbarItemSchema = new Schema<INavbarItem>(
  {
    id: { type: String, required: true },
    label: { type: String, required: true, trim: true },
    href: { type: String, required: true, trim: true },
    kind: { type: String, enum: ['link', 'category'], default: 'link' },
    categorySlug: { type: String, trim: true, lowercase: true },
    isVisible: { type: Boolean, default: true },
    order: { type: Number, default: 1 },
    children: { type: [navbarChildSchema], default: [] },
  },
  { _id: false }
);

const siteContentSchema = new Schema<ISiteContent>(
  {
    singletonKey: {
      type: String,
      required: true,
      unique: true,
      default: 'default',
    },
    navbar: { type: [navbarItemSchema], default: undefined },
    topBanner: {
      isEnabled: { type: Boolean, default: false },
      title: { type: String, default: '' },
      subtitle: { type: String, default: '' },
      badgeText: { type: String, default: 'FEATURED CAMPAIGN' },
      ctaText: { type: String, default: 'Explore Collection' },
      image: { type: String, default: '' },
      productIds: { type: [String], default: [] },
    },
    announcementBar: {
      text: { type: String, required: true },
      link: { type: String },
      isVisible: { type: Boolean, default: true },
    },
    heroSlides: { type: [heroSlideSchema], default: [] },
    sectionsVisibility: {
      topBanner: { type: Boolean, default: false },
      announcementBar: { type: Boolean, default: true },
      hero: { type: Boolean, default: true },
      trustServices: { type: Boolean, default: true },
      categories: { type: Boolean, default: true },
      newLaunches: { type: Boolean, default: true },
      featured: { type: Boolean, default: true },
      collections: { type: Boolean, default: true },
      bestsellers: { type: Boolean, default: true },
      audioBanner: { type: Boolean, default: true },
      showroom: { type: Boolean, default: true },
    },
    newLaunchesHeading: {
      title: { type: String, default: 'New Flagship Launches' },
      subtitle: { type: String, default: '' },
      label: { type: String, default: 'NEW ARRIVALS' },
      productIds: { type: [String], default: [] },
    },
    featuredHeading: {
      title: { type: String, default: 'Featured Smartphones' },
      subtitle: { type: String, default: '' },
      label: { type: String, default: 'FEATURED DEVICES' },
      productIds: { type: [String], default: [] },
    },
    featuredCollections: { type: [featuredCollectionSchema], default: [] },
    bestsellersHeading: {
      title: { type: String, default: 'Most Acclaimed Electronics' },
      subtitle: { type: String, default: '' },
      productIds: { type: [String], default: [] },
    },
    audioBanner: {
      title: { type: String, default: 'ACOUSTIC ENGINEERING' },
      subtitle: { type: String, default: '' },
      highlight: { type: String, default: 'PURE SOUND.' },
      link: { type: String, default: '/products' },
      specs: { type: [String], default: [] },
    },
    promoBlock: {
      title: { type: String, default: '' },
      desc: { type: String, default: '' },
      phone: { type: String, default: '' },
      location: { type: String, default: '' },
    },
  },
  { timestamps: true }
);

export const SiteContent = mongoose.model<ISiteContent>('SiteContent', siteContentSchema);
