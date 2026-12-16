import { Router } from 'express';
import {
  completeMockPayment,
  createRazorpayOrder,
  failPayment,
  razorpayWebhook,
  verifyRazorpayPayment,
} from '../controllers/payment.controller';
import { optionalAuth } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';
import {
  createRazorpayOrderSchema,
  failPaymentSchema,
  mockCompletePaymentSchema,
  verifyRazorpayPaymentSchema,
} from '../validators/payment.validator';

export function createPaymentRouter(): Router {
  const router = Router();

  router.post(
    '/payments/razorpay/create-order',
    optionalAuth,
    validate({ body: createRazorpayOrderSchema }),
    asyncHandler(createRazorpayOrder)
  );
  router.post(
    '/payments/razorpay/verify',
    optionalAuth,
    validate({ body: verifyRazorpayPaymentSchema }),
    asyncHandler(verifyRazorpayPayment)
  );
  router.post(
    '/payments/razorpay/fail',
    optionalAuth,
    validate({ body: failPaymentSchema }),
    asyncHandler(failPayment)
  );
  router.post(
    '/payments/razorpay/mock-complete',
    optionalAuth,
    validate({ body: mockCompletePaymentSchema }),
    asyncHandler(completeMockPayment)
  );
  router.post('/payments/razorpay/webhook', asyncHandler(razorpayWebhook));

  return router;
}
