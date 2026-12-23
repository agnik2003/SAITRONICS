import { create } from 'zustand';
import { AdminSession, AuthUser, UserRole } from '@/types';
import { apiRequest } from '@/lib/api';
import { reconnectRealtimeSocket } from '@/store/syncEngine';

const STAFF_ROLES: UserRole[] = ['owner', 'manager', 'order_staff'];

interface AdminSessionStore extends AdminSession {
  isLoading: boolean;
  isInitialized: boolean;
  fetchSession: () => Promise<AuthUser | null>;
  login: (email: string, password: string) => Promise<AuthUser>;
  logout: () => Promise<void>;
}

export const useAdminSessionStore = create<AdminSessionStore>((set, get) => ({
  isAuthenticated: false,
  user: null,
  isLoading: false,
  isInitialized: false,

  fetchSession: async () => {
    const prev = get();
    set({ isLoading: true });
    try {
      const { data } = await apiRequest<{ user: AuthUser }>('/admin/auth/me');
      if (data.user && STAFF_ROLES.includes(data.user.role)) {
        const authChanged =
          !prev.isAuthenticated ||
          prev.user?.id !== data.user.id ||
          prev.user?.role !== data.user.role;
        set({
          isAuthenticated: true,
          user: data.user,
          isLoading: false,
          isInitialized: true,
        });
        if (authChanged) {
          reconnectRealtimeSocket();
        }
        return data.user;
      }
      const wasAuthed = prev.isAuthenticated;
      set({
        isAuthenticated: false,
        user: null,
        isLoading: false,
        isInitialized: true,
      });
      if (wasAuthed) {
        reconnectRealtimeSocket();
      }
      return null;
    } catch {
      const wasAuthed = prev.isAuthenticated;
      set({
        isAuthenticated: false,
        user: null,
        isLoading: false,
        isInitialized: true,
      });
      if (wasAuthed) {
        reconnectRealtimeSocket();
      }
      return null;
    }
  },

  login: async (email, password) => {
    set({ isLoading: true });
    try {
      const { data } = await apiRequest<{ user: AuthUser }>('/admin/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      set({
        isAuthenticated: true,
        user: data.user,
        isLoading: false,
        isInitialized: true,
      });
      reconnectRealtimeSocket();
      return data.user;
    } catch (err) {
      set({ isLoading: false });
      throw err;
    }
  },

  logout: async () => {
    try {
      await apiRequest('/admin/auth/logout', { method: 'POST' });
    } finally {
      set({
        isAuthenticated: false,
        user: null,
        isInitialized: true,
      });
      reconnectRealtimeSocket();
    }
  },
}));
