import { useCallback, useEffect, useRef, useState } from 'react';
import { initLiveSync, subscribeRealtimeInvalidation } from '@/store/syncEngine';
import { useCartStore } from '@/store/cartStore';
import { useProductStore } from '@/store/productStore';
import { useTaxonomyStore } from '@/store/taxonomyStore';
import { useSiteContentStore } from '@/store/siteContentStore';
import { useStoreSettingsStore } from '@/store/storeSettingsStore';
import { useWishlistStore } from '@/store/wishlistStore';
import { useAuthStore } from '@/store/authStore';
import {
  BackendConnectionState,
  getBackendConnectionState,
  probeBackendHealth,
  subscribeBackendConnection,
} from '@/lib/api';

let activeBootstrap: Promise<void> | null = null;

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

  const [connectionState, setConnectionState] = useState<BackendConnectionState>(() =>
    getBackendConnectionState()
  );
  const wasOfflineRef = useRef<boolean>(getBackendConnectionState() !== 'online');

  const runBootstrap = useCallback(() => {
    if (activeBootstrap) return activeBootstrap;

    activeBootstrap = Promise.allSettled([
      fetchMe(),
      fetchProducts({ limit: 100 }).catch(() => {}),
      fetchPublicTaxonomy(),
      fetchSiteContent().catch(() => {}),
      fetchStoreSettings().catch(() => {}),
    ])
      .then(() => undefined)
      .finally(() => {
        activeBootstrap = null;
      });

    return activeBootstrap;
  }, [fetchMe, fetchProducts, fetchPublicTaxonomy, fetchSiteContent, fetchStoreSettings]);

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
    void runBootstrap();
  }, [runBootstrap]);

  useEffect(() => {
    const timers: Record<string, number> = {};
    const schedule = (key: string, fn: () => void) => {
      if (timers[key]) window.clearTimeout(timers[key]);
      timers[key] = window.setTimeout(() => {
        delete timers[key];
        fn();
      }, 150);
    };

    const unsubscribe = subscribeRealtimeInvalidation((event) => {
      if (window.location.pathname.startsWith('/admin')) return;

      if (event.domain === 'products') {
        schedule('products', () => {
          void fetchProducts({ limit: 100 }).catch(() => {});
        });
      } else if (event.domain === 'categories' || event.domain === 'brands') {
        schedule('taxonomy', () => {
          void fetchPublicTaxonomy();
        });
      } else if (event.domain === 'cms') {
        schedule('cms', () => {
          void fetchSiteContent(false).catch(() => {});
        });
      } else if (event.domain === 'settings') {
        schedule('settings', () => {
          void fetchStoreSettings(false).catch(() => {});
        });
      }
    });

    return () => {
      unsubscribe();
      Object.values(timers).forEach((t) => window.clearTimeout(t));
    };
  }, [fetchProducts, fetchPublicTaxonomy, fetchSiteContent, fetchStoreSettings]);

  useEffect(() => {
    const unsubscribe = subscribeBackendConnection((nextState) => {
      setConnectionState(nextState);
      if (nextState !== 'online') {
        wasOfflineRef.current = true;
      } else if (wasOfflineRef.current) {
        wasOfflineRef.current = false;
        void runBootstrap();
      }
    });
    return unsubscribe;
  }, [runBootstrap]);

  useEffect(() => {
    if (connectionState === 'online') return;

    const timer = window.setInterval(() => {
      void probeBackendHealth();
    }, 3000);

    return () => {
      window.clearInterval(timer);
    };
  }, [connectionState]);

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

  const offlineMessage =
    connectionState === 'database_offline'
      ? 'Backend API is running, waiting for MongoDB to connect (auto-reconnecting)...'
      : 'Backend API is currently offline — waiting for backend server to start (auto-reconnecting)...';

  return (
    <>
      {connectionState !== 'online' && (
        <div
          role="status"
          className="bg-[#FFF8E6] border-b border-[#F3D89B] text-[#6B4E00] text-xs font-medium px-4 py-2 flex items-center justify-center gap-3 text-center"
        >
          <span>{offlineMessage}</span>
          <button
            type="button"
            onClick={() => void probeBackendHealth()}
            className="underline font-semibold hover:text-[#3D2B00] shrink-0"
          >
            Retry now
          </button>
        </div>
      )}
      {children}
    </>
  );
}
