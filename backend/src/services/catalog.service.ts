import mongoose, { FilterQuery, SortOrder } from 'mongoose';
import { Brand, IBrand } from '../models/Brand';
import { Category, ICategory } from '../models/Category';
import { IProduct, IProductVariant, Product } from '../models/Product';
import { SiteContent } from '../models/SiteContent';
import { IStockAdjustment, StockAdjustment } from '../models/StockAdjustment';
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from '../utils/appError';
import { expandCategoryAliases } from '../utils/categoryAlias';
import { checkSearchGuardrail } from '../utils/searchGuardrail';
import { broadcastRealtimeEvent } from '../realtime/wsServer';
import {
  syncNavbarWithDeletedCategory,
  syncNavbarWithUpdatedCategorySlug,
} from './cms.service';
import {
  parseSmartSearchQuery,
  resolveCategoryIdsForAliases,
  scoreProductForSearch,
  suggestDidYouMean,
} from './search.service';
import {
  callMlCompare,
  callMlSearch,
  getProductSalesCounts,
  toMlCandidate,
} from './mlClient.service';
import {
  buildCatalogFacets,
  evaluateProductAgainstSpecFilters,
  extractProductSpecProfile,
  ProductSpecFilterInput,
} from '../utils/specFilter';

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
    isPremium: Boolean(product.isPremium),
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

function parseCsvParam(value?: string): string[] | undefined {
  if (!value) return undefined;
  const list = value
    .split(',')
    .map((v) => v.trim())
    .filter((v) => v.length > 0 && v.toLowerCase() !== 'all');
  return list.length > 0 ? list : undefined;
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
    filter?: 'new' | 'featured' | 'bestseller' | 'premium' | 'audio';
    collection?: string;
    banner?: 'top';
    status?: 'all' | 'published' | 'draft' | 'archived';
    sort?: string;
    page?: number;
    limit?: number;
    minRating?: number;
    minDiscount?: number;
    minCameraMp?: number;
    maxCameraMp?: number;
    minBatteryMah?: number;
    maxBatteryMah?: number;
    minBatteryHours?: number;
    minChargingW?: number;
    minWattage?: number;
    ram?: string;
    storage?: string;
    minRefreshRate?: number;
    processor?: string;
    displayType?: string;
    features?: string;
    audioType?: string;
  },
  isAdmin = false
) {
  const baseScopeFilter: FilterQuery<IProduct> = {};

  if (!isAdmin) {
    baseScopeFilter.status = 'published';
  } else if (query.status && query.status !== 'all') {
    baseScopeFilter.status = query.status;
  }

  const searchTerm = (query.search || query.q || '').trim();
  const page = Math.max(1, query.page || 1);
  const limit = Math.min(100, Math.max(1, query.limit || 24));

  if (searchTerm) {
    const guard = checkSearchGuardrail(searchTerm);
    if (!guard.allowed) {
      return {
        products: [],
        pagination: {
          page,
          limit,
          total: 0,
          totalPages: 1,
        },
        searchMeta: {
          rawQuery: '',
          normalizedQuery: '',
          blocked: true,
          blockReason: guard.reason,
        },
      };
    }
  }

  const parsedSearch = searchTerm ? parseSmartSearchQuery(searchTerm) : null;

  let activeCategoryLabel: string | undefined;
  if (query.category && query.category.toLowerCase() !== 'all') {
    activeCategoryLabel = query.category;
    const aliases = expandCategoryAliases(query.category);
    const { slugList, categoryIds } = await resolveCategoryIdsForAliases(aliases);
    const slugRegexes = slugList.map((s) => new RegExp(`^${escapeRegex(s)}$`, 'i'));

    const orConditions: FilterQuery<IProduct>[] = [
      { category: { $in: slugList } },
      { subCategory: { $in: slugRegexes } },
      { tags: { $in: slugList } },
    ];
    if (categoryIds.length > 0) {
      orConditions.push({ categoryId: { $in: categoryIds } });
    }

    baseScopeFilter.$and = [...(baseScopeFilter.$and || []), { $or: orConditions }];
  } else if (parsedSearch && parsedSearch.categoryAliases.length > 0) {
    activeCategoryLabel = parsedSearch.detectedCategoryLabel || parsedSearch.categoryAliases[0];
    const { slugList, categoryIds } = await resolveCategoryIdsForAliases(
      parsedSearch.categoryAliases
    );
    const slugRegexes = slugList.map((s) => new RegExp(`^${escapeRegex(s)}$`, 'i'));
    const orConditions: FilterQuery<IProduct>[] = [
      { category: { $in: slugList } },
      { subCategory: { $in: slugRegexes } },
      { tags: { $in: slugList } },
    ];
    if (categoryIds.length > 0) {
      orConditions.push({ categoryId: { $in: categoryIds } });
    }
    baseScopeFilter.$and = [...(baseScopeFilter.$and || []), { $or: orConditions }];
  }

  const effectiveTierFilter = query.filter || parsedSearch?.tierFilter;
  if (effectiveTierFilter) {
    const tierClauseMap: Record<string, FilterQuery<IProduct>> = {
      new: { $or: [{ isNewLaunch: true }, { badge: 'new' }] },
      featured: { $or: [{ isFeatured: true }, { collectionKey: 'flagship' }] },
      bestseller: { $or: [{ isBestSeller: true }, { badge: 'bestseller' }] },
      premium: {
        $or: [
          { isPremium: true },
          { collectionKey: 'premium' },
          { tags: 'premium' },
        ],
      },
      audio: { $or: [{ isPremiumAudio: true }, { category: 'audio' }] },
    };
    const tierClause = tierClauseMap[effectiveTierFilter];
    if (tierClause) {
      baseScopeFilter.$and = [...(baseScopeFilter.$and || []), tierClause];
    }
  }

  if (query.collection) {
    baseScopeFilter.collectionKey = query.collection;
  }

  if (query.banner === 'top') {
    const cmsDoc = await SiteContent.findOne({ singletonKey: 'default' })
      .select('topBanner')
      .lean();
    const linkedKeys = cmsDoc?.topBanner?.productIds || [];
    if (linkedKeys.length === 0) {
      baseScopeFilter.$and = [...(baseScopeFilter.$and || []), { _id: { $in: [] } }];
    } else {
      const objectIds = linkedKeys
        .filter((k) => mongoose.Types.ObjectId.isValid(k))
        .map((k) => new mongoose.Types.ObjectId(k));
      const slugKeys = linkedKeys.map((k) => k.toLowerCase().trim()).filter(Boolean);
      const orBanner: FilterQuery<IProduct>[] = [{ slug: { $in: slugKeys } }];
      if (objectIds.length > 0) {
        orBanner.push({ _id: { $in: objectIds } });
      }
      baseScopeFilter.$and = [...(baseScopeFilter.$and || []), { $or: orBanner }];
    }
  }

  // Deep clone baseScopeFilter for exact filtered query
  const filter: FilterQuery<IProduct> = {
    ...baseScopeFilter,
    ...(baseScopeFilter.$and ? { $and: [...baseScopeFilter.$and] } : {}),
  };

  const brandList = parseCsvParam(query.brand);
  if (brandList && brandList.length > 0) {
    if (brandList.length === 1) {
      filter.brand = new RegExp(`^${escapeRegex(brandList[0])}$`, 'i');
    } else {
      filter.brand = {
        $in: brandList.map((b) => new RegExp(`^${escapeRegex(b)}$`, 'i')),
      };
    }
  } else if (parsedSearch?.detectedBrand) {
    filter.brand = new RegExp(`^${escapeRegex(parsedSearch.detectedBrand)}$`, 'i');
  }

  const effectiveMinPrice =
    query.minPrice !== undefined && parsedSearch?.minPrice !== undefined
      ? Math.max(query.minPrice, parsedSearch.minPrice)
      : query.minPrice ?? parsedSearch?.minPrice;

  const effectiveMaxPrice =
    query.maxPrice !== undefined && parsedSearch?.maxPrice !== undefined
      ? Math.min(query.maxPrice, parsedSearch.maxPrice)
      : query.maxPrice ?? parsedSearch?.maxPrice;

  if (effectiveMinPrice !== undefined || effectiveMaxPrice !== undefined) {
    filter.price = {};
    if (effectiveMinPrice !== undefined) filter.price.$gte = effectiveMinPrice;
    if (effectiveMaxPrice !== undefined) filter.price.$lte = effectiveMaxPrice;
  }

  if (query.inStock === 'true') {
    filter.inStock = true;
    filter.stockCount = { $gt: 0 };
  } else if (query.inStock === 'false') {
    filter.$and = [...(filter.$and || []), { $or: [{ inStock: false }, { stockCount: 0 }] }];
  }

  const specFilterInput: ProductSpecFilterInput = {
    brands: brandList ?? (parsedSearch?.detectedBrand ? [parsedSearch.detectedBrand] : undefined),
    minPrice: effectiveMinPrice,
    maxPrice: effectiveMaxPrice,
    inStockOnly: query.inStock === 'true',
    minRating: query.minRating,
    minDiscount: query.minDiscount,
    minCameraMp: query.minCameraMp,
    maxCameraMp: query.maxCameraMp,
    minBatteryMah: query.minBatteryMah,
    maxBatteryMah: query.maxBatteryMah,
    minBatteryHours: query.minBatteryHours,
    minChargingW: query.minChargingW,
    minWattage: query.minWattage,
    ram: parseCsvParam(query.ram),
    storage: parseCsvParam(query.storage),
    minRefreshRate: query.minRefreshRate,
    processor: parseCsvParam(query.processor),
    displayType: parseCsvParam(query.displayType),
    features: parseCsvParam(query.features),
    audioType: parseCsvParam(query.audioType),
  };

  const hasSpecFilters = Boolean(
    specFilterInput.minRating !== undefined ||
      specFilterInput.minDiscount !== undefined ||
      specFilterInput.minCameraMp !== undefined ||
      specFilterInput.maxCameraMp !== undefined ||
      specFilterInput.minBatteryMah !== undefined ||
      specFilterInput.maxBatteryMah !== undefined ||
      specFilterInput.minBatteryHours !== undefined ||
      specFilterInput.minChargingW !== undefined ||
      specFilterInput.minWattage !== undefined ||
      specFilterInput.ram ||
      specFilterInput.storage ||
      specFilterInput.minRefreshRate !== undefined ||
      specFilterInput.processor ||
      specFilterInput.displayType ||
      specFilterInput.features ||
      specFilterInput.audioType
  );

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

  const skip = (page - 1) * limit;

  // Compute facets from baseScopeFilter (so price slider always spans lowest-in-stock to highest-in-stock in scope)
  const scopeDocs = !isAdmin ? await Product.find(baseScopeFilter).sort(sortObj) : [];
  const facets = !isAdmin ? buildCatalogFacets(scopeDocs) : undefined;

  // Helper to compute similar products when exact matches === 0
  const computeSimilarProducts = async (
    exactDocs: IProduct[]
  ): Promise<
    Array<{
      product: Record<string, unknown>;
      matchedCriteria: string[];
      unmatchedCriteria: string[];
      matchPercentage: number;
    }>
  > => {
    if (isAdmin || exactDocs.length > 0) return [];
    const hasAnyFilterOrSearch =
      Boolean(searchTerm) ||
      Boolean(brandList) ||
      effectiveMinPrice !== undefined ||
      effectiveMaxPrice !== undefined ||
      query.inStock === 'true' ||
      hasSpecFilters;
    if (!hasAnyFilterOrSearch) return [];

    // Prefer same category scope first; if scope is empty, widen to all published products
    const pool =
      scopeDocs.length > 0
        ? scopeDocs
        : await Product.find({ status: 'published' }).sort({ isFeatured: -1, rating: -1 });

    const ranked = pool
      .map((doc) => {
        const profile = extractProductSpecProfile(doc);
        const evalRes = evaluateProductAgainstSpecFilters(doc, profile, specFilterInput);
        const matched = [...evalRes.matchedCriteria];
        const unmatched = [...evalRes.unmatchedCriteria];

        if (activeCategoryLabel) {
          const aliases = new Set(expandCategoryAliases(activeCategoryLabel));
          const catMatch =
            aliases.has((doc.category || '').toLowerCase()) ||
            aliases.has((doc.subCategory || '').toLowerCase()) ||
            (doc.tags || []).some((t) => aliases.has(t.toLowerCase()));
          if (catMatch) {
            matched.unshift(`Category: ${doc.category}`);
          } else {
            unmatched.push(`Category: ${doc.category} (browsing ${activeCategoryLabel})`);
          }
        }

        if (parsedSearch && parsedSearch.tokens.length > 0) {
          const sScore = scoreProductForSearch(doc, parsedSearch);
          if (sScore > 0) {
            matched.push(`Matches "${searchTerm}"`);
          } else {
            unmatched.push(`Different model from "${searchTerm}"`);
          }
        }

        const totalCriteria = Math.max(1, matched.length + unmatched.length);
        const matchPercentage = Math.round((matched.length / totalCriteria) * 100);

        // Compute closeness score (prefer more matched criteria, in-stock, closer price)
        let score = matched.length * 100 - unmatched.length * 15;
        if (doc.inStock && doc.stockCount > 0) score += 25;
        if (effectiveMaxPrice !== undefined && doc.price > effectiveMaxPrice) {
          score -= Math.min(40, (doc.price - effectiveMaxPrice) / 2500);
        } else if (effectiveMinPrice !== undefined && doc.price < effectiveMinPrice) {
          score -= Math.min(40, (effectiveMinPrice - doc.price) / 2500);
        }

        return {
          doc,
          matched,
          unmatched,
          matchPercentage,
          score,
        };
      })
      .filter((item) => item.matched.length > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);

    return ranked.map((r) => ({
      product: toProductDto(r.doc),
      matchedCriteria: r.matched,
      unmatchedCriteria: r.unmatched,
      matchPercentage: r.matchPercentage,
    }));
  };

  if (parsedSearch) {
    const [candidates, salesCounts] = await Promise.all([
      Product.find(filter).sort(sortObj),
      getProductSalesCounts(),
    ]);

    const mlCandidates = candidates.map((doc) =>
      toMlCandidate(doc, salesCounts.get(doc._id.toString()) ?? 0)
    );
    const mlSearch = await callMlSearch({
      query: searchTerm,
      candidates: mlCandidates,
      limit: Math.max(100, skip + limit),
    });
    const mlMap = new Map(mlSearch?.results.map((r) => [r.id, r]) ?? []);

    const scored = candidates
      .filter((doc) => {
        if (!hasSpecFilters) return true;
        const profile = extractProductSpecProfile(doc);
        return evaluateProductAgainstSpecFilters(doc, profile, specFilterInput).matchesAll;
      })
      .map((doc) => {
        const ruleScore = scoreProductForSearch(doc, parsedSearch);
        const mlHit = mlMap.get(doc._id.toString());
        const combinedScore = mlSearch
          ? mlHit
            ? mlHit.score + ruleScore * 0.25
            : 0
          : ruleScore;
        return { doc, score: combinedScore };
      })
      .filter((entry) => entry.score > 0);

    if (!query.sort || query.sort === 'featured') {
      scored.sort((a, b) => b.score - a.score);
    }

    const total = scored.length;
    const paged = scored.slice(skip, skip + limit).map((entry) => entry.doc);
    const similarProducts = await computeSimilarProducts(paged);

    const extraVocab = candidates.flatMap((c) => [
      ...c.name.toLowerCase().split(/[^a-z0-9]+/),
      ...c.brand.toLowerCase().split(/[^a-z0-9]+/),
    ]);
    const hasIntentMatch = Boolean(mlSearch?.predictedIntents && mlSearch.predictedIntents.length > 0);
    const didYouMean = hasIntentMatch ? undefined : suggestDidYouMean(searchTerm, extraVocab);

    return {
      products: paged.map((p) => toProductDto(p)),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
      ...(facets ? { facets } : {}),
      ...(similarProducts.length > 0 ? { similarProducts } : {}),
      searchMeta: {
        rawQuery: parsedSearch.raw,
        normalizedQuery: parsedSearch.normalizedPhrase || parsedSearch.raw,
        didYouMean,
        appliedMinPrice: parsedSearch.minPrice,
        appliedMaxPrice: parsedSearch.maxPrice,
        detectedCategory: parsedSearch.detectedCategoryLabel,
        detectedTier: parsedSearch.tierFilter,
        matchedConcepts: mlSearch?.matchedConcepts || [],
        mlEngine: mlSearch ? 'ml-service' : 'rule-based',
      },
    };
  }

  if (hasSpecFilters) {
    const allMatchedCandidates = await Product.find(filter).sort(sortObj);
    const specFiltered = allMatchedCandidates.filter((doc) => {
      const profile = extractProductSpecProfile(doc);
      return evaluateProductAgainstSpecFilters(doc, profile, specFilterInput).matchesAll;
    });
    const total = specFiltered.length;
    const paged = specFiltered.slice(skip, skip + limit);
    const similarProducts = await computeSimilarProducts(paged);

    return {
      products: paged.map((p) => toProductDto(p)),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
      ...(facets ? { facets } : {}),
      ...(similarProducts.length > 0 ? { similarProducts } : {}),
    };
  }

  const [items, total] = await Promise.all([
    Product.find(filter).sort(sortObj).skip(skip).limit(limit),
    Product.countDocuments(filter),
  ]);
  const similarProducts = await computeSimilarProducts(items);

  return {
    products: items.map((p) => toProductDto(p)),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
    ...(facets ? { facets } : {}),
    ...(similarProducts.length > 0 ? { similarProducts } : {}),
  };
}

export async function getSearchSuggestions(rawQuery: string) {
  const q = rawQuery.trim();
  if (q) {
    const guard = checkSearchGuardrail(q);
    if (!guard.allowed) {
      return {
        suggestions: [],
        categories: [],
        products: [],
        totalMatches: 0,
        didYouMean: undefined,
        blocked: true,
        blockReason: guard.reason,
        parsedIntent: null,
      };
    }
  }

  const [allPublished, visibleCategories] = await Promise.all([
    Product.find({ status: 'published' }).sort({ isFeatured: -1, rating: -1 }),
    Category.find({ isVisible: true }).sort({ order: 1, name: 1 }),
  ]);

  if (!q) {
    return {
      suggestions: [
        { label: 'Flagship Smartphones', sublabel: 'Curated benchmark phones', href: '/category/smartphones?filter=featured', kind: 'intent' },
        { label: 'Smartphones under ₹50,000', sublabel: 'Value flagships', href: '/products?search=phone+under+50k', kind: 'intent' },
        { label: 'Most Selling Models', sublabel: 'Customer favourites', href: '/category/smartphones?filter=bestseller', kind: 'intent' },
        { label: 'Laptops & Workstations', sublabel: 'MacBook & Creator Ultrabooks', href: '/category/laptops', kind: 'category' },
      ],
      categories: visibleCategories.slice(0, 4).map((c) => toCategoryDto(c)),
      products: allPublished.slice(0, 4).map((p) => toProductDto(p)),
      didYouMean: undefined,
      parsedIntent: null,
    };
  }

  const parsed = parseSmartSearchQuery(q);
  let candidates = allPublished;

  if (parsed.categoryAliases.length > 0) {
    const { slugList, categoryIds } = await resolveCategoryIdsForAliases(parsed.categoryAliases);
    const idSet = new Set(categoryIds.map((id) => id.toString()));
    const slugSet = new Set(slugList);
    candidates = candidates.filter(
      (p) =>
        slugSet.has((p.category || '').toLowerCase()) ||
        (p.subCategory && slugSet.has(p.subCategory.toLowerCase())) ||
        (p.categoryId && idSet.has(p.categoryId.toString())) ||
        (p.tags || []).some((t) => slugSet.has(t.toLowerCase()))
    );
  }

  if (parsed.detectedBrand) {
    candidates = candidates.filter(
      (p) => (p.brand || '').toLowerCase() === parsed.detectedBrand
    );
  }
  if (parsed.minPrice !== undefined) {
    candidates = candidates.filter((p) => p.price >= parsed.minPrice!);
  }
  if (parsed.maxPrice !== undefined) {
    candidates = candidates.filter((p) => p.price <= parsed.maxPrice!);
  }

  const salesCounts = await getProductSalesCounts();
  const mlSearch =
    candidates.length > 0
      ? await callMlSearch({
          query: q,
          candidates: candidates.map((doc) =>
            toMlCandidate(doc, salesCounts.get(doc._id.toString()) ?? 0)
          ),
          limit: 12,
        })
      : null;
  const mlMap = new Map(mlSearch?.results.map((r) => [r.id, r]) ?? []);

  const scored = candidates
    .map((doc) => {
      const ruleScore = scoreProductForSearch(doc, parsed);
      const mlHit = mlMap.get(doc._id.toString());
      const combinedScore = mlSearch
        ? mlHit
          ? mlHit.score + ruleScore * 0.25
          : 0
        : ruleScore;
      return { doc, score: combinedScore };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  const topProducts = scored.slice(0, 5).map((entry) => toProductDto(entry.doc));

  const extraVocab = allPublished.flatMap((c) => [
    ...c.name.toLowerCase().split(/[^a-z0-9]+/),
    ...c.brand.toLowerCase().split(/[^a-z0-9]+/),
  ]);
  const hasIntentMatch = Boolean(mlSearch?.predictedIntents && mlSearch.predictedIntents.length > 0);
  const didYouMean = hasIntentMatch ? undefined : suggestDidYouMean(q, extraVocab);

  const matchingCategories = visibleCategories
    .filter((c) => {
      const catText = `${c.name} ${c.slug}`.toLowerCase();
      if (parsed.categoryAliases.some((a) => catText.includes(a))) return true;
      return parsed.tokens.some((t) => t.length >= 2 && catText.includes(t));
    })
    .slice(0, 3)
    .map((c) => toCategoryDto(c));

  const suggestions: Array<{
    label: string;
    sublabel?: string;
    href: string;
    kind: 'intent' | 'query' | 'category';
  }> = [];

  if (didYouMean && didYouMean.toLowerCase() !== q.toLowerCase()) {
    suggestions.push({
      label: didYouMean,
      sublabel: 'Did you mean?',
      href: `/products?search=${encodeURIComponent(didYouMean)}`,
      kind: 'query',
    });
  }

  if (parsed.detectedCategoryLabel && (parsed.maxPrice || parsed.minPrice)) {
    const priceDesc =
      parsed.minPrice && parsed.maxPrice
        ? `₹${parsed.minPrice.toLocaleString('en-IN')} – ₹${parsed.maxPrice.toLocaleString('en-IN')}`
        : parsed.maxPrice
        ? `under ₹${parsed.maxPrice.toLocaleString('en-IN')}`
        : `above ₹${parsed.minPrice!.toLocaleString('en-IN')}`;
    suggestions.push({
      label: `${parsed.detectedCategoryLabel} ${priceDesc}`,
      sublabel: `${scored.length} matching model${scored.length === 1 ? '' : 's'}`,
      href: `/products?search=${encodeURIComponent(q)}`,
      kind: 'intent',
    });
  } else if (parsed.detectedCategoryLabel && parsed.tokens.length === 0) {
    const targetSlug = matchingCategories[0]?.slug || parsed.categoryAliases[0] || 'smartphones';
    suggestions.push(
      {
        label: `${parsed.detectedCategoryLabel} under ₹50,000`,
        sublabel: 'Budget & mid-range filter',
        href: `/products?search=${encodeURIComponent(`${q} under 50k`)}`,
        kind: 'intent',
      },
      {
        label: `${parsed.detectedCategoryLabel} under ₹1,00,000`,
        sublabel: 'Up to ₹1 Lakh',
        href: `/products?search=${encodeURIComponent(`${q} under 1 lakh`)}`,
        kind: 'intent',
      },
      {
        label: `Flagship ${parsed.detectedCategoryLabel}`,
        sublabel: 'Benchmark models',
        href: `/category/${targetSlug}?filter=featured`,
        kind: 'intent',
      },
      {
        label: `Most Selling ${parsed.detectedCategoryLabel}`,
        sublabel: 'Customer favourites',
        href: `/category/${targetSlug}?filter=bestseller`,
        kind: 'intent',
      }
    );
  } else if (parsed.normalizedPhrase && parsed.normalizedPhrase !== q.toLowerCase()) {
    suggestions.push({
      label: parsed.normalizedPhrase,
      sublabel: `${scored.length} matching model${scored.length === 1 ? '' : 's'}`,
      href: `/products?search=${encodeURIComponent(parsed.normalizedPhrase)}`,
      kind: 'query',
    });
  }

  for (const prod of scored.slice(0, 3)) {
    const name = prod.doc.name;
    if (!suggestions.some((s) => s.label.toLowerCase() === name.toLowerCase())) {
      suggestions.push({
        label: name,
        sublabel: `in ${prod.doc.brand} • ₹${prod.doc.price.toLocaleString('en-IN')}`,
        href: `/products/${prod.doc.slug}`,
        kind: 'query',
      });
    }
  }

  return {
    suggestions: suggestions.slice(0, 6),
    categories: matchingCategories,
    products: topProducts,
    totalMatches: scored.length,
    didYouMean,
    parsedIntent: {
      detectedCategory: parsed.detectedCategoryLabel,
      appliedMinPrice: parsed.minPrice,
      appliedMaxPrice: parsed.maxPrice,
      detectedTier: parsed.tierFilter,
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
  if (isIdMode && uniqueKeys.some((id) => !mongoose.Types.ObjectId.isValid(id))) {
    throw new BadRequestError('Invalid product ID in compare query', undefined, 'INVALID_ID');
  }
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

  const [salesCounts, poolDocs] = await Promise.all([
    getProductSalesCounts(),
    Product.find({
      status: 'published',
      inStock: true,
      stockCount: { $gt: 0 },
    })
      .sort({ isFeatured: -1, rating: -1 })
      .select(
        'name slug brand category subCategory price rating reviewCount stockCount inStock isFeatured isBestSeller highlights shortDescription specifications images'
      )
      .limit(600)
      .lean(),
  ]);

  const mlInsights = await callMlCompare({
    comparedProducts: ordered.map((d) =>
      toMlCandidate(d, salesCounts.get(d._id.toString()) ?? 0)
    ),
    candidatePool: poolDocs.map((d) =>
      toMlCandidate(d as Record<string, unknown>, salesCounts.get(String(d._id)) ?? 0)
    ),
  });

  return {
    products,
    specKeys,
    differingSpecKeys,
    mlInsights,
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

  broadcastRealtimeEvent({
    domain: 'products',
    action: 'created',
    scope: 'public',
    entityId: created._id.toString(),
  });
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

  const nextMetaUpdates: Record<string, unknown> = {};
  if (updates.brand !== undefined) {
    const brandName = String(updates.brand).trim();
    const brandDoc = await Brand.findOne({ name: new RegExp(`^${escapeRegex(brandName)}$`, 'i') });
    nextMetaUpdates.brand = brandDoc?.name || brandName;
    nextMetaUpdates.brandId = brandDoc?._id;
  }
  if (updates.category !== undefined) {
    const catSlug = String(updates.category).toLowerCase().trim();
    const catDoc = await Category.findOne({ slug: catSlug });
    nextMetaUpdates.category = catSlug;
    nextMetaUpdates.categoryId = catDoc?._id;
  }

  Object.assign(product, updates, nextMetaUpdates, {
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
  broadcastRealtimeEvent({
    domain: 'products',
    action: 'updated',
    scope: 'public',
    entityId: product._id.toString(),
  });
  return toProductDto(product);
}

export async function deleteProduct(id: string): Promise<void> {
  const deleted = await Product.findByIdAndDelete(id);
  if (!deleted) {
    throw new NotFoundError('Product not found');
  }
  broadcastRealtimeEvent({ domain: 'products', action: 'deleted', scope: 'public', entityId: id });
}

export async function duplicateProduct(id: string) {
  const source = await Product.findById(id);
  if (!source) {
    throw new NotFoundError('Product not found');
  }

  const suffix = Date.now().toString().slice(-4);
  const cloneVariants = source.variants.map((v) => ({
    ...v,
    reservedCount: 0,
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
    reservedCount: 0,
    rating: 0,
    reviewCount: 0,
    variants: cloneVariants,
  });

  broadcastRealtimeEvent({
    domain: 'products',
    action: 'duplicated',
    scope: 'public',
    entityId: clone._id.toString(),
  });
  return toProductDto(clone);
}

export async function bulkUpdateProductStatus(
  ids: string[],
  status: 'published' | 'draft' | 'archived'
): Promise<number> {
  const result = await Product.updateMany({ _id: { $in: ids } }, { $set: { status } });
  broadcastRealtimeEvent({ domain: 'products', action: 'bulk_status', scope: 'public' });
  return result.modifiedCount;
}

export async function bulkDeleteProducts(ids: string[]): Promise<number> {
  const result = await Product.deleteMany({ _id: { $in: ids } });
  broadcastRealtimeEvent({ domain: 'products', action: 'bulk_deleted', scope: 'public' });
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

  broadcastRealtimeEvent({
    domain: 'inventory',
    action: 'stock_adjusted',
    scope: 'admin',
    entityId: updated._id.toString(),
  });
  broadcastRealtimeEvent({
    domain: 'products',
    action: 'stock_adjusted',
    scope: 'public',
    entityId: updated._id.toString(),
  });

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
    Product.aggregate<{ _id: string | null; count: number }>([
      { $match: { status: { $ne: 'archived' } } },
      { $group: { _id: '$category', count: { $sum: 1 } } },
    ]),
  ]);

  const countMap = new Map(
    counts
      .filter((c): c is { _id: string; count: number } => typeof c._id === 'string' && c._id.length > 0)
      .map((c) => [c._id.toLowerCase(), c.count])
  );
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

  await Product.updateMany(
    { category: slug },
    { $set: { categoryId: created._id } }
  );
  const count = await Product.countDocuments({
    status: { $ne: 'archived' },
    $or: [{ category: slug }, { categoryId: created._id }],
  });

  broadcastRealtimeEvent({
    domain: 'categories',
    action: 'created',
    scope: 'public',
    entityId: created._id.toString(),
  });
  return toCategoryDto(created, count);
}

export async function updateCategory(id: string, updates: Record<string, unknown>) {
  const existing = await Category.findById(id);
  if (!existing) throw new NotFoundError('Category not found');

  const nextUpdates: Record<string, unknown> = { ...updates };
  if (typeof nextUpdates.slug === 'string') {
    const normalizedSlug = nextUpdates.slug.toLowerCase().trim();
    const conflict = await Category.findOne({ slug: normalizedSlug, _id: { $ne: id } });
    if (conflict) {
      throw new ConflictError(`Category "${normalizedSlug}" already exists`, 'DUPLICATE_SLUG');
    }
    nextUpdates.slug = normalizedSlug;
  }

  const cat = await Category.findByIdAndUpdate(id, nextUpdates, { new: true, runValidators: true });
  if (!cat) throw new NotFoundError('Category not found');

  if (cat.slug !== existing.slug) {
    await Product.updateMany(
      { $or: [{ categoryId: cat._id }, { category: existing.slug }] },
      { $set: { category: cat.slug, categoryId: cat._id } }
    );
    await syncNavbarWithUpdatedCategorySlug(existing.slug, cat.slug);
    broadcastRealtimeEvent({ domain: 'products', action: 'category_slug_updated', scope: 'public' });
  }

  const count = await Product.countDocuments({
    status: { $ne: 'archived' },
    $or: [{ category: cat.slug }, { categoryId: cat._id }],
  });
  broadcastRealtimeEvent({
    domain: 'categories',
    action: 'updated',
    scope: 'public',
    entityId: cat._id.toString(),
  });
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
  await syncNavbarWithDeletedCategory(cat.slug, cat.name);
  broadcastRealtimeEvent({
    domain: 'categories',
    action: 'deleted',
    scope: 'public',
    entityId: id,
  });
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
  broadcastRealtimeEvent({
    domain: 'brands',
    action: 'created',
    scope: 'public',
    entityId: created._id.toString(),
  });
  return toBrandDto(created, 0);
}

export async function updateBrand(id: string, updates: Record<string, unknown>) {
  const brand = await Brand.findByIdAndUpdate(id, updates, { new: true, runValidators: true });
  if (!brand) throw new NotFoundError('Brand not found');
  const count = await Product.countDocuments({
    brand: new RegExp(`^${escapeRegex(brand.name)}$`, 'i'),
  });
  broadcastRealtimeEvent({
    domain: 'brands',
    action: 'updated',
    scope: 'public',
    entityId: brand._id.toString(),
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
  broadcastRealtimeEvent({
    domain: 'brands',
    action: 'deleted',
    scope: 'public',
    entityId: id,
  });
}
