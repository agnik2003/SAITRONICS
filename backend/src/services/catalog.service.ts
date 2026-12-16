import { FilterQuery, SortOrder } from 'mongoose';
import { Brand, IBrand } from '../models/Brand';
import { Category, ICategory } from '../models/Category';
import { IProduct, IProductVariant, Product } from '../models/Product';
import { IStockAdjustment, StockAdjustment } from '../models/StockAdjustment';
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from '../utils/appError';

export interface ActorInfo {
  id: string;
  name: string;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function specsToRecord(specs: IProduct['specifications'] | Map<string, string>): Record<string, string> {
  if (!specs) return {};
  if (specs instanceof Map) {
    return Object.fromEntries(specs.entries());
  }
  return { ...specs };
}

export function toProductDto(
  product: IProduct,
  adjustments: IStockAdjustment[] = []
): Record<string, unknown> {
  const storageVariants =
    product.storageVariants && product.storageVariants.length > 0
      ? product.storageVariants
      : product.variants.map((v) => v.name);

  return {
    id: product._id.toString(),
    name: product.name,
    slug: product.slug,
    brand: product.brand,
    category: product.category,
    subCategory: product.subCategory,
    price: product.price,
    originalPrice: product.originalPrice,
    rating: product.rating,
    reviewCount: product.reviewCount,
    inStock: product.inStock,
    stockCount: product.stockCount,
    reservedCount: product.reservedCount,
    lowStockThreshold: product.lowStockThreshold,
    status: product.status,
    taxNote: product.taxNote,
    description: product.description,
    shortDescription: product.shortDescription,
    features: product.features,
    highlights: product.highlights,
    specifications: specsToRecord(product.specifications),
    images: product.images,
    colorVariants: product.colorVariants,
    variants: product.variants,
    storageVariants,
    badge: product.badge,
    isNewLaunch: product.isNewLaunch,
    newLaunchDate: product.newLaunchDate,
    isFeatured: product.isFeatured,
    isBestSeller: product.isBestSeller,
    isPremiumAudio: product.isPremiumAudio,
    showInHero: product.showInHero,
    heroSlideOrder: product.heroSlideOrder,
    collection: product.collectionKey,
    collectionOrder: product.collectionOrder,
    metaTitle: product.metaTitle,
    metaDescription: product.metaDescription,
    tags: product.tags,
    stockAdjustments: adjustments.map((a) => ({
      id: a._id.toString(),
      productId: a.productId.toString(),
      productName: a.productName,
      variantId: a.variantId,
      sku: a.sku,
      date: a.createdAt.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }),
      change: a.change,
      reason: a.reason,
      resultingQuantity: a.resultingQuantity,
      note: a.note,
      actorName: a.actorName,
      createdAt: a.createdAt.toISOString(),
    })),
    createdAt: product.createdAt?.toISOString(),
    updatedAt: product.updatedAt?.toISOString(),
  };
}

export function toCategoryDto(cat: ICategory, productCount?: number) {
  return {
    id: cat._id.toString(),
    name: cat.name,
    slug: cat.slug,
    description: cat.description,
    image: cat.image,
    icon: cat.icon,
    order: cat.order,
    isVisible: cat.isVisible,
    ...(productCount !== undefined ? { productCount } : {}),
  };
}

export function toBrandDto(brand: IBrand, productCount?: number) {
  return {
    id: brand._id.toString(),
    name: brand.name,
    slug: brand.slug,
    logo: brand.logo,
    description: brand.description,
    country: brand.country,
    founded: brand.founded,
    order: brand.order,
    isActive: brand.isActive,
    ...(productCount !== undefined ? { productCount } : {}),
  };
}

function computeStockAndPriceFromVariants(
  variants: IProductVariant[] | undefined,
  fallbackStock: number,
  fallbackPrice: number
): { stockCount: number; price: number; inStock: boolean } {
  if (!variants || variants.length === 0) {
    const cleanStock = Math.max(0, fallbackStock);
    return {
      stockCount: cleanStock,
      price: fallbackPrice,
      inStock: cleanStock > 0,
    };
  }

  const totalStock = variants.reduce((sum, v) => sum + Math.max(0, v.stockCount), 0);
  const minPrice = Math.min(...variants.map((v) => v.price));
  return {
    stockCount: totalStock,
    price: Number.isFinite(minPrice) ? minPrice : fallbackPrice,
    inStock: totalStock > 0,
  };
}

export async function listProducts(
  query: {
    search?: string;
    q?: string;
    category?: string;
    brand?: string;
    minPrice?: number;
    maxPrice?: number;
    inStock?: 'true' | 'false';
    filter?: 'new' | 'featured' | 'bestseller' | 'audio';
    collection?: string;
    status?: 'all' | 'published' | 'draft' | 'archived';
    sort?: string;
    page?: number;
    limit?: number;
  },
  isAdmin = false
) {
  const filter: FilterQuery<IProduct> = {};

  if (!isAdmin) {
    filter.status = 'published';
  } else if (query.status && query.status !== 'all') {
    filter.status = query.status;
  }

  const searchTerm = (query.search || query.q || '').trim();
  if (searchTerm) {
    const regex = new RegExp(escapeRegex(searchTerm), 'i');
    filter.$or = [
      { name: regex },
      { brand: regex },
      { shortDescription: regex },
      { tags: regex },
      { 'variants.sku': regex },
    ];
  }

  if (query.category && query.category.toLowerCase() !== 'all') {
    const cat = query.category.toLowerCase();
    const catRegex = new RegExp(`^${escapeRegex(cat)}$`, 'i');
    const andClause = {
      $or: [{ category: cat }, { subCategory: catRegex }, { tags: cat }],
    };
    if (filter.$or) {
      filter.$and = [{ $or: filter.$or }, andClause];
      delete filter.$or;
    } else {
      Object.assign(filter, andClause);
    }
  }

  if (query.brand && query.brand.toLowerCase() !== 'all') {
    filter.brand = new RegExp(`^${escapeRegex(query.brand)}$`, 'i');
  }

  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    filter.price = {};
    if (query.minPrice !== undefined) filter.price.$gte = query.minPrice;
    if (query.maxPrice !== undefined) filter.price.$lte = query.maxPrice;
  }

  if (query.inStock === 'true') {
    filter.inStock = true;
    filter.stockCount = { $gt: 0 };
  } else if (query.inStock === 'false') {
    filter.$and = [...(filter.$and || []), { $or: [{ inStock: false }, { stockCount: 0 }] }];
  }

  if (query.filter === 'new') filter.isNewLaunch = true;
  if (query.filter === 'featured') filter.isFeatured = true;
  if (query.filter === 'bestseller') filter.isBestSeller = true;
  if (query.filter === 'audio') filter.isPremiumAudio = true;

  if (query.collection) {
    filter.collectionKey = query.collection;
  }

  const sortMap: Record<string, Record<string, SortOrder>> = {
    featured: { isFeatured: -1, createdAt: -1 },
    'low-high': { price: 1 },
    price_asc: { price: 1 },
    'high-low': { price: -1 },
    price_desc: { price: -1 },
    rating: { rating: -1, reviewCount: -1 },
    newest: { createdAt: -1 },
    name_asc: { name: 1 },
    stock_asc: { stockCount: 1 },
    stock_desc: { stockCount: -1 },
  };
  const sortObj = sortMap[query.sort || 'featured'] || sortMap.featured;

  const page = Math.max(1, query.page || 1);
  const limit = Math.min(100, Math.max(1, query.limit || 24));
  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    Product.find(filter).sort(sortObj).skip(skip).limit(limit),
    Product.countDocuments(filter),
  ]);

  return {
    products: items.map((p) => toProductDto(p)),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function getProductBySlug(slug: string, includeUnpublished = false) {
  const query: FilterQuery<IProduct> = { slug: slug.toLowerCase() };
  if (!includeUnpublished) query.status = 'published';

  const product = await Product.findOne(query);
  if (!product) {
    throw new NotFoundError('Product not found');
  }

  const relatedDocs = await Product.find({
    status: 'published',
    _id: { $ne: product._id },
    $or: [{ category: product.category }, { brand: product.brand }],
  }).limit(4);

  return {
    product: toProductDto(product),
    related: relatedDocs.map((p) => toProductDto(p)),
  };
}

export async function compareProducts(params: { slugs?: string; ids?: string }) {
  const rawList = (params.slugs || params.ids || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const uniqueKeys = Array.from(new Set(rawList));
  if (uniqueKeys.length === 0) {
    throw new BadRequestError('Provide 1 to 4 product slugs or IDs to compare');
  }
  if (uniqueKeys.length > 4) {
    throw new BadRequestError('You can compare up to 4 devices at a time', undefined, 'COMPARE_LIMIT_EXCEEDED');
  }

  const isIdMode = !params.slugs && Boolean(params.ids);
  const docs = await Product.find({
    status: 'published',
    ...(isIdMode ? { _id: { $in: uniqueKeys } } : { slug: { $in: uniqueKeys.map((s) => s.toLowerCase()) } }),
  });

  const ordered = uniqueKeys
    .map((key) =>
      docs.find((d) => (isIdMode ? d._id.toString() === key : d.slug === key.toLowerCase()))
    )
    .filter((d): d is NonNullable<typeof d> => Boolean(d));

  const products = ordered.map((d) => toProductDto(d));
  const specKeysSet = new Set<string>();
  for (const p of products) {
    const specs = (p.specifications as Record<string, string>) || {};
    Object.keys(specs).forEach((k) => specKeysSet.add(k));
  }

  const specKeys = Array.from(specKeysSet);
  const differingSpecKeys = specKeys.filter((key) => {
    const values = products.map((p) => ((p.specifications as Record<string, string>)?.[key] || '—').trim());
    return new Set(values).size > 1;
  });

  return {
    products,
    specKeys,
    differingSpecKeys,
  };
}

export async function createProduct(
  input: Record<string, unknown>,
  actor: ActorInfo
) {
  const slug = String(input.slug).toLowerCase().trim();
  const existing = await Product.findOne({ slug });
  if (existing) {
    throw new ConflictError(`A product with slug "${slug}" already exists`, 'DUPLICATE_SLUG');
  }

  const brandName = String(input.brand).trim();
  const catSlug = String(input.category).toLowerCase().trim();
  const [brandDoc, catDoc] = await Promise.all([
    Brand.findOne({ name: new RegExp(`^${escapeRegex(brandName)}$`, 'i') }),
    Category.findOne({ slug: catSlug }),
  ]);

  const variants = (input.variants as IProductVariant[] | undefined) || [];
  const { stockCount, price, inStock } = computeStockAndPriceFromVariants(
    variants,
    Number(input.stockCount ?? 0),
    Number(input.price ?? 0)
  );

  const created = await Product.create({
    ...input,
    slug,
    brand: brandDoc?.name || brandName,
    brandId: brandDoc?._id,
    category: catSlug,
    categoryId: catDoc?._id,
    price,
    stockCount,
    inStock,
    collectionKey: input.collection,
    storageVariants:
      (input.storageVariants as string[] | undefined) ||
      variants.map((v) => v.name),
  });

  if (stockCount > 0) {
    await StockAdjustment.create({
      productId: created._id,
      productName: created.name,
      change: stockCount,
      reason: 'Restock',
      resultingQuantity: stockCount,
      note: 'Initial product creation inventory',
      actorId: actor.id,
      actorName: actor.name,
    });
  }

  return toProductDto(created);
}

export async function updateProduct(
  id: string,
  updates: Record<string, unknown>
) {
  const product = await Product.findById(id);
  if (!product) {
    throw new NotFoundError('Product not found');
  }

  if (updates.slug && String(updates.slug).toLowerCase() !== product.slug) {
    const slugExists = await Product.findOne({
      slug: String(updates.slug).toLowerCase(),
      _id: { $ne: id },
    });
    if (slugExists) {
      throw new ConflictError('Another product already uses this slug', 'DUPLICATE_SLUG');
    }
  }

  const nextVariants =
    (updates.variants as IProductVariant[] | undefined) ?? product.variants;
  const nextStockInput =
    updates.stockCount !== undefined ? Number(updates.stockCount) : product.stockCount;
  const nextPriceInput =
    updates.price !== undefined ? Number(updates.price) : product.price;

  const { stockCount, price, inStock } = computeStockAndPriceFromVariants(
    nextVariants,
    nextStockInput,
    nextPriceInput
  );

  Object.assign(product, updates, {
    ...(updates.collection !== undefined ? { collectionKey: updates.collection } : {}),
    ...(updates.variants !== undefined
      ? {
          storageVariants:
            (updates.storageVariants as string[] | undefined) ||
            nextVariants.map((v) => v.name),
        }
      : {}),
    stockCount,
    price,
    inStock,
  });

  await product.save();
  return toProductDto(product);
}

export async function deleteProduct(id: string): Promise<void> {
  const deleted = await Product.findByIdAndDelete(id);
  if (!deleted) {
    throw new NotFoundError('Product not found');
  }
}

export async function duplicateProduct(id: string) {
  const source = await Product.findById(id);
  if (!source) {
    throw new NotFoundError('Product not found');
  }

  const suffix = Date.now().toString().slice(-4);
  const cloneVariants = source.variants.map((v) => ({
    ...v,
    sku: `${v.sku}-COPY-${suffix}`,
  }));

  const clone = await Product.create({
    ...source.toObject(),
    _id: undefined,
    createdAt: undefined,
    updatedAt: undefined,
    slug: `${source.slug}-copy-${suffix}`,
    name: `${source.name} (Copy)`,
    status: 'draft',
    variants: cloneVariants,
  });

  return toProductDto(clone);
}

export async function bulkUpdateProductStatus(
  ids: string[],
  status: 'published' | 'draft' | 'archived'
): Promise<number> {
  const result = await Product.updateMany({ _id: { $in: ids } }, { $set: { status } });
  return result.modifiedCount;
}

export async function bulkDeleteProducts(ids: string[]): Promise<number> {
  const result = await Product.deleteMany({ _id: { $in: ids } });
  return result.deletedCount;
}

/**
 * Atomically adjusts product or variant stock so stockCount can never become negative.
 */
export async function adjustProductStock(params: {
  productId: string;
  variantId?: string;
  change: number;
  reason: string;
  note?: string;
  actor: ActorInfo;
}) {
  const { productId, variantId, change, reason, note, actor } = params;

  const existing = await Product.findById(productId);
  if (!existing) {
    throw new NotFoundError('Product not found');
  }

  let updated: IProduct | null = null;
  let adjustedSku: string | undefined;

  if (variantId) {
    const targetVariant = existing.variants.find((v) => v.id === variantId);
    if (!targetVariant) {
      throw new NotFoundError('Product variant not found');
    }
    adjustedSku = targetVariant.sku;

    const filter: FilterQuery<IProduct> = {
      _id: productId,
      variants: {
        $elemMatch: {
          id: variantId,
          ...(change < 0 ? { stockCount: { $gte: Math.abs(change) } } : {}),
        },
      },
    };

    updated = await Product.findOneAndUpdate(
      filter,
      { $inc: { 'variants.$.stockCount': change } },
      { new: true }
    );

    if (!updated) {
      throw new ConflictError('Insufficient variant stock for this adjustment', 'INSUFFICIENT_STOCK');
    }

    const totalStock = updated.variants.reduce((sum, v) => sum + Math.max(0, v.stockCount), 0);
    updated.stockCount = totalStock;
    updated.inStock = totalStock > 0;
    await updated.save();
  } else {
    const filter: FilterQuery<IProduct> = {
      _id: productId,
      ...(change < 0 ? { stockCount: { $gte: Math.abs(change) } } : {}),
    };

    updated = await Product.findOneAndUpdate(
      filter,
      { $inc: { stockCount: change } },
      { new: true }
    );

    if (!updated) {
      throw new ConflictError('Insufficient stock: quantity cannot go below 0', 'INSUFFICIENT_STOCK');
    }

    updated.inStock = updated.stockCount > 0;
    await updated.save();
  }

  const adjustment = await StockAdjustment.create({
    productId: updated._id,
    productName: updated.name,
    variantId,
    sku: adjustedSku,
    change,
    reason,
    resultingQuantity: updated.stockCount,
    note,
    actorId: actor.id,
    actorName: actor.name,
  });

  const history = await StockAdjustment.find({ productId: updated._id })
    .sort({ createdAt: -1 })
    .limit(30);

  return {
    product: toProductDto(updated, history),
    adjustment: {
      id: adjustment._id.toString(),
      change: adjustment.change,
      reason: adjustment.reason,
      resultingQuantity: adjustment.resultingQuantity,
      note: adjustment.note,
      createdAt: adjustment.createdAt.toISOString(),
    },
  };
}

export async function getLowStockAlerts() {
  const products = await Product.find({
    status: 'published',
    $expr: { $lte: ['$stockCount', '$lowStockThreshold'] },
  }).sort({ stockCount: 1 });

  return products.map((p) => toProductDto(p));
}

export async function getStockAdjustments(productId?: string) {
  const filter = productId ? { productId } : {};
  const docs = await StockAdjustment.find(filter).sort({ createdAt: -1 }).limit(100);
  return docs.map((a) => ({
    id: a._id.toString(),
    productId: a.productId.toString(),
    productName: a.productName,
    variantId: a.variantId,
    sku: a.sku,
    date: a.createdAt.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }),
    change: a.change,
    reason: a.reason,
    resultingQuantity: a.resultingQuantity,
    note: a.note,
    actorName: a.actorName,
    createdAt: a.createdAt.toISOString(),
  }));
}

// ---------------- Categories & Brands ----------------

export async function listCategories(onlyVisible: boolean) {
  const filter = onlyVisible ? { isVisible: true } : {};
  const [categories, counts] = await Promise.all([
    Category.find(filter).sort({ order: 1, name: 1 }),
    Product.aggregate<{ _id: string; count: number }>([
      { $match: { status: { $ne: 'archived' } } },
      { $group: { _id: '$category', count: { $sum: 1 } } },
    ]),
  ]);

  const countMap = new Map(counts.map((c) => [c._id.toLowerCase(), c.count]));
  return categories.map((cat) => toCategoryDto(cat, countMap.get(cat.slug.toLowerCase()) || 0));
}

export async function createCategory(input: Record<string, unknown>) {
  const slug = String(input.slug).toLowerCase().trim();
  const exists = await Category.findOne({ slug });
  if (exists) {
    throw new ConflictError(`Category "${slug}" already exists`, 'DUPLICATE_SLUG');
  }
  const order = input.order !== undefined ? Number(input.order) : (await Category.countDocuments()) + 1;
  const created = await Category.create({ ...input, slug, order });
  return toCategoryDto(created, 0);
}

export async function updateCategory(id: string, updates: Record<string, unknown>) {
  const cat = await Category.findByIdAndUpdate(id, updates, { new: true, runValidators: true });
  if (!cat) throw new NotFoundError('Category not found');
  const count = await Product.countDocuments({ category: cat.slug });
  return toCategoryDto(cat, count);
}

export async function deleteCategory(id: string): Promise<void> {
  const cat = await Category.findById(id);
  if (!cat) throw new NotFoundError('Category not found');

  const linkedCount = await Product.countDocuments({
    $or: [{ category: cat.slug }, { categoryId: cat._id }],
  });
  if (linkedCount > 0) {
    throw new ConflictError(
      `Cannot delete "${cat.name}": ${linkedCount} products are assigned to this category`,
      'CATEGORY_IN_USE'
    );
  }

  await Category.findByIdAndDelete(id);
}

export async function listBrands(onlyActive: boolean) {
  const filter = onlyActive ? { isActive: true } : {};
  const [brands, counts] = await Promise.all([
    Brand.find(filter).sort({ order: 1, name: 1 }),
    Product.aggregate<{ _id: string; count: number }>([
      { $match: { status: { $ne: 'archived' } } },
      { $group: { _id: { $toLower: '$brand' }, count: { $sum: 1 } } },
    ]),
  ]);

  const countMap = new Map(counts.map((b) => [b._id, b.count]));
  return brands.map((b) => toBrandDto(b, countMap.get(b.name.toLowerCase()) || 0));
}

export async function createBrand(input: Record<string, unknown>) {
  const slug = String(input.slug).toLowerCase().trim();
  const exists = await Brand.findOne({ slug });
  if (exists) {
    throw new ConflictError(`Brand "${slug}" already exists`, 'DUPLICATE_SLUG');
  }
  const order = input.order !== undefined ? Number(input.order) : (await Brand.countDocuments()) + 1;
  const created = await Brand.create({ ...input, slug, order });
  return toBrandDto(created, 0);
}

export async function updateBrand(id: string, updates: Record<string, unknown>) {
  const brand = await Brand.findByIdAndUpdate(id, updates, { new: true, runValidators: true });
  if (!brand) throw new NotFoundError('Brand not found');
  const count = await Product.countDocuments({
    brand: new RegExp(`^${escapeRegex(brand.name)}$`, 'i'),
  });
  return toBrandDto(brand, count);
}

export async function deleteBrand(id: string): Promise<void> {
  const brand = await Brand.findById(id);
  if (!brand) throw new NotFoundError('Brand not found');

  const linkedCount = await Product.countDocuments({
    $or: [
      { brand: new RegExp(`^${escapeRegex(brand.name)}$`, 'i') },
      { brandId: brand._id },
    ],
  });
  if (linkedCount > 0) {
    throw new ConflictError(
      `Cannot delete "${brand.name}": ${linkedCount} products belong to this brand`,
      'BRAND_IN_USE'
    );
  }

  await Brand.findByIdAndDelete(id);
}
