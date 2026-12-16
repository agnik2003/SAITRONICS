import { create } from 'zustand';
import { apiRequest } from '@/lib/api';
import { Review } from '@/types';

export interface ReviewStats {
  total: number;
  approved: number;
  pending: number;
  hidden: number;
  avgRating: number;
}

interface ReviewStore {
  reviews: Review[];
  productReviewsBySlug: Record<string, Review[]>;
  ratingSummaryBySlug: Record<string, { average: number; count: number }>;
  stats: ReviewStats;
  isLoading: boolean;

  fetchProductReviews: (slugOrId: string) => Promise<void>;
  submitProductReview: (
    slugOrId: string,
    input: {
      customerName: string;
      rating: number;
      title?: string;
      comment: string;
    }
  ) => Promise<Review>;

  fetchAdminReviews: (filters?: {
    status?: 'all' | 'approved' | 'pending' | 'hidden';
    rating?: number | 'all';
    search?: string;
  }) => Promise<void>;
  createAdminReview: (input: {
    productId: string;
    customerName: string;
    rating: number;
    title: string;
    comment: string;
    verifiedPurchase?: boolean;
  }) => Promise<Review>;
  setReviewStatus: (id: string, status: Review['status']) => Promise<void>;
  deleteReview: (id: string) => Promise<void>;

  getProductReviews: (productSlugOrId: string) => Review[];
  getProductRatingSummary: (
    productSlugOrId: string,
    fallbackRating?: number,
    fallbackCount?: number
  ) => { average: number; count: number };
}

export const useReviewStore = create<ReviewStore>()((set, get) => ({
  reviews: [],
  productReviewsBySlug: {},
  ratingSummaryBySlug: {},
  stats: { total: 0, approved: 0, pending: 0, hidden: 0, avgRating: 0 },
  isLoading: false,

  fetchProductReviews: async (slugOrId) => {
    const res = await apiRequest<{
      productSlug: string;
      summary: { average: number; count: number };
      reviews: Review[];
    }>(`/products/${encodeURIComponent(slugOrId)}/reviews`);

    set((state) => ({
      productReviewsBySlug: {
        ...state.productReviewsBySlug,
        [slugOrId]: res.data.reviews,
        [res.data.productSlug]: res.data.reviews,
      },
      ratingSummaryBySlug: {
        ...state.ratingSummaryBySlug,
        [slugOrId]: res.data.summary,
        [res.data.productSlug]: res.data.summary,
      },
    }));
  },

  submitProductReview: async (slugOrId, input) => {
    const res = await apiRequest<{ review: Review }>(
      `/products/${encodeURIComponent(slugOrId)}/reviews`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
    return res.data.review;
  },

  fetchAdminReviews: async (filters) => {
    set({ isLoading: true });
    try {
      const params = new URLSearchParams();
      if (filters?.status && filters.status !== 'all') params.set('status', filters.status);
      if (filters?.rating && filters.rating !== 'all') params.set('rating', String(filters.rating));
      if (filters?.search?.trim()) params.set('search', filters.search.trim());
      const qs = params.toString() ? `?${params.toString()}` : '';

      const res = await apiRequest<{ reviews: Review[]; stats: ReviewStats }>(
        `/admin/reviews${qs}`
      );
      set({
        reviews: res.data.reviews,
        stats: res.data.stats,
        isLoading: false,
      });
    } catch (error) {
      set({ isLoading: false });
      throw error;
    }
  },

  createAdminReview: async (input) => {
    const res = await apiRequest<{ review: Review }>('/admin/reviews', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    await get().fetchAdminReviews();
    return res.data.review;
  },

  setReviewStatus: async (id, status) => {
    const res = await apiRequest<{ review: Review }>(`/admin/reviews/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    set((state) => ({
      reviews: state.reviews.map((r) => (r.id === id ? res.data.review : r)),
    }));
    await get().fetchAdminReviews();
  },

  deleteReview: async (id) => {
    await apiRequest(`/admin/reviews/${id}`, { method: 'DELETE' });
    set((state) => ({
      reviews: state.reviews.filter((r) => r.id !== id),
    }));
    await get().fetchAdminReviews();
  },

  getProductReviews: (identifier) => {
    const cached = get().productReviewsBySlug[identifier];
    if (cached) return cached;
    return get().reviews.filter(
      (r) =>
        (r.productId === identifier || r.productSlug === identifier) &&
        r.status === 'approved'
    );
  },

  getProductRatingSummary: (identifier, fallbackRating = 0, fallbackCount = 0) => {
    const cached = get().ratingSummaryBySlug[identifier];
    if (cached) return cached;
    const approved = get().getProductReviews(identifier);
    if (approved.length === 0) {
      return { average: fallbackRating, count: fallbackCount };
    }
    const total = approved.reduce((sum, r) => sum + r.rating, 0);
    return {
      average: Number((total / approved.length).toFixed(1)),
      count: approved.length,
    };
  },
}));
