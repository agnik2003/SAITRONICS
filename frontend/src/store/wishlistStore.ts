import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { Product } from '@/types';
import { apiRequest } from '@/lib/api';
import { useAuthStore } from './authStore';
import { registerStoreForSync } from './syncEngine';

interface WishlistStore {
  items: Product[];
  fetchWishlistFromServer: () => Promise<void>;
  toggle: (product: Product) => void;
  isWishlisted: (productId: string) => boolean;
  clearWishlist: () => void;
}

const STORAGE_KEY = 'saitronics-wishlist';

export const useWishlistStore = create<WishlistStore>()(
  persist(
    (set, get) => ({
      items: [],

      fetchWishlistFromServer: async () => {
        if (!useAuthStore.getState().user) return;
        try {
          const { data } = await apiRequest<{ items: Product[] }>('/wishlist');
          set({ items: data.items });
        } catch {
          // keep local wishlist if server sync unavailable
        }
      },

      toggle: (product) => {
        const exists = get().items.some((i) => i.id === product.id);
        if (exists) {
          set((state) => ({ items: state.items.filter((i) => i.id !== product.id) }));
        } else {
          set((state) => ({ items: [...state.items, product] }));
        }

        if (useAuthStore.getState().user) {
          void apiRequest<{ items: Product[] }>('/wishlist/toggle', {
            method: 'POST',
            body: JSON.stringify({ productId: product.id }),
          })
            .then(({ data }) => set({ items: data.items }))
            .catch(() => {});
        }
      },

      isWishlisted: (productId) => get().items.some((i) => i.id === productId),

      clearWishlist: () => {
        set({ items: [] });
        if (useAuthStore.getState().user) {
          void apiRequest('/wishlist', { method: 'DELETE' }).catch(() => {});
        }
      },
    }),
    { name: STORAGE_KEY }
  )
);

if (typeof window !== 'undefined') {
  registerStoreForSync(STORAGE_KEY, () => useWishlistStore.persist.rehydrate());
}
