import { Router } from 'express';
import {
  cancelOrder,
  confirmOrder,
  createDirectOnlineOrder,
  createOrder,
  getMyOrders,
  getOrderById,
  getOrderInvoice,
  requestConfirmationOtp,
  resendConfirmationOtp,
  returnOrder,
} from '../controllers/order.controller';
import { requireAuth } from '../middleware/auth';
import { createDirectOrderRateLimiter, createOtpRateLimiter } from '../middleware/rateLimiter';
import { validate } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';
import {
  cancelOrderSchema,
  confirmOrderOtpSchema,
  createOrderSchema,
  orderIdParamsSchema,
  requestOrderConfirmationSchema,
  resendOrderOtpSchema,
  returnOrderSchema,
} from '../validators/shopping.validator';

export function createOrderRouter(
  options: { otpMax?: number; directOrderMax?: number } = {}
): Router {
  const router = Router();
  const otpLimiter = createOtpRateLimiter(options.otpMax);
  const directOrderLimiter = createDirectOrderRateLimiter(options.directOrderMax);

  router.post(
    '/orders/request-confirmation-otp',
    requireAuth,
    otpLimiter,
    validate({ body: requestOrderConfirmationSchema }),
    asyncHandler(requestConfirmationOtp)
  );
  router.post(
    '/orders/resend-confirmation-otp',
    requireAuth,
    otpLimiter,
    validate({ body: resendOrderOtpSchema }),
    asyncHandler(resendConfirmationOtp)
  );
  router.post(
    '/orders/confirm',
    requireAuth,
    otpLimiter,
    validate({ body: confirmOrderOtpSchema }),
    asyncHandler(confirmOrder)
  );
  router.post(
    '/orders/direct',
    requireAuth,
    directOrderLimiter,
    validate({ body: requestOrderConfirmationSchema }),
    asyncHandler(createDirectOnlineOrder)
  );
  router.post(
    '/orders',
    requireAuth,
    otpLimiter,
    validate({ body: createOrderSchema }),
    asyncHandler(createOrder)
  );

  router.get('/orders/my', requireAuth, asyncHandler(getMyOrders));
  router.get(
    '/orders/:id',
    requireAuth,
    validate({ params: orderIdParamsSchema }),
    asyncHandler(getOrderById)
  );
  router.get(
    '/orders/:id/invoice',
    requireAuth,
    validate({ params: orderIdParamsSchema }),
    asyncHandler(getOrderInvoice)
  );
  router.post(
    '/orders/:id/cancel',
    requireAuth,
    validate({ params: orderIdParamsSchema, body: cancelOrderSchema }),
    asyncHandler(cancelOrder)
  );
  router.post(
    '/orders/:id/return',
    requireAuth,
    validate({ params: orderIdParamsSchema, body: returnOrderSchema }),
    asyncHandler(returnOrder)
  );

  return router;
}
