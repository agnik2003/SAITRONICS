import { create } from 'zustand';
import { Order, OrderStatus } from '@/types';
import { apiRequest } from '@/lib/api';

export interface CheckoutConfig {
  enableCod: boolean;
  enablePayAtStore: boolean;
  razorpayConfigured: boolean;
  razorpayMode: 'razorpay' | 'mock';
  razorpayKeyId: string;
  reservationTtlMinutes: number;
  deliveryRadiusKm: number;
  gst: {
    enabled: boolean;
    ratePercent: number;
    gstin?: string;
    priceInclusive: boolean;
  };
  showroom: {
    storeName: string;
    address: string;
    phone: string;
    hours: string;
    lat: number;
    lng: number;
  };
}

export interface DeliveryCheckResponse {
  withinRadius: boolean;
  eligible: boolean;
  distanceKm: number;
  radiusKm: number;
  lat: number;
  lng: number;
  resolvedAddress: string;
  addressComponents?: {
    streetAddress?: string;
    city?: string;
    state?: string;
    pincode?: string;
  };
  geocodeSource: string;
  googleMapsConfigured?: boolean;
  googleMapsUrl?: string;
  canRequestDelivery: boolean;
}

export interface ServerCartQuote {
  items: Array<{
    productId: string;
    name: string;
    unitPrice: number;
    quantity: number;
    lineTotal: number;
    availableStock: number;
  }>;
  subtotal: number;
  discount: number;
  couponCode?: string;
  couponMessage?: string;
  couponError?: string;
  taxableAmount: number;
  gstAmount: number;
  gstRatePercent: number;
  gstInclusive: boolean;
  shipping: number;
  grandTotal: number;
}

interface OrderStore {
  orders: Order[];
  isLoading: boolean;
  checkoutConfig: CheckoutConfig | null;

  fetchCheckoutConfig: () => Promise<CheckoutConfig>;
  quoteCart: (payload: {
    items: Array<{
      productId: string;
      variantId?: string;
      selectedColor?: string;
      selectedStorage?: string;
      quantity: number;
    }>;
    couponCode?: string;
    fulfillmentType?: 'delivery' | 'pickup';
  }) => Promise<ServerCartQuote>;
  checkDelivery: (payload: {
    address?: string;
    city?: string;
    state?: string;
    pincode?: string;
    lat?: number;
    lng?: number;
  }) => Promise<DeliveryCheckResponse>;
  placeOrder: (payload: {
    customerName: string;
    customerEmail: string;
    customerPhone: string;
    fulfillmentType: 'delivery' | 'pickup';
    shippingAddress: string;
    city?: string;
    state?: string;
    pincode?: string;
    lat?: number;
    lng?: number;
    requestDeliveryApproval?: boolean;
    paymentMethod: Order['paymentMethod'];
    couponCode?: string;
    items: Array<{
      productId: string;
      variantId?: string;
      selectedColor?: string;
      selectedStorage?: string;
      quantity: number;
    }>;
  }) => Promise<{ order: Order; guestAccessToken: string }>;

  createRazorpayOrder: (
    orderId: string,
    guestToken?: string
  ) => Promise<{
    orderId: string;
    orderNumber: string;
    razorpayOrderId: string;
    amountPaise: number;
    currency: string;
    keyId: string;
    mode: 'razorpay' | 'mock';
    reservationExpiresAt?: string;
    supportedMethods: Array<'upi' | 'card' | 'netbanking' | 'wallet'>;
  }>;
  verifyRazorpayPayment: (payload: {
    orderId: string;
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
    method?: 'upi' | 'card' | 'netbanking' | 'wallet';
    guestToken?: string;
  }) => Promise<{ order: Order; alreadyProcessed: boolean }>;
  completeMockPayment: (
    orderId: string,
    method: 'upi' | 'card' | 'netbanking' | 'wallet',
    guestToken?: string
  ) => Promise<{ order: Order; alreadyProcessed: boolean }>;
  failPayment: (orderId: string, reason?: string, guestToken?: string) => Promise<Order>;

  fetchMyOrders: () => Promise<Order[]>;
  trackGuestOrder: (orderNumber: string, token: string) => Promise<Order>;
  cancelOrder: (orderId: string, reason?: string, guestToken?: string) => Promise<Order>;
  requestReturn: (orderId: string, reason: string, guestToken?: string) => Promise<Order>;

  fetchAdminOrders: (params?: { status?: string; search?: string }) => Promise<Order[]>;
  updateOrderStatus: (orderId: string, newStatus: OrderStatus, note?: string) => Promise<Order>;
  decideDeliveryApproval: (
    orderId: string,
    decision: 'approved' | 'rejected',
    note?: string
  ) => Promise<Order>;
  markAsRead: (orderId: string) => Promise<void>;
  addInternalNote: (orderId: string, note: string) => Promise<Order>;
  setTrackingNumber: (
    orderId: string,
    trackingNumber: string,
    courierName?: string
  ) => Promise<Order>;
  clearOrders: () => void;
}

export const useOrderStore = create<OrderStore>((set) => ({
  orders: [],
  isLoading: false,
  checkoutConfig: null,

  fetchCheckoutConfig: async () => {
    const { data } = await apiRequest<CheckoutConfig>('/checkout/config');
    set({ checkoutConfig: data });
    return data;
  },

  quoteCart: async (payload) => {
    const { data } = await apiRequest<{ quote: ServerCartQuote }>('/cart/quote', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return data.quote;
  },

  checkDelivery: async (payload) => {
    const { data } = await apiRequest<DeliveryCheckResponse>('/delivery/check', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return data;
  },

  placeOrder: async (payload) => {
    const { data } = await apiRequest<{ order: Order; guestAccessToken: string }>('/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    set((state) => ({ orders: [data.order, ...state.orders] }));
    return data;
  },

  createRazorpayOrder: async (orderId, guestToken) => {
    const { data } = await apiRequest<{
      orderId: string;
      orderNumber: string;
      razorpayOrderId: string;
      amountPaise: number;
      currency: string;
      keyId: string;
      mode: 'razorpay' | 'mock';
      reservationExpiresAt?: string;
      supportedMethods: Array<'upi' | 'card' | 'netbanking' | 'wallet'>;
    }>('/payments/razorpay/create-order', {
      method: 'POST',
      body: JSON.stringify({ orderId, guestToken }),
    });
    return data;
  },

  verifyRazorpayPayment: async (payload) => {
    const { data } = await apiRequest<{ order: Order; alreadyProcessed: boolean }>(
      '/payments/razorpay/verify',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    set((state) => ({
      orders: state.orders.map((o) => (o.id === payload.orderId ? data.order : o)),
    }));
    return data;
  },

  completeMockPayment: async (orderId, method, guestToken) => {
    const { data } = await apiRequest<{ order: Order; alreadyProcessed: boolean }>(
      '/payments/razorpay/mock-complete',
      {
        method: 'POST',
        body: JSON.stringify({ orderId, method, guestToken }),
      }
    );
    set((state) => ({
      orders: state.orders.map((o) => (o.id === orderId ? data.order : o)),
    }));
    return data;
  },

  failPayment: async (orderId, reason, guestToken) => {
    const { data } = await apiRequest<{ order: Order }>('/payments/razorpay/fail', {
      method: 'POST',
      body: JSON.stringify({ orderId, reason, guestToken }),
    });
    set((state) => ({
      orders: state.orders.map((o) => (o.id === orderId ? data.order : o)),
    }));
    return data.order;
  },

  fetchMyOrders: async () => {
    set({ isLoading: true });
    try {
      const { data } = await apiRequest<{ orders: Order[] }>('/orders/my');
      set({ orders: data.orders, isLoading: false });
      return data.orders;
    } catch (error) {
      set({ isLoading: false });
      throw error;
    }
  },

  trackGuestOrder: async (orderNumber, token) => {
    const qs = new URLSearchParams({ orderNumber: orderNumber.trim(), token: token.trim() });
    const { data } = await apiRequest<{ order: Order }>(`/orders/track?${qs.toString()}`);
    return data.order;
  },

  cancelOrder: async (orderId, reason, guestToken) => {
    const { data } = await apiRequest<{ order: Order }>(`/orders/${orderId}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason, guestToken }),
    });
    set((state) => ({
      orders: state.orders.map((o) => (o.id === orderId ? data.order : o)),
    }));
    return data.order;
  },

  requestReturn: async (orderId, reason, guestToken) => {
    const { data } = await apiRequest<{ order: Order }>(`/orders/${orderId}/return`, {
      method: 'POST',
      body: JSON.stringify({ reason, guestToken }),
    });
    set((state) => ({
      orders: state.orders.map((o) => (o.id === orderId ? data.order : o)),
    }));
    return data.order;
  },

  fetchAdminOrders: async (params = {}) => {
    set({ isLoading: true });
    try {
      const sp = new URLSearchParams();
      if (params.status && params.status !== 'all') sp.set('status', params.status);
      if (params.search) sp.set('search', params.search);
      const qs = sp.toString() ? `?${sp.toString()}` : '';
      const { data } = await apiRequest<{ orders: Order[] }>(`/admin/orders${qs}`);
      set({ orders: data.orders, isLoading: false });
      return data.orders;
    } catch (error) {
      set({ isLoading: false });
      throw error;
    }
  },

  updateOrderStatus: async (orderId, newStatus, note) => {
    const { data } = await apiRequest<{ order: Order }>(`/admin/orders/${orderId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: newStatus, note }),
    });
    set((state) => ({
      orders: state.orders.map((o) => (o.id === orderId ? data.order : o)),
    }));
    return data.order;
  },

  decideDeliveryApproval: async (orderId, decision, note) => {
    const { data } = await apiRequest<{ order: Order }>(`/admin/delivery-requests/${orderId}`, {
      method: 'PATCH',
      body: JSON.stringify({ decision, note }),
    });
    set((state) => ({
      orders: state.orders.map((o) => (o.id === orderId ? data.order : o)),
    }));
    return data.order;
  },

  markAsRead: async (orderId) => {
    try {
      const { data } = await apiRequest<{ order: Order }>(`/admin/orders/${orderId}`, {
        method: 'PATCH',
        body: JSON.stringify({ markRead: true }),
      });
      set((state) => ({
        orders: state.orders.map((o) => (o.id === orderId ? data.order : o)),
      }));
    } catch {
      // non-critical read marker failure ignored
    }
  },

  addInternalNote: async (orderId, internalNotes) => {
    const { data } = await apiRequest<{ order: Order }>(`/admin/orders/${orderId}`, {
      method: 'PATCH',
      body: JSON.stringify({ internalNotes }),
    });
    set((state) => ({
      orders: state.orders.map((o) => (o.id === orderId ? data.order : o)),
    }));
    return data.order;
  },

  setTrackingNumber: async (orderId, trackingNumber, courierName) => {
    const { data } = await apiRequest<{ order: Order }>(`/admin/orders/${orderId}`, {
      method: 'PATCH',
      body: JSON.stringify({ trackingNumber, courierName }),
    });
    set((state) => ({
      orders: state.orders.map((o) => (o.id === orderId ? data.order : o)),
    }));
    return data.order;
  },

  clearOrders: () => set({ orders: [] }),
}));
