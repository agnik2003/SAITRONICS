import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ChevronLeft, ChevronRight, Search, ShieldAlert, X } from 'lucide-react';
import { checkSearchGuardrail } from '@/utils/searchGuardrail';
import ProductCard from '@/components/ui/ProductCard';
import { ProductGridSkeleton } from '@/components/ui/Loading';
import { PaginationMeta, SearchMeta, useProductStore } from '@/store/productStore';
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
  accessories: {
    title: 'GaN Power & Essentials',
    subtitle: 'Ultra-Fast Desktop Hubs',
    description:
      'Anker GaNPrime multi-port charging stations and premium cables designed for reliable high-wattage power.',
  },
};

export default function CategoryPage() {
  const { category = '' } = useParams<{ category: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const catKey = category.toLowerCase();

  const categories = useTaxonomyStore((state) => state.categories);
  const brandsList = useTaxonomyStore((state) => state.brands);
  const fetchPublicTaxonomy = useTaxonomyStore((state) => state.fetchPublicTaxonomy);
  const fetchProducts = useProductStore((state) => state.fetchProducts);

  const queryFilter = searchParams.get('filter') || '';
  const queryBrand = searchParams.get('brand') || 'all';
  const querySearch = searchParams.get('search') || searchParams.get('q') || '';
  const queryMinPrice = searchParams.get('minPrice') || '';
  const queryMaxPrice = searchParams.get('maxPrice') || '';
  const queryInStock = searchParams.get('inStock') === 'true';
  const querySort = searchParams.get('sort') || 'featured';
  const queryPage = Math.max(1, Number(searchParams.get('page') || 1));

  const [selectedTier, setSelectedTier] = useState<ModelTierFilter | ''>(
    isModelTierFilter(queryFilter) ? queryFilter : ''
  );
  const [selectedBrand, setSelectedBrand] = useState(queryBrand);
  const [searchTerm, setSearchTerm] = useState(querySearch);
  const [debouncedSearch, setDebouncedSearch] = useState(querySearch);
  const [minPrice, setMinPrice] = useState(queryMinPrice);
  const [maxPrice, setMaxPrice] = useState(queryMaxPrice);
  const [inStockOnly, setInStockOnly] = useState(queryInStock);
  const [sortBy, setSortBy] = useState(querySort);
  const [page, setPage] = useState(queryPage);

  const [categoryProducts, setCategoryProducts] = useState<Product[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: PAGE_LIMIT,
    total: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [searchMeta, setSearchMeta] = useState<SearchMeta | undefined>(undefined);

  useEffect(() => {
    if (categories.length === 0 || brandsList.length === 0) {
      void fetchPublicTaxonomy();
    }
  }, [categories.length, brandsList.length, fetchPublicTaxonomy]);

  useEffect(() => {
    setSelectedTier(isModelTierFilter(queryFilter) ? queryFilter : '');
    setSelectedBrand(queryBrand);
    setSearchTerm(querySearch);
    setDebouncedSearch(querySearch);
    setMinPrice(queryMinPrice);
    setMaxPrice(queryMaxPrice);
    setInStockOnly(queryInStock);
    setSortBy(querySort);
    setPage(queryPage);
  }, [
    catKey,
    queryFilter,
    queryBrand,
    querySearch,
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
      filter: string;
      brand: string;
      search: string;
      minPrice: string;
      maxPrice: string;
      inStock: boolean;
      sort: string;
      page: number;
    }>
  ) => {
    const nextFilter = overrides.filter !== undefined ? overrides.filter : selectedTier;
    const nextBrand = overrides.brand !== undefined ? overrides.brand : selectedBrand;
    const nextSearch = overrides.search !== undefined ? overrides.search : searchTerm.trim();
    const nextMin = overrides.minPrice !== undefined ? overrides.minPrice : minPrice;
    const nextMax = overrides.maxPrice !== undefined ? overrides.maxPrice : maxPrice;
    const nextInStock = overrides.inStock !== undefined ? overrides.inStock : inStockOnly;
    const nextSort = overrides.sort !== undefined ? overrides.sort : sortBy;
    const nextPage = overrides.page !== undefined ? overrides.page : 1;

    const params = new URLSearchParams();
    if (nextFilter) params.set('filter', nextFilter);
    if (nextBrand && nextBrand !== 'all') params.set('brand', nextBrand);
    if (nextSearch) params.set('search', nextSearch);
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
        setCategoryProducts([]);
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
          brand: selectedBrand !== 'all' ? selectedBrand : undefined,
          filter: selectedTier || undefined,
          minPrice: minPrice ? Number(minPrice) : undefined,
          maxPrice: maxPrice ? Number(maxPrice) : undefined,
          inStock: inStockOnly ? true : undefined,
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
        })
        .catch(() => {
          if (active) {
            setCategoryProducts([]);
          }
        })
        .finally(() => {
          if (active && showLoader) setLoading(false);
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
    selectedBrand,
    selectedTier,
    minPrice,
    maxPrice,
    inStockOnly,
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

  const brands = ['all', ...brandsList.filter((b) => b.isActive).map((b) => b.name)];

  const hasActiveFilters =
    Boolean(selectedTier) ||
    selectedBrand !== 'all' ||
    Boolean(debouncedSearch) ||
    Boolean(minPrice) ||
    Boolean(maxPrice) ||
    inStockOnly ||
    sortBy !== 'featured';

  const resetFilters = () => {
    setSelectedTier('');
    setSelectedBrand('all');
    setSearchTerm('');
    setDebouncedSearch('');
    setMinPrice('');
    setMaxPrice('');
    setInStockOnly(false);
    setSortBy('featured');
    setPage(1);
    setSearchParams({}, { replace: true });
  };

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
        <div className="mb-8 pb-8 border-b border-[#E9E9E9] flex flex-col md:flex-row md:items-end md:justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-[#B5122A] mb-2">
              {meta.subtitle}
            </p>
            <h1 className="font-heading text-3xl sm:text-5xl font-black text-[#252525] tracking-tight">
              {meta.title}
            </h1>
            <p className="text-sm sm:text-base text-[#666666] mt-3 leading-relaxed">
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

        {/* Full Filtration Row */}
        <div className="mb-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative sm:col-span-2">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#858585]" />
            <input
              type="text"
              placeholder={`Search within ${baseTitle.toLowerCase()}...`}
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
            value={selectedBrand}
            onChange={(e) => {
              setSelectedBrand(e.target.value);
              setPage(1);
              updateUrlParams({ brand: e.target.value, page: 1 });
            }}
            className="w-full px-3.5 py-3 rounded-[8px] text-sm font-bold bg-[#F7F7F7] text-[#252525] border border-transparent focus:border-[#B5122A] focus:outline-none cursor-pointer"
          >
            {brands.map((b) => (
              <option key={b} value={b}>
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

        {/* Availability Toggle & Active Filter Chips */}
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

        {/* Products Grid */}
        {loading ? (
          <ProductGridSkeleton count={4} />
        ) : categoryProducts.length === 0 ? (
          <div className="text-center py-20 rounded-[12px] bg-[#F7F7F7] border border-[#E9E9E9]">
            <p className="text-sm text-[#666666]">
              No models matched your active filters in {baseTitle}.
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="btn-primary text-xs font-bold cursor-pointer"
                >
                  Clear Category Filters
                </button>
              )}
              <Link
                to="/products"
                className="px-4 py-2.5 rounded-[8px] border border-[#E9E9E9] bg-white text-xs font-bold text-[#252525] hover:border-[#B5122A] hover:text-[#B5122A] inline-flex items-center gap-2"
              >
                <ArrowLeft className="w-4 h-4" /> Browse All Products
              </Link>
            </div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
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
          </>
        )}
      </div>
    </div>
  );
}
