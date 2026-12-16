import { create } from 'zustand';
import { StoreSettings } from '@/types';
import { apiRequest } from '@/lib/api';

const EMPTY_STORE_SETTINGS: StoreSettings = {
  storeName: 'Saitronics',
  tagline: 'Technology • Style • Experience',
  logoUrl: '/images/saitronics-logo.png',
  address: '',
  city: '',
  state: '',
  pincode: '',
  phone: '',
  email: '',
  hours: '',
  mapsDirectionsUrl: '',
  showroomLat: 22.656358,
  showroomLng: 88.3483971,
  deliveryRadiusKm: 10,
  gst: {
    enabled: true,
    ratePercent: 18,
    gstin: '',
    priceInclusive: true,
  },
  currencySymbol: '₹',
  currencyCode: 'INR',
  defaultLowStockThreshold: 5,
  orderIdPrefix: 'ST-',
  socialLinks: {},
};

interface StoreSettingsStore {
  settings: StoreSettings;
  isLoading: boolean;
  hasLoaded: boolean;
  fetchStoreSettings: (admin?: boolean) => Promise<StoreSettings>;
  updateSettings: (updates: Partial<StoreSettings>) => Promise<StoreSettings>;
}

export const useStoreSettingsStore = create<StoreSettingsStore>((set) => ({
  settings: EMPTY_STORE_SETTINGS,
  isLoading: false,
  hasLoaded: false,

  fetchStoreSettings: async (admin = false) => {
    set({ isLoading: true });
    try {
      const { data } = await apiRequest<{ settings: StoreSettings }>(
        admin ? '/admin/settings' : '/cms/settings'
      );
      set({ settings: data.settings, isLoading: false, hasLoaded: true });
      return data.settings;
    } catch (error) {
      set({ isLoading: false });
      throw error;
    }
  },

  updateSettings: async (updates) => {
    const { data } = await apiRequest<{ settings: StoreSettings }>('/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
    set({ settings: data.settings });
    return data.settings;
  },
}));
