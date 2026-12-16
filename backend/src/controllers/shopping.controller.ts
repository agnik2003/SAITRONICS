import { Request, Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth';
import * as couponService from '../services/coupon.service';
import { checkDeliveryRadius } from '../services/delivery.service';
import { getCheckoutConfig } from '../services/order.service';
import { calculateOrderQuote } from '../services/pricing.service';
import * as shoppingService from '../services/shopping.service';
import { sendSuccess } from '../utils/apiResponse';

export async function getConfig(_req: Request, res: Response): Promise<void> {
  const config = await getCheckoutConfig();
  sendSuccess(res, config);
}

export async function quoteCart(req: Request, res: Response): Promise<void> {
  const quote = await calculateOrderQuote({
    items: req.body.items,
    couponCode: req.body.couponCode,
    fulfillmentType: req.body.fulfillmentType,
    strictCoupon: false,
  });
  sendSuccess(res, { quote });
}

export async function validateCoupon(req: Request, res: Response): Promise<void> {
  const result = await couponService.validateCouponForSubtotal(req.body.code, req.body.subtotal);
  sendSuccess(res, result);
}

export async function checkDelivery(req: Request, res: Response): Promise<void> {
  const result = await checkDeliveryRadius(req.body);
  sendSuccess(res, result);
}

export async function getCart(req: AuthenticatedRequest, res: Response): Promise<void> {
  const cart = await shoppingService.getUserCart(req.user!.id);
  sendSuccess(res, cart);
}

export async function syncCart(req: AuthenticatedRequest, res: Response): Promise<void> {
  const cart = await shoppingService.replaceUserCart(req.user!.id, req.body.items);
  sendSuccess(res, cart, 200, 'Cart synchronized');
}

export async function deleteCart(req: AuthenticatedRequest, res: Response): Promise<void> {
  await shoppingService.clearUserCart(req.user!.id);
  sendSuccess(res, { items: [] }, 200, 'Cart cleared');
}

export async function getWishlist(req: AuthenticatedRequest, res: Response): Promise<void> {
  const wishlist = await shoppingService.getUserWishlist(req.user!.id);
  sendSuccess(res, wishlist);
}

export async function toggleWishlist(req: AuthenticatedRequest, res: Response): Promise<void> {
  const result = await shoppingService.toggleWishlistProduct(req.user!.id, req.body.productId);
  sendSuccess(res, result, 200, result.added ? 'Saved to wishlist' : 'Removed from wishlist');
}

export async function deleteWishlist(req: AuthenticatedRequest, res: Response): Promise<void> {
  await shoppingService.clearUserWishlist(req.user!.id);
  sendSuccess(res, { items: [] }, 200, 'Wishlist cleared');
}

// ---------------- Admin Coupons ----------------

export async function getAdminCoupons(_req: AuthenticatedRequest, res: Response): Promise<void> {
  const coupons = await couponService.listCoupons();
  sendSuccess(res, { coupons });
}

export async function createAdminCoupon(req: AuthenticatedRequest, res: Response): Promise<void> {
  const coupon = await couponService.createCoupon(req.body);
  sendSuccess(res, { coupon }, 201, 'Coupon created');
}

export async function updateAdminCoupon(req: AuthenticatedRequest, res: Response): Promise<void> {
  const coupon = await couponService.updateCoupon(req.params.id, req.body);
  sendSuccess(res, { coupon }, 200, 'Coupon updated');
}

export async function deleteAdminCoupon(req: AuthenticatedRequest, res: Response): Promise<void> {
  await couponService.deleteCoupon(req.params.id);
  sendSuccess(res, { deleted: true }, 200, 'Coupon deleted');
}
