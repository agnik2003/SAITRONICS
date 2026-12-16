import { z } from 'zod';

const objectIdString = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ID format');

export const productSlugParamsSchema = z.object({
  slug: z.string().trim().min(1).max(160),
});

export const reviewIdParamsSchema = z.object({
  id: objectIdString,
});

export const submitReviewSchema = z.object({
  customerName: z.string().trim().min(2).max(80),
  rating: z.coerce.number().int().min(1).max(5),
  title: z.string().trim().min(2).max(140).optional(),
  comment: z.string().trim().min(5).max(1500),
});

export const adminCreateReviewSchema = z.object({
  productId: objectIdString,
  customerName: z.string().trim().min(2).max(80),
  rating: z.coerce.number().int().min(1).max(5),
  title: z.string().trim().min(2).max(140),
  comment: z.string().trim().min(5).max(1500),
  verifiedPurchase: z.boolean().optional(),
  status: z.enum(['approved', 'pending', 'hidden']).optional(),
});

export const moderateReviewSchema = z.object({
  status: z.enum(['approved', 'pending', 'hidden']),
});

export const adminReviewsQuerySchema = z.object({
  status: z.enum(['all', 'approved', 'pending', 'hidden']).optional(),
  rating: z.coerce.number().int().min(1).max(5).optional(),
  search: z.string().trim().max(100).optional(),
});
