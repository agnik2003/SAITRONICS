import { create } from 'zustand';
import { Coupon } from '@/types';
import { apiRequest } from '@/lib/api';

export interface CouponValidationResult {
  valid: boolean;
  discountAmount: number;
  coupon?: Coupon;
  message: string;
}

interface CouponStore {
  coupons: Coupon[];
  isLoading: boolean;

  fetchAdminCoupons: () => Promise<Coupon[]>;
  addCoupon: (coupon: Partial<Coupon>) => Promise<Coupon>;
  updateCoupon: (id: string, updates: Partial<Coupon>) => Promise<Coupon>;
  deleteCoupon: (id: string) => Promise<void>;
  toggleCouponActive: (id: string) => Promise<void>;
  validateCoupon: (code: string, subtotal: number) => Promise<CouponValidationResult>;
}

export const useCouponStore = create<CouponStore>((set, get) => ({
  coupons: [],
  isLoading: false,

  fetchAdminCoupons: async () => {
    set({ isLoading: true });
    try {
      const { data } = await apiRequest<{ coupons: Coupon[] }>('/admin/coupons');
      set({ coupons: data.coupons, isLoading: false });
      return data.coupons;
    } catch (error) {
      set({ isLoading: false });
      throw error;
    }
  },

  addCoupon: async (coupon) => {
    const { data } = await apiRequest<{ coupon: Coupon }>('/admin/coupons', {
      method: 'POST',
      body: JSON.stringify(coupon),
    });
    set((state) => ({ coupons: [data.coupon, ...state.coupons] }));
    return data.coupon;
  },

  updateCoupon: async (id, updates) => {
    const { data } = await apiRequest<{ coupon: Coupon }>(`/admin/coupons/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
    set((state) => ({
      coupons: state.coupons.map((c) => (c.id === id ? data.coupon : c)),
    }));
    return data.coupon;
  },

  deleteCoupon: async (id) => {
    await apiRequest<{ deleted: boolean }>(`/admin/coupons/${id}`, {
      method: 'DELETE',
    });
    set((state) => ({
      coupons: state.coupons.filter((c) => c.id !== id),
    }));
  },

  toggleCouponActive: async (id) => {
    const current = get().coupons.find((c) => c.id === id);
    if (!current) return;
    await get().updateCoupon(id, { isActive: !current.isActive });
  },

  validateCoupon: async (code, subtotal) => {
    const { data } = await apiRequest<CouponValidationResult>('/coupons/validate', {
      method: 'POST',
      body: JSON.stringify({ code, subtotal }),
    });
    return data;
  },
}));
