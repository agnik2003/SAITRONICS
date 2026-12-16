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

  // Delivery approval & customer CSV export (Owner & Manager)
  router.patch(
    '/delivery-requests/:id',
    requireAuth,
    requireRoles('owner', 'manager'),
    validate({ body: deliveryApprovalBodySchema }),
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
