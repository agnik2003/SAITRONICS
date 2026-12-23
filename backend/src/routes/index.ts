import { NextFunction, Request, Response, Router } from 'express';
import { isDBConnected } from '../config/db';
import { getCsrfToken } from '../controllers/auth.controller';
import { sendError } from '../utils/apiResponse';
import { asyncHandler } from '../utils/asyncHandler';
import { createAdminRouter } from './admin.routes';
import { createAuthRouter } from './auth.routes';
import { createCatalogRouter } from './catalog.routes';
import { createCmsRouter } from './cms.routes';
import { createOrderRouter } from './order.routes';
import { createPaymentRouter } from './payment.routes';
import { createInquiryRouter } from './inquiry.routes';
import { createRecommendationRouter } from './recommendation.routes';
import { createReviewRouter } from './review.routes';
import { createShoppingRouter } from './shopping.routes';
import healthRoutes from './health.routes';

export interface ApiRouterOptions {
  loginMax?: number;
  resetMax?: number;
  otpMax?: number;
  directOrderMax?: number;
  paymentMax?: number;
  inquiryMax?: number;
}

const DB_EXEMPT_PATHS = new Set<string>(['/health', '/csrf-token', '/auth/csrf-token']);

function requireDatabaseReady(req: Request, res: Response, next: NextFunction): void {
  const normalizedPath = req.path.replace(/\/+$/, '') || '/';
  if (DB_EXEMPT_PATHS.has(normalizedPath) || isDBConnected()) {
    next();
    return;
  }

  sendError(
    res,
    503,
    'DATABASE_UNAVAILABLE',
    'Database is not connected yet. Start MongoDB and the backend will connect automatically.'
  );
}

export function createApiRouter(options: ApiRouterOptions = {}): Router {
  const router = Router();

  router.get('/csrf-token', asyncHandler(getCsrfToken));
  router.use('/health', healthRoutes);
  router.use(requireDatabaseReady);
  router.use(
    '/auth',
    createAuthRouter({
      loginMax: options.loginMax,
      resetMax: options.resetMax,
      otpMax: options.otpMax,
    })
  );
  router.use('/admin', createAdminRouter({ loginMax: options.loginMax }));
  router.use('/', createCatalogRouter());
  router.use('/', createCmsRouter());
  router.use('/', createShoppingRouter());
  router.use('/', createOrderRouter({ otpMax: options.otpMax, directOrderMax: options.directOrderMax }));
  router.use('/', createPaymentRouter({ paymentMax: options.paymentMax }));
  router.use('/', createInquiryRouter({ inquiryMax: options.inquiryMax }));
  router.use('/', createRecommendationRouter());
  router.use('/', createReviewRouter());

  return router;
}
