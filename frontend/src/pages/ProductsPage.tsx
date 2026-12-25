import { useState, useEffect, useMemo } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  GitCompare,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { checkSearchGuardrail } from '@/utils/searchGuardrail';
import ProductCard from '@/components/ui/ProductCard';
import { ProductGridSkeleton } from '@/components/ui/Loading';
import ProductFilterSidebar, {
  buildActiveFilterLabels,
  CatalogFilterState,
  EMPTY_CATALOG_FILTERS,
  parseFilterStateFromSearchParams,
} from '@/components/catalog/ProductFilterSidebar';
import SimilarProductsFallback from '@/components/catalog/SimilarProductsFallback';
import {
  CatalogFacets,
  PaginationMeta,
  SearchMeta,
  SimilarProductMatch,
  useProductStore,
} from '@/store/productStore';
import { useTaxonomyStore } from '@/store/taxonomyStore';
import { useCompareStore } from '@/store/compareStore';
import { useSiteContentStore } from '@/store/siteContentStore';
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

function serializeFiltersToParams(
  params: URLSearchParams,
  f: CatalogFilterState
) {
  if (f.brands.length > 0) params.set('brand', f.brands.join(','));
  if (f.minPrice !== undefined) params.set('minPrice', String(f.minPrice));
  if (f.maxPrice !== undefined) params.set('maxPrice', String(f.maxPrice));
  if (f.inStock) params.set('inStock', 'true');
  if (f.minRating !== undefined) params.set('minRating', String(f.minRating));
  if (f.minDiscount !== undefined) params.set('minDiscount', String(f.minDiscount));
  if (f.minCameraMp !== undefined) params.set('minCameraMp', String(f.minCameraMp));
  if (f.maxCameraMp !== undefined) params.set('maxCameraMp', String(f.maxCameraMp));
  if (f.minBatteryMah !== undefined) params.set('minBatteryMah', String(f.minBatteryMah));
  if (f.maxBatteryMah !== undefined) params.set('maxBatteryMah', String(f.maxBatteryMah));
  if (f.minBatteryHours !== undefined) params.set('minBatteryHours', String(f.minBatteryHours));
  if (f.minChargingW !== undefined) params.set('minChargingW', String(f.minChargingW));
  if (f.minWattage !== undefined) params.set('minWattage', String(f.minWattage));
  if (f.ram.length > 0) params.set('ram', f.ram.join(','));
  if (f.storage.length > 0) params.set('storage', f.storage.join(','));
  if (f.minRefreshRate !== undefined) params.set('minRefreshRate', String(f.minRefreshRate));
  if (f.processor.length > 0) params.set('processor', f.processor.join(','));
  if (f.displayType.length > 0) params.set('displayType', f.displayType.join(','));
  if (f.features.length > 0) params.set('features', f.features.join(','));
  if (f.audioType.length > 0) params.set('audioType', f.audioType.join(','));
}

function ProductsContent() {
  const [searchParams, setSearchParams] = useSearchParams();
  const querySearch = searchParams.get('search') || searchParams.get('q') || '';
  const queryCategory = searchParams.get('category') || 'all';
  const queryFilter = searchParams.get('filter') || '';
  const queryCollection = searchParams.get('collection') || '';
  const queryBanner = searchParams.get('banner') === 'top' ? 'top' : '';
  const querySort = searchParams.get('sort') || 'featured';
  const queryPage = Math.max(1, Number(searchParams.get('page') || 1));

  const parsedFilters = useMemo(
    () => parseFilterStateFromSearchParams(searchParams),
    [searchParams]
  );

  const fetchProducts = useProductStore((state) => state.fetchProducts);
  const categoriesList = useTaxonomyStore((state) => state.categories);
  const brandsList = useTaxonomyStore((state) => state.brands);
  const fetchPublicTaxonomy = useTaxonomyStore((state) => state.fetchPublicTaxonomy);
  const compareCount = useCompareStore((state) => state.slugs.length);
  const topBanner = useSiteContentStore((state) => state.content.topBanner);

  const [products, setProducts] = useState<Product[]>([]);
  const [facets, setFacets] = useState<CatalogFacets | undefined>(undefined);
  const [similarProducts, setSimilarProducts] = useState<SimilarProductMatch[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: PAGE_LIMIT,
    total: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [hasFetchedOnce, setHasFetchedOnce] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchMeta, setSearchMeta] = useState<SearchMeta | undefined>(undefined);

  const [searchTerm, setSearchTerm] = useState(querySearch);
  const [debouncedSearch, setDebouncedSearch] = useState(querySearch);
  const [selectedCategory, setSelectedCategory] = useState(queryCategory);
  const [selectedTier, setSelectedTier] = useState<ModelTierFilter | ''>(
    isModelTierFilter(queryFilter) ? queryFilter : ''
  );
  const [filters, setFilters] = useState<CatalogFilterState>(parsedFilters);
  const [sortBy, setSortBy] = useState(querySort);
  const [page, setPage] = useState(queryPage);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  useEffect(() => {
    if (categoriesList.length === 0 || brandsList.length === 0) {
      void fetchPublicTaxonomy();
    }
  }, [categoriesList.length, brandsList.length, fetchPublicTaxonomy]);

  useEffect(() => {
    setSearchTerm(querySearch);
    setDebouncedSearch(querySearch);
    setSelectedCategory(queryCategory);
    setSelectedTier(isModelTierFilter(queryFilter) ? queryFilter : '');
    setFilters(parsedFilters);
    setSortBy(querySort);
    setPage(queryPage);
  }, [querySearch, queryCategory, queryFilter, parsedFilters, querySort, queryPage]);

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
      filter: string;
      collection: string;
      sort: string;
      page: number;
      filters: CatalogFilterState;
    }>
  ) => {
    const nextSearch = overrides.search !== undefined ? overrides.search : searchTerm.trim();
    const nextCategory = overrides.category !== undefined ? overrides.category : selectedCategory;
    const nextFilter =
      overrides.filter !== undefined ? overrides.filter : selectedTier || (queryFilter === 'audio' ? 'audio' : '');
    const nextCollection =
      overrides.collection !== undefined ? overrides.collection : queryCollection;
    const nextBanner = queryBanner;
    const nextSort = overrides.sort !== undefined ? overrides.sort : sortBy;
    const nextPage = overrides.page !== undefined ? overrides.page : 1;
    const nextFilters = overrides.filters !== undefined ? overrides.filters : filters;

    const params = new URLSearchParams();
    if (nextSearch) params.set('search', nextSearch);
    if (nextCategory && nextCategory !== 'all') params.set('category', nextCategory);
    if (nextFilter) params.set('filter', nextFilter);
    if (nextCollection) params.set('collection', nextCollection);
    if (nextBanner) params.set('banner', nextBanner);
    serializeFiltersToParams(params, nextFilters);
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
        setSimilarProducts([]);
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
            brand: filters.brands.length > 0 ? filters.brands.join(',') : undefined,
            filter: effectiveFilter,
            collection: queryCollection || undefined,
            banner: queryBanner || undefined,
            minPrice: filters.minPrice,
            maxPrice: filters.maxPrice,
            inStock: filters.inStock ? true : undefined,
            minRating: filters.minRating,
            minDiscount: filters.minDiscount,
            minCameraMp: filters.minCameraMp,
            maxCameraMp: filters.maxCameraMp,
            minBatteryMah: filters.minBatteryMah,
            maxBatteryMah: filters.maxBatteryMah,
            minBatteryHours: filters.minBatteryHours,
            minChargingW: filters.minChargingW,
            minWattage: filters.minWattage,
            ram: filters.ram.length > 0 ? filters.ram.join(',') : undefined,
            storage: filters.storage.length > 0 ? filters.storage.join(',') : undefined,
            minRefreshRate: filters.minRefreshRate,
            processor: filters.processor.length > 0 ? filters.processor.join(',') : undefined,
            displayType: filters.displayType.length > 0 ? filters.displayType.join(',') : undefined,
            features: filters.features.length > 0 ? filters.features.join(',') : undefined,
            audioType: filters.audioType.length > 0 ? filters.audioType.join(',') : undefined,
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
        if (res.facets) setFacets(res.facets);
        setSimilarProducts(res.similarProducts || []);
      } catch (err) {
        if (active) {
          setProducts([]);
          setSimilarProducts([]);
          setLoadError(err instanceof Error ? err.message : 'Failed to load products');
        }
      } finally {
        if (active && showLoader) {
          setLoading(false);
          setHasFetchedOnce(true);
        }
      }
    };

    void load(true);
    const unsub = subscribeRealtimeInvalidation((event) => {
      if (
        event.domain === 'products' ||
        event.domain === 'categories' ||
        event.domain === 'brands' ||
        event.domain === 'cms'
      ) {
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
    selectedTier,
    queryFilter,
    queryCollection,
    queryBanner,
    filters,
    sortBy,
    page,
  ]);

  const visibleCategories = categoriesList.filter((c) => c.isVisible);
  const matchedCategory =
    selectedCategory !== 'all' ? findMatchingCategory(visibleCategories, selectedCategory) : undefined;
  const selectCategoryValue = matchedCategory ? matchedCategory.slug : selectedCategory;
  const activeBrands = brandsList.filter((b) => b.isActive).map((b) => b.name);
  const activeTierLabel = getModelTierLabel(selectedTier);

  const handleFiltersChange = (nextFilters: CatalogFilterState) => {
    setFilters(nextFilters);
    setPage(1);
    updateUrlParams({ filters: nextFilters, page: 1 });
  };

  const resetFilters = () => {
    setSearchTerm('');
    setDebouncedSearch('');
    setSelectedCategory('all');
    setSelectedTier('');
    setFilters(EMPTY_CATALOG_FILTERS);
    setSortBy('featured');
    setPage(1);
    setSearchParams({}, { replace: true });
  };

  const activeFilterLabels = useMemo(() => {
    const base = buildActiveFilterLabels(filters);
    if (activeTierLabel) base.unshift(activeTierLabel);
    if (selectedCategory !== 'all') {
      base.unshift(`Category: ${matchedCategory?.name || selectedCategory}`);
    }
    if (queryBanner === 'top') {
      base.unshift(`Campaign: ${topBanner?.title || topBanner?.badgeText || 'Top Banner'}`);
    }
    if (debouncedSearch) base.unshift(`Query: "${debouncedSearch}"`);
    return base;
  }, [
    filters,
    activeTierLabel,
    selectedCategory,
    matchedCategory?.name,
    queryBanner,
    topBanner?.title,
    topBanner?.badgeText,
    debouncedSearch,
  ]);

  const hasActiveFilters =
    activeFilterLabels.length > 0 ||
    Boolean(queryFilter) ||
    Boolean(queryCollection) ||
    Boolean(queryBanner) ||
    sortBy !== 'featured';
  const sidebarCategoryScope =
    selectedCategory !== 'all'
      ? selectedCategory
      : searchMeta?.detectedCategory || (queryFilter === 'audio' ? 'audio' : 'all');

  return (
    <div className="min-h-screen py-12 sm:py-16 px-4 bg-[#FFFFFF] text-[#252525]">
      <div className="container-custom">
        {/* Editorial Page Header */}
        <div className="mb-8 pb-6 border-b border-[#E9E9E9] flex flex-col md:flex-row md:items-end md:justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-[#B5122A] mb-2">
              {queryBanner === 'top'
                ? topBanner?.badgeText || 'Campaign Collection'
                : 'Saitronics Catalog'}
            </p>
            <h1 className="font-heading text-4xl sm:text-5xl font-black tracking-tight text-[#252525]">
              {queryBanner === 'top'
                ? topBanner?.title || 'Campaign Picks'
                : activeTierLabel ||
                  (queryFilter === 'audio' ? 'Audiophile Acoustics' : 'All Electronics')}
            </h1>
            <p className="text-sm sm:text-base mt-2.5 leading-relaxed text-[#666666]">
              {queryBanner === 'top' && topBanner?.subtitle
                ? topBanner.subtitle
                : 'Factory-sealed flagship, best-selling, newly launched, and premium devices with official warranty.'}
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

        {/* Top Campaign Banner Context Strip (when arrived by clicking Top Banner) */}
        {queryBanner === 'top' && (
          <div className="mb-6 p-4 rounded-[12px] bg-[#FFF8F8] border border-[#B5122A]/25 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              {topBanner?.image && (
                <img
                  src={topBanner.image}
                  alt={topBanner.title || 'Campaign'}
                  className="w-20 h-12 rounded-[8px] object-cover border border-[#E9E9E9] shrink-0"
                />
              )}
              <div className="min-w-0">
                <span className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#B5122A] block">
                  Banner Linked Products View
                </span>
                <p className="text-xs sm:text-sm font-bold text-[#252525] truncate">
                  Showing products curated for {topBanner?.title || topBanner?.badgeText || 'this campaign'} — filter by price, brand, or specs below.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={resetFilters}
              className="px-3.5 py-2 rounded-[8px] bg-white border border-[#B5122A]/30 text-xs font-bold text-[#B5122A] hover:bg-[#B5122A] hover:text-white transition-colors cursor-pointer shrink-0"
            >
              Show Full Catalog
            </button>
          </div>
        )}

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

        {/* Top Search, Category & Sort Bar */}
        <div className="mb-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          <div className="relative sm:col-span-2 lg:col-span-5">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#858585]" />
            <input
              type="text"
              placeholder="Search model, brand, camera MP, battery, specs..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(1);
                updateUrlParams({ search: e.target.value.trim(), page: 1 });
              }}
              className="w-full pl-11 pr-4 py-3 rounded-[8px] text-sm font-medium bg-[#F7F7F7] text-[#252525] placeholder-[#858585] border border-transparent focus:bg-white focus:border-[#B5122A] focus:outline-none transition-all"
            />
          </div>

          <div className="lg:col-span-3">
            <select
              value={selectCategoryValue}
              onChange={(e) => {
                const nextCat = e.target.value;
                // Reset price & category-specific spec filters when switching category so bounds snap to new category
                const nextFilters: CatalogFilterState = {
                  ...EMPTY_CATALOG_FILTERS,
                  inStock: filters.inStock,
                  brands: filters.brands,
                };
                setSelectedCategory(nextCat);
                setFilters(nextFilters);
                setPage(1);
                updateUrlParams({ category: nextCat, filters: nextFilters, page: 1 });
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
          </div>

          <div className="lg:col-span-2">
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

          {/* Mobile Filter Drawer Trigger */}
          <div className="lg:hidden">
            <button
              type="button"
              onClick={() => setMobileFilterOpen(true)}
              className="w-full py-3 px-4 rounded-[8px] bg-[#FFF1F2] border border-[#B5122A]/25 text-[#B5122A] text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span>Filters {activeFilterLabels.length > 0 ? `(${activeFilterLabels.length})` : ''}</span>
            </button>
          </div>

          <div className="hidden lg:flex lg:col-span-2 items-center justify-end">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="text-xs font-bold text-[#B5122A] hover:underline cursor-pointer"
              >
                Reset All Filters
              </button>
            )}
          </div>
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

        {/* Active Filter Chips Row */}
        {activeFilterLabels.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 mb-6 text-xs">
            <span className="font-bold text-[#666666] mr-1">Active Filters:</span>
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
            {buildActiveFilterLabels(filters).map((lbl) => (
              <span
                key={lbl}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[5px] bg-[#F7F7F7] text-[#252525] border border-[#E9E9E9] font-semibold"
              >
                {lbl}
              </span>
            ))}
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-bold text-[#B5122A] hover:underline ml-2 cursor-pointer"
            >
              Clear All
            </button>
          </div>
        )}

        {/* Main 2-Column Myntra-Style Catalog Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Desktop Left Filter Sidebar */}
          <div className="hidden lg:block lg:col-span-3">
            <ProductFilterSidebar
              categoryScope={sidebarCategoryScope}
              facets={facets}
              filters={filters}
              onChange={handleFiltersChange}
              onReset={resetFilters}
              availableBrands={activeBrands}
            />
          </div>

          {/* Right Product Results Grid */}
          <div className="lg:col-span-9 min-w-0 relative">
            {loading && !hasFetchedOnce ? (
              <ProductGridSkeleton count={6} />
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
              <div className={`transition-opacity duration-200 ${loading ? 'opacity-55 pointer-events-none' : 'opacity-100'}`}>
                <SimilarProductsFallback
                  similarProducts={similarProducts}
                  activeFilterLabels={activeFilterLabels}
                  onResetFilters={resetFilters}
                  scopeLabel={matchedCategory?.name || 'All Electronics'}
                />
              </div>
            ) : (
              <div className={`transition-opacity duration-200 ${loading ? 'opacity-55 pointer-events-none' : 'opacity-100'}`}>
                {loading && (
                  <div className="mb-4 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FFF1F2] border border-[#B5122A]/20 text-[11px] font-bold text-[#B5122A]">
                    <span className="w-2 h-2 rounded-full bg-[#B5122A] animate-ping" />
                    Updating results...
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-7">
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
                        onClick={() => {
                          const next = Math.max(1, page - 1);
                          setPage(next);
                          updateUrlParams({ page: next });
                        }}
                        className="px-3.5 py-2 rounded-[8px] border border-[#E5E5E5] text-xs font-bold text-[#252525] disabled:opacity-40 hover:border-[#B5122A] hover:text-[#B5122A] flex items-center gap-1 cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" /> Previous
                      </button>
                      <button
                        type="button"
                        disabled={page >= pagination.totalPages}
                        onClick={() => {
                          const next = Math.min(pagination.totalPages, page + 1);
                          setPage(next);
                          updateUrlParams({ page: next });
                        }}
                        className="px-3.5 py-2 rounded-[8px] border border-[#E5E5E5] text-xs font-bold text-[#252525] disabled:opacity-40 hover:border-[#B5122A] hover:text-[#B5122A] flex items-center gap-1 cursor-pointer"
                      >
                        Next <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Slide-Over Filter Drawer */}
      {mobileFilterOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            onClick={() => setMobileFilterOpen(false)}
            className="fixed inset-0 bg-black/45 backdrop-blur-xs"
          />
          <div className="relative w-full max-w-sm bg-white h-full z-10 shadow-2xl animate-in slide-in-from-left duration-200">
            <ProductFilterSidebar
              categoryScope={sidebarCategoryScope}
              facets={facets}
              filters={filters}
              onChange={handleFiltersChange}
              onReset={resetFilters}
              availableBrands={activeBrands}
              isMobileDrawer={true}
              onCloseMobile={() => setMobileFilterOpen(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
}

export default function ProductsPage() {
  return <ProductsContent />;
}
