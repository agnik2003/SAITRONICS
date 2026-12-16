import { create } from 'zustand';
import { Product, StockAdjustment } from '@/types';
import { apiRequest } from '@/lib/api';

export interface ProductQueryParams {
  search?: string;
  q?: string;
  category?: string;
  brand?: string;
  minPrice?: number;
  maxPrice?: number;
  inStock?: boolean;
  filter?: 'new' | 'featured' | 'bestseller' | 'audio';
  collection?: string;
  status?: 'all' | 'published' | 'draft' | 'archived';
  sort?: string;
  page?: number;
  limit?: number;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface UploadedImagePayload {
  url: string;
  publicId: string;
  format: string;
  bytes: number;
  mode: 'cloudinary' | 'mock-local';
}

function buildQueryString(params: ProductQueryParams = {}): string {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== '' && value !== 'all') {
      sp.set(key, String(value));
    }
  });
  const qs = sp.toString();
  return qs ? `?${qs}` : '';
}

interface ProductStore {
  products: Product[];
  pagination: PaginationMeta;
  isLoading: boolean;
  hasLoaded: boolean;
  lowStockAlerts: Product[];
  adjustments: StockAdjustment[];
  error: string | null;

  fetchProducts: (
    params?: ProductQueryParams,
    options?: { replaceStore?: boolean }
  ) => Promise<{ products: Product[]; pagination: PaginationMeta }>;
  fetchAdminProducts: (params?: ProductQueryParams) => Promise<Product[]>;
  fetchProductBySlug: (slug: string) => Promise<{ product: Product; related: Product[] }>;
  compareProducts: (params: { slugs?: string[]; ids?: string[] }) => Promise<{
    products: Product[];
    specKeys: string[];
    differingSpecKeys: string[];
  }>;
  fetchLowStockAlerts: () => Promise<Product[]>;
  fetchStockAdjustments: (productId?: string) => Promise<StockAdjustment[]>;

  addProduct: (product: Partial<Product>) => Promise<Product>;
  updateProduct: (id: string, updates: Partial<Product>) => Promise<Product>;
  deleteProduct: (id: string, isSoft?: boolean) => Promise<void>;
  duplicateProduct: (id: string) => Promise<Product | null>;
  adjustStock: (
    id: string,
    change: number,
    reason: StockAdjustment['reason'],
    note?: string,
    variantId?: string
  ) => Promise<Product | null>;
  setInlineStock: (id: string, newStock: number) => Promise<void>;
  toggleProductFlag: (
    id: string,
    flag: 'isNewLaunch' | 'isFeatured' | 'isBestSeller' | 'isPremiumAudio' | 'showInHero'
  ) => Promise<void>;
  bulkUpdateStatus: (ids: string[], status: 'published' | 'draft' | 'archived') => Promise<void>;
  bulkDelete: (ids: string[]) => Promise<void>;
  uploadImage: (file: File) => Promise<UploadedImagePayload>;
}

const DEFAULT_PAGINATION: PaginationMeta = { page: 1, limit: 24, total: 0, totalPages: 1 };

export const useProductStore = create<ProductStore>((set, get) => ({
  products: [],
  pagination: DEFAULT_PAGINATION,
  isLoading: false,
  hasLoaded: false,
  lowStockAlerts: [],
  adjustments: [],
  error: null,

  fetchProducts: async (params = {}, options = { replaceStore: true }) => {
    set({ isLoading: true, error: null });
    try {
      const qs = buildQueryString({ limit: 50, ...params });
      const { data } = await apiRequest<{
        products: Product[];
        pagination: PaginationMeta;
      }>(`/products${qs}`);
      if (options.replaceStore !== false) {
        set({
          products: data.products,
          pagination: data.pagination,
          isLoading: false,
          hasLoaded: true,
        });
      } else {
        set({ isLoading: false });
      }
      return data;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to load products';
      set({ isLoading: false, error: message });
      throw error;
    }
  },

  fetchAdminProducts: async (params = {}) => {
    set({ isLoading: true, error: null });
    try {
      const qs = buildQueryString({ limit: 100, ...params });
      const { data } = await apiRequest<{
        products: Product[];
        pagination: PaginationMeta;
      }>(`/admin/products${qs}`);
      set({
        products: data.products,
        pagination: data.pagination,
        isLoading: false,
        hasLoaded: true,
      });
      return data.products;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to load admin catalog';
      set({ isLoading: false, error: message });
      throw error;
    }
  },

  fetchProductBySlug: async (slug: string) => {
    const { data } = await apiRequest<{ product: Product; related: Product[] }>(
      `/products/${encodeURIComponent(slug)}`
    );
    return data;
  },

  compareProducts: async ({ slugs, ids }) => {
    const sp = new URLSearchParams();
    if (slugs && slugs.length > 0) sp.set('slugs', slugs.join(','));
    if (ids && ids.length > 0) sp.set('ids', ids.join(','));
    const { data } = await apiRequest<{
      products: Product[];
      specKeys: string[];
      differingSpecKeys: string[];
    }>(`/products/compare?${sp.toString()}`);
    return data;
  },

  fetchLowStockAlerts: async () => {
    const { data } = await apiRequest<{ products: Product[] }>('/admin/inventory/alerts');
    set({ lowStockAlerts: data.products });
    return data.products;
  },

  fetchStockAdjustments: async (productId?: string) => {
    const qs = productId ? `?productId=${encodeURIComponent(productId)}` : '';
    const { data } = await apiRequest<{ adjustments: StockAdjustment[] }>(
      `/admin/inventory/adjustments${qs}`
    );
    set({ adjustments: data.adjustments });
    return data.adjustments;
  },

  addProduct: async (newProduct) => {
    const { data } = await apiRequest<{ product: Product }>('/admin/products', {
      method: 'POST',
      body: JSON.stringify(newProduct),
    });
    set((state) => ({
      products: [data.product, ...state.products],
    }));
    return data.product;
  },

  updateProduct: async (id, updates) => {
    const { data } = await apiRequest<{ product: Product }>(`/admin/products/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
    set((state) => ({
      products: state.products.map((p) => (p.id === id ? data.product : p)),
    }));
    return data.product;
  },

  deleteProduct: async (id, isSoft = false) => {
    if (isSoft) {
      await get().updateProduct(id, { status: 'archived' });
      return;
    }
    await apiRequest<{ deleted: boolean }>(`/admin/products/${id}`, {
      method: 'DELETE',
    });
    set((state) => ({
      products: state.products.filter((p) => p.id !== id),
    }));
  },

  duplicateProduct: async (id) => {
    const { data } = await apiRequest<{ product: Product }>(`/admin/products/${id}/duplicate`, {
      method: 'POST',
    });
    set((state) => ({
      products: [data.product, ...state.products],
    }));
    return data.product;
  },

  adjustStock: async (id, change, reason, note, variantId) => {
    if (change === 0) return null;
    const { data } = await apiRequest<{ product: Product; adjustment: StockAdjustment }>(
      `/admin/products/${id}/adjust-stock`,
      {
        method: 'POST',
        body: JSON.stringify({ change, reason, note, variantId }),
      }
    );
    set((state) => ({
      products: state.products.map((p) => (p.id === id ? data.product : p)),
    }));
    return data.product;
  },

  setInlineStock: async (id, newStock) => {
    const current = get().products.find((p) => p.id === id);
    const change = current ? newStock - current.stockCount : 0;
    if (change === 0) return;
    await get().adjustStock(id, change, 'Correction', 'Inline stock edit in inventory dashboard');
  },

  toggleProductFlag: async (id, flag) => {
    const current = get().products.find((p) => p.id === id);
    if (!current) return;
    await get().updateProduct(id, { [flag]: !current[flag] });
  },

  bulkUpdateStatus: async (ids, status) => {
    await apiRequest<{ modifiedCount: number }>('/admin/products/bulk-status', {
      method: 'PATCH',
      body: JSON.stringify({ ids, status }),
    });
    set((state) => ({
      products: state.products.map((p) => (ids.includes(p.id) ? { ...p, status } : p)),
    }));
  },

  bulkDelete: async (ids) => {
    await apiRequest<{ deletedCount: number }>('/admin/products/bulk-delete', {
      method: 'POST',
      body: JSON.stringify({ ids }),
    });
    set((state) => ({
      products: state.products.filter((p) => !ids.includes(p.id)),
    }));
  },

  uploadImage: async (file) => {
    const formData = new FormData();
    formData.append('image', file);
    const { data } = await apiRequest<UploadedImagePayload>('/admin/uploads/image', {
      method: 'POST',
      body: formData,
    });
    return data;
  },
}));
