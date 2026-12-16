import React, { useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Menu, Search, ExternalLink, Bell, LogOut, CheckCircle2,
  AlertTriangle, ShoppingBag
} from 'lucide-react';
import { useAdminSessionStore } from '@/store/adminSessionStore';
import { useOrderStore } from '@/store/orderStore';
import { useProductStore } from '@/store/productStore';
import { AdminTab } from './AdminSidebar';
import toast from 'react-hot-toast';

interface AdminTopBarProps {
  activeTab: AdminTab;
  onSelectTab: (tab: AdminTab) => void;
  onOpenMobile: () => void;
  searchTerm: string;
  onSearchChange: (val: string) => void;
}

export default function AdminTopBar({
  activeTab,
  onSelectTab,
  onOpenMobile,
  searchTerm,
  onSearchChange,
}: AdminTopBarProps) {
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const { user, logout } = useAdminSessionStore();
  const orders = useOrderStore((state) => state.orders);
  const markAsRead = useOrderStore((state) => state.markAsRead);
  const products = useProductStore((state) => state.products);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setNotificationsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const lowStockProducts = products.filter(
    (p) => p.status === 'published' && p.stockCount <= (p.lowStockThreshold || 5)
  );
  const newOrders = orders.filter((o) => o.isNew || o.status === 'placed');
  const totalAlerts = lowStockProducts.length + newOrders.length;

  const tabTitles: Record<AdminTab, { title: string; subtitle: string }> = {
    dashboard: { title: 'Showroom Executive Overview', subtitle: 'Live telemetry, sales momentum, and store analytics' },
    products: { title: 'Product Catalogue Matrix', subtitle: 'Complete inventory lifecycle, variants, and merchandising' },
    categories: { title: 'Taxonomy & Categories', subtitle: 'Manage product hierarchy and storefront navigation' },
    brands: { title: 'Authorized Brand Directory', subtitle: 'Curate partner electronics brands and heritage' },
    inventory: { title: 'Real-Time Stock & Logistics', subtitle: 'Adjust showroom counts, threshold alerts, and audit logs' },
    orders: { title: 'Showroom & Online Orders', subtitle: 'Customer purchases, tracking fulfillment, and printable invoices' },
    customers: { title: 'Customer Relationship Registry', subtitle: 'Purchase history, lifetime value, and delivery records' },
    coupons: { title: 'Promotional Engine & Coupons', subtitle: 'Create discount codes, limits, and checkout incentives' },
    reviews: { title: 'Customer Experience & Reviews', subtitle: 'Moderate user reviews and rating distributions' },
    content: { title: 'Storefront Homepage Curator', subtitle: 'Hero banners, announcement bar, and featured collections' },
    recommendations: { title: 'Help Me Choose Advisor', subtitle: 'Tune recommendation weights, questions, and ML fallback timeout' },
    reports: { title: 'Analytics & Financial Reports', subtitle: 'Category yields, brand performance, and inventory valuation' },
    staff: { title: 'Staff & Role Management', subtitle: 'Create and manage Manager and Order Staff accounts' },
    settings: { title: 'System & Storefront Settings', subtitle: 'Showroom coordinates, hours, policies, and data backup tools' },
  };

  const handleLogout = async () => {
    await logout();
    toast.success('Logged out of Saitronics admin portal.');
  };

  return (
    <header className="h-16 bg-[#FFFFFF] border-b border-[#E9E9E9] px-4 lg:px-8 flex items-center justify-between shrink-0 sticky top-0 z-30">
      {/* Left: Mobile trigger & Page Titles */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobile}
          className="p-2 rounded-[6px] bg-[#F7F7F7] text-[#252525] hover:text-[#B5122A] lg:hidden border border-[#E9E9E9]"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div>
          <h1 className="text-sm lg:text-base font-bold text-[#252525] tracking-tight">
            {tabTitles[activeTab]?.title}
          </h1>
          <p className="text-[11px] text-[#666666] hidden md:block">
            {tabTitles[activeTab]?.subtitle}
          </p>
        </div>
      </div>

      {/* Right: Actions */}
      <div className="flex items-center gap-3">
        {/* Global Search Input */}
        <div className="relative hidden sm:block w-48 md:w-64">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#858585]">
            <Search className="w-3.5 h-3.5" />
          </div>
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search catalog or orders..."
            className="w-full bg-[#F7F7F7] border border-[#E9E9E9] rounded-[6px] pl-9 pr-3 py-1.5 text-xs text-[#252525] placeholder-[#858585] focus:bg-white focus:outline-none focus:border-[#B5122A] transition-colors"
          />
        </div>

        {/* Live Sync Status Pill */}
        <div className="hidden xl:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#E8F5EC] border border-[#198754]/20 text-[#198754] text-[10px] font-bold tracking-wider uppercase">
          <span className="w-1.5 h-1.5 rounded-full bg-[#198754]" />
          <span>Live Sync</span>
        </div>

        {/* View Storefront Link */}
        <Link
          to="/"
          target="_blank"
          rel="noopener noreferrer"
          className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-[#F7F7F7] hover:bg-[#FFF1F2] border border-[#E9E9E9] hover:border-[#B5122A]/30 text-xs font-semibold text-[#252525] hover:text-[#B5122A] transition-all"
        >
          <span>View Storefront</span>
          <ExternalLink className="w-3.5 h-3.5 text-[#B5122A]" />
        </Link>

        {/* Notifications Dropdown */}
        <div className="relative" ref={dropdownRef}>
          <button
            type="button"
            onClick={() => setNotificationsOpen(!notificationsOpen)}
            className="relative p-2 rounded-[6px] bg-[#F7F7F7] hover:bg-[#FFF1F2] text-[#666666] hover:text-[#B5122A] border border-[#E9E9E9] transition-colors cursor-pointer"
          >
            <Bell className="w-4 h-4" />
            {totalAlerts > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#B5122A] text-white text-[10px] font-bold flex items-center justify-center">
                {totalAlerts > 9 ? '9+' : totalAlerts}
              </span>
            )}
          </button>

          {notificationsOpen && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white border border-[#E9E9E9] rounded-[10px] shadow-[0_12px_32px_rgba(0,0,0,0.1)] overflow-hidden z-50 animate-in fade-in slide-in-from-top-2 duration-150">
              <div className="p-3.5 border-b border-[#E9E9E9] bg-[#F7F7F7] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-[#252525] tracking-wide uppercase">
                    System Alerts
                  </span>
                  <span className="px-1.5 py-0.5 rounded-[4px] text-[10px] font-bold bg-[#FFF1F2] text-[#B5122A] border border-[#B5122A]/20">
                    {totalAlerts}
                  </span>
                </div>
              </div>

              <div className="max-h-80 overflow-y-auto divide-y divide-[#EEEEEE]">
                {totalAlerts === 0 ? (
                  <div className="p-6 text-center text-xs text-[#666666]">
                    <CheckCircle2 className="w-6 h-6 text-[#198754] mx-auto mb-2" />
                    All inventory levels and orders are up to date.
                  </div>
                ) : (
                  <>
                    {newOrders.map((o) => (
                      <div
                        key={o.id}
                        onClick={() => {
                          markAsRead(o.id);
                          onSelectTab('orders');
                          setNotificationsOpen(false);
                        }}
                        className="p-3 hover:bg-[#F7F7F7] cursor-pointer transition-colors flex items-start gap-3"
                      >
                        <div className="p-2 rounded-[6px] bg-[#E8F5EC] text-[#198754] shrink-0 mt-0.5">
                          <ShoppingBag className="w-4 h-4" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-semibold text-[#252525] truncate">
                              Order #{o.id}
                            </span>
                            <span className="text-[10px] text-[#198754] font-bold">
                              ₹{o.grandTotal.toLocaleString('en-IN')}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#666666] truncate">
                            {o.customerName} • {o.items.length} item(s)
                          </p>
                          <span className="text-[10px] text-[#858585] block mt-0.5">{o.date}</span>
                        </div>
                      </div>
                    ))}

                    {lowStockProducts.map((p) => (
                      <div
                        key={p.id}
                        onClick={() => {
                          onSelectTab('inventory');
                          setNotificationsOpen(false);
                        }}
                        className="p-3 hover:bg-[#F7F7F7] cursor-pointer transition-colors flex items-start gap-3"
                      >
                        <div className="p-2 rounded-[6px] bg-[#FFF6E5] text-[#B7791F] shrink-0 mt-0.5">
                          <AlertTriangle className="w-4 h-4" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-semibold text-[#252525] truncate">
                              {p.name}
                            </span>
                            <span className="text-[10px] text-[#B7791F] font-bold">
                              {p.stockCount} left
                            </span>
                          </div>
                          <p className="text-[11px] text-[#666666]">
                            Stock count is at or below threshold ({p.lowStockThreshold || 5}).
                          </p>
                        </div>
                      </div>
                    ))}
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        {/* User Badge & Logout */}
        <div className="flex items-center gap-2 pl-2 border-l border-[#E9E9E9]">
          <div className="hidden sm:block text-right">
            <span className="text-xs font-bold text-[#252525] block">
              {user?.name || 'Staff Member'}
            </span>
            <span className="text-[10px] text-[#198754] font-semibold block uppercase">
              {user?.role ? user.role.replace('_', ' ') : 'Staff'}
            </span>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            title="Log Out"
            className="p-2 rounded-[6px] bg-[#F7F7F7] hover:bg-[#FFF1F2] text-[#666666] hover:text-[#B5122A] border border-[#E9E9E9] hover:border-[#B5122A]/30 transition-all cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
