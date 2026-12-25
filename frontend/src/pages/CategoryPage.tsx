import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Search, ShieldAlert, SlidersHorizontal, X } from 'lucide-react';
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
import { subscribeRealtimeInvalidation } from '@/store/syncEngine';
import { Product } from '@/types';
import {
  expandCategoryAliases,
  findMatchingCategory,
  getModelTierLabel,
  isModelTierFilter,
  MODEL_TIERS,
  ModelTierFilter,
} from '@/utils/category';

const PAGE_LIMIT = 12;

const categoryMeta: Record<string, { title: string; subtitle: string; description: string }> = {
  smartphones: {
    title: 'Smartphones',
    subtitle: 'Flagship, Most Selling, Newly Launched & Premium Models',
    description:
      'Explore factory-sealed smartphones curated across flagship benchmarks, best sellers, newly launched releases, and ultra-premium editions.',
  },
  iphones: {
    title: 'Apple iPhones',
    subtitle: 'Titanium. Pro Performance.',
    description:
      'Official factory-sealed Apple iPhones with ProMotion displays and titanium craftsmanship.',
  },
  'android-phones': {
    title: 'Android Flagships',
    subtitle: 'AI, 200MP Cameras & Fast Charging',
    description:
      'Flagship Android devices featuring flagship silicon, Hasselblad & Leica optics, and ultra-fast charging.',
  },
  laptops: {
    title: 'Laptops & Workstations',
    subtitle: 'Power for Creators & Professionals',
    description:
      'Liquid Retina XDR MacBooks and OLED Windows creator workstations engineered for uncompromised productivity.',
  },
  tablets: {
    title: 'Tablets & Touch Displays',
    subtitle: 'Ultra-thin Tandem OLED',
    description:
      'Next-generation M4 iPad Pros and premium creative tablets with stylus precision and all-day battery.',
  },
  smartwatches: {
    title: 'Smartwatches & Wearables',
    subtitle: 'Titanium, Sapphire & Wellness',
    description:
      'High-altitude adventure watches and AI health monitors with dual-frequency GPS and sapphire crystal.',
  },
  audio: {
    title: 'Audiophile Sound & Acoustics',
    subtitle: 'Dual-Processor ANC & Spatial Sound',
    description:
      'Industry-leading noise cancellation headphones, wireless earbuds, and room-filling Marshall stereo sound.',
  },
  earbuds: {
    title: 'True Wireless Earbuds',
    subtitle: 'Active Noise Cancellation & Spatial Audio',
    description:
      'Precision wireless earbuds with adaptive transparency, LDAC hi-res codecs, and all-day pocket charging cases.',
  },
  speakers: {
    title: 'Speakers & Home Acoustics',
    subtitle: 'Marshall Heritage & Multi-Directional Audio',
    description:
      'High-wattage stereo and portable Bluetooth speakers engineered for deep bass and room-filling clarity.',
  },
  accessories: {
    title: 'GaN Power & Essentials',
    subtitle: 'Ultra-Fast Desktop Hubs',
    description:
      'Anker GaNPrime multi-port charging stations and premium cables designed for reliable high-wattage power.',
  },
};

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

export default function CategoryPage() {
  const { category = '' } = useParams<{ category: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const catKey = category.toLowerCase();

  const categories = useTaxonomyStore((state) => state.categories);
  const brandsList = useTaxonomyStore((state) => state.brands);
  const fetchPublicTaxonomy = useTaxonomyStore((state) => state.fetchPublicTaxonomy);
  const fetchProducts = useProductStore((state) => state.fetchProducts);

  const queryFilter = searchParams.get('filter') || '';
  const querySearch = searchParams.get('search') || searchParams.get('q') || '';
  const querySort = searchParams.get('sort') || 'featured';
  const queryPage = Math.max(1, Number(searchParams.get('page') || 1));

  const parsedFilters = useMemo(
    () => parseFilterStateFromSearchParams(searchParams),
    [searchParams]
  );

  const [selectedTier, setSelectedTier] = useState<ModelTierFilter | ''>(
    isModelTierFilter(queryFilter) ? queryFilter : ''
  );
  const [searchTerm, setSearchTerm] = useState(querySearch);
  const [debouncedSearch, setDebouncedSearch] = useState(querySearch);
  const [filters, setFilters] = useState<CatalogFilterState>(parsedFilters);
  const [sortBy, setSortBy] = useState(querySort);
  const [page, setPage] = useState(queryPage);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  const [categoryProducts, setCategoryProducts] = useState<Product[]>([]);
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
  const [searchMeta, setSearchMeta] = useState<SearchMeta | undefined>(undefined);

  useEffect(() => {
    if (categories.length === 0 || brandsList.length === 0) {
      void fetchPublicTaxonomy();
    }
  }, [categories.length, brandsList.length, fetchPublicTaxonomy]);

  useEffect(() => {
    setSelectedTier(isModelTierFilter(queryFilter) ? queryFilter : '');
    setSearchTerm(querySearch);
    setDebouncedSearch(querySearch);
    setFilters(parsedFilters);
    setSortBy(querySort);
    setPage(queryPage);
  }, [catKey, queryFilter, querySearch, parsedFilters, querySort, queryPage]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const updateUrlParams = (
    overrides: Partial<{
      filter: string;
      search: string;
      sort: string;
      page: number;
      filters: CatalogFilterState;
    }>
  ) => {
    const nextFilter = overrides.filter !== undefined ? overrides.filter : selectedTier;
    const nextSearch = overrides.search !== undefined ? overrides.search : searchTerm.trim();
    const nextSort = overrides.sort !== undefined ? overrides.sort : sortBy;
    const nextPage = overrides.page !== undefined ? overrides.page : 1;
    const nextFilters = overrides.filters !== undefined ? overrides.filters : filters;

    const params = new URLSearchParams();
    if (nextFilter) params.set('filter', nextFilter);
    if (nextSearch) params.set('search', nextSearch);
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
        setCategoryProducts([]);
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
    const load = (showLoader: boolean) => {
      if (showLoader) setLoading(true);
      fetchProducts(
        {
          category: catKey,
          search: debouncedSearch || undefined,
          brand: filters.brands.length > 0 ? filters.brands.join(',') : undefined,
          filter: selectedTier || undefined,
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
      )
        .then((res) => {
          if (!active) return;
          setCategoryProducts(res.products);
          setPagination(res.pagination);
          setSearchMeta(res.searchMeta);
          if (res.facets) setFacets(res.facets);
          setSimilarProducts(res.similarProducts || []);
        })
        .catch(() => {
          if (active) {
            setCategoryProducts([]);
            setSimilarProducts([]);
          }
        })
        .finally(() => {
          if (active && showLoader) {
            setLoading(false);
            setHasFetchedOnce(true);
          }
        });
    };

    load(true);
    const unsub = subscribeRealtimeInvalidation((event) => {
      if (event.domain === 'products' || event.domain === 'categories' || event.domain === 'brands') {
        load(false);
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, [
    catKey,
    debouncedSearch,
    selectedTier,
    filters,
    sortBy,
    page,
    fetchProducts,
  ]);

  const liveCat = findMatchingCategory(categories, catKey);
  const matchedMeta =
    categoryMeta[catKey] ||
    expandCategoryAliases(catKey)
      .map((alias) => categoryMeta[alias])
      .find(Boolean);

  const baseTitle = matchedMeta?.title || liveCat?.name || category.toUpperCase();
  const activeTierLabel = getModelTierLabel(selectedTier);
  const activeTierObj = MODEL_TIERS.find((t) => t.key === selectedTier);

  const meta = {
    title: activeTierLabel ? `${baseTitle} — ${activeTierLabel}` : baseTitle,
    subtitle:
      activeTierObj?.shortDesc ||
      matchedMeta?.subtitle ||
      'Saitronics Curated Electronics',
    description:
      liveCat?.description?.trim() ||
      matchedMeta?.description ||
      `Explore verified ${liveCat?.name || category} models with official warranty.`,
  };

  useEffect(() => {
    document.title = `${meta.title} | Saitronics Premium Electronics`;
  }, [meta.title]);

  const activeBrands = brandsList.filter((b) => b.isActive).map((b) => b.name);

  const handleFiltersChange = (nextFilters: CatalogFilterState) => {
    setFilters(nextFilters);
    setPage(1);
    updateUrlParams({ filters: nextFilters, page: 1 });
  };

  const resetFilters = () => {
    setSelectedTier('');
    setSearchTerm('');
    setDebouncedSearch('');
    setFilters(EMPTY_CATALOG_FILTERS);
    setSortBy('featured');
    setPage(1);
    setSearchParams({}, { replace: true });
  };

  const activeFilterLabels = useMemo(() => {
    const base = buildActiveFilterLabels(filters);
    if (activeTierLabel) base.unshift(activeTierLabel);
    if (debouncedSearch) base.unshift(`Query: "${debouncedSearch}"`);
    return base;
  }, [filters, activeTierLabel, debouncedSearch]);

  const hasActiveFilters = activeFilterLabels.length > 0 || sortBy !== 'featured';

  return (
    <div className="bg-[#FFFFFF] text-[#252525] min-h-screen py-12 sm:py-16 px-4">
      <div className="container-custom">
        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-xs font-semibold text-[#858585] mb-6">
          <Link to="/" className="hover:text-[#B5122A] transition-colors">
            Home
          </Link>
          <span>/</span>
          <Link to="/products" className="hover:text-[#B5122A] transition-colors">
            Categories
          </Link>
          <span>/</span>
          <Link
            to={`/category/${catKey}`}
            onClick={() => updateUrlParams({ filter: '', page: 1 })}
            className="hover:text-[#B5122A] transition-colors capitalize"
          >
            {baseTitle}
          </Link>
          {activeTierLabel && (
            <>
              <span>/</span>
              <span className="text-[#B5122A]">{activeTierLabel}</span>
            </>
          )}
        </div>

        {/* Editorial Header */}
        <div className="mb-8 pb-6 border-b border-[#E9E9E9] flex flex-col md:flex-row md:items-end md:justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-[#B5122A] mb-2">
              {meta.subtitle}
            </p>
            <h1 className="font-heading text-3xl sm:text-5xl font-black text-[#252525] tracking-tight">
              {meta.title}
            </h1>
            <p className="text-sm sm:text-base text-[#666666] mt-2.5 leading-relaxed">
              {meta.description}
            </p>
          </div>

          <p className="text-sm font-bold text-[#666666] tabular-nums shrink-0">
            <span className="text-[#B5122A] font-black">{pagination.total}</span> Verified{' '}
            {pagination.total === 1 ? 'Model' : 'Models'}
          </p>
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

        {/* Search & Sort Top Row */}
        <div className="mb-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          <div className="relative sm:col-span-2 lg:col-span-7">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#858585]" />
            <input
              type="text"
              placeholder={`Search within ${baseTitle.toLowerCase()} (model, camera MP, battery, chip)...`}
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
              {(searchMeta.appliedMinPrice !== undefined ||
                searchMeta.appliedMaxPrice !== undefined) && (
                <span className="text-[#666666]">
                  Price intent detected:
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
                </span>
              )}
            </div>
          )}

        {/* Active Filter Chips */}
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

        {/* 2-Column Myntra-Style Catalog Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Desktop Sidebar */}
          <div className="hidden lg:block lg:col-span-3">
            <ProductFilterSidebar
              categoryScope={catKey}
              facets={facets}
              filters={filters}
              onChange={handleFiltersChange}
              onReset={resetFilters}
              availableBrands={activeBrands}
            />
          </div>

          {/* Right Product Results */}
          <div className="lg:col-span-9 min-w-0 relative">
            {loading && !hasFetchedOnce ? (
              <ProductGridSkeleton count={6} />
            ) : categoryProducts.length === 0 ? (
              <div className={`transition-opacity duration-200 ${loading ? 'opacity-55 pointer-events-none' : 'opacity-100'}`}>
                <SimilarProductsFallback
                  similarProducts={similarProducts}
                  activeFilterLabels={activeFilterLabels}
                  onResetFilters={resetFilters}
                  scopeLabel={baseTitle}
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
                  {categoryProducts.map((product) => (
                    <ProductCard key={product.id} product={product} theme="light" />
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
              categoryScope={catKey}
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
