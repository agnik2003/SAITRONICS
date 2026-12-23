import { useState, useEffect } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, GitCompare, Search, ShieldAlert, X } from 'lucide-react';
import { checkSearchGuardrail } from '@/utils/searchGuardrail';
import ProductCard from '@/components/ui/ProductCard';
import { ProductGridSkeleton } from '@/components/ui/Loading';
import { PaginationMeta, SearchMeta, useProductStore } from '@/store/productStore';
import { useTaxonomyStore } from '@/store/taxonomyStore';
import { useCompareStore } from '@/store/compareStore';
import { subscribeRealtimeInvalidation } from '@/store/syncEngine';
import { Product } from '@/types';
import {
  findMatchingCategory,
  getModelTierLabel,
  isModelTierFilter,
  MODEL_TIERS,
  ModelTierFilter,
} from '@/utils/category';

const PAGE_LIMIT = 12;

function ProductsContent() {
  const [searchParams, setSearchParams] = useSearchParams();
  const querySearch = searchParams.get('search') || searchParams.get('q') || '';
  const queryCategory = searchParams.get('category') || 'all';
  const queryBrand = searchParams.get('brand') || 'all';
  const queryFilter = searchParams.get('filter') || '';
  const queryCollection = searchParams.get('collection') || '';
  const queryMinPrice = searchParams.get('minPrice') || '';
  const queryMaxPrice = searchParams.get('maxPrice') || '';
  const queryInStock = searchParams.get('inStock') === 'true';
  const querySort = searchParams.get('sort') || 'featured';
  const queryPage = Math.max(1, Number(searchParams.get('page') || 1));

  const fetchProducts = useProductStore((state) => state.fetchProducts);
  const categoriesList = useTaxonomyStore((state) => state.categories);
  const brandsList = useTaxonomyStore((state) => state.brands);
  const fetchPublicTaxonomy = useTaxonomyStore((state) => state.fetchPublicTaxonomy);
  const compareCount = useCompareStore((state) => state.slugs.length);

  const [products, setProducts] = useState<Product[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: PAGE_LIMIT,
    total: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchMeta, setSearchMeta] = useState<SearchMeta | undefined>(undefined);

  const [searchTerm, setSearchTerm] = useState(querySearch);
  const [debouncedSearch, setDebouncedSearch] = useState(querySearch);
  const [selectedCategory, setSelectedCategory] = useState(queryCategory);
  const [selectedBrand, setSelectedBrand] = useState(queryBrand);
  const [selectedTier, setSelectedTier] = useState<ModelTierFilter | ''>(
    isModelTierFilter(queryFilter) ? queryFilter : ''
  );
  const [minPrice, setMinPrice] = useState(queryMinPrice);
  const [maxPrice, setMaxPrice] = useState(queryMaxPrice);
  const [inStockOnly, setInStockOnly] = useState(queryInStock);
  const [sortBy, setSortBy] = useState(querySort);
  const [page, setPage] = useState(queryPage);

  useEffect(() => {
    if (categoriesList.length === 0 || brandsList.length === 0) {
      void fetchPublicTaxonomy();
    }
  }, [categoriesList.length, brandsList.length, fetchPublicTaxonomy]);

  useEffect(() => {
    setSearchTerm(querySearch);
    setDebouncedSearch(querySearch);
    setSelectedCategory(queryCategory);
    setSelectedBrand(queryBrand);
    setSelectedTier(isModelTierFilter(queryFilter) ? queryFilter : '');
    setMinPrice(queryMinPrice);
    setMaxPrice(queryMaxPrice);
    setInStockOnly(queryInStock);
    setSortBy(querySort);
    setPage(queryPage);
  }, [
    querySearch,
    queryCategory,
    queryBrand,
    queryFilter,
    queryMinPrice,
    queryMaxPrice,
    queryInStock,
    querySort,
    queryPage,
  ]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const updateUrlParams = (
    overrides: Partial<{
      search: string;
      category: string;
      brand: string;
      filter: string;
      collection: string;
      minPrice: string;
      maxPrice: string;
      inStock: boolean;
      sort: string;
      page: number;
    }>
  ) => {
    const nextSearch = overrides.search !== undefined ? overrides.search : searchTerm.trim();
    const nextCategory = overrides.category !== undefined ? overrides.category : selectedCategory;
    const nextBrand = overrides.brand !== undefined ? overrides.brand : selectedBrand;
    const nextFilter =
      overrides.filter !== undefined ? overrides.filter : selectedTier || (queryFilter === 'audio' ? 'audio' : '');
    const nextCollection =
      overrides.collection !== undefined ? overrides.collection : queryCollection;
    const nextMin = overrides.minPrice !== undefined ? overrides.minPrice : minPrice;
    const nextMax = overrides.maxPrice !== undefined ? overrides.maxPrice : maxPrice;
    const nextInStock = overrides.inStock !== undefined ? overrides.inStock : inStockOnly;
    const nextSort = overrides.sort !== undefined ? overrides.sort : sortBy;
    const nextPage = overrides.page !== undefined ? overrides.page : 1;

    const params = new URLSearchParams();
    if (nextSearch) params.set('search', nextSearch);
    if (nextCategory && nextCategory !== 'all') params.set('category', nextCategory);
    if (nextBrand && nextBrand !== 'all') params.set('brand', nextBrand);
    if (nextFilter) params.set('filter', nextFilter);
    if (nextCollection) params.set('collection', nextCollection);
    if (nextMin) params.set('minPrice', nextMin);
    if (nextMax) params.set('maxPrice', nextMax);
    if (nextInStock) params.set('inStock', 'true');
    if (nextSort && nextSort !== 'featured') params.set('sort', nextSort);
    if (nextPage > 1) params.set('page', String(nextPage));
    setSearchParams(params, { replace: true });
  };

  useEffect(() => {
    let active = true;
    if (debouncedSearch) {
      const guard = checkSearchGuardrail(debouncedSearch);
      if (!guard.allowed) {
        setLoading(false);
        setLoadError(null);
        setProducts([]);
        setPagination({ page: 1, limit: PAGE_LIMIT, total: 0, totalPages: 1 });
        setSearchMeta({
          rawQuery: '',
          normalizedQuery: '',
          blocked: true,
          blockReason: guard.reason,
        });
        return;
      }
    }
    const load = async (showLoader = true) => {
      if (showLoader) setLoading(true);
      setLoadError(null);
      try {
        const effectiveFilter =
          selectedTier || (queryFilter === 'audio' ? 'audio' : undefined);
        const res = await fetchProducts(
          {
            search: debouncedSearch || undefined,
            category: selectedCategory !== 'all' ? selectedCategory : undefined,
            brand: selectedBrand !== 'all' ? selectedBrand : undefined,
            filter: effectiveFilter,
            collection: queryCollection || undefined,
            minPrice: minPrice ? Number(minPrice) : undefined,
            maxPrice: maxPrice ? Number(maxPrice) : undefined,
            inStock: inStockOnly ? true : undefined,
            sort: sortBy,
            page,
            limit: PAGE_LIMIT,
          },
          { replaceStore: false }
        );
        if (!active) return;
        setProducts(res.products);
        setPagination(res.pagination);
        setSearchMeta(res.searchMeta);
      } catch (err) {
        if (active) {
          setProducts([]);
          setLoadError(err instanceof Error ? err.message : 'Failed to load products');
        }
      } finally {
        if (active && showLoader) setLoading(false);
      }
    };

    void load(true);
    const unsub = subscribeRealtimeInvalidation((event) => {
      if (event.domain === 'products' || event.domain === 'categories' || event.domain === 'brands') {
        void load(false);
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, [
    fetchProducts,
    debouncedSearch,
    selectedCategory,
    selectedBrand,
    selectedTier,
    queryFilter,
    queryCollection,
    minPrice,
    maxPrice,
    inStockOnly,
    sortBy,
    page,
  ]);

  const visibleCategories = categoriesList.filter((c) => c.isVisible);
  const matchedCategory =
    selectedCategory !== 'all' ? findMatchingCategory(visibleCategories, selectedCategory) : undefined;
  const selectCategoryValue = matchedCategory ? matchedCategory.slug : selectedCategory;
  const brands = ['all', ...brandsList.filter((b) => b.isActive).map((b) => b.name)];
  const activeTierLabel = getModelTierLabel(selectedTier);

  const resetFilters = () => {
    setSearchTerm('');
    setDebouncedSearch('');
    setSelectedCategory('all');
    setSelectedBrand('all');
    setSelectedTier('');
    setMinPrice('');
    setMaxPrice('');
    setInStockOnly(false);
    setSortBy('featured');
    setPage(1);
    setSearchParams({}, { replace: true });
  };

  const hasActiveFilters =
    selectedBrand !== 'all' ||
    selectedCategory !== 'all' ||
    Boolean(selectedTier) ||
    Boolean(debouncedSearch) ||
    Boolean(minPrice) ||
    Boolean(maxPrice) ||
    inStockOnly ||
    Boolean(queryFilter) ||
    Boolean(queryCollection) ||
    sortBy !== 'featured';

  return (
    <div className="min-h-screen py-12 sm:py-16 px-4 bg-[#FFFFFF] text-[#252525]">
      <div className="container-custom">
        {/* Minimal Editorial Page Header */}
        <div className="mb-10 pb-8 border-b border-[#E9E9E9] flex flex-col md:flex-row md:items-end md:justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-[#B5122A] mb-2">
              Saitronics Catalog
            </p>
            <h1 className="font-heading text-4xl sm:text-6xl font-black tracking-tight text-[#252525]">
              {activeTierLabel ||
                (queryFilter === 'audio' ? 'Audiophile Acoustics' : 'All Electronics')}
            </h1>
            <p className="text-sm sm:text-base mt-3 leading-relaxed text-[#666666]">
              Factory-sealed flagship, best-selling, newly launched, and premium devices with official warranty.
            </p>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            {compareCount > 0 && (
              <Link
                to="/compare"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[8px] bg-[#FFF1F2] text-[#B5122A] border border-[#B5122A]/20 text-xs font-bold hover:bg-[#B5122A] hover:text-white transition-colors"
              >
                <GitCompare className="w-3.5 h-3.5" /> Compare ({compareCount}/4)
              </Link>
            )}
            <p className="text-sm font-bold text-[#666666] tabular-nums">
              <span className="text-[#B5122A] font-black">{pagination.total}</span> Models Available
            </p>
          </div>
        </div>

        {/* Model Tier Quick-Filter Pills */}
        <div className="flex flex-wrap items-center gap-2 mb-5">
          <button
            type="button"
            onClick={() => {
              setSelectedTier('');
              setPage(1);
              updateUrlParams({ filter: '', page: 1 });
            }}
            className={`px-4 py-2 rounded-full text-xs font-bold border transition-all cursor-pointer ${
              selectedTier === ''
                ? 'bg-[#B5122A] text-white border-[#B5122A] shadow-xs'
                : 'bg-[#F7F7F7] text-[#252525] border-[#E9E9E9] hover:border-[#B5122A] hover:text-[#B5122A]'
            }`}
          >
            All Models
          </button>
          {MODEL_TIERS.map((tier) => {
            const active = selectedTier === tier.key;
            return (
              <button
                key={tier.key}
                type="button"
                onClick={() => {
                  const next = active ? '' : tier.key;
                  setSelectedTier(next);
                  setPage(1);
                  updateUrlParams({ filter: next, page: 1 });
                }}
                className={`px-4 py-2 rounded-full text-xs font-bold border transition-all cursor-pointer ${
                  active
                    ? 'bg-[#B5122A] text-white border-[#B5122A] shadow-xs'
                    : 'bg-[#F7F7F7] text-[#252525] border-[#E9E9E9] hover:border-[#B5122A] hover:text-[#B5122A]'
                }`}
              >
                {tier.label}
              </button>
            );
          })}
        </div>

        {/* Clean Search & Filter Row */}
        <div className="mb-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="relative sm:col-span-2">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#858585]" />
            <input
              type="text"
              placeholder="Search model, brand, specs..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(1);
                updateUrlParams({ search: e.target.value.trim(), page: 1 });
              }}
              className="w-full pl-11 pr-4 py-3 rounded-[8px] text-sm font-medium bg-[#F7F7F7] text-[#252525] placeholder-[#858585] border border-transparent focus:bg-white focus:border-[#B5122A] focus:outline-none transition-all"
            />
          </div>

          <select
            value={selectCategoryValue}
            onChange={(e) => {
              setSelectedCategory(e.target.value);
              setPage(1);
              updateUrlParams({ category: e.target.value, page: 1 });
            }}
            className="w-full px-3.5 py-3 rounded-[8px] text-sm font-bold bg-[#F7F7F7] text-[#252525] border border-transparent focus:border-[#B5122A] focus:outline-none cursor-pointer"
          >
            <option value="all">All Categories</option>
            {visibleCategories.map((c) => (
              <option key={c.id} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={selectedBrand}
            onChange={(e) => {
              setSelectedBrand(e.target.value);
              setPage(1);
              updateUrlParams({ brand: e.target.value, page: 1 });
            }}
            className="w-full px-3.5 py-3 rounded-[8px] text-sm font-bold bg-[#F7F7F7] text-[#252525] border border-transparent focus:border-[#B5122A] focus:outline-none cursor-pointer"
          >
            {brands.map((b) => (
              <option key={b} value={b} className="capitalize">
                {b === 'all' ? 'All Brands' : b}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2">
            <input
              type="number"
              min={0}
              placeholder="Min ₹"
              value={minPrice}
              onChange={(e) => {
                setMinPrice(e.target.value);
                setPage(1);
                updateUrlParams({ minPrice: e.target.value, page: 1 });
              }}
              className="w-1/2 px-3 py-3 rounded-[8px] text-sm font-medium bg-[#F7F7F7] text-[#252525] placeholder-[#858585] border border-transparent focus:bg-white focus:border-[#B5122A] focus:outline-none tabular-nums"
            />
            <input
              type="number"
              min={0}
              placeholder="Max ₹"
              value={maxPrice}
              onChange={(e) => {
                setMaxPrice(e.target.value);
                setPage(1);
                updateUrlParams({ maxPrice: e.target.value, page: 1 });
              }}
              className="w-1/2 px-3 py-3 rounded-[8px] text-sm font-medium bg-[#F7F7F7] text-[#252525] placeholder-[#858585] border border-transparent focus:bg-white focus:border-[#B5122A] focus:outline-none tabular-nums"
            />
          </div>

          <select
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value);
              setPage(1);
              updateUrlParams({ sort: e.target.value, page: 1 });
            }}
            className="w-full px-3.5 py-3 rounded-[8px] text-sm font-bold bg-[#F7F7F7] text-[#252525] border border-transparent focus:border-[#B5122A] focus:outline-none cursor-pointer"
          >
            <option value="featured">Featured Order</option>
            <option value="newest">Newest Arrivals</option>
            <option value="low-high">Price: Low to High</option>
            <option value="high-low">Price: High to Low</option>
            <option value="rating">Top Customer Rating</option>
          </select>
        </div>

        {/* Search Content Guardrail Banner */}
        {searchMeta?.blocked && (
          <div className="mb-4 px-4 py-3.5 rounded-[10px] bg-[#FFF1F2] border border-[#B5122A]/30 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs">
              <ShieldAlert className="w-4 h-4 text-[#B5122A] shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-[#B5122A]">Search Blocked by Content Guardrail</p>
                <p className="text-[#666666] mt-0.5">
                  {searchMeta.blockReason ||
                    'Please keep searches respectful and focused on smartphones, laptops, audio, and electronics.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setDebouncedSearch('');
                updateUrlParams({ search: '', page: 1 });
              }}
              className="px-3 py-1.5 rounded-[6px] bg-white border border-[#B5122A]/30 text-[11px] font-bold text-[#B5122A] hover:bg-[#B5122A] hover:text-white transition-colors cursor-pointer"
            >
              Clear Search
            </button>
          </div>
        )}

        {/* Smart Search Intent / Typo Feedback */}
        {searchMeta &&
          !searchMeta.blocked &&
          (searchMeta.didYouMean ||
            searchMeta.detectedCategory ||
            searchMeta.appliedMinPrice !== undefined ||
            searchMeta.appliedMaxPrice !== undefined) && (
            <div className="mb-4 px-4 py-2.5 rounded-[8px] bg-[#FFF8F8] border border-[#B5122A]/20 text-xs flex flex-wrap items-center gap-3">
              {searchMeta.didYouMean &&
                searchMeta.didYouMean.toLowerCase() !== searchMeta.rawQuery.toLowerCase() && (
                  <span>
                    Showing smart matches. Did you mean{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setSearchTerm(searchMeta.didYouMean!);
                        setDebouncedSearch(searchMeta.didYouMean!);
                        setPage(1);
                        updateUrlParams({ search: searchMeta.didYouMean!, page: 1 });
                      }}
                      className="font-bold text-[#B5122A] hover:underline cursor-pointer"
                    >
                      &ldquo;{searchMeta.didYouMean}&rdquo;
                    </button>
                    ?
                  </span>
                )}
              {(searchMeta.detectedCategory ||
                searchMeta.appliedMinPrice !== undefined ||
                searchMeta.appliedMaxPrice !== undefined) && (
                <span className="text-[#666666]">
                  Smart filters applied:
                  {searchMeta.detectedCategory && (
                    <strong className="text-[#252525] ml-1.5">{searchMeta.detectedCategory}</strong>
                  )}
                  {searchMeta.appliedMinPrice !== undefined && (
                    <strong className="text-[#252525] ml-1.5">
                      Min ₹{searchMeta.appliedMinPrice.toLocaleString('en-IN')}
                    </strong>
                  )}
                  {searchMeta.appliedMaxPrice !== undefined && (
                    <strong className="text-[#252525] ml-1.5">
                      Under ₹{searchMeta.appliedMaxPrice.toLocaleString('en-IN')}
                    </strong>
                  )}
                  {searchMeta.matchedConcepts &&
                    searchMeta.matchedConcepts[0]?.includes('•') && (
                      <strong className="text-[#B5122A] ml-2">
                        ({searchMeta.matchedConcepts[0]})
                      </strong>
                    )}
                </span>
              )}
            </div>
          )}

        {/* Availability Toggle & Active Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-8 text-xs text-[#666666]">
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="inline-flex items-center gap-2 font-bold text-[#252525] cursor-pointer select-none mr-1">
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => {
                  setInStockOnly(e.target.checked);
                  setPage(1);
                  updateUrlParams({ inStock: e.target.checked, page: 1 });
                }}
                className="w-4 h-4 accent-[#B5122A] rounded"
              />
              In Stock Only
            </label>

            {activeTierLabel && (
              <button
                type="button"
                onClick={() => {
                  setSelectedTier('');
                  updateUrlParams({ filter: '', page: 1 });
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[5px] bg-[#FFF1F2] text-[#B5122A] border border-[#B5122A]/20 font-semibold cursor-pointer"
              >
                {activeTierLabel} <X className="w-3 h-3" />
              </button>
            )}
            {selectedCategory !== 'all' && (
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('all');
                  updateUrlParams({ category: 'all', page: 1 });
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[5px] bg-[#FFF1F2] text-[#B5122A] border border-[#B5122A]/20 font-semibold capitalize cursor-pointer"
              >
                Category: {matchedCategory?.name || selectedCategory} <X className="w-3 h-3" />
              </button>
            )}
            {selectedBrand !== 'all' && (
              <button
                type="button"
                onClick={() => {
                  setSelectedBrand('all');
                  updateUrlParams({ brand: 'all', page: 1 });
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[5px] bg-[#FFF1F2] text-[#B5122A] border border-[#B5122A]/20 font-semibold cursor-pointer"
              >
                Brand: {selectedBrand} <X className="w-3 h-3" />
              </button>
            )}
            {debouncedSearch && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  setDebouncedSearch('');
                  updateUrlParams({ search: '', page: 1 });
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[5px] bg-[#FFF1F2] text-[#B5122A] border border-[#B5122A]/20 font-semibold cursor-pointer"
              >
                Query: &ldquo;{debouncedSearch}&rdquo; <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-semibold text-[#B5122A] hover:underline cursor-pointer"
            >
              Reset Filters
            </button>
          )}
        </div>

        {/* Product Cards Grid */}
        {loading ? (
          <ProductGridSkeleton count={8} />
        ) : loadError ? (
          <div className="text-center py-20 rounded-[8px] border border-[#C62828]/25 bg-[#FDECEC]">
            <p className="text-sm font-semibold text-[#C62828]">{loadError}</p>
            <button
              type="button"
              onClick={resetFilters}
              className="mt-4 btn-primary text-xs font-semibold"
            >
              Reset &amp; Retry
            </button>
          </div>
        ) : products.length === 0 ? (
          <div className="text-center py-20 rounded-[8px] border border-[#E9E9E9] bg-[#F7F7F7]">
            <p className="text-sm text-[#666666]">No electronics matched your search or filters.</p>
            <button
              type="button"
              onClick={resetFilters}
              className="mt-4 btn-primary text-xs font-semibold"
            >
              Clear All Filters
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
              {products.map((p) => (
                <ProductCard key={p.id} product={p} theme="light" />
              ))}
            </div>

            {pagination.totalPages > 1 && (
              <div className="mt-12 pt-8 border-t border-[#E9E9E9] flex items-center justify-between gap-4">
                <p className="text-xs font-bold text-[#666666] tabular-nums">
                  Page {pagination.page} of {pagination.totalPages} ({pagination.total} items)
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="px-3.5 py-2 rounded-[8px] border border-[#E5E5E5] text-xs font-bold text-[#252525] disabled:opacity-40 hover:border-[#B5122A] hover:text-[#B5122A] flex items-center gap-1 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" /> Previous
                  </button>
                  <button
                    type="button"
                    disabled={page >= pagination.totalPages}
                    onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                    className="px-3.5 py-2 rounded-[8px] border border-[#E5E5E5] text-xs font-bold text-[#252525] disabled:opacity-40 hover:border-[#B5122A] hover:text-[#B5122A] flex items-center gap-1 cursor-pointer"
                  >
                    Next <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default function ProductsPage() {
  return <ProductsContent />;
}
