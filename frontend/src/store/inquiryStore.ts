import { create } from 'zustand';
import { apiRequest, downloadApiFile } from '@/lib/api';

export type InquiryType =
  | 'general_message'
  | 'product_inquiry'
  | 'demo_request'
  | 'stock_reservation'
  | 'other';

export type InquiryStatus = 'new' | 'in_progress' | 'resolved' | 'closed';
export type InquiryPriority = 'low' | 'normal' | 'high' | 'urgent';

export interface InquiryProductSnapshot {
  productId: string;
  name: string;
  slug: string;
  priceAtInquiry: number;
  image?: string;
}

export interface InquiryInternalNote {
  id: string;
  authorId: string;
  authorName: string;
  authorRole: string;
  content: string;
  createdAt: string;
}

export interface InquiryActivityEntry {
  id: string;
  action: string;
  description: string;
  actorName?: string;
  createdAt: string;
}

export interface InquiryEmailTracking {
  adminNotificationStatus: 'pending' | 'sent' | 'failed' | 'skipped' | 'disabled';
  customerConfirmationStatus: 'pending' | 'sent' | 'failed' | 'skipped' | 'disabled';
  attemptCount: number;
  lastAttemptAt?: string;
  lastFailureReason?: string;
  deliveredAt?: string;
}

export interface InquiryItem {
  id: string;
  referenceNumber: string;
  type: InquiryType;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  message: string;
  userId?: string;
  product?: InquiryProductSnapshot;
  preferredDemoDate?: string;
  preferredDemoTime?: string;
  reservationQuantity?: number;
  sourcePage?: string;
  status: InquiryStatus;
  priority: InquiryPriority;
  internalNotes: InquiryInternalNote[];
  assignedTo?: string;
  assignedToName?: string;
  isRead: boolean;
  readAt?: string;
  readByName?: string;
  activityHistory: InquiryActivityEntry[];
  resolvedAt?: string;
  emailTracking: InquiryEmailTracking;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface InquiryCounts {
  new: number;
  in_progress: number;
  resolved: number;
  closed: number;
  total: number;
  unread: number;
}

export interface InquiryPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface InquiryQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  type?: InquiryType | 'all';
  status?: InquiryStatus | 'all';
  priority?: InquiryPriority | 'all';
  product?: string;
  dateFrom?: string;
  dateTo?: string;
  sortBy?: 'createdAt' | 'updatedAt' | 'status' | 'priority' | 'referenceNumber';
  sortOrder?: 'asc' | 'desc';
  includeArchived?: boolean;
}

export interface AssignableStaffMember {
  id: string;
  name: string;
  email: string;
  role: string;
}

export interface SubmitInquiryPayload {
  type: InquiryType;
  name: string;
  email: string;
  phone: string;
  message: string;
  productId?: string;
  productSlug?: string;
  preferredDemoDate?: string;
  preferredDemoTime?: string;
  reservationQuantity?: number;
  sourcePage?: string;
  website?: string;
}

export interface SubmitInquiryResponse {
  referenceNumber: string;
  type: InquiryType;
  status: InquiryStatus;
  createdAt: string;
}

export const INQUIRY_TYPE_LABELS: Record<InquiryType, string> = {
  general_message: 'General Message',
  product_inquiry: 'Product Inquiry',
  demo_request: 'Demo Request',
  stock_reservation: 'Stock Reservation',
  other: 'Other',
};

const EMPTY_COUNTS: InquiryCounts = {
  new: 0,
  in_progress: 0,
  resolved: 0,
  closed: 0,
  total: 0,
  unread: 0,
};

function buildQueryString(params: InquiryQueryParams): string {
  const sp = new URLSearchParams();
  if (params.page) sp.set('page', String(params.page));
  if (params.limit) sp.set('limit', String(params.limit));
  if (params.search?.trim()) sp.set('search', params.search.trim());
  if (params.type && params.type !== 'all') sp.set('type', params.type);
  if (params.status && params.status !== 'all') sp.set('status', params.status);
  if (params.priority && params.priority !== 'all') sp.set('priority', params.priority);
  if (params.product?.trim()) sp.set('product', params.product.trim());
  if (params.dateFrom) sp.set('dateFrom', params.dateFrom);
  if (params.dateTo) sp.set('dateTo', params.dateTo);
  if (params.sortBy) sp.set('sortBy', params.sortBy);
  if (params.sortOrder) sp.set('sortOrder', params.sortOrder);
  if (params.includeArchived) sp.set('includeArchived', 'true');
  const qs = sp.toString();
  return qs ? `?${qs}` : '';
}

/**
 * Public inquiry submission shared by ContactPage and ProductDetailPage.
 */
export async function submitCustomerInquiry(
  payload: SubmitInquiryPayload
): Promise<SubmitInquiryResponse> {
  const { data } = await apiRequest<SubmitInquiryResponse>('/inquiries', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data;
}

interface InquiryStore {
  inquiries: InquiryItem[];
  counts: InquiryCounts;
  pagination: InquiryPagination;
  assignableStaff: AssignableStaffMember[];
  isLoading: boolean;
  error: string | null;
  fetchCounts: () => Promise<InquiryCounts>;
  fetchAssignableStaff: () => Promise<AssignableStaffMember[]>;
  fetchInquiries: (params?: InquiryQueryParams) => Promise<void>;
  fetchInquiryDetail: (id: string) => Promise<InquiryItem>;
  updateInquiry: (
    id: string,
    updates: {
      status?: InquiryStatus;
      priority?: InquiryPriority;
      assignedTo?: string | null;
      isRead?: boolean;
    }
  ) => Promise<InquiryItem>;
  addNote: (id: string, content: string) => Promise<InquiryItem>;
  resendEmail: (id: string) => Promise<{
    inquiry: InquiryItem;
    results: Array<{ recipient: string; delivered: boolean; status: string; error?: string }>;
  }>;
  archiveInquiry: (id: string) => Promise<InquiryItem>;
  exportCsv: (params?: InquiryQueryParams) => Promise<void>;
  sendTestInquiryEmail: () => Promise<{
    recipients: string[];
    results: Array<{ recipient: string; delivered: boolean; status: string; error?: string }>;
  }>;
}

function upsertInquiry(list: InquiryItem[], updated: InquiryItem): InquiryItem[] {
  const exists = list.some((it) => it.id === updated.id);
  if (!exists) return [updated, ...list];
  return list.map((it) => (it.id === updated.id ? updated : it));
}

export const useInquiryStore = create<InquiryStore>((set, get) => ({
  inquiries: [],
  counts: EMPTY_COUNTS,
  pagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
  assignableStaff: [],
  isLoading: false,
  error: null,

  fetchCounts: async () => {
    const { data } = await apiRequest<{ counts: InquiryCounts }>('/admin/inquiries/counts');
    set({ counts: data.counts });
    return data.counts;
  },

  fetchAssignableStaff: async () => {
    const { data } = await apiRequest<{ staff: AssignableStaffMember[] }>('/admin/inquiries/staff');
    set({ assignableStaff: data.staff });
    return data.staff;
  },

  fetchInquiries: async (params = {}) => {
    set({ isLoading: true, error: null });
    try {
      const qs = buildQueryString(params);
      const { data } = await apiRequest<{
        items: InquiryItem[];
        pagination: InquiryPagination;
        counts: InquiryCounts;
      }>(`/admin/inquiries${qs}`);
      set({
        inquiries: data.items,
        pagination: data.pagination,
        counts: data.counts,
        isLoading: false,
      });
    } catch (err) {
      set({
        isLoading: false,
        error: err instanceof Error ? err.message : 'Unable to load inquiries',
      });
      throw err;
    }
  },

  fetchInquiryDetail: async (id) => {
    const { data } = await apiRequest<{ inquiry: InquiryItem }>(
      `/admin/inquiries/${encodeURIComponent(id)}`
    );
    set((state) => ({
      inquiries: upsertInquiry(state.inquiries, data.inquiry),
    }));
    void get().fetchCounts().catch(() => {});
    return data.inquiry;
  },

  updateInquiry: async (id, updates) => {
    const { data } = await apiRequest<{ inquiry: InquiryItem }>(
      `/admin/inquiries/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(updates),
      }
    );
    set((state) => ({
      inquiries: upsertInquiry(state.inquiries, data.inquiry),
    }));
    void get().fetchCounts().catch(() => {});
    return data.inquiry;
  },

  addNote: async (id, content) => {
    const { data } = await apiRequest<{ inquiry: InquiryItem }>(
      `/admin/inquiries/${encodeURIComponent(id)}/notes`,
      {
        method: 'POST',
        body: JSON.stringify({ content }),
      }
    );
    set((state) => ({
      inquiries: upsertInquiry(state.inquiries, data.inquiry),
    }));
    return data.inquiry;
  },

  resendEmail: async (id) => {
    const { data } = await apiRequest<{
      inquiry: InquiryItem;
      recipients: string[];
      results: Array<{ recipient: string; delivered: boolean; status: string; error?: string }>;
    }>(`/admin/inquiries/${encodeURIComponent(id)}/resend-email`, {
      method: 'POST',
    });
    set((state) => ({
      inquiries: upsertInquiry(state.inquiries, data.inquiry),
    }));
    return data;
  },

  archiveInquiry: async (id) => {
    const { data } = await apiRequest<{ inquiry: InquiryItem }>(
      `/admin/inquiries/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    );
    set((state) => ({
      inquiries: state.inquiries.filter((it) => it.id !== id),
    }));
    void get().fetchCounts().catch(() => {});
    return data.inquiry;
  },

  exportCsv: async (params = {}) => {
    const qs = buildQueryString(params);
    await downloadApiFile(`/admin/inquiries/export${qs}`, 'saitronics-inquiries.csv');
  },

  sendTestInquiryEmail: async () => {
    const { data } = await apiRequest<{
      recipients: string[];
      results: Array<{ recipient: string; delivered: boolean; status: string; error?: string }>;
    }>('/admin/notifications/test-inquiry-email', {
      method: 'POST',
    });
    return data;
  },
}));
