import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import toast from 'react-hot-toast';
import { Product } from '@/types';

const MAX_COMPARE_ITEMS = 4;

interface CompareStore {
  slugs: string[];
  addSlug: (slug: string, name?: string) => boolean;
  removeSlug: (slug: string) => void;
  toggleProduct: (product: Pick<Product, 'slug' | 'name'>) => void;
  clearCompare: () => void;
  hasSlug: (slug: string) => boolean;
}

export const useCompareStore = create<CompareStore>()(
  persist(
    (set, get) => ({
      slugs: [],

      addSlug: (slug, name) => {
        const normalized = slug.toLowerCase();
        const current = get().slugs;
        if (current.includes(normalized)) return true;
        if (current.length >= MAX_COMPARE_ITEMS) {
          toast.error(`You can compare up to ${MAX_COMPARE_ITEMS} devices at once`);
          return false;
        }
        set({ slugs: [...current, normalized] });
        toast.success(`${name || 'Device'} added to compare (${current.length + 1}/${MAX_COMPARE_ITEMS})`);
        return true;
      },

      removeSlug: (slug) => {
        const normalized = slug.toLowerCase();
        set((state) => ({
          slugs: state.slugs.filter((s) => s !== normalized),
        }));
      },

      toggleProduct: (product) => {
        const normalized = product.slug.toLowerCase();
        if (get().slugs.includes(normalized)) {
          get().removeSlug(normalized);
          toast('Removed from comparison');
        } else {
          get().addSlug(normalized, product.name);
        }
      },

      clearCompare: () => set({ slugs: [] }),

      hasSlug: (slug) => get().slugs.includes(slug.toLowerCase()),
    }),
    {
      name: 'saitronics-compare',
      version: 1,
    }
  )
);
