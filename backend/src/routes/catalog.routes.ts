import { Router } from 'express';
import {
  compareProducts,
  getProductBySlug,
  getProducts,
  getPublicBrands,
  getPublicCategories,
} from '../controllers/catalog.controller';
import { validate } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';
import {
  compareProductsQuerySchema,
  listProductsQuerySchema,
  productSlugParamsSchema,
} from '../validators/catalog.validator';

export function createCatalogRouter(): Router {
  const router = Router();

  router.get(
    '/products',
    validate({ query: listProductsQuerySchema }),
    asyncHandler(getProducts)
  );
  router.get(
    '/products/compare',
    validate({ query: compareProductsQuerySchema }),
    asyncHandler(compareProducts)
  );
  router.get(
    '/products/:slug',
    validate({ params: productSlugParamsSchema }),
    asyncHandler(getProductBySlug)
  );
  router.get('/categories', asyncHandler(getPublicCategories));
  router.get('/brands', asyncHandler(getPublicBrands));

  return router;
}
