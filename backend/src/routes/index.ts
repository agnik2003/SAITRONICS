import { Router } from 'express';
import { getCsrfToken } from '../controllers/auth.controller';
import { asyncHandler } from '../utils/asyncHandler';
import { createAdminRouter } from './admin.routes';
import { createAuthRouter } from './auth.routes';
import { createCatalogRouter } from './catalog.routes';
import { createCmsRouter } from './cms.routes';
import { createNotificationRouter } from './notification.routes';
import { createOrderRouter } from './order.routes';
import { createPaymentRouter } from './payment.routes';
import { createRecommendationRouter } from './recommendation.routes';
import { createReviewRouter } from './review.routes';
import { createShoppingRouter } from './shopping.routes';
import healthRoutes from './health.routes';

export interface ApiRouterOptions {
  loginMax?: number;
  resetMax?: number;
  otpMax?: number;
}

export function createApiRouter(options: ApiRouterOptions = {}): Router {
  const router = Router();

  router.get('/csrf-token', asyncHandler(getCsrfToken));
  router.use('/health', healthRoutes);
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
  router.use('/', createOrderRouter({ otpMax: options.otpMax }));
  router.use('/', createPaymentRouter());
  router.use('/', createRecommendationRouter());
  router.use('/', createReviewRouter());
  router.use('/', createNotificationRouter());

  return router;
}
