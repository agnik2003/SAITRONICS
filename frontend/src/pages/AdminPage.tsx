import React, { useEffect, useState } from 'react';
import { useAdminSessionStore } from '@/store/adminSessionStore';
import { useProductStore } from '@/store/productStore';
import { useTaxonomyStore } from '@/store/taxonomyStore';
import { useSiteContentStore } from '@/store/siteContentStore';
import { useStoreSettingsStore } from '@/store/storeSettingsStore';
import { useOrderStore } from '@/store/orderStore';
import { useCouponStore } from '@/store/couponStore';
import { useCustomerStore } from '@/store/customerStore';
import { useReviewStore } from '@/store/reviewStore';
import { Product } from '@/types';

import AdminLogin from '@/components/admin/AdminLogin';
import AdminSidebar, { AdminTab } from '@/components/admin/AdminSidebar';
import AdminTopBar from '@/components/admin/AdminTopBar';

import DashboardTab from '@/components/admin/tabs/DashboardTab';
import ProductsTab from '@/components/admin/tabs/ProductsTab';
import ProductEditorDrawer from '@/components/admin/tabs/ProductEditorDrawer';
import CategoriesTab from '@/components/admin/tabs/CategoriesTab';
import BrandsTab from '@/components/admin/tabs/BrandsTab';
import InventoryTab from '@/components/admin/tabs/InventoryTab';
import OrdersTab from '@/components/admin/tabs/OrdersTab';
import CustomersTab from '@/components/admin/tabs/CustomersTab';
import CouponsTab from '@/components/admin/tabs/CouponsTab';
import ReviewsTab from '@/components/admin/tabs/ReviewsTab';
import WebContentTab from '@/components/admin/tabs/WebContentTab';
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

  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  useEffect(() => {
    void fetchSession();
  }, [fetchSession]);

  useEffect(() => {
    if (isAuthenticated) {
      void fetchAdminProducts().catch(() => {});
      void fetchAdminTaxonomy();
      void fetchLowStockAlerts().catch(() => {});
      void fetchSiteContent(true).catch(() => {});
      void fetchStoreSettings(true).catch(() => {});
      void fetchAdminOrders().catch(() => {});
      void fetchAdminCoupons().catch(() => {});
      void fetchCustomers().catch(() => {});
      void fetchAdminReviews().catch(() => {});
    }
  }, [
    isAuthenticated,
    fetchAdminProducts,
    fetchAdminTaxonomy,
    fetchLowStockAlerts,
    fetchSiteContent,
    fetchStoreSettings,
    fetchAdminOrders,
    fetchAdminCoupons,
    fetchCustomers,
    fetchAdminReviews,
  ]);

  if (!isInitialized) {
    return (
      <div className="min-h-screen bg-[#F7F7F7] flex items-center justify-center text-xs text-[#666666]">
        Verifying staff session...
      </div>
    );
  }

  if (!isAuthenticated) {
    return <AdminLogin />;
  }

  const handleOpenEditor = (prod?: Product) => {
    setEditingProduct(prod || null);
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
    <div className="min-h-screen bg-[#F7F7F7] text-[#252525] flex">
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
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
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

          {activeTab === 'categories' && <CategoriesTab />}

          {activeTab === 'brands' && <BrandsTab />}

          {activeTab === 'inventory' && <InventoryTab />}

          {activeTab === 'orders' && (
            <OrdersTab searchTerm={globalSearch} />
          )}

          {activeTab === 'customers' && <CustomersTab />}

          {activeTab === 'coupons' && <CouponsTab />}

          {activeTab === 'reviews' && <ReviewsTab />}

          {activeTab === 'content' && <WebContentTab />}

          {activeTab === 'recommendations' && <RecommendationsTab />}

          {activeTab === 'reports' && <ReportsTab />}

          {activeTab === 'staff' && user?.role === 'owner' && <StaffTab />}

          {activeTab === 'settings' && <SettingsTab />}
        </main>
      </div>

      {/* 3. Slide-out 9-Tab Product Editor Drawer */}
      <ProductEditorDrawer
        product={editingProduct}
        isOpen={editorOpen}
        onClose={() => setEditorOpen(false)}
        onSaved={handleSaveProduct}
      />
    </div>
  );
}
