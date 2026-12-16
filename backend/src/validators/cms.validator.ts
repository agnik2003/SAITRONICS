import { z } from 'zod';

export const announcementBarSchema = z.object({
  text: z.string().trim().min(1).max(400).optional(),
  link: z.string().trim().max(300).optional().or(z.literal('')),
  isVisible: z.boolean().optional(),
});

export const heroSlideSchema = z.object({
  id: z.string().trim().min(1).optional(),
  eyebrow: z.string().trim().max(150).default(''),
  brand: z.string().trim().min(1).max(80),
  title: z.string().trim().min(1).max(150),
  highlight: z.string().trim().max(100).default(''),
  subtitle: z.string().trim().max(200).default(''),
  description: z.string().trim().max(600).default(''),
  price: z.string().trim().min(1).max(50),
  originalPrice: z.string().trim().max(50).optional(),
  discount: z.string().trim().max(50).optional(),
  slug: z.string().trim().max(150).default('flagship'),
  image: z.string().trim().min(1).max(500),
  badgeDisplay: z.string().trim().max(120).default(''),
  badgeCamera: z.string().trim().max(120).default(''),
  specs: z.array(z.string().trim()).default([]),
  buttonText: z.string().trim().max(80).optional(),
  buttonLink: z.string().trim().max(300).optional(),
  glowColor: z.string().trim().max(30).optional(),
  stageTilt: z
    .object({
      x: z.number(),
      y: z.number(),
    })
    .optional(),
  callout: z
    .object({
      label: z.string().trim(),
      text: z.string().trim(),
      anchor: z.enum(['camera', 'screen', 'side']).optional(),
    })
    .optional(),
  isActive: z.boolean().default(true),
  order: z.number().int().min(1).optional(),
});

export const updateHeroSlideSchema = heroSlideSchema.partial();

export const heroSlideIdParamsSchema = z.object({
  id: z.string().trim().min(1),
});

export const reorderHeroSlidesSchema = z.object({
  slideIds: z.array(z.string().trim().min(1)).min(1),
});

export const sectionsVisibilitySchema = z
  .object({
    announcementBar: z.boolean().optional(),
    hero: z.boolean().optional(),
    trustServices: z.boolean().optional(),
    categories: z.boolean().optional(),
    newLaunches: z.boolean().optional(),
    featured: z.boolean().optional(),
    collections: z.boolean().optional(),
    bestsellers: z.boolean().optional(),
    audioBanner: z.boolean().optional(),
    showroom: z.boolean().optional(),
  })
  .strict();

export const curatedSectionSchema = z.object({
  title: z.string().trim().min(1).max(150).optional(),
  subtitle: z.string().trim().max(300).optional(),
  label: z.string().trim().max(100).optional(),
  productIds: z.array(z.string().trim()).optional(),
});

export const featuredCollectionSchema = z.object({
  id: z.string().trim().min(1).optional(),
  key: z.string().trim().min(1).optional(),
  title: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(400).optional(),
  image: z.string().trim().max(500).optional(),
  productIds: z.array(z.string().trim()).optional(),
  order: z.number().int().min(1).optional(),
  isVisible: z.boolean().optional(),
});

export const audioBannerSchema = z.object({
  title: z.string().trim().max(120).optional(),
  subtitle: z.string().trim().max(300).optional(),
  highlight: z.string().trim().max(120).optional(),
  link: z.string().trim().max(300).optional(),
  specs: z.array(z.string().trim()).optional(),
});

export const promoBlockSchema = z.object({
  title: z.string().trim().max(180).optional(),
  desc: z.string().trim().max(400).optional(),
  phone: z.string().trim().max(40).optional(),
  location: z.string().trim().max(300).optional(),
});

export const updateSiteContentSchema = z.object({
  announcementBar: announcementBarSchema.optional(),
  sectionsVisibility: sectionsVisibilitySchema.optional(),
  newLaunchesHeading: curatedSectionSchema.optional(),
  featuredHeading: curatedSectionSchema.optional(),
  featuredCollections: z.array(featuredCollectionSchema).optional(),
  bestsellersHeading: z
    .object({
      title: z.string().trim().max(150).optional(),
      subtitle: z.string().trim().max(300).optional(),
      productIds: z.array(z.string().trim()).optional(),
    })
    .optional(),
  audioBanner: audioBannerSchema.optional(),
  promoBlock: promoBlockSchema.optional(),
});

export const resetCmsSectionSchema = z.object({
  section: z.enum(['hero', 'announcement', 'launches', 'featured', 'collections', 'bestsellers', 'all']).default('all'),
});

export const updateStoreSettingsSchema = z.object({
  storeName: z.string().trim().min(1).max(120).optional(),
  tagline: z.string().trim().max(200).optional(),
  logoUrl: z.string().trim().max(400).optional(),
  address: z.string().trim().min(1).max(300).optional(),
  city: z.string().trim().min(1).max(100).optional(),
  state: z.string().trim().min(1).max(100).optional(),
  pincode: z.string().trim().min(4).max(12).optional(),
  phone: z.string().trim().min(5).max(30).optional(),
  email: z.string().trim().email().optional(),
  hours: z.string().trim().min(1).max(200).optional(),
  mapsDirectionsUrl: z.string().trim().min(1).max(600).optional(),
  showroomLat: z.number().min(-90).max(90).optional(),
  showroomLng: z.number().min(-180).max(180).optional(),
  deliveryRadiusKm: z.number().min(1).max(500).optional(),
  gst: z
    .object({
      enabled: z.boolean().optional(),
      ratePercent: z.number().min(0).max(50).optional(),
      gstin: z.string().trim().max(30).optional(),
      priceInclusive: z.boolean().optional(),
    })
    .optional(),
  currencySymbol: z.string().trim().min(1).max(5).optional(),
  currencyCode: z.string().trim().min(3).max(5).optional(),
  defaultLowStockThreshold: z.number().int().min(0).max(500).optional(),
  orderIdPrefix: z.string().trim().min(1).max(12).optional(),
  socialLinks: z
    .object({
      facebook: z.string().trim().max(300).optional(),
      instagram: z.string().trim().max(300).optional(),
      twitter: z.string().trim().max(300).optional(),
      youtube: z.string().trim().max(300).optional(),
    })
    .optional(),
});
