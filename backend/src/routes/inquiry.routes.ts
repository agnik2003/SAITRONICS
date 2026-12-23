import { Router } from 'express';
import { submitInquiry } from '../controllers/inquiry.controller';
import { optionalAuth } from '../middleware/auth';
import { createInquiryRateLimiter } from '../middleware/rateLimiter';
import { validate } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';
import { createInquirySchema } from '../validators/inquiry.validator';

export function createInquiryRouter(options: { inquiryMax?: number } = {}): Router {
  const router = Router();
  const inquiryLimiter = createInquiryRateLimiter(options.inquiryMax);

  router.post(
    '/inquiries',
    optionalAuth,
    inquiryLimiter,
    validate({ body: createInquirySchema }),
    asyncHandler(submitInquiry)
  );

  return router;
}
