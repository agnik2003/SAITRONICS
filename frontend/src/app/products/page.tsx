'use client';

import { useState, useMemo, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { Search } from 'lucide-react';
import ProductCard from '@/components/ui/ProductCard';
import { useProductStore } from '@/store/productStore';
import { useTaxonomyStore } from '@/store/taxonomyStore';

function ProductsContent() {
  const searchParams = useSearchParams();
  const querySearch = searchParams.get('search') || searchParams.get('q') || '';
  const queryCategory = searchParams.get('category') || 'all';
  const queryBrand = searchParams.get('brand') || 'all';

  const allProducts = useProductStore((state) => state.products);
  const productList = useMemo(() => {
    return allProducts.filter((p) => p.status !== 'draft' && p.status !== 'archived');
  }, [allProducts]);
  const categoriesList = useTaxonomyStore((state) => state.categories);
  const brandsList = useTaxonomyStore((state) => state.brands);

  const [searchTerm, setSearchTerm] = useState(querySearch);
  const [selectedCategory, setSelectedCategory] = useState(queryCategory);
  const [selectedBrand, setSelectedBrand] = useState(queryBrand);
  const [sortBy, setSortBy] = useState<'featured' | 'low-high' | 'high-low' | 'rating'>('featured');

  useEffect(() => {
    if (querySearch) setSearchTerm(querySearch);
    else setSearchTerm('');
    if (queryCategory) setSelectedCategory(queryCategory);
    if (queryBrand) setSelectedBrand(queryBrand);
  }, [querySearch, queryCategory, queryBrand]);

  const categories = ['all', ...categoriesList.filter((c) => c.isVisible).map((c) => c.slug)];
  const brands = ['all', ...brandsList.filter((b) => b.isActive).map((b) => b.name)];

  const filteredProducts = useMemo(() => {
    return productList.filter(p => {
      const matchSearch = p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          p.brand.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          p.shortDescription.toLowerCase().includes(searchTerm.toLowerCase());
      const matchCategory = selectedCategory === 'all' || p.category.toLowerCase() === selectedCategory.toLowerCase();
      const matchBrand = selectedBrand === 'all' || p.brand.toLowerCase() === selectedBrand.toLowerCase();
      return matchSearch && matchCategory && matchBrand;
    }).sort((a, b) => {
      if (sortBy === 'low-high') return a.price - b.price;
      if (sortBy === 'high-low') return b.price - a.price;
      if (sortBy === 'rating') return b.rating - a.rating;
      return 0;
    });
  }, [productList, searchTerm, selectedCategory, selectedBrand, sortBy]);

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
              All Electronics
            </h1>
            <p className="text-sm sm:text-base mt-3 leading-relaxed text-[#666666]">
              Factory-sealed flagship smartphones, workstations, audio, and fast-charging gear.
            </p>
          </div>

          <p className="text-sm font-bold text-[#666666] tabular-nums shrink-0">
            <span className="text-[#B5122A] font-black">{filteredProducts.length}</span> Models Available
          </p>
        </div>

        {/* Clean Unboxed Search & Filter Row */}
        <div className="mb-10 flex flex-col md:flex-row items-center gap-3">
          <div className="relative flex-1 w-full">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#858585]" />
            <input
              type="text"
              placeholder="Search model or brand..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="w-full pl-11 pr-4 py-3 rounded-[8px] text-sm font-medium bg-[#F7F7F7] text-[#252525] placeholder-[#858585] border border-transparent focus:bg-white focus:border-[#B5122A] focus:outline-none transition-all"
            />
          </div>

          <select
            value={selectedCategory}
            onChange={e => setSelectedCategory(e.target.value)}
            className="w-full md:w-auto px-4 py-3 rounded-[8px] text-sm font-bold bg-[#F7F7F7] text-[#252525] border border-transparent focus:border-[#B5122A] focus:outline-none cursor-pointer"
          >
            {categories.map(c => (
              <option key={c} value={c} className="capitalize">
                {c === 'all' ? 'All Categories' : c}
              </option>
            ))}
          </select>

          <select
            value={selectedBrand}
            onChange={e => setSelectedBrand(e.target.value)}
            className="w-full md:w-auto px-4 py-3 rounded-[8px] text-sm font-bold bg-[#F7F7F7] text-[#252525] border border-transparent focus:border-[#B5122A] focus:outline-none cursor-pointer"
          >
            {brands.map(b => (
              <option key={b} value={b} className="capitalize">
                {b === 'all' ? 'All Brands' : b}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={e => setSortBy(e.target.value as 'featured' | 'low-high' | 'high-low' | 'rating')}
            className="w-full md:w-auto px-4 py-3 rounded-[8px] text-sm font-bold bg-[#F7F7F7] text-[#252525] border border-transparent focus:border-[#B5122A] focus:outline-none cursor-pointer"
          >
            <option value="featured">Featured Order</option>
            <option value="low-high">Price: Low to High</option>
            <option value="high-low">Price: High to Low</option>
            <option value="rating">Top Customer Rating</option>
          </select>
        </div>

        {/* Active Brand / Search Pill Indicator */}
        {(selectedBrand !== 'all' || selectedCategory !== 'all' || searchTerm) && (
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6 text-xs text-[#666666]">
            <div className="flex flex-wrap items-center gap-2">
              <span>
                Showing <strong className="text-[#252525] tabular-nums">{filteredProducts.length}</strong> results
              </span>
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
              {searchTerm && (
                <span className="px-2.5 py-1 rounded-[5px] bg-[#FFF1F2] text-[#B5122A] border border-[#B5122A]/20 font-semibold">
                  Query: &ldquo;{searchTerm}&rdquo;
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => { setSearchTerm(''); setSelectedCategory('all'); setSelectedBrand('all'); }}
              className="text-xs font-semibold text-[#B5122A] hover:underline cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        )}

        {/* Product Cards Grid */}
        {filteredProducts.length === 0 ? (
          <div className="text-center py-20 rounded-[8px] border border-[#E9E9E9] bg-[#F7F7F7]">
            <p className="text-sm text-[#666666]">No electronics matched your search or filters.</p>
            <button
              type="button"
              onClick={() => { setSearchTerm(''); setSelectedCategory('all'); setSelectedBrand('all'); }}
              className="mt-4 btn-primary text-xs font-semibold"
            >
              Clear All Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
            {filteredProducts.map(p => (
              <ProductCard key={p.id} product={p} theme="light" />
            ))}
          </div>
        )}

      </div>
    </div>
  );
}

export default function ProductsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#FFFFFF] text-[#666666] p-12 text-center text-xs">Loading catalogue...</div>}>
      <ProductsContent />
    </Suspense>
  );
}
