import { Request, Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth';
import * as catalogService from '../services/catalog.service';
import { sendSuccess } from '../utils/apiResponse';

export async function getProducts(req: Request, res: Response): Promise<void> {
  const result = await catalogService.listProducts(req.query as Record<string, never>, false);
  sendSuccess(res, result);
}

export async function getSearchSuggestions(req: Request, res: Response): Promise<void> {
  const q = typeof req.query.q === 'string' ? req.query.q : '';
  const result = await catalogService.getSearchSuggestions(q);
  sendSuccess(res, result);
}

export async function getProductBySlug(req: Request, res: Response): Promise<void> {
  const result = await catalogService.getProductBySlug(req.params.slug, false);
  sendSuccess(res, result);
}

export async function compareProducts(req: Request, res: Response): Promise<void> {
  const result = await catalogService.compareProducts({
    slugs: typeof req.query.slugs === 'string' ? req.query.slugs : undefined,
    ids: typeof req.query.ids === 'string' ? req.query.ids : undefined,
  });
  sendSuccess(res, result);
}

export async function getPublicCategories(_req: Request, res: Response): Promise<void> {
  const categories = await catalogService.listCategories(true);
  sendSuccess(res, { categories });
}

export async function getPublicBrands(_req: Request, res: Response): Promise<void> {
  const brands = await catalogService.listBrands(true);
  sendSuccess(res, { brands });
}

// ---------------- Admin Endpoints ----------------

export async function getAdminProducts(req: AuthenticatedRequest, res: Response): Promise<void> {
  const result = await catalogService.listProducts(
    { ...(req.query as Record<string, never>), limit: Number(req.query.limit) || 100 },
    true
  );
  sendSuccess(res, result);
}

export async function createAdminProduct(req: AuthenticatedRequest, res: Response): Promise<void> {
  const product = await catalogService.createProduct(req.body, {
    id: req.user!.id,
    name: req.user!.name,
  });
  sendSuccess(res, { product }, 201, 'Product created');
}

export async function updateAdminProduct(req: AuthenticatedRequest, res: Response): Promise<void> {
  const product = await catalogService.updateProduct(req.params.id, req.body);
  sendSuccess(res, { product }, 200, 'Product updated');
}

export async function deleteAdminProduct(req: AuthenticatedRequest, res: Response): Promise<void> {
  await catalogService.deleteProduct(req.params.id);
  sendSuccess(res, { deleted: true }, 200, 'Product deleted');
}

export async function duplicateAdminProduct(req: AuthenticatedRequest, res: Response): Promise<void> {
  const product = await catalogService.duplicateProduct(req.params.id);
  sendSuccess(res, { product }, 201, 'Product duplicated as draft');
}

export async function bulkProductStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
  const modifiedCount = await catalogService.bulkUpdateProductStatus(
    req.body.ids,
    req.body.status
  );
  sendSuccess(res, { modifiedCount }, 200, `Updated ${modifiedCount} products`);
}

export async function bulkDeleteProducts(req: AuthenticatedRequest, res: Response): Promise<void> {
  const deletedCount = await catalogService.bulkDeleteProducts(req.body.ids);
  sendSuccess(res, { deletedCount }, 200, `Deleted ${deletedCount} products`);
}

export async function adjustAdminStock(req: AuthenticatedRequest, res: Response): Promise<void> {
  const result = await catalogService.adjustProductStock({
    productId: req.params.id,
    variantId: req.body.variantId,
    change: req.body.change,
    reason: req.body.reason,
    note: req.body.note,
    actor: {
      id: req.user!.id,
      name: req.user!.name,
    },
  });
  sendSuccess(res, result, 200, 'Stock adjusted');
}

export async function getLowStockAlerts(_req: AuthenticatedRequest, res: Response): Promise<void> {
  const products = await catalogService.getLowStockAlerts();
  sendSuccess(res, { products });
}

export async function getStockAdjustments(req: AuthenticatedRequest, res: Response): Promise<void> {
  const productId = typeof req.query.productId === 'string' ? req.query.productId : undefined;
  const adjustments = await catalogService.getStockAdjustments(productId);
  sendSuccess(res, { adjustments });
}

export async function getAdminCategories(_req: AuthenticatedRequest, res: Response): Promise<void> {
  const categories = await catalogService.listCategories(false);
  sendSuccess(res, { categories });
}

export async function createAdminCategory(req: AuthenticatedRequest, res: Response): Promise<void> {
  const category = await catalogService.createCategory(req.body);
  sendSuccess(res, { category }, 201, 'Category created');
}

export async function updateAdminCategory(req: AuthenticatedRequest, res: Response): Promise<void> {
  const category = await catalogService.updateCategory(req.params.id, req.body);
  sendSuccess(res, { category }, 200, 'Category updated');
}

export async function deleteAdminCategory(req: AuthenticatedRequest, res: Response): Promise<void> {
  await catalogService.deleteCategory(req.params.id);
  sendSuccess(res, { deleted: true }, 200, 'Category deleted');
}

export async function getAdminBrands(_req: AuthenticatedRequest, res: Response): Promise<void> {
  const brands = await catalogService.listBrands(false);
  sendSuccess(res, { brands });
}

export async function createAdminBrand(req: AuthenticatedRequest, res: Response): Promise<void> {
  const brand = await catalogService.createBrand(req.body);
  sendSuccess(res, { brand }, 201, 'Brand created');
}

export async function updateAdminBrand(req: AuthenticatedRequest, res: Response): Promise<void> {
  const brand = await catalogService.updateBrand(req.params.id, req.body);
  sendSuccess(res, { brand }, 200, 'Brand updated');
}

export async function deleteAdminBrand(req: AuthenticatedRequest, res: Response): Promise<void> {
  await catalogService.deleteBrand(req.params.id);
  sendSuccess(res, { deleted: true }, 200, 'Brand deleted');
}
