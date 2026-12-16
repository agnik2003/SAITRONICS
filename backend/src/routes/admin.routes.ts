import { Router } from 'express';
import { adminLogin, logout } from '../controllers/auth.controller';
import {
  createStaff,
  decideDeliveryApproval,
  exportCustomersCsv,
  getStaff,
  updateStaff,
} from '../controllers/staff.controller';
import { requireAuth, requireRoles } from '../middleware/auth';
import { createLoginRateLimiter } from '../middleware/rateLimiter';
import { validate } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';
import {
  createStaffSchema,
  deliveryApprovalBodySchema,
  loginSchema,
  staffIdParamsSchema,
  updateStaffSchema,
} from '../validators/auth.validator';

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
