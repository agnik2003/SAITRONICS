import { create } from 'zustand';
import { AuthUser, Product, UserAddress } from '@/types';
import { apiRequest } from '@/lib/api';

export interface OtpChallengeResponse {
  otpRequired: true;
  verificationId: string;
  purpose: 'registration' | 'login' | 'order_confirmation';
  maskedEmail: string;
  expiresInSeconds: number;
  resendCooldownSeconds: number;
}

export type PendingAuthAction =
  | {
      type: 'add_to_cart';
      product: Product;
      selectedColor?: string;
      selectedStorage?: string;
      maxStock?: number;
      quantity?: number;
      variantId?: string;
      returnTo: string;
    }
  | {
      type: 'toggle_wishlist';
      product: Product;
      returnTo: string;
    };

interface AuthStore {
  user: AuthUser | null;
  isLoading: boolean;
  isInitialized: boolean;
  pendingAction: PendingAuthAction | null;

  setPendingAction: (action: PendingAuthAction | null) => void;
  consumePendingAction: () => PendingAuthAction | null;

  fetchMe: () => Promise<AuthUser | null>;
  requestRegistrationOtp: (input: {
    name: string;
    email: string;
    phone?: string;
    password: string;
  }) => Promise<OtpChallengeResponse>;
  verifyRegistrationOtp: (input: {
    verificationId: string;
    email?: string;
    otp: string;
  }) => Promise<AuthUser>;

  requestLoginOtp: (email: string) => Promise<OtpChallengeResponse>;
  loginWithPassword: (email: string, password: string) => Promise<OtpChallengeResponse>;
  verifyLoginOtp: (input: {
    verificationId: string;
    email?: string;
    otp: string;
  }) => Promise<AuthUser>;
  resendOtp: (input: {
    verificationId?: string;
    email?: string;
    purpose: 'registration' | 'login';
  }) => Promise<OtpChallengeResponse>;

  logout: () => Promise<void>;
  updateProfile: (input: { name?: string; phone?: string }) => Promise<AuthUser>;
  forgotPassword: (email: string) => Promise<string>;
  resetPassword: (token: string, password: string) => Promise<string>;

  fetchAddresses: () => Promise<UserAddress[]>;
  addAddress: (input: Omit<UserAddress, 'id' | 'isDefault'> & { isDefault?: boolean }) => Promise<UserAddress[]>;
  updateAddress: (
    addressId: string,
    updates: Partial<Omit<UserAddress, 'id'>>
  ) => Promise<UserAddress[]>;
  deleteAddress: (addressId: string) => Promise<UserAddress[]>;
}

export const useAuthStore = create<AuthStore>((set, get) => ({
  user: null,
  isLoading: false,
  isInitialized: false,
  pendingAction: null,

  setPendingAction: (action) => set({ pendingAction: action }),

  consumePendingAction: () => {
    const action = get().pendingAction;
    if (action) set({ pendingAction: null });
    return action;
  },

  fetchMe: async () => {
    set({ isLoading: true });
    try {
      const { data } = await apiRequest<{ user: AuthUser }>('/auth/me');
      set({ user: data.user, isLoading: false, isInitialized: true });
      return data.user;
    } catch {
      set({ user: null, isLoading: false, isInitialized: true });
      return null;
    }
  },

  requestRegistrationOtp: async (input) => {
    set({ isLoading: true });
    try {
      const { data } = await apiRequest<OtpChallengeResponse>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      set({ isLoading: false });
      return data;
    } catch (err) {
      set({ isLoading: false });
      throw err;
    }
  },

  verifyRegistrationOtp: async (input) => {
    set({ isLoading: true });
    try {
      const { data } = await apiRequest<{ user: AuthUser }>('/auth/register/verify-otp', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      set({ user: data.user, isLoading: false, isInitialized: true });
      return data.user;
    } catch (err) {
      set({ isLoading: false });
      throw err;
    }
  },

  requestLoginOtp: async (email) => {
    set({ isLoading: true });
    try {
      const { data } = await apiRequest<OtpChallengeResponse>('/auth/login/request-otp', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      set({ isLoading: false });
      return data;
    } catch (err) {
      set({ isLoading: false });
      throw err;
    }
  },

  loginWithPassword: async (email, password) => {
    set({ isLoading: true });
    try {
      const { data } = await apiRequest<OtpChallengeResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      set({ isLoading: false });
      return data;
    } catch (err) {
      set({ isLoading: false });
      throw err;
    }
  },

  verifyLoginOtp: async (input) => {
    set({ isLoading: true });
    try {
      const { data } = await apiRequest<{ user: AuthUser }>('/auth/login/verify-otp', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      set({ user: data.user, isLoading: false, isInitialized: true });
      return data.user;
    } catch (err) {
      set({ isLoading: false });
      throw err;
    }
  },

  resendOtp: async (input) => {
    const { data } = await apiRequest<OtpChallengeResponse>('/auth/otp/resend', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return data;
  },

  logout: async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } finally {
      set({ user: null, isInitialized: true, pendingAction: null });
    }
  },

  forgotPassword: async (email) => {
    const { message } = await apiRequest<{ requested: boolean }>('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
    return message || 'If an account with that email exists, a password reset link has been sent.';
  },

  resetPassword: async (token, password) => {
    const { message } = await apiRequest<{ reset: boolean }>('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token, password }),
    });
    return message || 'Password reset successful.';
  },

  updateProfile: async (input) => {
    const { data } = await apiRequest<{ user: AuthUser }>('/auth/me', {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
    set({ user: data.user });
    return data.user;
  },

  fetchAddresses: async () => {
    const { data } = await apiRequest<{ addresses: UserAddress[] }>('/auth/addresses');
    set((state) => ({
      user: state.user ? { ...state.user, addresses: data.addresses } : state.user,
    }));
    return data.addresses;
  },

  addAddress: async (input) => {
    const { data } = await apiRequest<{ addresses: UserAddress[] }>('/auth/addresses', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    set((state) => ({
      user: state.user ? { ...state.user, addresses: data.addresses } : state.user,
    }));
    return data.addresses;
  },

  updateAddress: async (addressId, updates) => {
    const { data } = await apiRequest<{ addresses: UserAddress[] }>(
      `/auth/addresses/${encodeURIComponent(addressId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(updates),
      }
    );
    set((state) => ({
      user: state.user ? { ...state.user, addresses: data.addresses } : state.user,
    }));
    return data.addresses;
  },

  deleteAddress: async (addressId) => {
    const { data } = await apiRequest<{ addresses: UserAddress[] }>(
      `/auth/addresses/${encodeURIComponent(addressId)}`,
      {
        method: 'DELETE',
      }
    );
    set((state) => ({
      user: state.user ? { ...state.user, addresses: data.addresses } : state.user,
    }));
    return data.addresses;
  },
}));
