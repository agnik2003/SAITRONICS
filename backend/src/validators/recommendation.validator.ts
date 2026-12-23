import { z } from 'zod';

const stepKeyEnum = z.enum(['budget', 'useCase', 'camera', 'gaming', 'battery']);

export const recommendationInputSchema = z.object({
  budgetPreset: z.string().trim().max(40).optional(),
  budgetMin: z.coerce.number().min(0).max(1000000).optional(),
  budgetMax: z.coerce.number().min(0).max(1000000).optional(),
  category: z.string().trim().max(40).optional(),
  brand: z.string().trim().max(60).optional(),
  customNotes: z.string().trim().max(300).optional(),
  useCase: z.enum(['photography', 'gaming', 'business', 'everyday', 'audio']).default('everyday'),
  camera: z.enum(['casual', 'balanced', 'pro']).default('balanced'),
  gaming: z.enum(['light', 'moderate', 'heavy']).default('moderate'),
  battery: z.enum(['standard', 'all-day', 'endurance']).default('all-day'),
  limit: z.coerce.number().int().min(1).max(8).optional(),
});

export const updateRecommendationConfigSchema = z.object({
  weights: z
    .object({
      budgetFit: z.coerce.number().min(0).max(100),
      useCaseFit: z.coerce.number().min(0).max(100),
      camera: z.coerce.number().min(0).max(100),
      gaming: z.coerce.number().min(0).max(100),
      battery: z.coerce.number().min(0).max(100),
      ratingBonus: z.coerce.number().min(0).max(100),
    })
    .optional(),
  questions: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(50),
        stepKey: stepKeyEnum,
        title: z.string().trim().min(3).max(140),
        subtitle: z.string().trim().max(240).optional(),
        isActive: z.boolean(),
        order: z.coerce.number().int().min(0).max(50),
        options: z
          .array(
            z.object({
              value: z.string().trim().min(1).max(50),
              label: z.string().trim().min(1).max(100),
              description: z.string().trim().max(200).optional(),
              minBudget: z.coerce.number().min(0).max(1000000).optional(),
              maxBudget: z.coerce.number().min(0).max(1000000).optional(),
            })
          )
          .min(1)
          .max(10),
      })
    )
    .min(1)
    .max(10)
    .optional(),
  maxResults: z.coerce.number().int().min(1).max(8).optional(),
  mlTimeoutMs: z.coerce.number().int().min(500).max(10000).optional(),
});
