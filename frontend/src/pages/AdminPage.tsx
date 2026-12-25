import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAdminSessionStore } from '@/store/adminSessionStore';
import { useProductStore } from '@/store/productStore';
import { useTaxonomyStore } from '@/store/taxonomyStore';
import { useSiteContentStore } from '@/store/siteContentStore';
import { useStoreSettingsStore } from '@/store/storeSettingsStore';
import { useOrderStore } from '@/store/orderStore';
import { useCouponStore } from '@/store/couponStore';
import { useCustomerStore } from '@/store/customerStore';
import { useReviewStore } from '@/store/reviewStore';
import { useInquiryStore } from '@/store/inquiryStore';
import { subscribeRealtimeInvalidation } from '@/store/syncEngine';
import { Product } from '@/types';

import AdminLogin from '@/components/admin/AdminLogin';
import { PageLoader } from '@/components/ui/Loading';
import AdminSidebar, { AdminTab, canAccessAdminTab } from '@/components/admin/AdminSidebar';
import AdminTopBar from '@/components/admin/AdminTopBar';

import DashboardTab from '@/components/admin/tabs/DashboardTab';
import ProductsTab from '@/components/admin/tabs/ProductsTab';
import ProductEditorDrawer from '@/components/admin/tabs/ProductEditorDrawer';
import CategoriesTab from '@/components/admin/tabs/CategoriesTab';
import BrandsTab from '@/components/admin/tabs/BrandsTab';
import InventoryTab from '@/components/admin/tabs/InventoryTab';
import OrdersTab from '@/components/admin/tabs/OrdersTab';
import InquiriesTab from '@/components/admin/tabs/InquiriesTab';
import CustomersTab from '@/components/admin/tabs/CustomersTab';
import CouponsTab from '@/components/admin/tabs/CouponsTab';
import ReviewsTab from '@/components/admin/tabs/ReviewsTab';
import WebContentTab from '@/components/admin/tabs/WebContentTab';
import BannersTab from '@/components/admin/tabs/BannersTab';
import RecommendationsTab from '@/components/admin/tabs/RecommendationsTab';
import ReportsTab from '@/components/admin/tabs/ReportsTab';
import StaffTab from '@/components/admin/tabs/StaffTab';
import SettingsTab from '@/components/admin/tabs/SettingsTab';

export default function AdminPage() {
  const { isAuthenticated, isInitialized, user, fetchSession } = useAdminSessionStore();
  const addProduct = useProductStore((state) => state.addProduct);
  const updateProduct = useProductStore((state) => state.updateProduct);
  const fetchAdminProducts = useProductStore((state) => state.fetchAdminProducts);
  const fetchLowStockAlerts = useProductStore((state) => state.fetchLowStockAlerts);
  const fetchAdminTaxonomy = useTaxonomyStore((state) => state.fetchAdminTaxonomy);
  const fetchSiteContent = useSiteContentStore((state) => state.fetchSiteContent);
  const fetchStoreSettings = useStoreSettingsStore((state) => state.fetchStoreSettings);
  const fetchAdminOrders = useOrderStore((state) => state.fetchAdminOrders);
  const fetchAdminCoupons = useCouponStore((state) => state.fetchAdminCoupons);
  const fetchCustomers = useCustomerStore((state) => state.fetchCustomers);
  const fetchAdminReviews = useReviewStore((state) => state.fetchAdminReviews);
  const fetchInquiryCounts = useInquiryStore((state) => state.fetchCounts);

  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState<AdminTab>(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam === 'inquiries') return 'inquiries';
    if (tabParam === 'orders') return 'orders';
    if (tabParam === 'banners') return 'banners';
    return 'dashboard';
  });
  const [deepLinkedInquiryId, setDeepLinkedInquiryId] = useState<string | null>(() =>
    searchParams.get('inquiryId')
  );
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [defaultEditorCategory, setDefaultEditorCategory] = useState<string | undefined>(undefined);

  useEffect(() => {
    void fetchSession();
    const handleAdminUnauthorized = () => {
      void fetchSession();
    };
    const handleFocus = () => {
      if (document.visibilityState === 'visible') {
        void fetchSession();
      }
    };
    window.addEventListener('saitronics:admin-unauthorized', handleAdminUnauthorized);
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleFocus);
    return () => {
      window.removeEventListener('saitronics:admin-unauthorized', handleAdminUnauthorized);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleFocus);
    };
  }, [fetchSession]);

  useEffect(() => {
    if (isAuthenticated && user && !canAccessAdminTab(activeTab, user.role)) {
      setActiveTab('dashboard');
      if (searchParams.has('tab')) {
        const next = new URLSearchParams(searchParams);
        next.delete('tab');
        setSearchParams(next, { replace: true });
      }
    }
  }, [isAuthenticated, user, activeTab, searchParams, setSearchParams]);

  useEffect(() => {
    if (isAuthenticated) {
      const canReadAdminSettings = canAccessAdminTab('settings', user?.role);
      void fetchAdminProducts().catch(() => {});
      void fetchAdminTaxonomy();
      void fetchLowStockAlerts().catch(() => {});
      void fetchSiteContent(true).catch(() => {});
      void fetchStoreSettings(canReadAdminSettings).catch(() => {});
      void fetchAdminOrders().catch(() => {});
      void fetchAdminCoupons().catch(() => {});
      void fetchCustomers().catch(() => {});
      void fetchAdminReviews().catch(() => {});
      void fetchInquiryCounts().catch(() => {});
    }
  }, [
    isAuthenticated,
    user?.role,
    fetchAdminProducts,
    fetchAdminTaxonomy,
    fetchLowStockAlerts,
    fetchSiteContent,
    fetchStoreSettings,
    fetchAdminOrders,
    fetchAdminCoupons,
    fetchCustomers,
    fetchAdminReviews,
    fetchInquiryCounts,
  ]);

  useEffect(() => {
    if (!isAuthenticated) return;

    const timers: Record<string, number> = {};
    const schedule = (key: string, fn: () => void) => {
      if (timers[key]) window.clearTimeout(timers[key]);
      timers[key] = window.setTimeout(() => {
        delete timers[key];
        fn();
      }, 150);
    };

    const unsubscribe = subscribeRealtimeInvalidation((event) => {
      switch (event.domain) {
        case 'products':
          schedule('products', () => {
            void fetchAdminProducts().catch(() => {});
            void fetchLowStockAlerts().catch(() => {});
          });
          break;
        case 'inventory':
          schedule('inventory', () => {
            void fetchAdminProducts().catch(() => {});
            void fetchLowStockAlerts().catch(() => {});
          });
          break;
        case 'categories':
        case 'brands':
          schedule('taxonomy', () => {
            void fetchAdminTaxonomy();
          });
          break;
        case 'cms':
          schedule('cms', () => {
            void fetchSiteContent(true).catch(() => {});
          });
          break;
        case 'settings':
          schedule('settings', () => {
            void fetchStoreSettings(canAccessAdminTab('settings', user?.role)).catch(() => {});
          });
          break;
        case 'orders':
          schedule('orders', () => {
            void fetchAdminOrders().catch(() => {});
          });
          break;
        case 'coupons':
          schedule('coupons', () => {
            void fetchAdminCoupons().catch(() => {});
          });
          break;
        case 'reviews':
          schedule('reviews', () => {
            void fetchAdminReviews().catch(() => {});
          });
          break;
        case 'customers':
          schedule('customers', () => {
            void fetchCustomers().catch(() => {});
          });
          break;
        case 'inquiries':
          schedule('inquiries', () => {
            void fetchInquiryCounts().catch(() => {});
          });
          break;
        case 'staff':
          schedule('staff', () => {
            void fetchSession();
          });
          break;
        default:
          break;
      }
    });

    return () => {
      unsubscribe();
      Object.values(timers).forEach((t) => window.clearTimeout(t));
    };
  }, [
    isAuthenticated,
    user?.role,
    fetchSession,
    fetchAdminProducts,
    fetchLowStockAlerts,
    fetchAdminTaxonomy,
    fetchSiteContent,
    fetchStoreSettings,
    fetchAdminOrders,
    fetchAdminCoupons,
    fetchAdminReviews,
    fetchCustomers,
    fetchInquiryCounts,
  ]);

  if (!isInitialized) {
    return (
      <PageLoader
        label="Verifying staff session..."
        minHeightClass="min-h-screen"
      />
    );
  }

  if (!isAuthenticated) {
    return <AdminLogin />;
  }

  const handleOpenEditor = (prod?: Product, defaultCategory?: string) => {
    setEditingProduct(prod || null);
    setDefaultEditorCategory(prod ? undefined : defaultCategory);
    setEditorOpen(true);
  };

  const handleSaveProduct = async (saved: Product) => {
    if (editingProduct) {
      await updateProduct(saved.id, saved);
    } else {
      await addProduct(saved);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F7F7] text-[#252525] flex overflow-x-hidden">
      {/* 1. Admin Sidebar Navigation */}
      <AdminSidebar
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          setMobileSidebarOpen(false);
        }}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      {/* 2. Main Content Viewport */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        {/* Top Control Header */}
        <AdminTopBar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          onOpenMobile={() => setMobileSidebarOpen(true)}
          searchTerm={globalSearch}
          onSearchChange={setGlobalSearch}
        />

        {/* Dynamic Tab Body Container */}
        <main className="flex-1 p-3 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto min-w-0">
          {activeTab === 'dashboard' && (
            <DashboardTab
              onNavigateTab={setActiveTab}
              onOpenProductEditor={() => handleOpenEditor()}
            />
          )}

          {activeTab === 'products' && (
            <ProductsTab
              onOpenEditor={handleOpenEditor}
              searchTerm={globalSearch}
            />
          )}

          {activeTab === 'categories' && (
            <CategoriesTab
              onAddProductForCategory={(categorySlug) => handleOpenEditor(undefined, categorySlug)}
            />
          )}

          {activeTab === 'brands' && <BrandsTab />}

          {activeTab === 'inventory' && <InventoryTab />}

          {activeTab === 'banners' && <BannersTab />}

          {activeTab === 'orders' && (
            <OrdersTab searchTerm={globalSearch} />
          )}

          {activeTab === 'inquiries' && (
            <InquiriesTab
              searchTerm={globalSearch}
              initialInquiryId={deepLinkedInquiryId}
              onClearInitialInquiry={() => {
                setDeepLinkedInquiryId(null);
                if (searchParams.has('inquiryId')) {
                  const next = new URLSearchParams(searchParams);
                  next.delete('inquiryId');
                  setSearchParams(next, { replace: true });
                }
              }}
            />
          )}

          {activeTab === 'customers' && <CustomersTab />}

          {activeTab === 'coupons' && <CouponsTab />}

          {activeTab === 'reviews' && <ReviewsTab />}

          {activeTab === 'content' && <WebContentTab onOpenBanners={() => setActiveTab('banners')} />}

          {activeTab === 'recommendations' && <RecommendationsTab />}

          {activeTab === 'reports' && canAccessAdminTab('reports', user?.role) && <ReportsTab />}

          {activeTab === 'staff' && canAccessAdminTab('staff', user?.role) && <StaffTab />}

          {activeTab === 'settings' && canAccessAdminTab('settings', user?.role) && <SettingsTab />}
        </main>
      </div>

      {/* 3. Slide-out 9-Tab Product Editor Drawer */}
      <ProductEditorDrawer
        product={editingProduct}
        defaultCategory={defaultEditorCategory}
        isOpen={editorOpen}
        onClose={() => setEditorOpen(false)}
        onSaved={handleSaveProduct}
      />
    </div>
  );
}
