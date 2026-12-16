import { create } from 'zustand';
import { AuthUser } from '@/types';
import { apiRequest } from '@/lib/api';

interface AuthStore {
  user: AuthUser | null;
  isLoading: boolean;
  isInitialized: boolean;
  fetchMe: () => Promise<AuthUser | null>;
  login: (email: string, password: string) => Promise<AuthUser>;
  register: (input: {
    name: string;
    email: string;
    phone?: string;
    password: string;
  }) => Promise<AuthUser>;
  logout: () => Promise<void>;
  forgotPassword: (email: string) => Promise<string>;
  resetPassword: (token: string, password: string) => Promise<string>;
}

export const useAuthStore = create<AuthStore>((set) => ({
  user: null,
  isLoading: false,
  isInitialized: false,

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

  login: async (email, password) => {
    set({ isLoading: true });
    try {
      const { data } = await apiRequest<{ user: AuthUser }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      set({ user: data.user, isLoading: false, isInitialized: true });
      return data.user;
    } catch (err) {
      set({ isLoading: false });
      throw err;
    }
  },

  register: async (input) => {
    set({ isLoading: true });
    try {
      const { data } = await apiRequest<{ user: AuthUser }>('/auth/register', {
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

  logout: async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } finally {
      set({ user: null, isInitialized: true });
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
}));
