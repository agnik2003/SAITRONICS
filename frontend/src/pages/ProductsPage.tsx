import { useState, useEffect } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, GitCompare, Search } from 'lucide-react';
import ProductCard from '@/components/ui/ProductCard';
import { PaginationMeta, useProductStore } from '@/store/productStore';
import { useTaxonomyStore } from '@/store/taxonomyStore';
import { useCompareStore } from '@/store/compareStore';
import { Product } from '@/types';

const PAGE_LIMIT = 12;

function ProductsContent() {
  const [searchParams, setSearchParams] = useSearchParams();
  const querySearch = searchParams.get('search') || searchParams.get('q') || '';
  const queryCategory = searchParams.get('category') || 'all';
  const queryBrand = searchParams.get('brand') || 'all';
  const queryFilter = searchParams.get('filter') || '';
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

  const [searchTerm, setSearchTerm] = useState(querySearch);
  const [debouncedSearch, setDebouncedSearch] = useState(querySearch);
  const [selectedCategory, setSelectedCategory] = useState(queryCategory);
  const [selectedBrand, setSelectedBrand] = useState(queryBrand);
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
    setMinPrice(queryMinPrice);
    setMaxPrice(queryMaxPrice);
    setInStockOnly(queryInStock);
    setSortBy(querySort);
    setPage(queryPage);
  }, [
    querySearch,
    queryCategory,
    queryBrand,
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

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const res = await fetchProducts(
          {
            search: debouncedSearch || undefined,
            category: selectedCategory !== 'all' ? selectedCategory : undefined,
            brand: selectedBrand !== 'all' ? selectedBrand : undefined,
            filter:
              queryFilter === 'new' ||
              queryFilter === 'featured' ||
              queryFilter === 'bestseller' ||
              queryFilter === 'audio'
                ? queryFilter
                : undefined,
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
      } catch {
        if (active) setProducts([]);
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();
    return () => {
      active = false;
    };
  }, [
    fetchProducts,
    debouncedSearch,
    selectedCategory,
    selectedBrand,
    queryFilter,
    minPrice,
    maxPrice,
    inStockOnly,
    sortBy,
    page,
  ]);

  const categories = ['all', ...categoriesList.filter((c) => c.isVisible).map((c) => c.slug)];
  const brands = ['all', ...brandsList.filter((b) => b.isActive).map((b) => b.name)];

  const resetFilters = () => {
    setSearchTerm('');
    setDebouncedSearch('');
    setSelectedCategory('all');
    setSelectedBrand('all');
    setMinPrice('');
    setMaxPrice('');
    setInStockOnly(false);
    setSortBy('featured');
    setPage(1);
    setSearchParams({});
  };

  const hasActiveFilters =
    selectedBrand !== 'all' ||
    selectedCategory !== 'all' ||
    Boolean(debouncedSearch) ||
    Boolean(minPrice) ||
    Boolean(maxPrice) ||
    inStockOnly ||
    Boolean(queryFilter);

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
              {queryFilter === 'new'
                ? 'New Arrivals'
                : queryFilter === 'bestseller'
                ? 'Best Sellers'
                : queryFilter === 'featured'
                ? 'Featured Devices'
                : 'All Electronics'}
            </h1>
            <p className="text-sm sm:text-base mt-3 leading-relaxed text-[#666666]">
              Factory-sealed flagship smartphones, workstations, audio, and fast-charging gear.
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
              }}
              className="w-full pl-11 pr-4 py-3 rounded-[8px] text-sm font-medium bg-[#F7F7F7] text-[#252525] placeholder-[#858585] border border-transparent focus:bg-white focus:border-[#B5122A] focus:outline-none transition-all"
            />
          </div>

          <select
            value={selectedCategory}
            onChange={(e) => {
              setSelectedCategory(e.target.value);
              setPage(1);
            }}
            className="w-full px-3.5 py-3 rounded-[8px] text-sm font-bold bg-[#F7F7F7] text-[#252525] border border-transparent focus:border-[#B5122A] focus:outline-none cursor-pointer"
          >
            {categories.map((c) => (
              <option key={c} value={c} className="capitalize">
                {c === 'all' ? 'All Categories' : c}
              </option>
            ))}
          </select>

          <select
            value={selectedBrand}
            onChange={(e) => {
              setSelectedBrand(e.target.value);
              setPage(1);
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
              }}
              className="w-1/2 px-3 py-3 rounded-[8px] text-sm font-medium bg-[#F7F7F7] text-[#252525] placeholder-[#858585] border border-transparent focus:bg-white focus:border-[#B5122A] focus:outline-none tabular-nums"
            />
          </div>

          <select
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value);
              setPage(1);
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

        {/* Availability Toggle & Active Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-8 text-xs text-[#666666]">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 font-bold text-[#252525] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => {
                  setInStockOnly(e.target.checked);
                  setPage(1);
                }}
                className="w-4 h-4 accent-[#B5122A] rounded"
              />
              In Stock Only
            </label>

            {selectedCategory !== 'all' && (
              <span className="px-2.5 py-1 rounded-[5px] bg-[#FFF1F2] text-[#B5122A] border border-[#B5122A]/20 font-semibold capitalize">
                Category: {selectedCategory}
              </span>
            )}
            {selectedBrand !== 'all' && (
              <span className="px-2.5 py-1 rounded-[5px] bg-[#FFF1F2] text-[#B5122A] border border-[#B5122A]/20 font-semibold">
                Brand: {selectedBrand}
              </span>
            )}
            {debouncedSearch && (
              <span className="px-2.5 py-1 rounded-[5px] bg-[#FFF1F2] text-[#B5122A] border border-[#B5122A]/20 font-semibold">
                Query: &ldquo;{debouncedSearch}&rdquo;
              </span>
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
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div
                key={idx}
                className="aspect-[3/4] rounded-[14px] bg-[#F7F7F7] animate-pulse"
              />
            ))}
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
