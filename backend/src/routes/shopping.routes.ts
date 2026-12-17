import { Router } from 'express';
import {
  checkDelivery,
  deleteCart,
  deleteWishlist,
  getCart,
  getConfig,
  getWishlist,
  quoteCart,
  syncCart,
  toggleWishlist,
  validateCoupon,
} from '../controllers/shopping.controller';
import { requireAuth } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';
import {
  cartQuoteSchema,
  deliveryCheckSchema,
  syncCartSchema,
  validateCouponSchema,
  wishlistToggleSchema,
} from '../validators/shopping.validator';

export function createShoppingRouter(): Router {
  const router = Router();

  router.get('/checkout/config', asyncHandler(getConfig));

  router.post(
    '/cart/quote',
    requireAuth,
    validate({ body: cartQuoteSchema }),
    asyncHandler(quoteCart)
  );
  router.post(
    '/coupons/validate',
    requireAuth,
    validate({ body: validateCouponSchema }),
    asyncHandler(validateCoupon)
  );
  router.post(
    '/delivery/check',
    requireAuth,
    validate({ body: deliveryCheckSchema }),
    asyncHandler(checkDelivery)
  );

  router.get('/cart', requireAuth, asyncHandler(getCart));
  router.put(
    '/cart',
    requireAuth,
    validate({ body: syncCartSchema }),
    asyncHandler(syncCart)
  );
  router.delete('/cart', requireAuth, asyncHandler(deleteCart));

  router.get('/wishlist', requireAuth, asyncHandler(getWishlist));
  router.post(
    '/wishlist/toggle',
    requireAuth,
    validate({ body: wishlistToggleSchema }),
    asyncHandler(toggleWishlist)
  );
  router.delete('/wishlist', requireAuth, asyncHandler(deleteWishlist));

  return router;
}
