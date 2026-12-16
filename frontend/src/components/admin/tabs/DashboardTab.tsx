import React from 'react';
import {
  TrendingUp, ShoppingBag, Package, AlertTriangle,
  Plus, CheckCircle2, Clock, Truck, XCircle, ArrowRight
} from 'lucide-react';
import { useProductStore } from '@/store/productStore';
import { useOrderStore } from '@/store/orderStore';
import { useCustomerStore } from '@/store/customerStore';
import { AdminTab } from '../AdminSidebar';

interface DashboardTabProps {
  onNavigateTab: (tab: AdminTab) => void;
  onOpenProductEditor: () => void;
}

export default function DashboardTab({ onNavigateTab, onOpenProductEditor }: DashboardTabProps) {
  const products = useProductStore((state) => state.products);
  const orders = useOrderStore((state) => state.orders);
  const customers = useCustomerStore((state) => state.customers);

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
      {/* Top Welcome & Quick Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 rounded-[10px] bg-white border border-[#E9E9E9] border-l-4 border-l-[#B5122A] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-bold uppercase tracking-wider text-[#B5122A]">
              Executive Telemetry
            </span>
            <span className="w-1.5 h-1.5 rounded-full bg-[#198754]" />
            <span className="text-[11px] text-[#198754] font-semibold">Showroom Online</span>
          </div>
          <h2 className="text-xl md:text-2xl font-extrabold text-[#252525] tracking-tight">
            Uttarpara Flagship Terminal
          </h2>
          <p className="text-xs text-[#666666] mt-0.5">
            Real-time synchronization across showroom POS and digital storefront
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={onOpenProductEditor}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[6px] bg-[#B5122A] hover:bg-[#8F1024] text-white text-xs font-semibold tracking-wide transition-all shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Device</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('orders')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[6px] bg-[#F7F7F7] hover:bg-[#FFF1F2] text-[#252525] hover:text-[#B5122A] text-xs font-semibold border border-[#E9E9E9] hover:border-[#B5122A]/30 transition-all cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4 text-[#B5122A]" />
            <span>Review Orders</span>
          </button>
        </div>
      </div>

      {/* 4 Primary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-[10px] bg-white border border-[#E9E9E9] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex items-center justify-between text-xs text-[#666666] mb-2 font-semibold">
            <span>Gross Showroom Revenue</span>
            <div className="p-1.5 rounded-[6px] bg-[#E8F5EC] text-[#198754]">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-[#B5122A] tracking-tight tabular-nums">
            ₹{totalRevenue.toLocaleString('en-IN')}
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-[11px] text-[#666666]">
            <span className="text-[#198754] font-semibold">{nonCancelledOrders.length} fulfilled orders</span>
            <span>recorded</span>
          </div>
        </div>

        <div className="p-5 rounded-[10px] bg-white border border-[#E9E9E9] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex items-center justify-between text-xs text-[#666666] mb-2 font-semibold">
            <span>Total Orders Placed</span>
            <div className="p-1.5 rounded-[6px] bg-[#EAF3FA] text-[#2874A6]">
              <ShoppingBag className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-[#252525] tracking-tight tabular-nums">
            {orders.length}
          </div>
          <div className="mt-2 flex items-center gap-2 text-[11px] text-[#666666]">
            <span className="text-[#B7791F] font-semibold">{ordersByStatus.placed + ordersByStatus.processing} in progress</span>
            <span>•</span>
            <span className="text-[#198754] font-semibold">{ordersByStatus.delivered} completed</span>
          </div>
        </div>

        <div className="p-5 rounded-[10px] bg-white border border-[#E9E9E9] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex items-center justify-between text-xs text-[#666666] mb-2 font-semibold">
            <span>Catalogue Inventory</span>
            <div className="p-1.5 rounded-[6px] bg-[#F7F7F7] text-[#252525]">
              <Package className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-[#252525] tracking-tight tabular-nums">
            {activeProducts.length} <span className="text-xs font-medium text-[#666666]">Devices</span>
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-[11px] text-[#666666]">
            <span className="text-[#252525] font-semibold">{products.reduce((acc, p) => acc + p.stockCount, 0)} total units</span>
            <span>on floor</span>
          </div>
        </div>

        <div className="p-5 rounded-[10px] bg-white border border-[#E9E9E9] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex items-center justify-between text-xs text-[#666666] mb-2 font-semibold">
            <span>Inventory Alerts</span>
            <div className="p-1.5 rounded-[6px] bg-[#FFF1F2] text-[#B5122A]">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-[#B5122A] tracking-tight tabular-nums">
            {lowStockCount + outOfStockCount}
          </div>
          <div className="mt-2 flex items-center gap-2 text-[11px] text-[#666666]">
            <span className="text-[#C62828] font-semibold">{outOfStockCount} out of stock</span>
            <span>•</span>
            <span className="text-[#B7791F] font-semibold">{lowStockCount} low</span>
          </div>
        </div>
      </div>

      {/* Middle Row: Order Status Pipeline & Customer Snapshot */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 p-6 rounded-[10px] bg-white border border-[#E9E9E9] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-[#252525] tracking-wide uppercase">
                Order Fulfillment Flow
              </h3>
              <p className="text-xs text-[#666666]">Live pipeline status across all orders</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('orders')}
              className="text-xs text-[#B5122A] hover:underline flex items-center gap-1 font-semibold cursor-pointer"
            >
              <span>Manage</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="p-3 rounded-[8px] bg-[#F7F7F7] border border-[#E9E9E9] text-center">
              <Clock className="w-4 h-4 text-[#2874A6] mx-auto mb-1.5" />
              <div className="text-lg font-extrabold text-[#252525] tabular-nums">{ordersByStatus.placed}</div>
              <div className="text-[10px] text-[#666666] uppercase tracking-wider font-semibold">Placed</div>
            </div>

            <div className="p-3 rounded-[8px] bg-[#F7F7F7] border border-[#E9E9E9] text-center">
              <Clock className="w-4 h-4 text-[#B7791F] mx-auto mb-1.5" />
              <div className="text-lg font-extrabold text-[#252525] tabular-nums">{ordersByStatus.processing}</div>
              <div className="text-[10px] text-[#666666] uppercase tracking-wider font-semibold">Processing</div>
            </div>

            <div className="p-3 rounded-[8px] bg-[#F7F7F7] border border-[#E9E9E9] text-center">
              <Truck className="w-4 h-4 text-[#B5122A] mx-auto mb-1.5" />
              <div className="text-lg font-extrabold text-[#252525] tabular-nums">{ordersByStatus.shipped}</div>
              <div className="text-[10px] text-[#666666] uppercase tracking-wider font-semibold">In Transit</div>
            </div>

            <div className="p-3 rounded-[8px] bg-[#F7F7F7] border border-[#E9E9E9] text-center">
              <CheckCircle2 className="w-4 h-4 text-[#198754] mx-auto mb-1.5" />
              <div className="text-lg font-extrabold text-[#252525] tabular-nums">{ordersByStatus.delivered}</div>
              <div className="text-[10px] text-[#666666] uppercase tracking-wider font-semibold">Delivered</div>
            </div>

            <div className="p-3 rounded-[8px] bg-[#F7F7F7] border border-[#E9E9E9] text-center">
              <XCircle className="w-4 h-4 text-[#858585] mx-auto mb-1.5" />
              <div className="text-lg font-extrabold text-[#252525] tabular-nums">{ordersByStatus.cancelled}</div>
              <div className="text-[10px] text-[#666666] uppercase tracking-wider font-semibold">Cancelled</div>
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

          <div className="overflow-x-auto">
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
