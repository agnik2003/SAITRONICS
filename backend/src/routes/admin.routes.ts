import { Router } from 'express';
import { adminLogin, logout } from '../controllers/auth.controller';
import {
  adjustAdminStock,
  bulkDeleteProducts,
  bulkProductStatus,
  createAdminBrand,
  createAdminCategory,
  createAdminProduct,
  deleteAdminBrand,
  deleteAdminCategory,
  deleteAdminProduct,
  duplicateAdminProduct,
  getAdminBrands,
  getAdminCategories,
  getAdminProducts,
  getLowStockAlerts,
  getStockAdjustments,
  updateAdminBrand,
  updateAdminCategory,
  updateAdminProduct,
} from '../controllers/catalog.controller';
import {
  createHeroSlide,
  deleteHeroSlide,
  getPublicSiteContent,
  getPublicStoreSettings,
  reorderHeroSlides,
  resetCmsContent,
  updateAnnouncementBar,
  updateFeaturedCollection,
  updateHeroSlide,
  updateSectionsVisibility,
  updateSiteContent,
  updateStoreSettings,
} from '../controllers/cms.controller';
import {
  getAdminOrders,
  updateAdminOrderMeta,
  updateAdminOrderStatus,
} from '../controllers/order.controller';
import {
  createAdminCoupon,
  deleteAdminCoupon,
  getAdminCoupons,
  updateAdminCoupon,
} from '../controllers/shopping.controller';
import {
  createStaff,
  decideDeliveryApproval,
  exportCustomersCsv,
  getStaff,
  updateStaff,
} from '../controllers/staff.controller';
import { uploadImage } from '../controllers/upload.controller';
import { requireAuth, requireRoles } from '../middleware/auth';
import { createLoginRateLimiter } from '../middleware/rateLimiter';
import { imageUploadMiddleware } from '../middleware/upload';
import { validate } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';
import {
  createStaffSchema,
  deliveryApprovalBodySchema,
  loginSchema,
  staffIdParamsSchema,
  updateStaffSchema,
} from '../validators/auth.validator';
import {
  adjustStockSchema,
  bulkDeleteProductsSchema,
  bulkProductStatusSchema,
  createBrandSchema,
  createCategorySchema,
  createProductSchema,
  listProductsQuerySchema,
  productIdParamsSchema,
  updateBrandSchema,
  updateCategorySchema,
  updateProductSchema,
} from '../validators/catalog.validator';
import {
  announcementBarSchema,
  featuredCollectionSchema,
  heroSlideIdParamsSchema,
  heroSlideSchema,
  reorderHeroSlidesSchema,
  resetCmsSectionSchema,
  sectionsVisibilitySchema,
  updateHeroSlideSchema,
  updateSiteContentSchema,
  updateStoreSettingsSchema,
} from '../validators/cms.validator';
import {
  adminUpdateOrderMetaSchema,
  adminUpdateOrderStatusSchema,
  createCouponSchema,
  orderIdParamsSchema,
  updateCouponSchema,
} from '../validators/shopping.validator';

export interface AdminRouterOptions {
  loginMax?: number;
}

export function createAdminRouter(options: AdminRouterOptions = {}): Router {
  const router = Router();
  const loginLimiter = createLoginRateLimiter(options.loginMax);

  router.post(
    '/auth/login',
    loginLimiter,
    validate({ body: loginSchema }),
    asyncHandler(adminLogin)
  );
  router.post('/auth/logout', asyncHandler(logout));

  // Staff management (Owner only)
  router.get('/staff', requireAuth, requireRoles('owner'), asyncHandler(getStaff));
  router.post(
    '/staff',
    requireAuth,
    requireRoles('owner'),
    validate({ body: createStaffSchema }),
    asyncHandler(createStaff)
  );
  router.patch(
    '/staff/:id',
    requireAuth,
    requireRoles('owner'),
    validate({ params: staffIdParamsSchema, body: updateStaffSchema }),
    asyncHandler(updateStaff)
  );

  // Catalog & Inventory Read (All Staff)
  router.get(
    '/products',
    requireAuth,
    requireRoles('owner', 'manager', 'order_staff'),
    validate({ query: listProductsQuerySchema }),
    asyncHandler(getAdminProducts)
  );
  router.get(
    '/categories',
    requireAuth,
    requireRoles('owner', 'manager', 'order_staff'),
    asyncHandler(getAdminCategories)
  );
  router.get(
    '/brands',
    requireAuth,
    requireRoles('owner', 'manager', 'order_staff'),
    asyncHandler(getAdminBrands)
  );
  router.get(
    '/inventory/alerts',
    requireAuth,
    requireRoles('owner', 'manager', 'order_staff'),
    asyncHandler(getLowStockAlerts)
  );
  router.get(
    '/inventory/adjustments',
    requireAuth,
    requireRoles('owner', 'manager', 'order_staff'),
    asyncHandler(getStockAdjustments)
  );

  // Catalog & Inventory Mutations + Uploads (Owner & Manager)
  router.post(
    '/products',
    requireAuth,
    requireRoles('owner', 'manager'),
    validate({ body: createProductSchema }),
    asyncHandler(createAdminProduct)
  );
  router.patch(
    '/products/bulk-status',
    requireAuth,
    requireRoles('owner', 'manager'),
    validate({ body: bulkProductStatusSchema }),
    asyncHandler(bulkProductStatus)
  );
  router.post(
    '/products/bulk-delete',
    requireAuth,
    requireRoles('owner', 'manager'),
    validate({ body: bulkDeleteProductsSchema }),
    asyncHandler(bulkDeleteProducts)
  );
  router.patch(
    '/products/:id',
    requireAuth,
    requireRoles('owner', 'manager'),
    validate({ params: productIdParamsSchema, body: updateProductSchema }),
    asyncHandler(updateAdminProduct)
  );
  router.delete(
    '/products/:id',
    requireAuth,
    requireRoles('owner', 'manager'),
    validate({ params: productIdParamsSchema }),
    asyncHandler(deleteAdminProduct)
  );
  router.post(
    '/products/:id/duplicate',
    requireAuth,
    requireRoles('owner', 'manager'),
    validate({ params: productIdParamsSchema }),
    asyncHandler(duplicateAdminProduct)
  );
  router.post(
    '/products/:id/adjust-stock',
    requireAuth,
    requireRoles('owner', 'manager'),
    validate({ params: productIdParamsSchema, body: adjustStockSchema }),
    asyncHandler(adjustAdminStock)
  );

  router.post(
    '/categories',
    requireAuth,
    requireRoles('owner', 'manager'),
    validate({ body: createCategorySchema }),
    asyncHandler(createAdminCategory)
  );
  router.patch(
    '/categories/:id',
    requireAuth,
    requireRoles('owner', 'manager'),
    validate({ params: productIdParamsSchema, body: updateCategorySchema }),
    asyncHandler(updateAdminCategory)
  );
  router.delete(
    '/categories/:id',
    requireAuth,
    requireRoles('owner', 'manager'),
    validate({ params: productIdParamsSchema }),
    asyncHandler(deleteAdminCategory)
  );

  router.post(
    '/brands',
    requireAuth,
    requireRoles('owner', 'manager'),
    validate({ body: createBrandSchema }),
    asyncHandler(createAdminBrand)
  );
  router.patch(
    '/brands/:id',
    requireAuth,
    requireRoles('owner', 'manager'),
    validate({ params: productIdParamsSchema, body: updateBrandSchema }),
    asyncHandler(updateAdminBrand)
  );
  router.delete(
    '/brands/:id',
    requireAuth,
    requireRoles('owner', 'manager'),
    validate({ params: productIdParamsSchema }),
    asyncHandler(deleteAdminBrand)
  );

  router.post(
    '/uploads/image',
    requireAuth,
    requireRoles('owner', 'manager'),
    imageUploadMiddleware.single('image'),
    asyncHandler(uploadImage)
  );

  // CMS & Showroom Settings (All staff can read; Owner & Manager can edit)
  router.get(
    '/cms/content',
    requireAuth,
    requireRoles('owner', 'manager', 'order_staff'),
    asyncHandler(getPublicSiteContent)
  );
  router.patch(
    '/cms/content',
    requireAuth,
    requireRoles('owner', 'manager'),
    validate({ body: updateSiteContentSchema }),
    asyncHandler(updateSiteContent)
  );
  router.patch(
    '/cms/announcement',
    requireAuth,
    requireRoles('owner', 'manager'),
    validate({ body: announcementBarSchema }),
    asyncHandler(updateAnnouncementBar)
  );
  router.patch(
    '/cms/visibility',
    requireAuth,
    requireRoles('owner', 'manager'),
    validate({ body: sectionsVisibilitySchema }),
    asyncHandler(updateSectionsVisibility)
  );
  router.post(
    '/cms/hero-slides',
    requireAuth,
    requireRoles('owner', 'manager'),
    validate({ body: heroSlideSchema }),
    asyncHandler(createHeroSlide)
  );
  router.patch(
    '/cms/hero-slides/reorder',
    requireAuth,
    requireRoles('owner', 'manager'),
    validate({ body: reorderHeroSlidesSchema }),
    asyncHandler(reorderHeroSlides)
  );
  router.patch(
    '/cms/hero-slides/:id',
    requireAuth,
    requireRoles('owner', 'manager'),
    validate({ params: heroSlideIdParamsSchema, body: updateHeroSlideSchema }),
    asyncHandler(updateHeroSlide)
  );
  router.delete(
    '/cms/hero-slides/:id',
    requireAuth,
    requireRoles('owner', 'manager'),
    validate({ params: heroSlideIdParamsSchema }),
    asyncHandler(deleteHeroSlide)
  );
  router.patch(
    '/cms/collections/:id',
    requireAuth,
    requireRoles('owner', 'manager'),
    validate({ params: heroSlideIdParamsSchema, body: featuredCollectionSchema }),
    asyncHandler(updateFeaturedCollection)
  );
  router.post(
    '/cms/reset',
    requireAuth,
    requireRoles('owner', 'manager'),
    validate({ body: resetCmsSectionSchema }),
    asyncHandler(resetCmsContent)
  );

  router.get(
    '/settings',
    requireAuth,
    requireRoles('owner', 'manager', 'order_staff'),
    asyncHandler(getPublicStoreSettings)
  );
  router.patch(
    '/settings',
    requireAuth,
    requireRoles('owner', 'manager'),
    validate({ body: updateStoreSettingsSchema }),
    asyncHandler(updateStoreSettings)
  );

  // Orders & Coupons (All staff can view orders/coupons & advance fulfillment; Owner & Manager manage coupons & out-of-radius delivery)
  router.get(
    '/orders',
    requireAuth,
    requireRoles('owner', 'manager', 'order_staff'),
    asyncHandler(getAdminOrders)
  );
  router.patch(
    '/orders/:id/status',
    requireAuth,
    requireRoles('owner', 'manager', 'order_staff'),
    validate({ params: orderIdParamsSchema, body: adminUpdateOrderStatusSchema }),
    asyncHandler(updateAdminOrderStatus)
  );
  router.patch(
    '/orders/:id',
    requireAuth,
    requireRoles('owner', 'manager', 'order_staff'),
    validate({ params: orderIdParamsSchema, body: adminUpdateOrderMetaSchema }),
    asyncHandler(updateAdminOrderMeta)
  );

  router.get(
    '/coupons',
    requireAuth,
    requireRoles('owner', 'manager', 'order_staff'),
    asyncHandler(getAdminCoupons)
  );
  router.post(
    '/coupons',
    requireAuth,
    requireRoles('owner', 'manager'),
    validate({ body: createCouponSchema }),
    asyncHandler(createAdminCoupon)
  );
  router.patch(
    '/coupons/:id',
    requireAuth,
    requireRoles('owner', 'manager'),
    validate({ params: orderIdParamsSchema, body: updateCouponSchema }),
    asyncHandler(updateAdminCoupon)
  );
  router.delete(
    '/coupons/:id',
    requireAuth,
    requireRoles('owner', 'manager'),
    validate({ params: orderIdParamsSchema }),
    asyncHandler(deleteAdminCoupon)
  );

  // Delivery approval & customer CSV export (Owner & Manager)
  router.patch(
    '/delivery-requests/:id',
    requireAuth,
    requireRoles('owner', 'manager'),
    validate({ params: orderIdParamsSchema, body: deliveryApprovalBodySchema }),
    asyncHandler(decideDeliveryApproval)
  );
  router.get(
    '/customers/export',
    requireAuth,
    requireRoles('owner', 'manager'),
    asyncHandler(exportCustomersCsv)
  );

  return router;
}
