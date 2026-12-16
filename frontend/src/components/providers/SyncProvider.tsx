import { useEffect } from 'react';
import { initLiveSync } from '@/store/syncEngine';
import { useCartStore } from '@/store/cartStore';
import { useProductStore } from '@/store/productStore';
import { useAuthStore } from '@/store/authStore';

export default function SyncProvider({ children }: { children: React.ReactNode }) {
  const products = useProductStore((state) => state.products);
  const syncCartWithStock = useCartStore((state) => state.syncCartWithStock);
  const fetchMe = useAuthStore((state) => state.fetchMe);

  useEffect(() => {
    try {
      localStorage.removeItem('saitronics-user');
      localStorage.removeItem('saitronics-admin-session');
    } catch {
      // ignore storage cleanup errors
    }
    initLiveSync();
    void fetchMe();
  }, [fetchMe]);

  // Whenever product stock updates (locally or cross-tab), verify cart quantities
  useEffect(() => {
    syncCartWithStock(products);
  }, [products, syncCartWithStock]);

  return <>{children}</>;
}
