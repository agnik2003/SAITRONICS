import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Plus, Search, Edit3, Copy, Trash2,
  ExternalLink, CheckSquare, Square,
  ChevronLeft, ChevronRight
} from 'lucide-react';
import { Product } from '@/types';
import { useProductStore } from '@/store/productStore';
import { useTaxonomyStore } from '@/store/taxonomyStore';
import { useOrderStore } from '@/store/orderStore';
import toast from 'react-hot-toast';

interface ProductsTabProps {
  onOpenEditor: (product?: Product) => void;
  searchTerm: string;
}

export default function ProductsTab({ onOpenEditor, searchTerm: globalSearch }: ProductsTabProps) {
  const products = useProductStore((state) => state.products);
  const deleteProduct = useProductStore((state) => state.deleteProduct);
  const updateProduct = useProductStore((state) => state.updateProduct);
  const duplicateProduct = useProductStore((state) => state.duplicateProduct);
  const bulkUpdateStatus = useProductStore((state) => state.bulkUpdateStatus);
  const bulkDelete = useProductStore((state) => state.bulkDelete);

  const categories = useTaxonomyStore((state) => state.categories);
  const brands = useTaxonomyStore((state) => state.brands);
  const orders = useOrderStore((state) => state.orders);

  const [localSearch, setLocalSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [brandFilter, setBrandFilter] = useState('all');
  const [stockFilter, setStockFilter] = useState<'all' | 'in_stock' | 'low_stock' | 'out_of_stock'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft' | 'archived'>('all');
  const [sortBy, setSortBy] = useState<'name_asc' | 'price_asc' | 'price_desc' | 'stock_asc' | 'stock_desc'>('name_asc');

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  const query = (localSearch || globalSearch).toLowerCase().trim();

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (query && !p.name.toLowerCase().includes(query) && !p.brand.toLowerCase().includes(query) && !p.slug.toLowerCase().includes(query)) {
        return false;
      }
      if (categoryFilter !== 'all' && p.category !== categoryFilter) {
        return false;
      }
      if (brandFilter !== 'all' && p.brand.toLowerCase() !== brandFilter.toLowerCase()) {
        return false;
      }
      if (stockFilter === 'out_of_stock' && p.stockCount > 0) return false;
      if (stockFilter === 'low_stock' && (p.stockCount === 0 || p.stockCount > (p.lowStockThreshold || 5))) return false;
      if (stockFilter === 'in_stock' && p.stockCount === 0) return false;
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      return true;
    }).sort((a, b) => {
      if (sortBy === 'name_asc') return a.name.localeCompare(b.name);
      if (sortBy === 'price_asc') return a.price - b.price;
      if (sortBy === 'price_desc') return b.price - a.price;
      if (sortBy === 'stock_asc') return a.stockCount - b.stockCount;
      if (sortBy === 'stock_desc') return b.stockCount - a.stockCount;
      return 0;
    });
  }, [products, query, categoryFilter, brandFilter, stockFilter, statusFilter, sortBy]);

  const totalPages = Math.ceil(filteredProducts.length / itemsPerPage) || 1;
  const paginatedProducts = filteredProducts.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const handleSelectAll = () => {
    if (selectedIds.length === paginatedProducts.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(paginatedProducts.map((p) => p.id));
    }
  };

  const handleToggleSelect = (id: string) => {
    if (selectedIds.includes(id)) {
      setSelectedIds(selectedIds.filter((item) => item !== id));
    } else {
      setSelectedIds([...selectedIds, id]);
    }
  };

  const handleBulkPublish = async () => {
    try {
      const count = selectedIds.length;
      await bulkUpdateStatus(selectedIds, 'published');
      toast.success(`Published ${count} devices.`);
      setSelectedIds([]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to publish products');
    }
  };

  const handleBulkUnpublish = async () => {
    try {
      const count = selectedIds.length;
      await bulkUpdateStatus(selectedIds, 'draft');
      toast.success(`Unpublished ${count} devices.`);
      setSelectedIds([]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to unpublish products');
    }
  };

  const handleBulkDelete = async () => {
    if (confirm(`Are you sure you want to delete ${selectedIds.length} selected devices?`)) {
      try {
        const count = selectedIds.length;
        await bulkDelete(selectedIds);
        toast.success(`Deleted ${count} devices.`);
        setSelectedIds([]);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Failed to delete products');
      }
    }
  };

  const handleDuplicate = async (id: string) => {
    try {
      await duplicateProduct(id);
      toast.success('Device cloned as draft with updated slug.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to duplicate product');
    }
  };

  const handleDeleteSingle = async (product: Product) => {
    const isInOrders = orders.some((o) =>
      o.items.some((it) => it.product.id === product.id || it.product.slug === product.slug)
    );

    try {
      if (isInOrders) {
        if (
          confirm(
            `Notice: "${product.name}" appears in past customer orders. To preserve historical receipt data, it will be safely Archived instead of permanently removed. Proceed?`
          )
        ) {
          await updateProduct(product.id, { status: 'archived' });
          toast.success(`Product ${product.name} archived.`);
        }
      } else if (confirm(`Permanently remove ${product.name} from showroom inventory?`)) {
        await deleteProduct(product.id);
        toast.success(`${product.name} removed.`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update product');
    }
  };

  return (
    <div className="space-y-4">
      {/* Action Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-[10px] bg-white border border-[#E9E9E9] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div>
          <h2 className="text-base font-bold text-[#252525] tracking-tight">
            Product Catalogue Matrix
          </h2>
          <p className="text-xs text-[#666666]">
            {filteredProducts.length} of {products.length} products listed
          </p>
        </div>

        <button
          type="button"
          onClick={() => onOpenEditor()}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[6px] bg-[#B5122A] hover:bg-[#8F1024] text-white text-xs font-semibold tracking-wide transition-all shadow-sm self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add New Product</span>
        </button>
      </div>

      {/* Filter Bar */}
      <div className="p-4 rounded-[10px] bg-white border border-[#E9E9E9] space-y-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5">
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-[#858585]">
              <Search className="w-3.5 h-3.5" />
            </div>
            <input
              type="text"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Filter by name..."
              className="w-full bg-[#F7F7F7] border border-[#E9E9E9] rounded-[6px] pl-8 pr-2.5 py-2 text-xs text-[#252525] placeholder-[#858585] focus:bg-white focus:outline-none focus:border-[#B5122A]"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="w-full bg-[#F7F7F7] border border-[#E9E9E9] rounded-[6px] px-2.5 py-2 text-xs text-[#252525] focus:bg-white focus:outline-none focus:border-[#B5122A]"
          >
            <option value="all">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.slug}>{c.name}</option>
            ))}
          </select>

          <select
            value={brandFilter}
            onChange={(e) => setBrandFilter(e.target.value)}
            className="w-full bg-[#F7F7F7] border border-[#E9E9E9] rounded-[6px] px-2.5 py-2 text-xs text-[#252525] focus:bg-white focus:outline-none focus:border-[#B5122A]"
          >
            <option value="all">All Brands</option>
            {brands.map((b) => (
              <option key={b.id} value={b.name}>{b.name}</option>
            ))}
          </select>

          <select
            value={stockFilter}
            onChange={(e) => setStockFilter(e.target.value as typeof stockFilter)}
            className="w-full bg-[#F7F7F7] border border-[#E9E9E9] rounded-[6px] px-2.5 py-2 text-xs text-[#252525] focus:bg-white focus:outline-none focus:border-[#B5122A]"
          >
            <option value="all">Stock: All</option>
            <option value="in_stock">In Stock (&gt;0)</option>
            <option value="low_stock">Low Stock (≤5)</option>
            <option value="out_of_stock">Out of Stock (0)</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="w-full bg-[#F7F7F7] border border-[#E9E9E9] rounded-[6px] px-2.5 py-2 text-xs text-[#252525] focus:bg-white focus:outline-none focus:border-[#B5122A]"
          >
            <option value="all">Status: All</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
            <option value="archived">Archived</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="w-full bg-[#F7F7F7] border border-[#E9E9E9] rounded-[6px] px-2.5 py-2 text-xs text-[#252525] focus:bg-white focus:outline-none focus:border-[#B5122A]"
          >
            <option value="name_asc">Sort: Name (A-Z)</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="stock_asc">Stock: Low to High</option>
            <option value="stock_desc">Stock: High to Low</option>
          </select>
        </div>

        {/* Bulk Action Controls */}
        {selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-[8px] bg-[#FFF1F2] border border-[#B5122A]/20 animate-in fade-in duration-150">
            <span className="text-xs text-[#B5122A] font-bold">
              {selectedIds.length} device(s) selected
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleBulkPublish}
                className="px-2.5 py-1 rounded-[5px] bg-[#E8F5EC] text-[#198754] border border-[#198754]/20 text-xs font-semibold hover:bg-[#198754] hover:text-white transition-colors cursor-pointer"
              >
                Publish Selected
              </button>
              <button
                type="button"
                onClick={handleBulkUnpublish}
                className="px-2.5 py-1 rounded-[5px] bg-[#FFF6E5] text-[#B7791F] border border-[#B7791F]/20 text-xs font-semibold hover:bg-[#B7791F] hover:text-white transition-colors cursor-pointer"
              >
                Unpublish
              </button>
              <button
                type="button"
                onClick={handleBulkDelete}
                className="px-2.5 py-1 rounded-[5px] bg-[#FDECEC] text-[#C62828] border border-[#C62828]/20 text-xs font-semibold hover:bg-[#C62828] hover:text-white transition-colors cursor-pointer"
              >
                Delete Selected
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Product Table */}
      <div className="rounded-[10px] bg-white border border-[#E9E9E9] overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E9E9E9] bg-[#F7F7F7] text-[#666666] uppercase tracking-wider text-[10px]">
                <th className="py-3.5 px-4 w-10">
                  <button type="button" onClick={handleSelectAll} className="text-[#858585] hover:text-[#252525] cursor-pointer">
                    {selectedIds.length === paginatedProducts.length && paginatedProducts.length > 0 ? (
                      <CheckSquare className="w-4 h-4 text-[#B5122A]" />
                    ) : (
                      <Square className="w-4 h-4" />
                    )}
                  </button>
                </th>
                <th className="py-3.5 px-4 font-semibold">Device</th>
                <th className="py-3.5 px-4 font-semibold">Brand / Category</th>
                <th className="py-3.5 px-4 font-semibold">Price</th>
                <th className="py-3.5 px-4 font-semibold">Stock</th>
                <th className="py-3.5 px-4 font-semibold">Merchandising</th>
                <th className="py-3.5 px-4 font-semibold">Status</th>
                <th className="py-3.5 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEEEEE]">
              {paginatedProducts.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-xs text-[#666666]">
                    No devices match the active filter criteria.
                  </td>
                </tr>
              ) : (
                paginatedProducts.map((p) => {
                  const isSelected = selectedIds.includes(p.id);
                  const isLow = p.stockCount > 0 && p.stockCount <= (p.lowStockThreshold || 5);
                  const isOut = p.stockCount === 0;

                  return (
                    <tr
                      key={p.id}
                      className={`hover:bg-[#F7F7F7] transition-colors ${
                        isSelected ? 'bg-[#FFF1F2]/50' : ''
                      }`}
                    >
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => handleToggleSelect(p.id)}
                          className="text-[#858585] hover:text-[#252525] cursor-pointer"
                        >
                          {isSelected ? (
                            <CheckSquare className="w-4 h-4 text-[#B5122A]" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>
                      </td>

                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div className="relative w-11 h-11 rounded-[6px] bg-[#FAFAFA] border border-[#E9E9E9] overflow-hidden shrink-0 flex items-center justify-center">
                            <img
                              src={p.images[0]?.url || '/products/apple/iphone-15-pro-max/front.webp'}
                              alt={p.name}
                              className="absolute inset-0 w-full h-full object-contain p-1"
                            />
                          </div>
                          <div className="min-w-0">
                            <span className="font-bold text-[#252525] block truncate max-w-[200px]">
                              {p.name}
                            </span>
                            <span className="text-[10px] text-[#666666] font-mono block">
                              /{p.slug}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <span className="text-[#252525] font-semibold block">{p.brand}</span>
                        <span className="text-[10px] text-[#666666] uppercase tracking-wider block">
                          {p.category}
                        </span>
                      </td>

                      <td className="py-3 px-4 font-mono">
                        <span className="font-bold text-[#252525] block tabular-nums">
                          ₹{p.price.toLocaleString('en-IN')}
                        </span>
                        {p.originalPrice && p.originalPrice > p.price && (
                          <span className="text-[10px] text-[#858585] line-through block tabular-nums">
                            ₹{p.originalPrice.toLocaleString('en-IN')}
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-[5px] text-[10px] font-bold border ${
                            isOut
                              ? 'bg-[#FDECEC] text-[#C62828] border-[#C62828]/25'
                              : isLow
                              ? 'bg-[#FFF6E5] text-[#B7791F] border-[#B7791F]/25'
                              : 'bg-[#E8F5EC] text-[#198754] border-[#198754]/25'
                          }`}
                        >
                          {isOut ? 'Out of Stock' : `${p.stockCount} units`}
                        </span>
                      </td>

                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1 flex-wrap">
                          {p.isNewLaunch && (
                            <span className="px-1.5 py-0.5 rounded-[4px] text-[9px] font-bold bg-[#FFF1F2] text-[#B5122A] border border-[#B5122A]/20 uppercase">
                              New
                            </span>
                          )}
                          {p.showInHero && (
                            <span className="px-1.5 py-0.5 rounded-[4px] text-[9px] font-bold bg-[#EAF3FA] text-[#2874A6] border border-[#2874A6]/20 uppercase">
                              Hero
                            </span>
                          )}
                          {p.isFeatured && (
                            <span className="px-1.5 py-0.5 rounded-[4px] text-[9px] font-bold bg-[#F7F7F7] text-[#252525] border border-[#E9E9E9] uppercase">
                              Featured
                            </span>
                          )}
                          {p.isBestSeller && (
                            <span className="px-1.5 py-0.5 rounded-[4px] text-[9px] font-bold bg-[#FFF6E5] text-[#B7791F] border border-[#B7791F]/20 uppercase">
                              Best
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-[5px] text-[10px] font-semibold uppercase border ${
                            p.status === 'published'
                              ? 'text-[#198754] bg-[#E8F5EC] border-[#198754]/20'
                              : p.status === 'draft'
                              ? 'text-[#B7791F] bg-[#FFF6E5] border-[#B7791F]/20'
                              : 'text-[#666666] bg-[#F1F1F1] border-[#E9E9E9]'
                          }`}
                        >
                          {p.status || 'published'}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Link
                            to={`/products/${p.slug}`}
                            target="_blank"
                            title="Preview on storefront"
                            className="p-1.5 rounded-[6px] text-[#666666] hover:text-[#B5122A] hover:bg-[#FFF1F2] transition-colors"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </Link>

                          <button
                            type="button"
                            onClick={() => handleDuplicate(p.id)}
                            title="Clone Device"
                            className="p-1.5 rounded-[6px] text-[#666666] hover:text-[#252525] hover:bg-[#F1F1F1] transition-colors cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => onOpenEditor(p)}
                            title="Edit"
                            className="p-1.5 rounded-[6px] text-[#666666] hover:text-[#B5122A] hover:bg-[#FFF1F2] transition-colors cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeleteSingle(p)}
                            title="Delete / Archive"
                            className="p-1.5 rounded-[6px] text-[#666666] hover:text-[#C62828] hover:bg-[#FDECEC] transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        <div className="p-4 border-t border-[#E9E9E9] bg-[#F7F7F7] flex items-center justify-between text-xs text-[#666666]">
          <span>
            Showing {filteredProducts.length > 0 ? (currentPage - 1) * itemsPerPage + 1 : 0} to{' '}
            {Math.min(currentPage * itemsPerPage, filteredProducts.length)} of {filteredProducts.length} devices
          </span>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="p-1.5 rounded-[6px] bg-white border border-[#E9E9E9] hover:border-[#B5122A] text-[#252525] disabled:opacity-30 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2 text-[#252525] font-semibold tabular-nums">
              {currentPage} / {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="p-1.5 rounded-[6px] bg-white border border-[#E9E9E9] hover:border-[#B5122A] text-[#252525] disabled:opacity-30 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
