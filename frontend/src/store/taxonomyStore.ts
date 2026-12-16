import { create } from 'zustand';
import { Category, Brand } from '@/types';
import { apiRequest } from '@/lib/api';

interface TaxonomyStore {
  categories: Category[];
  brands: Brand[];
  isLoading: boolean;

  fetchPublicTaxonomy: () => Promise<void>;
  fetchAdminTaxonomy: () => Promise<void>;

  addCategory: (cat: Partial<Category>) => Promise<Category>;
  updateCategory: (id: string, updates: Partial<Category>) => Promise<Category>;
  deleteCategory: (id: string) => Promise<{ success: boolean; message?: string }>;
  toggleCategoryVisibility: (id: string) => Promise<void>;

  addBrand: (brand: Partial<Brand>) => Promise<Brand>;
  updateBrand: (id: string, updates: Partial<Brand>) => Promise<Brand>;
  deleteBrand: (id: string) => Promise<{ success: boolean; message?: string }>;
  toggleBrandActive: (id: string) => Promise<void>;
}

export const useTaxonomyStore = create<TaxonomyStore>((set, get) => ({
  categories: [],
  brands: [],
  isLoading: false,

  fetchPublicTaxonomy: async () => {
    set({ isLoading: true });
    try {
      const [catRes, brandRes] = await Promise.all([
        apiRequest<{ categories: Category[] }>('/categories'),
        apiRequest<{ brands: Brand[] }>('/brands'),
      ]);
      set({
        categories: catRes.data.categories,
        brands: brandRes.data.brands,
        isLoading: false,
      });
    } catch {
      set({ isLoading: false });
    }
  },

  fetchAdminTaxonomy: async () => {
    set({ isLoading: true });
    try {
      const [catRes, brandRes] = await Promise.all([
        apiRequest<{ categories: Category[] }>('/admin/categories'),
        apiRequest<{ brands: Brand[] }>('/admin/brands'),
      ]);
      set({
        categories: catRes.data.categories,
        brands: brandRes.data.brands,
        isLoading: false,
      });
    } catch {
      set({ isLoading: false });
    }
  },

  addCategory: async (cat) => {
    const { data } = await apiRequest<{ category: Category }>('/admin/categories', {
      method: 'POST',
      body: JSON.stringify(cat),
    });
    set((state) => ({ categories: [...state.categories, data.category] }));
    return data.category;
  },

  updateCategory: async (id, updates) => {
    const { data } = await apiRequest<{ category: Category }>(`/admin/categories/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
    set((state) => ({
      categories: state.categories.map((c) => (c.id === id ? data.category : c)),
    }));
    return data.category;
  },

  deleteCategory: async (id) => {
    try {
      await apiRequest<{ deleted: boolean }>(`/admin/categories/${id}`, {
        method: 'DELETE',
      });
      set((state) => ({
        categories: state.categories.filter((c) => c.id !== id),
      }));
      return { success: true };
    } catch (error) {
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Failed to delete category',
      };
    }
  },

  toggleCategoryVisibility: async (id) => {
    const current = get().categories.find((c) => c.id === id);
    if (!current) return;
    await get().updateCategory(id, { isVisible: !current.isVisible });
  },

  addBrand: async (brand) => {
    const { data } = await apiRequest<{ brand: Brand }>('/admin/brands', {
      method: 'POST',
      body: JSON.stringify(brand),
    });
    set((state) => ({ brands: [...state.brands, data.brand] }));
    return data.brand;
  },

  updateBrand: async (id, updates) => {
    const { data } = await apiRequest<{ brand: Brand }>(`/admin/brands/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
    set((state) => ({
      brands: state.brands.map((b) => (b.id === id ? data.brand : b)),
    }));
    return data.brand;
  },

  deleteBrand: async (id) => {
    try {
      await apiRequest<{ deleted: boolean }>(`/admin/brands/${id}`, {
        method: 'DELETE',
      });
      set((state) => ({
        brands: state.brands.filter((b) => b.id !== id),
      }));
      return { success: true };
    } catch (error) {
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Failed to delete brand',
      };
    }
  },

  toggleBrandActive: async (id) => {
    const current = get().brands.find((b) => b.id === id);
    if (!current) return;
    await get().updateBrand(id, { isActive: !current.isActive });
  },
}));
