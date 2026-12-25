import React from 'react';
import { Link } from 'react-router-dom';
import {
  LayoutDashboard, Package, Layers, Bookmark, Warehouse,
  ShoppingBag, Users, Ticket, MessageSquare, Globe,
  BarChart3, Settings, ShieldCheck, Sparkles, X, ExternalLink, Inbox, Image
} from 'lucide-react';
import { useProductStore } from '@/store/productStore';
import { useOrderStore } from '@/store/orderStore';
import { useReviewStore } from '@/store/reviewStore';
import { useInquiryStore } from '@/store/inquiryStore';
import { useSiteContentStore } from '@/store/siteContentStore';
import { useAdminSessionStore } from '@/store/adminSessionStore';
import SaitronicsLogo from '@/components/ui/SaitronicsLogo';
import { UserRole } from '@/types';

export type AdminTab =
  | 'dashboard'
  | 'products'
  | 'categories'
  | 'brands'
  | 'inventory'
  | 'banners'
  | 'orders'
  | 'inquiries'
  | 'customers'
  | 'coupons'
  | 'reviews'
  | 'content'
  | 'recommendations'
  | 'reports'
  | 'staff'
  | 'settings';

export function canAccessAdminTab(tab: AdminTab, role?: UserRole | null): boolean {
  if (tab === 'staff') return role === 'owner';
  if (tab === 'reports' || tab === 'settings') {
    return role === 'owner' || role === 'manager';
  }
  return true;
}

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
  const inquiryCounts = useInquiryStore((state) => state.counts);
  const topBannerEnabled = useSiteContentStore((state) => Boolean(state.content.topBanner?.isEnabled));
  const currentUser = useAdminSessionStore((state) => state.user);

  const lowStockCount = products.filter(
    (p) => p.status === 'published' && p.stockCount <= (p.lowStockThreshold || 5)
  ).length;

  const newOrdersCount = orders.filter((o) => o.isNew || o.status === 'placed').length;
  const pendingReviewsCount = reviews.filter((r) => r.status === 'pending').length;
  const activeInquiriesCount = inquiryCounts.unread || inquiryCounts.new;

  const dailyItems: { id: AdminTab; label: string; icon: React.ElementType; badge?: number | string; badgeColor?: string }[] = [
    { id: 'dashboard', label: 'Home Summary', icon: LayoutDashboard },
    { id: 'orders', label: 'Orders', icon: ShoppingBag, badge: newOrdersCount > 0 ? newOrdersCount : undefined, badgeColor: 'bg-[#E8F5EC] text-[#198754] border border-[#198754]/25' },
    { id: 'inquiries', label: 'Inquiries', icon: Inbox, badge: activeInquiriesCount > 0 ? activeInquiriesCount : undefined, badgeColor: 'bg-[#FFF1F2] text-[#B5122A] border border-[#B5122A]/25' },
    { id: 'products', label: 'Products', icon: Package },
    { id: 'inventory', label: 'Stock Count', icon: Warehouse, badge: lowStockCount > 0 ? lowStockCount : undefined, badgeColor: 'bg-[#FDECEC] text-[#C62828] border border-[#C62828]/25' },
    {
      id: 'banners',
      label: 'Banners',
      icon: Image,
      badge: topBannerEnabled ? 'Live' : undefined,
      badgeColor: 'bg-[#E8F5EC] text-[#198754] border border-[#198754]/25',
    },
  ];

  const setupItems: { id: AdminTab; label: string; icon: React.ElementType; badge?: number; badgeColor?: string }[] = [
    { id: 'categories', label: 'Categories', icon: Layers },
    { id: 'brands', label: 'Brands', icon: Bookmark },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'coupons', label: 'Discounts', icon: Ticket },
    { id: 'reviews', label: 'Reviews', icon: MessageSquare, badge: pendingReviewsCount > 0 ? pendingReviewsCount : undefined, badgeColor: 'bg-[#EAF3FA] text-[#2874A6] border border-[#2874A6]/25' },
    { id: 'content', label: 'Website & Menu', icon: Globe },
    { id: 'recommendations', label: 'AI Chatbot', icon: Sparkles },
    ...(canAccessAdminTab('reports', currentUser?.role)
      ? [{ id: 'reports' as AdminTab, label: 'Sales Reports', icon: BarChart3 }]
      : []),
    ...(canAccessAdminTab('staff', currentUser?.role)
      ? [{ id: 'staff' as AdminTab, label: 'Staff Accounts', icon: ShieldCheck }]
      : []),
    ...(canAccessAdminTab('settings', currentUser?.role)
      ? [{ id: 'settings' as AdminTab, label: 'Shop Settings', icon: Settings }]
      : []),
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
        className={`fixed lg:sticky top-0 left-0 h-screen w-72 bg-[#FFFFFF] border-r border-[#E9E9E9] flex flex-col z-50 transition-transform duration-300 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Brand Header */}
        <div className="h-20 px-5 border-b border-[#E9E9E9] flex items-center justify-between shrink-0 bg-[#FFFFFF]">
          <SaitronicsLogo href="/admin" size="sm" subtitle="Shop Admin" />

          <button
            type="button"
            onClick={onCloseMobile}
            className="p-2 rounded-[8px] text-[#666666] hover:text-[#252525] lg:hidden"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Navigation List */}
        <div className="flex-1 overflow-y-auto px-3.5 py-4 space-y-5 custom-scrollbar">
          <div className="space-y-1.5">
            <div className="px-3 pb-1 text-xs font-extrabold tracking-wider text-[#B5122A] uppercase">
              Daily Work
            </div>

            {dailyItems.map((item) => {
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
                  className={`w-full flex items-center justify-between px-3.5 py-3 rounded-[10px] text-sm font-bold transition-all group cursor-pointer ${
                    isActive
                      ? 'bg-[#FFF1F2] text-[#B5122A] border border-[#B5122A]/25 shadow-xs'
                      : 'text-[#252525] hover:bg-[#F7F7F7] hover:text-[#B5122A] border border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`p-2 rounded-[8px] transition-colors ${
                        isActive
                          ? 'bg-[#B5122A] text-white'
                          : 'bg-[#F7F7F7] text-[#555555] group-hover:text-[#B5122A] group-hover:bg-[#FFF1F2]'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <span>{item.label}</span>
                  </div>

                  {item.badge !== undefined && (
                    <span
                      className={`px-2.5 py-0.5 text-xs font-extrabold rounded-full ${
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

          <div className="space-y-1.5 pt-3 border-t border-[#EEEEEE]">
            <div className="px-3 pb-1 text-xs font-extrabold tracking-wider text-[#666666] uppercase">
              Shop Setup &amp; Tools
            </div>

            {setupItems.map((item) => {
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
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-[10px] text-sm font-semibold transition-all group cursor-pointer ${
                    isActive
                      ? 'bg-[#FFF1F2] text-[#B5122A] border border-[#B5122A]/25'
                      : 'text-[#252525] hover:bg-[#F7F7F7] hover:text-[#B5122A] border border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`p-1.5 rounded-[8px] transition-colors ${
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
                      className={`px-2.5 py-0.5 text-xs font-bold rounded-full ${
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
        </div>

        {/* Footer Quick Links */}
        <div className="p-3.5 border-t border-[#E9E9E9] shrink-0 bg-[#F7F7F7]">
          <Link
            to="/"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between px-4 py-3 rounded-[8px] text-sm font-bold text-[#252525] bg-white hover:border-[#B5122A]/40 hover:text-[#B5122A] border border-[#E9E9E9] transition-colors"
          >
            <span>Open Customer Website</span>
            <ExternalLink className="w-4 h-4 text-[#B5122A]" />
          </Link>
        </div>
      </aside>
    </>
  );
}
