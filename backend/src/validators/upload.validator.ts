import { z } from 'zod';

export const uploadFolderSchema = z.enum([
  'banners',
  'products',
  'hero',
  'collections',
  'categories',
  'brands',
  'general',
]);

export const uploadListQuerySchema = z.object({
  folder: z
    .enum([
      'all',
      'banners',
      'products',
      'hero',
      'collections',
      'categories',
      'brands',
      'general',
      'root',
    ])
    .optional(),
});

export const deleteUploadSchema = z.object({
  publicId: z.string().trim().min(1, 'publicId is required').max(300),
  force: z.boolean().optional().default(false),
});

export const moveUploadSchema = z.object({
  publicId: z.string().trim().min(1, 'publicId is required').max(300),
  targetFolder: uploadFolderSchema,
});

export const cleanupUploadsSchema = z.object({
  folder: z
    .enum([
      'banners',
      'products',
      'hero',
      'collections',
      'categories',
      'brands',
      'general',
      'root',
    ])
    .default('banners'),
});
