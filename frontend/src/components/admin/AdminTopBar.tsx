import React, { useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Menu, Search, ExternalLink, Bell, LogOut, CheckCircle2,
  AlertTriangle, ShoppingBag, Inbox
} from 'lucide-react';
import { useAdminSessionStore } from '@/store/adminSessionStore';
import { useOrderStore } from '@/store/orderStore';
import { useProductStore } from '@/store/productStore';
import { useInquiryStore } from '@/store/inquiryStore';
import { subscribeWsStatus, WsConnectionStatus } from '@/store/syncEngine';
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
  const [wsStatus, setWsStatus] = useState<WsConnectionStatus>('connecting');
  const dropdownRef = useRef<HTMLDivElement>(null);

  const { user, logout } = useAdminSessionStore();
  const orders = useOrderStore((state) => state.orders);
  const markAsRead = useOrderStore((state) => state.markAsRead);
  const products = useProductStore((state) => state.products);
  const inquiryCounts = useInquiryStore((state) => state.counts);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setNotificationsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    const unsubWs = subscribeWsStatus(setWsStatus);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      unsubWs();
    };
  }, []);

  const lowStockProducts = products.filter(
    (p) => p.status === 'published' && p.stockCount <= (p.lowStockThreshold || 5)
  );
  const newOrders = orders.filter((o) => o.isNew || o.status === 'placed');
  const unreadInquiriesCount = inquiryCounts.unread || 0;
  const totalAlerts = lowStockProducts.length + newOrders.length + (unreadInquiriesCount > 0 ? 1 : 0);

  const tabTitles: Record<AdminTab, { title: string; subtitle: string }> = {
    dashboard: { title: 'Home & Daily Summary', subtitle: 'Quick view of orders, total sales, and low stock items' },
    products: { title: 'Phones & Products', subtitle: 'Add new products, change prices, or edit product photos' },
    categories: { title: 'Product Categories', subtitle: 'Manage Smartphones, Laptops, Audio and top menu bar' },
    brands: { title: 'Brands List', subtitle: 'Add or hide phone and laptop brands in the shop' },
    inventory: { title: 'Shop Stock Counter', subtitle: 'Use + and - buttons to update how many pieces are in stock' },
    banners: { title: 'Banners & Campaigns', subtitle: 'Upload top campaign banners, toggle visibility, and link category-specific products' },
    orders: { title: 'Customer Orders', subtitle: 'Check new orders, pack items, mark Shipped or Delivered, and print bills' },
    inquiries: { title: 'Customer Inquiries', subtitle: 'Manage messages, product questions, demo requests, and stock reservations' },
    customers: { title: 'Customers List', subtitle: 'See customer phone numbers, addresses, and past orders' },
    coupons: { title: 'Discount Coupons', subtitle: 'Create and turn on/off offer codes for checkout' },
    reviews: { title: 'Customer Reviews', subtitle: 'Approve or hide customer ratings and comments' },
    content: { title: 'Website Banners & Menu', subtitle: 'Edit homepage banners, top notice bar, and menu links' },
    recommendations: { title: 'AI Chatbot Setup', subtitle: 'Edit chatbot questions that help customers pick a device' },
    reports: { title: 'Sales Reports', subtitle: 'Monthly sales numbers, best-selling items, and stock value' },
    staff: { title: 'Staff Accounts', subtitle: 'Add showroom staff and control who can edit prices or refunds' },
    settings: { title: 'Shop Settings', subtitle: 'Showroom address, phone number, opening hours, and delivery area' },
  };

  const handleLogout = async () => {
    await logout();
    toast.success('Logged out of Saitronics admin portal.');
  };

  return (
    <header className="bg-[#FFFFFF] border-b border-[#E9E9E9] sticky top-0 z-30 shrink-0">
      <div className="min-h-[4rem] sm:h-20 px-3 sm:px-6 lg:px-8 py-2 sm:py-0 flex items-center justify-between gap-2 sm:gap-3">
        {/* Left: Mobile trigger & Page Titles */}
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={onOpenMobile}
            className="px-2.5 sm:px-3 py-2 rounded-[8px] bg-[#F7F7F7] text-[#252525] hover:text-[#B5122A] lg:hidden border border-[#E9E9E9] inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold shrink-0 cursor-pointer"
          >
            <Menu className="w-5 h-5" />
            <span className="hidden xs:inline">Menu</span>
          </button>

          <div className="min-w-0">
            <h1 className="text-sm sm:text-base lg:text-xl font-extrabold text-[#252525] tracking-tight truncate">
              {tabTitles[activeTab]?.title}
            </h1>
            <p className="text-xs text-[#666666] hidden md:block truncate">
              {tabTitles[activeTab]?.subtitle}
            </p>
          </div>
        </div>

        {/* Right: Actions */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {/* Global Search Input */}
        <div className="relative hidden sm:block w-52 md:w-72">
          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#858585]">
            <Search className="w-4 h-4" />
          </div>
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search order, phone, or product..."
            className="w-full bg-[#F7F7F7] border border-[#E9E9E9] rounded-[8px] pl-10 pr-3 py-2.5 text-sm text-[#252525] placeholder-[#858585] focus:bg-white focus:outline-none focus:border-[#B5122A] transition-colors"
          />
        </div>

        {/* Live WebSocket Sync Status Pill */}
        <div
          title={
            wsStatus === 'connected'
              ? 'Live auto-refresh is working'
              : 'Connecting live sync...'
          }
          className={`hidden xl:flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-bold ${
            wsStatus === 'connected'
              ? 'bg-[#E8F5EC] border-[#198754]/20 text-[#198754]'
              : 'bg-[#FFF6E5] border-[#B7791F]/25 text-[#B7791F]'
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full ${
              wsStatus === 'connected' ? 'bg-[#198754] animate-pulse' : 'bg-[#B7791F]'
            }`}
          />
          <span>{wsStatus === 'connected' ? 'Live Sync On' : 'Connecting...'}</span>
        </div>

        {/* View Storefront Link */}
        <Link
          to="/"
          target="_blank"
          rel="noopener noreferrer"
          className="hidden sm:inline-flex items-center gap-2 px-3.5 py-2.5 rounded-[8px] bg-[#F7F7F7] hover:bg-[#FFF1F2] border border-[#E9E9E9] hover:border-[#B5122A]/30 text-sm font-bold text-[#252525] hover:text-[#B5122A] transition-all"
        >
          <span>Open Website</span>
          <ExternalLink className="w-4 h-4 text-[#B5122A]" />
        </Link>

        {/* Notifications Dropdown */}
        <div className="relative" ref={dropdownRef}>
          <button
            type="button"
            onClick={() => setNotificationsOpen(!notificationsOpen)}
            aria-label="Alerts"
            className="relative p-2.5 rounded-[8px] bg-[#F7F7F7] hover:bg-[#FFF1F2] text-[#666666] hover:text-[#B5122A] border border-[#E9E9E9] transition-colors cursor-pointer"
          >
            <Bell className="w-5 h-5" />
            {totalAlerts > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-[#B5122A] text-white text-xs font-bold flex items-center justify-center">
                {totalAlerts > 9 ? '9+' : totalAlerts}
              </span>
            )}
          </button>

          {notificationsOpen && (
            <div className="fixed sm:absolute left-3 right-3 sm:left-auto sm:right-0 mt-2 sm:w-96 bg-white border border-[#E9E9E9] rounded-[10px] shadow-[0_12px_32px_rgba(0,0,0,0.12)] overflow-hidden z-50 animate-in fade-in slide-in-from-top-2 duration-150">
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
                    {unreadInquiriesCount > 0 && (
                      <div
                        onClick={() => {
                          onSelectTab('inquiries');
                          setNotificationsOpen(false);
                        }}
                        className="p-3 hover:bg-[#F7F7F7] cursor-pointer transition-colors flex items-start gap-3"
                      >
                        <div className="p-2 rounded-[6px] bg-[#FFF1F2] text-[#B5122A] shrink-0 mt-0.5">
                          <Inbox className="w-4 h-4" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-semibold text-[#252525] truncate">
                              Customer Inquiries
                            </span>
                            <span className="text-[10px] text-[#B5122A] font-bold">
                              {unreadInquiriesCount} unread
                            </span>
                          </div>
                          <p className="text-[11px] text-[#666666]">
                            {inquiryCounts.new} new request(s) awaiting review.
                          </p>
                        </div>
                      </div>
                    )}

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
            className="px-2.5 sm:px-3 py-2 rounded-[8px] bg-[#F7F7F7] hover:bg-[#FFF1F2] text-[#252525] hover:text-[#B5122A] border border-[#E9E9E9] hover:border-[#B5122A]/30 transition-all cursor-pointer inline-flex items-center gap-1.5 text-xs font-bold"
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden md:inline">Log Out</span>
          </button>
        </div>
      </div>
      </div>

      {/* Mobile Global Search Strip */}
      <div className="px-3 pb-2.5 sm:hidden border-t border-[#F1F1F1] pt-2">
        <div className="relative">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#858585]">
            <Search className="w-4 h-4" />
          </div>
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search order, phone, or product..."
            className="w-full bg-[#F7F7F7] border border-[#E9E9E9] rounded-[8px] pl-9 pr-3 py-2 text-sm text-[#252525] placeholder-[#858585] focus:bg-white focus:outline-none focus:border-[#B5122A]"
          />
        </div>
      </div>
    </header>
  );
}
