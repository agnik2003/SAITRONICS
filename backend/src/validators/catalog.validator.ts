import { z } from 'zod';

const objectIdString = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid resource ID');

const safeUrlString = z
  .string()
  .trim()
  .refine((val) => {
    if (!val) return true;
    const lower = val.toLowerCase();
    return !lower.startsWith('javascript:') && !lower.startsWith('vbscript:') && !lower.startsWith('data:');
  }, 'Unsupported or unsafe URL scheme');

const productImageSchema = z.object({
  id: z.string().min(1),
  url: safeUrlString.refine((val) => val.length > 0, 'Image URL is required'),
  publicId: z.string().optional(),
  alt: z.string().default('Product Image'),
  angle: z.enum(['front', 'back', 'side', 'camera', 'detail', 'lifestyle', 'box']).default('front'),
  colorName: z.string().optional(),
  isPrimary: z.boolean().optional(),
});

const colorVariantSchema = z.object({
  name: z.string().min(1),
  hex: z.string().min(1),
  imageIds: z.array(z.string()).optional(),
  images: z.array(productImageSchema).optional(),
  stockCount: z.number().int().min(0).optional(),
});

const productVariantSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  colorName: z.string().optional(),
  storage: z.string().optional(),
  price: z.number().min(0),
  originalPrice: z.number().min(0).optional(),
  sku: z.string().min(1),
  stockCount: z.number().int().min(0),
  reservedCount: z.number().int().min(0).optional(),
});

export const createProductSchema = z.object({
  name: z.string().trim().min(2).max(180),
  slug: z.string().trim().min(2).max(180).toLowerCase(),
  brand: z.string().trim().min(1),
  category: z.string().trim().min(1).toLowerCase(),
  subCategory: z.string().trim().optional(),
  price: z.number().min(0),
  originalPrice: z.number().min(0).optional(),
  rating: z.number().min(0).max(5).optional(),
  reviewCount: z.number().int().min(0).optional(),
  stockCount: z.number().int().min(0).optional(),
  lowStockThreshold: z.number().int().min(0).default(5),
  status: z.enum(['published', 'draft', 'archived']).default('published'),
  taxNote: z.string().trim().optional(),
  description: z.string().trim().min(1),
  shortDescription: z.string().trim().min(1),
  features: z.array(z.string()).default([]),
  highlights: z.array(z.string()).default([]),
  specifications: z.record(z.string()).default({}),
  images: z.array(productImageSchema).default([]),
  colorVariants: z.array(colorVariantSchema).default([]),
  variants: z.array(productVariantSchema).default([]),
  storageVariants: z.array(z.string()).optional(),
  badge: z.enum(['new', 'sale', 'hot', 'bestseller']).optional(),
  isNewLaunch: z.boolean().default(false),
  newLaunchDate: z.string().optional(),
  isFeatured: z.boolean().default(false),
  isBestSeller: z.boolean().default(false),
  isPremium: z.boolean().default(false),
  isPremiumAudio: z.boolean().default(false),
  showInHero: z.boolean().default(false),
  heroSlideOrder: z.number().int().optional(),
  collection: z.string().optional(),
  collectionOrder: z.number().int().optional(),
  metaTitle: z.string().optional(),
  metaDescription: z.string().optional(),
  tags: z.array(z.string()).default([]),
});

export const updateProductSchema = createProductSchema.partial();

export const productIdParamsSchema = z.object({
  id: objectIdString,
});

export const productSlugParamsSchema = z.object({
  slug: z.string().trim().min(1),
});

export const listProductsQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  q: z.string().trim().max(100).optional(),
  category: z.string().trim().optional(),
  brand: z.string().trim().optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  inStock: z.enum(['true', 'false']).optional(),
  filter: z.enum(['new', 'featured', 'bestseller', 'premium', 'audio']).optional(),
  collection: z.string().trim().optional(),
  banner: z.enum(['top']).optional(),
  status: z.enum(['all', 'published', 'draft', 'archived']).optional(),
  sort: z.enum(['featured', 'low-high', 'high-low', 'price_asc', 'price_desc', 'rating', 'newest', 'name_asc', 'stock_asc', 'stock_desc']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(24),
  minRating: z.coerce.number().min(0).max(5).optional(),
  minDiscount: z.coerce.number().min(0).max(100).optional(),
  minCameraMp: z.coerce.number().min(0).max(1000).optional(),
  maxCameraMp: z.coerce.number().min(0).max(1000).optional(),
  minBatteryMah: z.coerce.number().min(0).max(50000).optional(),
  maxBatteryMah: z.coerce.number().min(0).max(50000).optional(),
  minBatteryHours: z.coerce.number().min(0).max(1000).optional(),
  minChargingW: z.coerce.number().min(0).max(1000).optional(),
  minWattage: z.coerce.number().min(0).max(1000).optional(),
  ram: z.string().trim().max(120).optional(),
  storage: z.string().trim().max(120).optional(),
  minRefreshRate: z.coerce.number().min(0).max(500).optional(),
  processor: z.string().trim().max(200).optional(),
  displayType: z.string().trim().max(200).optional(),
  features: z.string().trim().max(300).optional(),
  audioType: z.string().trim().max(120).optional(),
});

export const compareProductsQuerySchema = z.object({
  slugs: z.string().trim().optional(),
  ids: z.string().trim().optional(),
});

export const searchSuggestionsQuerySchema = z.object({
  q: z.string().trim().max(100).default(''),
});

export const bulkProductStatusSchema = z.object({
  ids: z.array(objectIdString).min(1),
  status: z.enum(['published', 'draft', 'archived']),
});

export const bulkDeleteProductsSchema = z.object({
  ids: z.array(objectIdString).min(1),
});

export const adjustStockSchema = z.object({
  variantId: z.string().trim().optional(),
  change: z.number().int().refine((v) => v !== 0, 'Stock change cannot be zero'),
  reason: z.string().trim().min(2).max(100),
  note: z.string().trim().max(500).optional(),
});

export const stockAdjustmentsQuerySchema = z.object({
  productId: objectIdString.optional(),
});

export const createCategorySchema = z.object({
  name: z.string().trim().min(1).max(100),
  slug: z.string().trim().min(1).max(100).toLowerCase(),
  description: z.string().trim().max(500).optional(),
  image: safeUrlString.optional(),
  icon: z.string().trim().optional(),
  order: z.number().int().min(0).optional(),
  isVisible: z.boolean().default(true),
});

export const updateCategorySchema = createCategorySchema.partial();

export const createBrandSchema = z.object({
  name: z.string().trim().min(1).max(100),
  slug: z.string().trim().min(1).max(100).toLowerCase(),
  logo: safeUrlString.optional(),
  description: z.string().trim().max(500).optional(),
  country: z.string().trim().max(100).optional(),
  founded: z.number().int().min(1800).max(2100).optional(),
  order: z.number().int().min(0).optional(),
  isActive: z.boolean().default(true),
});

export const updateBrandSchema = createBrandSchema.partial();
