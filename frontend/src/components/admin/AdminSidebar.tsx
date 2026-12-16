import React from 'react';
import { Link } from 'react-router-dom';
import {
  LayoutDashboard, Package, Layers, Bookmark, Warehouse,
  ShoppingBag, Users, Ticket, MessageSquare, Globe,
  BarChart3, Settings, ShieldCheck, Sparkles, X, ExternalLink
} from 'lucide-react';
import { useProductStore } from '@/store/productStore';
import { useOrderStore } from '@/store/orderStore';
import { useReviewStore } from '@/store/reviewStore';
import { useAdminSessionStore } from '@/store/adminSessionStore';
import SaitronicsLogo from '@/components/ui/SaitronicsLogo';

export type AdminTab =
  | 'dashboard'
  | 'products'
  | 'categories'
  | 'brands'
  | 'inventory'
  | 'orders'
  | 'customers'
  | 'coupons'
  | 'reviews'
  | 'content'
  | 'recommendations'
  | 'reports'
  | 'staff'
  | 'settings';

interface AdminSidebarProps {
  activeTab: AdminTab;
  onSelectTab: (tab: AdminTab) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export default function AdminSidebar({
  activeTab,
  onSelectTab,
  mobileOpen,
  onCloseMobile,
}: AdminSidebarProps) {
  const products = useProductStore((state) => state.products);
  const orders = useOrderStore((state) => state.orders);
  const reviews = useReviewStore((state) => state.reviews);
  const currentUser = useAdminSessionStore((state) => state.user);

  const lowStockCount = products.filter(
    (p) => p.status === 'published' && p.stockCount <= (p.lowStockThreshold || 5)
  ).length;

  const newOrdersCount = orders.filter((o) => o.isNew || o.status === 'placed').length;
  const pendingReviewsCount = reviews.filter((r) => r.status === 'pending').length;

  const navItems: { id: AdminTab; label: string; icon: React.ElementType; badge?: number; badgeColor?: string }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'products', label: 'Products', icon: Package, badge: lowStockCount > 0 ? lowStockCount : undefined, badgeColor: 'bg-[#FFF6E5] text-[#B7791F] border border-[#B7791F]/25' },
    { id: 'categories', label: 'Categories', icon: Layers },
    { id: 'brands', label: 'Brands', icon: Bookmark },
    { id: 'inventory', label: 'Inventory', icon: Warehouse, badge: lowStockCount > 0 ? lowStockCount : undefined, badgeColor: 'bg-[#FDECEC] text-[#C62828] border border-[#C62828]/25' },
    { id: 'orders', label: 'Orders', icon: ShoppingBag, badge: newOrdersCount > 0 ? newOrdersCount : undefined, badgeColor: 'bg-[#E8F5EC] text-[#198754] border border-[#198754]/25' },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'coupons', label: 'Coupons', icon: Ticket },
    { id: 'reviews', label: 'Reviews', icon: MessageSquare, badge: pendingReviewsCount > 0 ? pendingReviewsCount : undefined, badgeColor: 'bg-[#EAF3FA] text-[#2874A6] border border-[#2874A6]/25' },
    { id: 'content', label: 'Website Content', icon: Globe },
    { id: 'recommendations', label: 'Help Me Choose', icon: Sparkles },
    { id: 'reports', label: 'Reports', icon: BarChart3 },
    ...(currentUser?.role === 'owner'
      ? [{ id: 'staff' as AdminTab, label: 'Staff & Roles', icon: ShieldCheck }]
      : []),
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <>
      {mobileOpen && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 bg-[#252525]/40 backdrop-blur-sm z-40 lg:hidden"
        />
      )}

      <aside
        className={`fixed lg:sticky top-0 left-0 h-screen w-64 bg-[#FFFFFF] border-r border-[#E9E9E9] flex flex-col z-50 transition-transform duration-300 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Brand Header */}
        <div className="h-16 px-4 border-b border-[#E9E9E9] flex items-center justify-between shrink-0 bg-[#FFFFFF]">
          <SaitronicsLogo href="/admin" size="sm" subtitle="Control Center" />

          <button
            type="button"
            onClick={onCloseMobile}
            className="p-1.5 rounded-[6px] text-[#666666] hover:text-[#252525] lg:hidden"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation List */}
        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-1 custom-scrollbar">
          <div className="px-3 pb-2 text-[10px] font-bold tracking-widest text-[#858585] uppercase">
            Management
          </div>

          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectTab(item.id);
                  onCloseMobile();
                }}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-[8px] text-xs font-semibold transition-all group cursor-pointer ${
                  isActive
                    ? 'bg-[#FFF1F2] text-[#B5122A] border border-[#B5122A]/20'
                    : 'text-[#252525] hover:bg-[#F7F7F7] hover:text-[#B5122A] border border-transparent'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`p-1.5 rounded-[6px] transition-colors ${
                      isActive
                        ? 'bg-[#B5122A] text-white'
                        : 'bg-[#F7F7F7] text-[#666666] group-hover:text-[#B5122A] group-hover:bg-[#FFF1F2]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <span>{item.label}</span>
                </div>

                {item.badge !== undefined && (
                  <span
                    className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${
                      item.badgeColor || 'bg-[#F1F1F1] text-[#252525]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Footer Quick Links */}
        <div className="p-3 border-t border-[#E9E9E9] shrink-0 bg-[#F7F7F7]">
          <Link
            to="/"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between px-3 py-2 rounded-[6px] text-xs font-semibold text-[#252525] bg-white hover:border-[#B5122A]/40 hover:text-[#B5122A] border border-[#E9E9E9] transition-colors"
          >
            <span>Open Storefront</span>
            <ExternalLink className="w-3.5 h-3.5 text-[#B5122A]" />
          </Link>
        </div>
      </aside>
    </>
  );
}
