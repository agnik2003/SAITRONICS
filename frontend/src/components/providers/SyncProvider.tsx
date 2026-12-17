import { useEffect } from 'react';
import { initLiveSync } from '@/store/syncEngine';
import { useCartStore } from '@/store/cartStore';
import { useProductStore } from '@/store/productStore';
import { useTaxonomyStore } from '@/store/taxonomyStore';
import { useSiteContentStore } from '@/store/siteContentStore';
import { useStoreSettingsStore } from '@/store/storeSettingsStore';
import { useWishlistStore } from '@/store/wishlistStore';
import { useAuthStore } from '@/store/authStore';

export default function SyncProvider({ children }: { children: React.ReactNode }) {
  const products = useProductStore((state) => state.products);
  const fetchProducts = useProductStore((state) => state.fetchProducts);
  const fetchPublicTaxonomy = useTaxonomyStore((state) => state.fetchPublicTaxonomy);
  const fetchSiteContent = useSiteContentStore((state) => state.fetchSiteContent);
  const fetchStoreSettings = useStoreSettingsStore((state) => state.fetchStoreSettings);
  const syncCartWithStock = useCartStore((state) => state.syncCartWithStock);
  const fetchCartFromServer = useCartStore((state) => state.fetchCartFromServer);
  const resetLocalCart = useCartStore((state) => state.resetLocalCart);
  const fetchWishlistFromServer = useWishlistStore((state) => state.fetchWishlistFromServer);
  const resetLocalWishlist = useWishlistStore((state) => state.resetLocalWishlist);
  const authUser = useAuthStore((state) => state.user);
  const fetchMe = useAuthStore((state) => state.fetchMe);

  useEffect(() => {
    try {
      localStorage.removeItem('saitronics-user');
      localStorage.removeItem('saitronics-admin-session');
      localStorage.removeItem('saitronics-admin-products');
      localStorage.removeItem('saitronics-taxonomy');
      localStorage.removeItem('saitronics-site-content');
      localStorage.removeItem('saitronics-store-settings');
      localStorage.removeItem('saitronics-orders');
      localStorage.removeItem('saitronics-coupons');
      localStorage.removeItem('saitronics-customers');
      localStorage.removeItem('saitronics-reviews');
      localStorage.removeItem('saitronics-cart');
      localStorage.removeItem('saitronics-wishlist');
    } catch {
      // ignore storage cleanup errors
    }
    initLiveSync();
    void fetchMe();
    void fetchProducts({ limit: 60 }).catch(() => {});
    void fetchPublicTaxonomy();
    void fetchSiteContent().catch(() => {});
    void fetchStoreSettings().catch(() => {});
  }, [fetchMe, fetchProducts, fetchPublicTaxonomy, fetchSiteContent, fetchStoreSettings]);

  useEffect(() => {
    if (authUser && authUser.role === 'customer') {
      void fetchCartFromServer();
      void fetchWishlistFromServer();
    } else if (!authUser) {
      resetLocalCart();
      resetLocalWishlist();
    }
  }, [
    authUser,
    fetchCartFromServer,
    fetchWishlistFromServer,
    resetLocalCart,
    resetLocalWishlist,
  ]);

  // Whenever product stock updates (locally or cross-tab), verify cart quantities
  useEffect(() => {
    syncCartWithStock(products);
  }, [products, syncCartWithStock]);

  return <>{children}</>;
}
