'use client';

import React, { useMemo } from 'react';
import {
  BarChart3,
  Download,
  TrendingUp,
  Package,
  IndianRupee,
  ShoppingBag,
  Award
} from 'lucide-react';
import { useOrderStore } from '@/store/orderStore';
import { useProductStore } from '@/store/productStore';
import { useTaxonomyStore } from '@/store/taxonomyStore';
import toast from 'react-hot-toast';

export default function ReportsTab() {
  const { orders } = useOrderStore();
  const { products } = useProductStore();
  const { categories, brands } = useTaxonomyStore();

  const metrics = useMemo(() => {
    const validOrders = orders.filter((o) => o.status !== 'cancelled');
    const totalRevenue = validOrders.reduce((sum, o) => sum + o.grandTotal, 0);
    const totalUnitsSold = validOrders.reduce(
      (sum, o) => sum + o.items.reduce((acc, item) => acc + item.quantity, 0),
      0
    );
    const avgOrderValue = validOrders.length > 0 ? Math.round(totalRevenue / validOrders.length) : 0;
    const inventoryValuation = products.reduce(
      (sum, p) => sum + (p.price || 0) * (p.stockCount || 0),
      0
    );

    // Category Revenue Breakdown
    const categoryTotals: Record<string, { name: string; revenue: number; units: number }> = {};
    categories.forEach((cat) => {
      categoryTotals[cat.slug] = { name: cat.name, revenue: 0, units: 0 };
    });

    validOrders.forEach((order) => {
      order.items.forEach((item) => {
        const key = item.product.category;
        if (!categoryTotals[key]) {
          categoryTotals[key] = { name: key, revenue: 0, units: 0 };
        }
        categoryTotals[key].revenue += item.product.price * item.quantity;
        categoryTotals[key].units += item.quantity;
      });
    });

    const categoryRows = Object.values(categoryTotals)
      .sort((a, b) => b.revenue - a.revenue)
      .map((row) => ({
        ...row,
        percent: totalRevenue > 0 ? Math.round((row.revenue / totalRevenue) * 100) : 0
      }));

    // Brand Sales Breakdown
    const brandTotals: Record<string, { name: string; revenue: number; units: number }> = {};
    brands.forEach((b) => {
      brandTotals[b.name] = { name: b.name, revenue: 0, units: 0 };
    });

    validOrders.forEach((order) => {
      order.items.forEach((item) => {
        const bName = item.product.brand || 'Other';
        if (!brandTotals[bName]) {
          brandTotals[bName] = { name: bName, revenue: 0, units: 0 };
        }
        brandTotals[bName].revenue += item.product.price * item.quantity;
        brandTotals[bName].units += item.quantity;
      });
    });

    const brandRows = Object.values(brandTotals)
      .filter((b) => b.revenue > 0 || b.units > 0)
      .sort((a, b) => b.revenue - a.revenue)
      .map((row) => ({
        ...row,
        percent: totalRevenue > 0 ? Math.round((row.revenue / totalRevenue) * 100) : 0
      }));

    // Product Leaderboard
    const productStats: Record<string, { id: string; name: string; brand: string; category: string; units: number; revenue: number; stock: number }> = {};
    products.forEach((p) => {
      productStats[p.id] = {
        id: p.id,
        name: p.name,
        brand: p.brand,
        category: p.category,
        units: 0,
        revenue: 0,
        stock: p.stockCount
      };
    });

    validOrders.forEach((order) => {
      order.items.forEach((item) => {
        const pid = item.product.id;
        if (!productStats[pid]) {
          productStats[pid] = {
            id: pid,
            name: item.product.name,
            brand: item.product.brand,
            category: item.product.category,
            units: 0,
            revenue: 0,
            stock: item.product.stockCount
          };
        }
        productStats[pid].units += item.quantity;
        productStats[pid].revenue += item.product.price * item.quantity;
      });
    });

    const leaderboard = Object.values(productStats)
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 8);

    return {
      totalRevenue,
      totalUnitsSold,
      avgOrderValue,
      inventoryValuation,
      validOrdersCount: validOrders.length,
      categoryRows,
      brandRows,
      leaderboard
    };
  }, [orders, products, categories, brands]);

  const handleExportCSV = () => {
    const header = 'Product,Brand,Category,Units Sold,Revenue (INR),Remaining Stock\n';
    const rows = metrics.leaderboard
      .map(
        (item) =>
          `"${item.name}","${item.brand}","${item.category}",${item.units},${item.revenue},${item.stock}`
      )
      .join('\n');

    const csvContent = header + rows;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Saitronics_Financial_Report_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success('CSV Financial Report downloaded');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#252525] flex items-center gap-2.5">
            <BarChart3 className="w-6 h-6 text-[#B5122A]" />
            Financial &amp; Catalog Reports
          </h1>
          <p className="text-xs text-[#666666] mt-0.5">
            Live revenue analytics, category share, and top-performing SKUs.
          </p>
        </div>

        <button
          onClick={handleExportCSV}
          className="px-4 py-2.5 bg-[#B5122A] hover:bg-[#8F1024] text-white font-semibold rounded-[8px] text-xs flex items-center gap-2 transition-colors self-start sm:self-auto"
        >
          <Download className="w-4 h-4" />
          Export Report (CSV)
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-[10px] bg-white border border-[#E9E9E9]">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#666666]">Net Sales Revenue</span>
            <IndianRupee className="w-4 h-4 text-[#B5122A]" />
          </div>
          <p className="text-2xl font-display font-bold text-[#252525] mt-2">
            ₹{metrics.totalRevenue.toLocaleString('en-IN')}
          </p>
          <p className="text-[11px] text-[#198754] mt-1 font-medium">
            Across {metrics.validOrdersCount} active orders
          </p>
        </div>

        <div className="p-5 rounded-[10px] bg-white border border-[#E9E9E9]">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#666666]">Avg Order Value</span>
            <TrendingUp className="w-4 h-4 text-[#2874A6]" />
          </div>
          <p className="text-2xl font-display font-bold text-[#252525] mt-2">
            ₹{metrics.avgOrderValue.toLocaleString('en-IN')}
          </p>
          <p className="text-[11px] text-[#666666] mt-1">Excludes cancelled orders</p>
        </div>

        <div className="p-5 rounded-[10px] bg-white border border-[#E9E9E9]">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#666666]">Units Dispatched</span>
            <ShoppingBag className="w-4 h-4 text-[#198754]" />
          </div>
          <p className="text-2xl font-display font-bold text-[#252525] mt-2">
            {metrics.totalUnitsSold}
          </p>
          <p className="text-[11px] text-[#666666] mt-1">Flagship &amp; accessory units</p>
        </div>

        <div className="p-5 rounded-[10px] bg-white border border-[#E9E9E9]">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#666666]">Stock Valuation</span>
            <Package className="w-4 h-4 text-[#B7791F]" />
          </div>
          <p className="text-2xl font-display font-bold text-[#252525] mt-2">
            ₹{metrics.inventoryValuation.toLocaleString('en-IN')}
          </p>
          <p className="text-[11px] text-[#666666] mt-1">Current warehouse retail value</p>
        </div>
      </div>

      {/* Category & Brand Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-5 rounded-[10px] bg-white border border-[#E9E9E9] space-y-4">
          <h2 className="text-sm font-bold text-[#252525]">Revenue Share by Category</h2>
          <div className="space-y-3.5">
            {metrics.categoryRows.map((row) => (
              <div key={row.name} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#252525] capitalize">{row.name}</span>
                  <span className="text-[#666666]">
                    ₹{row.revenue.toLocaleString('en-IN')} ({row.percent}%)
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-[#F1F1F1] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#B5122A]"
                    style={{ width: `${Math.max(row.percent, row.revenue > 0 ? 4 : 0)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="p-5 rounded-[10px] bg-white border border-[#E9E9E9] space-y-4">
          <h2 className="text-sm font-bold text-[#252525]">Revenue Share by Brand Partner</h2>
          {metrics.brandRows.length === 0 ? (
            <p className="text-xs text-[#666666]">No brand sales recorded yet.</p>
          ) : (
            <div className="space-y-3.5">
              {metrics.brandRows.slice(0, 6).map((row) => (
                <div key={row.name} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#252525]">{row.name}</span>
                    <span className="text-[#666666]">
                      ₹{row.revenue.toLocaleString('en-IN')} ({row.percent}%)
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[#F1F1F1] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#2874A6]"
                      style={{ width: `${Math.max(row.percent, row.revenue > 0 ? 4 : 0)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Product Leaderboard */}
      <div className="rounded-[10px] bg-white border border-[#E9E9E9] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E9E9E9] flex items-center gap-2">
          <Award className="w-4 h-4 text-[#B5122A]" />
          <h2 className="text-sm font-bold text-[#252525]">Top Performing Products</h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F7F7F7] border-b border-[#E9E9E9] text-[11px] font-bold uppercase tracking-wider text-[#666666]">
                <th className="py-3 px-4">Product</th>
                <th className="py-3 px-4">Brand</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4 text-right">Units Sold</th>
                <th className="py-3 px-4 text-right">Revenue</th>
                <th className="py-3 px-4 text-right">Stock Left</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEEEEE] text-xs">
              {metrics.leaderboard.map((item) => (
                <tr key={item.id} className="hover:bg-[#FAFAFA] transition-colors">
                  <td className="py-3 px-4 font-semibold text-[#252525]">{item.name}</td>
                  <td className="py-3 px-4 text-[#666666]">{item.brand}</td>
                  <td className="py-3 px-4 capitalize text-[#666666]">{item.category}</td>
                  <td className="py-3 px-4 text-right font-semibold text-[#252525]">{item.units}</td>
                  <td className="py-3 px-4 text-right font-bold text-[#B5122A]">
                    ₹{item.revenue.toLocaleString('en-IN')}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <span
                      className={`px-2 py-0.5 rounded-[6px] text-[11px] font-semibold ${
                        item.stock <= 5
                          ? 'bg-[#FFF6E5] text-[#B7791F]'
                          : 'bg-[#E8F5EC] text-[#198754]'
                      }`}
                    >
                      {item.stock}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
