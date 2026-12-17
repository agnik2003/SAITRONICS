import { Router } from 'express';
import {
  completeMockPayment,
  createRazorpayOrder,
  failPayment,
  razorpayWebhook,
  verifyRazorpayPayment,
} from '../controllers/payment.controller';
import { requireAuth } from '../middleware/auth';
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
    requireAuth,
    validate({ body: createRazorpayOrderSchema }),
    asyncHandler(createRazorpayOrder)
  );
  router.post(
    '/payments/razorpay/verify',
    requireAuth,
    validate({ body: verifyRazorpayPaymentSchema }),
    asyncHandler(verifyRazorpayPayment)
  );
  router.post(
    '/payments/razorpay/fail',
    requireAuth,
    validate({ body: failPaymentSchema }),
    asyncHandler(failPayment)
  );
  router.post(
    '/payments/razorpay/mock-complete',
    requireAuth,
    validate({ body: mockCompletePaymentSchema }),
    asyncHandler(completeMockPayment)
  );

  // Server-to-server Razorpay webhook verified strictly by raw-body HMAC signature
  router.post('/payments/razorpay/webhook', asyncHandler(razorpayWebhook));

  return router;
}
