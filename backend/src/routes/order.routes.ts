import { Router } from 'express';
import {
  cancelOrder,
  createOrder,
  getMyOrders,
  getOrderById,
  getOrderInvoice,
  returnOrder,
  trackGuestOrder,
} from '../controllers/order.controller';
import { optionalAuth, requireAuth } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';
import {
  cancelOrderSchema,
  createOrderSchema,
  orderIdParamsSchema,
  returnOrderSchema,
  trackGuestOrderQuerySchema,
} from '../validators/shopping.validator';

export function createOrderRouter(): Router {
  const router = Router();

  router.post(
    '/orders',
    optionalAuth,
    validate({ body: createOrderSchema }),
    asyncHandler(createOrder)
  );
  router.get('/orders/my', requireAuth, asyncHandler(getMyOrders));
  router.get(
    '/orders/track',
    validate({ query: trackGuestOrderQuerySchema }),
    asyncHandler(trackGuestOrder)
  );
  router.get(
    '/orders/:id',
    optionalAuth,
    validate({ params: orderIdParamsSchema }),
    asyncHandler(getOrderById)
  );
  router.get(
    '/orders/:id/invoice',
    optionalAuth,
    validate({ params: orderIdParamsSchema }),
    asyncHandler(getOrderInvoice)
  );
  router.post(
    '/orders/:id/cancel',
    optionalAuth,
    validate({ params: orderIdParamsSchema, body: cancelOrderSchema }),
    asyncHandler(cancelOrder)
  );
  router.post(
    '/orders/:id/return',
    optionalAuth,
    validate({ params: orderIdParamsSchema, body: returnOrderSchema }),
    asyncHandler(returnOrder)
  );

  return router;
}
