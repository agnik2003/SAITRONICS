import { create } from 'zustand';
import { Product } from '@/types';
import { apiRequest } from '@/lib/api';
import { useAuthStore } from './authStore';

interface WishlistStore {
  items: Product[];
  fetchWishlistFromServer: () => Promise<void>;
  resetLocalWishlist: () => void;
  toggle: (product: Product) => Promise<boolean>;
  isWishlisted: (productId: string) => boolean;
  clearWishlist: () => void;
}

export const useWishlistStore = create<WishlistStore>()((set, get) => ({
  items: [],

  resetLocalWishlist: () => set({ items: [] }),

  fetchWishlistFromServer: async () => {
    if (!useAuthStore.getState().user) {
      set({ items: [] });
      return;
    }
    try {
      const { data } = await apiRequest<{ items: Product[] }>('/wishlist');
      set({ items: data.items });
    } catch {
      // ignore error
    }
  },

  toggle: async (product) => {
    if (!useAuthStore.getState().user) {
      return false;
    }
    const exists = get().items.some((i) => i.id === product.id);
    if (exists) {
      set((state) => ({ items: state.items.filter((i) => i.id !== product.id) }));
    } else {
      set((state) => ({ items: [...state.items, product] }));
    }

    const { data } = await apiRequest<{ items: Product[] }>('/wishlist/toggle', {
      method: 'POST',
      body: JSON.stringify({ productId: product.id }),
    });
    set({ items: data.items });
    return true;
  },

  isWishlisted: (productId) => get().items.some((i) => i.id === productId),

  clearWishlist: () => {
    set({ items: [] });
    if (useAuthStore.getState().user) {
      void apiRequest('/wishlist', { method: 'DELETE' }).catch(() => {});
    }
  },
}));
