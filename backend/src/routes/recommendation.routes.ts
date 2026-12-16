import { Router } from 'express';
import {
  getPublicRecommendationConfig,
  getRecommendations,
} from '../controllers/recommendation.controller';
import { validate } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';
import { recommendationInputSchema } from '../validators/recommendation.validator';

export function createRecommendationRouter(): Router {
  const router = Router();

  router.get(
    '/recommendations/config',
    asyncHandler(getPublicRecommendationConfig)
  );

  router.get(
    '/recommendations',
    validate({ query: recommendationInputSchema }),
    asyncHandler(getRecommendations)
  );

  router.post(
    '/recommendations',
    validate({ body: recommendationInputSchema }),
    asyncHandler(getRecommendations)
  );

  return router;
}
