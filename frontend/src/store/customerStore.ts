import { create } from 'zustand';
import { apiRequest, downloadApiFile } from '@/lib/api';
import { Customer, Order } from '@/types';

interface CustomerStore {
  customers: Customer[];
  selectedCustomerOrders: Order[];
  isLoading: boolean;
  isDetailLoading: boolean;

  fetchCustomers: (search?: string) => Promise<void>;
  fetchCustomerDetail: (id: string) => Promise<{ customer: Customer; orders: Order[] }>;
  exportCustomersCsv: () => Promise<void>;
}

export const useCustomerStore = create<CustomerStore>()((set) => ({
  customers: [],
  selectedCustomerOrders: [],
  isLoading: false,
  isDetailLoading: false,

  fetchCustomers: async (search) => {
    set({ isLoading: true });
    try {
      const qs = search?.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
      const res = await apiRequest<{ customers: Customer[] }>(`/admin/customers${qs}`);
      set({ customers: res.data.customers, isLoading: false });
    } catch (error) {
      set({ isLoading: false });
      throw error;
    }
  },

  fetchCustomerDetail: async (id) => {
    set({ isDetailLoading: true });
    try {
      const res = await apiRequest<{ customer: Customer; orders: Order[] }>(
        `/admin/customers/${encodeURIComponent(id)}`
      );
      set({ selectedCustomerOrders: res.data.orders, isDetailLoading: false });
      return res.data;
    } catch (error) {
      set({ isDetailLoading: false });
      throw error;
    }
  },

  exportCustomersCsv: async () => {
    const filename = `Saitronics_Customers_${new Date().toISOString().slice(0, 10)}.csv`;
    await downloadApiFile('/admin/customers/export', filename);
  },
}));
