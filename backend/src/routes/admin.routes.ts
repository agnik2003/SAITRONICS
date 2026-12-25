import { Router } from 'express';
import { adminLogin, adminLogout, getMe } from '../controllers/auth.controller';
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
  updateTopBanner,
} from '../controllers/cms.controller';
import {
  getAdminNotificationStatus,
  postAdminTestOrderEmail,
} from '../controllers/notification.controller';
import {
  archiveAdminInquiry,
  exportAdminInquiriesCsv,
  getAdminInquiries,
  getAdminInquiryCounts,
  getAdminInquiryDetail,
  getAdminInquiryStaff,
  patchAdminInquiry,
  postAdminInquiryNote,
  postAdminTestInquiryEmail,
  postResendInquiryEmail,
} from '../controllers/inquiry.controller';
import { createResetRateLimiter } from '../middleware/rateLimiter';
import {
  getAdminOrderPackingSlip,
  getAdminOrders,
  getOrderInvoice,
  updateAdminOrderMeta,
  updateAdminOrderStatus,
} from '../controllers/order.controller';
import {
  exportSalesReportCsv,
  exportStockReportCsv,
  getAdminCustomerDetail,
  getAdminCustomers,
  getAdminReportsSummary,
} from '../controllers/analytics.controller';
import {
  getAdminReviews,
  patchReviewStatus,
  postAdminReview,
  removeReview,
} from '../controllers/review.controller';
import {
  getAdminRecommendationConfig,
  resetAdminRecommendationConfig,
  updateAdminRecommendationConfig,
} from '../controllers/recommendation.controller';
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
import {
  cleanupUploads,
  deleteUpload,
  listUploads,
  moveUpload,
  uploadImage,
} from '../controllers/upload.controller';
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
  stockAdjustmentsQuerySchema,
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
  topBannerSchema,
  updateHeroSlideSchema,
  updateSiteContentSchema,
  updateStoreSettingsSchema,
} from '../validators/cms.validator';
import {
  adminCreateReviewSchema,
  adminReviewsQuerySchema,
  moderateReviewSchema,
  reviewIdParamsSchema,
} from '../validators/review.validator';
import { updateRecommendationConfigSchema } from '../validators/recommendation.validator';
import {
  cleanupUploadsSchema,
  deleteUploadSchema,
  moveUploadSchema,
  uploadListQuerySchema,
} from '../validators/upload.validator';
import {
  adminCustomerIdParamsSchema,
  adminCustomersQuerySchema,
  adminOrdersQuerySchema,
  adminUpdateOrderMetaSchema,
  adminUpdateOrderStatusSchema,
  createCouponSchema,
  orderIdParamsSchema,
  updateCouponSchema,
} from '../validators/shopping.validator';
import {
  addInquiryNoteSchema,
  adminInquiriesQuerySchema,
  inquiryIdParamsSchema,
  updateInquirySchema,
} from '../validators/inquiry.validator';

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
  router.get(
    '/auth/me',
    requireAuth,
    requireRoles('owner', 'manager', 'order_staff'),
    asyncHandler(getMe)
  );
  router.post('/auth/logout', asyncHandler(adminLogout));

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
    validate({ query: stockAdjustmentsQuerySchema }),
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

  router.get(
    '/uploads',
    requireAuth,
    requireRoles('owner', 'manager'),
    validate({ query: uploadListQuerySchema }),
    asyncHandler(listUploads)
  );

  router.delete(
    '/uploads',
    requireAuth,
    requireRoles('owner', 'manager'),
    validate({ body: deleteUploadSchema }),
    asyncHandler(deleteUpload)
  );

  router.patch(
    '/uploads/move',
    requireAuth,
    requireRoles('owner', 'manager'),
    validate({ body: moveUploadSchema }),
    asyncHandler(moveUpload)
  );

  router.post(
    '/uploads/cleanup',
    requireAuth,
    requireRoles('owner', 'manager'),
    validate({ body: cleanupUploadsSchema }),
    asyncHandler(cleanupUploads)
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
    '/cms/top-banner',
    requireAuth,
    requireRoles('owner', 'manager'),
    validate({ body: topBannerSchema }),
    asyncHandler(updateTopBanner)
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
    requireRoles('owner', 'manager'),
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
    validate({ query: adminOrdersQuerySchema }),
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
    '/orders/:id/invoice',
    requireAuth,
    requireRoles('owner', 'manager', 'order_staff'),
    validate({ params: orderIdParamsSchema }),
    asyncHandler(getOrderInvoice)
  );
  router.get(
    '/orders/:id/packing-slip',
    requireAuth,
    requireRoles('owner', 'manager', 'order_staff'),
    validate({ params: orderIdParamsSchema }),
    asyncHandler(getAdminOrderPackingSlip)
  );

  // Reviews & Moderation
  router.get(
    '/reviews',
    requireAuth,
    requireRoles('owner', 'manager', 'order_staff'),
    validate({ query: adminReviewsQuerySchema }),
    asyncHandler(getAdminReviews)
  );
  router.post(
    '/reviews',
    requireAuth,
    requireRoles('owner', 'manager'),
    validate({ body: adminCreateReviewSchema }),
    asyncHandler(postAdminReview)
  );
  router.patch(
    '/reviews/:id/status',
    requireAuth,
    requireRoles('owner', 'manager'),
    validate({ params: reviewIdParamsSchema, body: moderateReviewSchema }),
    asyncHandler(patchReviewStatus)
  );
  router.delete(
    '/reviews/:id',
    requireAuth,
    requireRoles('owner', 'manager'),
    validate({ params: reviewIdParamsSchema }),
    asyncHandler(removeReview)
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

  // Delivery approval, customer directory & CSV export, and sales/stock reports
  router.patch(
    '/delivery-requests/:id',
    requireAuth,
    requireRoles('owner', 'manager'),
    validate({ params: orderIdParamsSchema, body: deliveryApprovalBodySchema }),
    asyncHandler(decideDeliveryApproval)
  );
  router.get(
    '/customers',
    requireAuth,
    requireRoles('owner', 'manager', 'order_staff'),
    validate({ query: adminCustomersQuerySchema }),
    asyncHandler(getAdminCustomers)
  );
  router.get(
    '/customers/export',
    requireAuth,
    requireRoles('owner', 'manager'),
    asyncHandler(exportCustomersCsv)
  );
  router.get(
    '/customers/:id',
    requireAuth,
    requireRoles('owner', 'manager', 'order_staff'),
    validate({ params: adminCustomerIdParamsSchema }),
    asyncHandler(getAdminCustomerDetail)
  );
  router.get(
    '/reports/summary',
    requireAuth,
    requireRoles('owner', 'manager'),
    asyncHandler(getAdminReportsSummary)
  );
  router.get(
    '/reports/sales/export',
    requireAuth,
    requireRoles('owner', 'manager'),
    asyncHandler(exportSalesReportCsv)
  );
  router.get(
    '/reports/stock/export',
    requireAuth,
    requireRoles('owner', 'manager'),
    asyncHandler(exportStockReportCsv)
  );

  // Help Me Choose Recommendations Config (Owner & Manager mutate; all staff read)
  router.get(
    '/recommendations/config',
    requireAuth,
    requireRoles('owner', 'manager', 'order_staff'),
    asyncHandler(getAdminRecommendationConfig)
  );
  router.patch(
    '/recommendations/config',
    requireAuth,
    requireRoles('owner', 'manager'),
    validate({ body: updateRecommendationConfigSchema }),
    asyncHandler(updateAdminRecommendationConfig)
  );
  router.post(
    '/recommendations/reset',
    requireAuth,
    requireRoles('owner', 'manager'),
    asyncHandler(resetAdminRecommendationConfig)
  );

  // Notification Gateway Health & Logs (Owner & Manager)
  router.get(
    '/notifications/status',
    requireAuth,
    requireRoles('owner', 'manager'),
    asyncHandler(getAdminNotificationStatus)
  );
  router.post(
    '/notifications/test-email',
    requireAuth,
    requireRoles('owner', 'manager'),
    createResetRateLimiter(5),
    asyncHandler(postAdminTestOrderEmail)
  );
  router.post(
    '/notifications/test-inquiry-email',
    requireAuth,
    requireRoles('owner', 'manager'),
    createResetRateLimiter(5),
    asyncHandler(postAdminTestInquiryEmail)
  );

  // Customer Inquiries & Requests (Owner, Manager, Order Staff; Archive Owner-only)
  router.get(
    '/inquiries/counts',
    requireAuth,
    requireRoles('owner', 'manager', 'order_staff'),
    asyncHandler(getAdminInquiryCounts)
  );
  router.get(
    '/inquiries/staff',
    requireAuth,
    requireRoles('owner', 'manager', 'order_staff'),
    asyncHandler(getAdminInquiryStaff)
  );
  router.get(
    '/inquiries/export',
    requireAuth,
    requireRoles('owner', 'manager', 'order_staff'),
    validate({ query: adminInquiriesQuerySchema }),
    asyncHandler(exportAdminInquiriesCsv)
  );
  router.get(
    '/inquiries',
    requireAuth,
    requireRoles('owner', 'manager', 'order_staff'),
    validate({ query: adminInquiriesQuerySchema }),
    asyncHandler(getAdminInquiries)
  );
  router.get(
    '/inquiries/:id',
    requireAuth,
    requireRoles('owner', 'manager', 'order_staff'),
    validate({ params: inquiryIdParamsSchema }),
    asyncHandler(getAdminInquiryDetail)
  );
  router.patch(
    '/inquiries/:id',
    requireAuth,
    requireRoles('owner', 'manager', 'order_staff'),
    validate({ params: inquiryIdParamsSchema, body: updateInquirySchema }),
    asyncHandler(patchAdminInquiry)
  );
  router.post(
    '/inquiries/:id/notes',
    requireAuth,
    requireRoles('owner', 'manager', 'order_staff'),
    validate({ params: inquiryIdParamsSchema, body: addInquiryNoteSchema }),
    asyncHandler(postAdminInquiryNote)
  );
  router.post(
    '/inquiries/:id/resend-email',
    requireAuth,
    requireRoles('owner', 'manager', 'order_staff'),
    createResetRateLimiter(10),
    validate({ params: inquiryIdParamsSchema }),
    asyncHandler(postResendInquiryEmail)
  );
  router.delete(
    '/inquiries/:id',
    requireAuth,
    requireRoles('owner'),
    validate({ params: inquiryIdParamsSchema }),
    asyncHandler(archiveAdminInquiry)
  );

  return router;
}
