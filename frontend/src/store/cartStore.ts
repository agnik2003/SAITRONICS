import { create } from 'zustand';
import { CartItem, Product } from '@/types';
import { apiRequest } from '@/lib/api';
import { useAuthStore } from './authStore';
import toast from 'react-hot-toast';

interface CartStore {
  items: CartItem[];
  fetchCartFromServer: () => Promise<void>;
  resetLocalCart: () => void;
  addItem: (
    product: Product,
    selectedColor?: string,
    selectedStorage?: string,
    maxStock?: number,
    quantity?: number,
    variantId?: string
  ) => boolean;
  removeItem: (productId: string, selectedColor?: string, selectedStorage?: string) => void;
  updateQuantity: (
    productId: string,
    quantity: number,
    maxStock?: number,
    selectedColor?: string,
    selectedStorage?: string
  ) => void;
  syncCartWithStock: (currentProducts: Product[]) => void;
  clearCart: () => void;
  total: () => number;
  itemCount: () => number;
}

function pushCartToServer(items: CartItem[]) {
  if (!useAuthStore.getState().user) return;
  const payload = items.map((i) => ({
    productId: i.product.id,
    variantId: i.variantId,
    selectedColor: i.selectedColor,
    selectedStorage: i.selectedStorage,
    quantity: i.quantity,
  }));
  void apiRequest<{ items: CartItem[] }>('/cart', {
    method: 'PUT',
    body: JSON.stringify({ items: payload }),
  })
    .then(({ data }) => {
      useCartStore.setState({ items: data.items });
    })
    .catch((err) => {
      toast.error(err instanceof Error ? err.message : 'Unable to sync cart with server');
    });
}

export const useCartStore = create<CartStore>()((set, get) => ({
  items: [],

  resetLocalCart: () => set({ items: [] }),

  fetchCartFromServer: async () => {
    if (!useAuthStore.getState().user) {
      set({ items: [] });
      return;
    }
    try {
      const { data } = await apiRequest<{ items: CartItem[] }>('/cart');
      set({ items: data.items });
    } catch {
      // ignore initial sync error
    }
  },

  addItem: (product, selectedColor, selectedStorage, maxStock, quantity = 1, variantId) => {
    if (!useAuthStore.getState().user) {
      return false;
    }

    const availableStock = typeof maxStock === 'number' ? maxStock : product.stockCount;
    if (availableStock <= 0) {
      toast.error(`${product.name} is currently out of stock`);
      return false;
    }

    const resolvedVariantId =
      variantId ||
      product.variants?.find(
        (v) => v.storage === selectedStorage || v.name === selectedStorage
      )?.id;

    const safeQty = Math.max(1, Math.floor(quantity));
    const existing = get().items.find(
      (i) =>
        i.product.id === product.id &&
        i.selectedColor === selectedColor &&
        i.selectedStorage === selectedStorage
    );

    let nextItems: CartItem[];
    if (existing) {
      if (existing.quantity + safeQty > availableStock) {
        toast.error(`Only ${availableStock} units available in Uttarpara showroom`);
        return false;
      }
      nextItems = get().items.map((i) =>
        i.product.id === product.id &&
        i.selectedColor === selectedColor &&
        i.selectedStorage === selectedStorage
          ? { ...i, quantity: i.quantity + safeQty, variantId: resolvedVariantId || i.variantId }
          : i
      );
    } else {
      if (safeQty > availableStock) {
        toast.error(`Only ${availableStock} units available in Uttarpara showroom`);
        return false;
      }
      nextItems = [
        ...get().items,
        { product, quantity: safeQty, selectedColor, selectedStorage, variantId: resolvedVariantId },
      ];
    }

    set({ items: nextItems });
    pushCartToServer(nextItems);
    return true;
  },

  removeItem: (productId, selectedColor, selectedStorage) => {
    if (!useAuthStore.getState().user) return;
    const nextItems = get().items.filter(
      (i) =>
        !(
          i.product.id === productId &&
          (selectedColor === undefined || i.selectedColor === selectedColor) &&
          (selectedStorage === undefined || i.selectedStorage === selectedStorage)
        )
    );
    set({ items: nextItems });
    pushCartToServer(nextItems);
  },

  updateQuantity: (productId, quantity, maxStock, selectedColor, selectedStorage) => {
    if (!useAuthStore.getState().user) return;
    if (quantity <= 0) {
      get().removeItem(productId, selectedColor, selectedStorage);
      return;
    }

    if (typeof maxStock === 'number' && quantity > maxStock) {
      toast.error(`Cannot add more than ${maxStock} units currently in stock`);
      quantity = maxStock;
    }

    const nextItems = get().items.map((i) =>
      i.product.id === productId &&
      (selectedColor === undefined || i.selectedColor === selectedColor) &&
      (selectedStorage === undefined || i.selectedStorage === selectedStorage)
        ? { ...i, quantity }
        : i
    );
    set({ items: nextItems });
    pushCartToServer(nextItems);
  },

  syncCartWithStock: (currentProducts) => {
    const items = get().items;
    if (!items || items.length === 0 || currentProducts.length === 0) return;
    let adjusted = false;

    const updatedItems = items
      .map((item) => {
        const live = currentProducts.find((p) => p.id === item.product.id);
        if (!live) return item;

        if (live.stockCount <= 0) {
          adjusted = true;
          return { ...item, quantity: 0, product: live };
        }
        if (item.quantity > live.stockCount) {
          adjusted = true;
          return { ...item, quantity: live.stockCount, product: live };
        }
        return { ...item, product: live };
      })
      .filter((item) => item.quantity > 0);

    if (adjusted) {
      set({ items: updatedItems });
      toast('Your cart quantities were adjusted to match live showroom inventory.');
    }
  },

  clearCart: () => {
    set({ items: [] });
    if (useAuthStore.getState().user) {
      void apiRequest('/cart', { method: 'DELETE' }).catch(() => {});
    }
  },

  total: () => get().items.reduce((sum, i) => sum + i.product.price * i.quantity, 0),

  itemCount: () => get().items.reduce((sum, i) => sum + i.quantity, 0),
}));
