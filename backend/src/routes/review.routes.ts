import { Router } from 'express';
import { createProductReview, getProductReviews } from '../controllers/review.controller';
import { optionalAuth } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';
import {
  productSlugParamsSchema,
  submitReviewSchema,
} from '../validators/review.validator';

export function createReviewRouter(): Router {
  const router = Router();

  router.get(
    '/products/:slug/reviews',
    validate({ params: productSlugParamsSchema }),
    asyncHandler(getProductReviews)
  );

  router.post(
    '/products/:slug/reviews',
    optionalAuth,
    validate({ params: productSlugParamsSchema, body: submitReviewSchema }),
    asyncHandler(createProductReview)
  );

  return router;
}
