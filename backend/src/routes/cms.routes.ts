import { Router } from 'express';
import { getPublicSiteContent, getPublicStoreSettings } from '../controllers/cms.controller';
import { asyncHandler } from '../utils/asyncHandler';

export function createCmsRouter(): Router {
  const router = Router();

  router.get('/cms/content', asyncHandler(getPublicSiteContent));
  router.get('/cms/settings', asyncHandler(getPublicStoreSettings));

  return router;
}
