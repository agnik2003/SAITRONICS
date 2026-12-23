import React from 'react';
import {
  TrendingUp, ShoppingBag, Package, AlertTriangle,
  Plus, CheckCircle2, Clock, Truck, XCircle, ArrowRight, Inbox
} from 'lucide-react';
import { useProductStore } from '@/store/productStore';
import { useOrderStore } from '@/store/orderStore';
import { useCustomerStore } from '@/store/customerStore';
import { useInquiryStore } from '@/store/inquiryStore';
import { AdminTab } from '../AdminSidebar';

interface DashboardTabProps {
  onNavigateTab: (tab: AdminTab) => void;
  onOpenProductEditor: () => void;
}

export default function DashboardTab({ onNavigateTab, onOpenProductEditor }: DashboardTabProps) {
  const products = useProductStore((state) => state.products);
  const orders = useOrderStore((state) => state.orders);
  const customers = useCustomerStore((state) => state.customers);
  const inquiryCounts = useInquiryStore((state) => state.counts);

  const nonCancelledOrders = orders.filter(
    (o) => o.status !== 'cancelled' && o.status !== 'delivery_rejected'
  );
  const totalRevenue = nonCancelledOrders.reduce((acc, o) => acc + o.grandTotal, 0);

  const activeProducts = products.filter((p) => p.status === 'published');
  const outOfStockCount = activeProducts.filter((p) => p.stockCount === 0).length;
  const lowStockCount = activeProducts.filter(
    (p) => p.stockCount > 0 && p.stockCount <= (p.lowStockThreshold || 5)
  ).length;

  const ordersByStatus = {
    placed: orders.filter(
      (o) =>
        o.status === 'placed' ||
        o.status === 'pending_payment' ||
        o.status === 'pending_delivery_approval' ||
        o.status === 'ready_for_pickup'
    ).length,
    processing: orders.filter((o) => o.status === 'processing').length,
    shipped: orders.filter((o) => o.status === 'shipped').length,
    delivered: orders.filter((o) => o.status === 'delivered').length,
    cancelled: orders.filter(
      (o) => o.status === 'cancelled' || o.status === 'delivery_rejected'
    ).length,
  };

  const recentOrders = [...orders]
    .sort((a, b) => new Date(b.createdAt || b.date).getTime() - new Date(a.createdAt || a.date).getTime())
    .slice(0, 5);

  const lowStockItems = activeProducts
    .filter((p) => p.stockCount <= (p.lowStockThreshold || 5))
    .slice(0, 5);

  return (
    <div className="space-y-6">
      {/* Top Welcome & Large Everyday Actions */}
      <div className="p-6 sm:p-7 rounded-[12px] bg-white border border-[#E9E9E9] border-l-4 border-l-[#B5122A] shadow-[0_2px_6px_rgba(0,0,0,0.03)] space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#B5122A]">
                Showroom Desk
              </span>
              <span className="w-2 h-2 rounded-full bg-[#198754]" />
              <span className="text-xs text-[#198754] font-bold">Shop Online &amp; Synced</span>
            </div>
            <h2 className="text-2xl md:text-3xl font-black text-[#252525] tracking-tight">
              Welcome to Saitronics Admin
            </h2>
            <p className="text-sm text-[#666666] mt-1">
              Pick any big button below to check orders, add products, or update shop stock.
            </p>
          </div>
        </div>

        {/* Big Friendly Task Buttons for Staff */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          <button
            type="button"
            onClick={() => onNavigateTab('orders')}
            className="p-4 rounded-[10px] bg-[#B5122A] hover:bg-[#8F1024] text-white text-left transition-all shadow-sm cursor-pointer flex items-center justify-between gap-3"
          >
            <div>
              <span className="text-base font-extrabold block">Check Orders</span>
              <span className="text-xs text-white/85 block mt-0.5">
                {ordersByStatus.placed} new / waiting
              </span>
            </div>
            <ShoppingBag className="w-7 h-7 shrink-0 opacity-90" />
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('inquiries')}
            className="p-4 rounded-[10px] bg-[#F7F7F7] hover:bg-[#FFF1F2] text-[#252525] hover:text-[#B5122A] border border-[#E9E9E9] hover:border-[#B5122A]/40 text-left transition-all cursor-pointer flex items-center justify-between gap-3"
          >
            <div>
              <span className="text-base font-extrabold block">Inquiries</span>
              <span className="text-xs text-[#666666] block mt-0.5">
                {inquiryCounts.new} new • {inquiryCounts.unread} unread
              </span>
            </div>
            <Inbox className="w-7 h-7 shrink-0 text-[#B5122A]" />
          </button>

          <button
            type="button"
            onClick={onOpenProductEditor}
            className="p-4 rounded-[10px] bg-[#252525] hover:bg-[#3A3A3A] text-white text-left transition-all shadow-sm cursor-pointer flex items-center justify-between gap-3"
          >
            <div>
              <span className="text-base font-extrabold block">+ Add Product</span>
              <span className="text-xs text-white/80 block mt-0.5">
                Add new phone or laptop
              </span>
            </div>
            <Plus className="w-7 h-7 shrink-0 opacity-90" />
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('inventory')}
            className="p-4 rounded-[10px] bg-[#F7F7F7] hover:bg-[#FFF1F2] text-[#252525] hover:text-[#B5122A] border border-[#E9E9E9] hover:border-[#B5122A]/40 text-left transition-all cursor-pointer flex items-center justify-between gap-3"
          >
            <div>
              <span className="text-base font-extrabold block">Update Stock</span>
              <span className="text-xs text-[#666666] block mt-0.5">
                {lowStockCount + outOfStockCount} items running low
              </span>
            </div>
            <AlertTriangle className="w-7 h-7 shrink-0 text-[#B5122A]" />
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('products')}
            className="p-4 rounded-[10px] bg-[#F7F7F7] hover:bg-[#FFF1F2] text-[#252525] hover:text-[#B5122A] border border-[#E9E9E9] hover:border-[#B5122A]/40 text-left transition-all cursor-pointer flex items-center justify-between gap-3"
          >
            <div>
              <span className="text-base font-extrabold block">All Products</span>
              <span className="text-xs text-[#666666] block mt-0.5">
                {activeProducts.length} live on website
              </span>
            </div>
            <Package className="w-7 h-7 shrink-0 text-[#B5122A]" />
          </button>
        </div>
      </div>

      {/* 4 Primary KPI Cards (Larger & Plain English) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-6 rounded-[12px] bg-white border border-[#E9E9E9] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex items-center justify-between text-sm text-[#555555] mb-2 font-bold">
            <span>Total Sales</span>
            <div className="p-2 rounded-[8px] bg-[#E8F5EC] text-[#198754]">
              <TrendingUp className="w-5 h-5" />
            </div>
          </div>
          <div className="text-3xl font-black text-[#B5122A] tracking-tight tabular-nums">
            ₹{totalRevenue.toLocaleString('en-IN')}
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-xs text-[#666666]">
            <span className="text-[#198754] font-bold">{nonCancelledOrders.length} active orders</span>
            <span>recorded</span>
          </div>
        </div>

        <div className="p-6 rounded-[12px] bg-white border border-[#E9E9E9] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex items-center justify-between text-sm text-[#555555] mb-2 font-bold">
            <span>All Orders</span>
            <div className="p-2 rounded-[8px] bg-[#EAF3FA] text-[#2874A6]">
              <ShoppingBag className="w-5 h-5" />
            </div>
          </div>
          <div className="text-3xl font-black text-[#252525] tracking-tight tabular-nums">
            {orders.length}
          </div>
          <div className="mt-2 flex items-center gap-2 text-xs text-[#666666]">
            <span className="text-[#B7791F] font-bold">{ordersByStatus.placed + ordersByStatus.processing} in progress</span>
            <span>•</span>
            <span className="text-[#198754] font-bold">{ordersByStatus.delivered} delivered</span>
          </div>
        </div>

        <div className="p-6 rounded-[12px] bg-white border border-[#E9E9E9] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex items-center justify-between text-sm text-[#555555] mb-2 font-bold">
            <span>Products in Shop</span>
            <div className="p-2 rounded-[8px] bg-[#F7F7F7] text-[#252525]">
              <Package className="w-5 h-5" />
            </div>
          </div>
          <div className="text-3xl font-black text-[#252525] tracking-tight tabular-nums">
            {activeProducts.length} <span className="text-sm font-semibold text-[#666666]">Models</span>
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-xs text-[#666666]">
            <span className="text-[#252525] font-bold">{products.reduce((acc, p) => acc + p.stockCount, 0)} pieces</span>
            <span>available in stock</span>
          </div>
        </div>

        <div className="p-6 rounded-[12px] bg-white border border-[#E9E9E9] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex items-center justify-between text-sm text-[#555555] mb-2 font-bold">
            <span>Need Restock</span>
            <div className="p-2 rounded-[8px] bg-[#FFF1F2] text-[#B5122A]">
              <AlertTriangle className="w-5 h-5" />
            </div>
          </div>
          <div className="text-3xl font-black text-[#B5122A] tracking-tight tabular-nums">
            {lowStockCount + outOfStockCount}
          </div>
          <div className="mt-2 flex items-center gap-2 text-xs text-[#666666]">
            <span className="text-[#C62828] font-bold">{outOfStockCount} empty</span>
            <span>•</span>
            <span className="text-[#B7791F] font-bold">{lowStockCount} low</span>
          </div>
        </div>
      </div>

      {/* Middle Row: Order Progress & Customers */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 p-6 rounded-[12px] bg-white border border-[#E9E9E9] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-extrabold text-[#252525]">
                Order Steps Right Now
              </h3>
              <p className="text-xs text-[#666666]">Click Manage Orders to update any order</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('orders')}
              className="px-3.5 py-2 rounded-[8px] bg-[#FFF1F2] text-xs text-[#B5122A] hover:bg-[#B5122A] hover:text-white flex items-center gap-1.5 font-bold cursor-pointer transition-colors"
            >
              <span>Manage Orders</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="p-4 rounded-[10px] bg-[#F7F7F7] border border-[#E9E9E9] text-center">
              <Clock className="w-5 h-5 text-[#2874A6] mx-auto mb-1.5" />
              <div className="text-2xl font-black text-[#252525] tabular-nums">{ordersByStatus.placed}</div>
              <div className="text-xs text-[#555555] font-bold">New / Placed</div>
            </div>

            <div className="p-4 rounded-[10px] bg-[#F7F7F7] border border-[#E9E9E9] text-center">
              <Clock className="w-5 h-5 text-[#B7791F] mx-auto mb-1.5" />
              <div className="text-2xl font-black text-[#252525] tabular-nums">{ordersByStatus.processing}</div>
              <div className="text-xs text-[#555555] font-bold">Packing</div>
            </div>

            <div className="p-4 rounded-[10px] bg-[#F7F7F7] border border-[#E9E9E9] text-center">
              <Truck className="w-5 h-5 text-[#B5122A] mx-auto mb-1.5" />
              <div className="text-2xl font-black text-[#252525] tabular-nums">{ordersByStatus.shipped}</div>
              <div className="text-xs text-[#555555] font-bold">Sent Out</div>
            </div>

            <div className="p-4 rounded-[10px] bg-[#F7F7F7] border border-[#E9E9E9] text-center">
              <CheckCircle2 className="w-5 h-5 text-[#198754] mx-auto mb-1.5" />
              <div className="text-2xl font-black text-[#252525] tabular-nums">{ordersByStatus.delivered}</div>
              <div className="text-xs text-[#555555] font-bold">Delivered</div>
            </div>

            <div className="p-4 rounded-[10px] bg-[#F7F7F7] border border-[#E9E9E9] text-center">
              <XCircle className="w-5 h-5 text-[#858585] mx-auto mb-1.5" />
              <div className="text-2xl font-black text-[#252525] tabular-nums">{ordersByStatus.cancelled}</div>
              <div className="text-xs text-[#555555] font-bold">Cancelled</div>
            </div>
          </div>

          <div className="mt-5 space-y-1.5">
            <div className="h-2 w-full bg-[#F1F1F1] rounded-full overflow-hidden flex">
              <div
                style={{ width: `${(ordersByStatus.placed / (orders.length || 1)) * 100}%` }}
                className="bg-[#2874A6] transition-all"
              />
              <div
                style={{ width: `${(ordersByStatus.processing / (orders.length || 1)) * 100}%` }}
                className="bg-[#B7791F] transition-all"
              />
              <div
                style={{ width: `${(ordersByStatus.shipped / (orders.length || 1)) * 100}%` }}
                className="bg-[#B5122A] transition-all"
              />
              <div
                style={{ width: `${(ordersByStatus.delivered / (orders.length || 1)) * 100}%` }}
                className="bg-[#198754] transition-all"
              />
              <div
                style={{ width: `${(ordersByStatus.cancelled / (orders.length || 1)) * 100}%` }}
                className="bg-[#D4D4D4] transition-all"
              />
            </div>
            <div className="flex justify-between text-[11px] text-[#666666]">
              <span>Pipeline Health: {Math.round((ordersByStatus.delivered / (nonCancelledOrders.length || 1)) * 100)}% Fulfilled</span>
              <span>Total Orders Recorded: {orders.length}</span>
            </div>
          </div>
        </div>

        {/* Customer Base Snapshot */}
        <div className="p-6 rounded-[10px] bg-white border border-[#E9E9E9] flex flex-col justify-between shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-bold text-[#252525] tracking-wide uppercase">
                Customer Registry
              </h3>
              <button
                type="button"
                onClick={() => onNavigateTab('customers')}
                className="text-xs text-[#B5122A] hover:underline font-semibold cursor-pointer"
              >
                View All
              </button>
            </div>
            <p className="text-xs text-[#666666] mb-4">
              Registered customers and verified showroom buyers
            </p>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between p-3 rounded-[8px] bg-[#F7F7F7] border border-[#EEEEEE]">
                <span className="text-xs text-[#666666]">Total Unique Customers</span>
                <span className="text-sm font-bold text-[#252525] tabular-nums">{customers.length}</span>
              </div>
              <div className="flex items-center justify-between p-3 rounded-[8px] bg-[#F7F7F7] border border-[#EEEEEE]">
                <span className="text-xs text-[#666666]">Average Lifetime Spend</span>
                <span className="text-sm font-bold text-[#198754] tabular-nums">
                  ₹
                  {customers.length > 0
                    ? Math.round(totalRevenue / customers.length).toLocaleString('en-IN')
                    : 0}
                </span>
              </div>
              <div className="flex items-center justify-between p-3 rounded-[8px] bg-[#F7F7F7] border border-[#EEEEEE]">
                <span className="text-xs text-[#666666]">Repeat Buyers</span>
                <span className="text-sm font-bold text-[#252525] tabular-nums">
                  {customers.filter((c) => c.totalOrders > 1).length}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigateTab('customers')}
            className="w-full mt-4 py-2.5 px-3 rounded-[6px] bg-[#F7F7F7] hover:bg-[#FFF1F2] text-xs font-semibold text-[#252525] hover:text-[#B5122A] transition-all text-center border border-[#E9E9E9] hover:border-[#B5122A]/30 cursor-pointer"
          >
            Open Customer Database
          </button>
        </div>
      </div>

      {/* Bottom Row: Recent Orders & Stock Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 p-6 rounded-[10px] bg-white border border-[#E9E9E9] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-[#252525] tracking-wide uppercase">
                Recent Showroom Transactions
              </h3>
              <p className="text-xs text-[#666666]">Latest order submissions</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('orders')}
              className="text-xs text-[#B5122A] hover:underline font-semibold cursor-pointer"
            >
              See All Orders
            </button>
          </div>

          {/* Mobile Cards */}
          <div className="space-y-2.5 md:hidden">
            {recentOrders.map((order) => (
              <div
                key={order.id}
                onClick={() => onNavigateTab('orders')}
                className="p-3.5 rounded-[10px] bg-[#FAFAFA] border border-[#EEEEEE] space-y-2 cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-xs text-[#252525]">
                    #{order.orderNumber || order.id}
                  </span>
                  <span className="px-2 py-0.5 rounded-[5px] text-[10px] font-bold uppercase bg-white border border-[#E9E9E9] text-[#252525]">
                    {order.status.replace(/_/g, ' ')}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#252525] truncate">{order.customerName}</span>
                  <span className="font-bold text-[#B5122A] tabular-nums shrink-0">
                    ₹{order.grandTotal.toLocaleString('en-IN')}
                  </span>
                </div>
                <p className="text-[11px] text-[#666666] truncate">
                  {order.items.map((i) => `${i.product.name} (x${i.quantity})`).join(', ')}
                </p>
              </div>
            ))}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E9E9E9] bg-[#F7F7F7] text-[#666666] uppercase tracking-wider text-[10px]">
                  <th className="py-2.5 px-3 font-semibold">Order ID</th>
                  <th className="py-2.5 px-3 font-semibold">Customer</th>
                  <th className="py-2.5 px-3 font-semibold">Items</th>
                  <th className="py-2.5 px-3 font-semibold">Amount</th>
                  <th className="py-2.5 px-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEEEEE]">
                {recentOrders.map((order) => {
                  const statusColors: Record<string, string> = {
                    placed: 'bg-[#FFF6E5] text-[#B7791F] border-[#B7791F]/25',
                    processing: 'bg-[#EAF3FA] text-[#2874A6] border-[#2874A6]/25',
                    shipped: 'bg-[#FFF1F2] text-[#B5122A] border-[#B5122A]/25',
                    delivered: 'bg-[#E8F5EC] text-[#198754] border-[#198754]/25',
                    cancelled: 'bg-[#FDECEC] text-[#C62828] border-[#C62828]/25',
                  };

                  return (
                    <tr
                      key={order.id}
                      onClick={() => onNavigateTab('orders')}
                      className="hover:bg-[#F7F7F7] cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-3 font-mono font-semibold text-[#252525]">
                        #{order.orderNumber || order.id}
                      </td>
                      <td className="py-3 px-3">
                        <span className="font-semibold text-[#252525] block">{order.customerName}</span>
                        <span className="text-[10px] text-[#666666]">{order.customerPhone}</span>
                      </td>
                      <td className="py-3 px-3 text-[#666666] max-w-[180px] truncate">
                        {order.items.map((i) => `${i.product.name} (x${i.quantity})`).join(', ')}
                      </td>
                      <td className="py-3 px-3 font-semibold text-[#252525] tabular-nums">
                        ₹{order.grandTotal.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-[5px] text-[10px] font-bold uppercase border ${
                            statusColors[order.status] || 'bg-[#F7F7F7] text-[#666666]'
                          }`}
                        >
                          {order.status}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Low Stock Watchlist */}
        <div className="p-6 rounded-[10px] bg-white border border-[#E9E9E9] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-[#252525] tracking-wide uppercase">
                Critical Stock Watchlist
              </h3>
              <p className="text-xs text-[#666666]">Units requiring immediate restock</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('inventory')}
              className="text-xs text-[#B5122A] hover:underline font-semibold cursor-pointer"
            >
              Restock
            </button>
          </div>

          <div className="space-y-2.5">
            {lowStockItems.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#666666]">
                <CheckCircle2 className="w-5 h-5 text-[#198754] mx-auto mb-2" />
                All stock levels healthy.
              </div>
            ) : (
              lowStockItems.map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded-[8px] bg-[#F7F7F7] border border-[#EEEEEE] flex items-center justify-between"
                >
                  <div className="min-w-0 flex-1 mr-2">
                    <span className="text-xs font-semibold text-[#252525] block truncate">
                      {item.name}
                    </span>
                    <span className="text-[10px] text-[#666666] uppercase">
                      {item.brand} • {item.category}
                    </span>
                  </div>
                  <div className="text-right shrink-0">
                    <span
                      className={`inline-block px-2 py-0.5 rounded-[5px] text-[10px] font-bold border ${
                        item.stockCount === 0
                          ? 'bg-[#FDECEC] text-[#C62828] border-[#C62828]/25'
                          : 'bg-[#FFF6E5] text-[#B7791F] border-[#B7791F]/25'
                      }`}
                    >
                      {item.stockCount === 0 ? 'Out of Stock' : `${item.stockCount} left`}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>

          <button
            type="button"
            onClick={() => onNavigateTab('inventory')}
            className="w-full mt-5 py-2.5 px-3 rounded-[6px] bg-[#FFF1F2] hover:bg-[#B5122A] text-xs font-semibold text-[#B5122A] hover:text-white transition-all text-center border border-[#B5122A]/25 cursor-pointer"
          >
            Open Showroom Inventory Matrix
          </button>
        </div>
      </div>
    </div>
  );
}
