import { useEffect, useState } from 'react';
import {
  BarChart3,
  Download,
  TrendingUp,
  Package,
  IndianRupee,
  ShoppingBag,
  Award,
  Warehouse,
} from 'lucide-react';
import { apiRequest, downloadApiFile } from '@/lib/api';
import { useAdminSessionStore } from '@/store/adminSessionStore';
import toast from 'react-hot-toast';

interface ReportsResponse {
  summary: {
    totalRevenue: number;
    validOrdersCount: number;
    avgOrderValue: number;
    totalUnitsSold: number;
    inventoryValuation: number;
    totalStockUnits: number;
    lowStockCount: number;
    outOfStockCount: number;
  };
  categoryRows: Array<{
    slug: string;
    name: string;
    revenue: number;
    units: number;
    percent: number;
  }>;
  brandRows: Array<{
    name: string;
    revenue: number;
    units: number;
    percent: number;
  }>;
  topProducts: Array<{
    id: string;
    name: string;
    brand: string;
    category: string;
    sku: string;
    unitsSold: number;
    revenue: number;
    stockCount: number;
    reservedCount: number;
    lowStockThreshold: number;
  }>;
  stockRows: Array<{
    id: string;
    name: string;
    brand: string;
    category: string;
    sku: string;
    price: number;
    stockCount: number;
    reservedCount: number;
    lowStockThreshold: number;
    stockValue: number;
    stockStatus: 'in_stock' | 'low_stock' | 'out_of_stock';
  }>;
}

export default function ReportsTab() {
  const [report, setReport] = useState<ReportsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const staffUser = useAdminSessionStore((state) => state.user);
  const canExport = staffUser?.role === 'owner' || staffUser?.role === 'manager';

  useEffect(() => {
    let active = true;
    setLoading(true);
    void apiRequest<ReportsResponse>('/admin/reports/summary')
      .then((res) => {
        if (active) setReport(res.data);
      })
      .catch((err) => {
        if (active) {
          toast.error(err instanceof Error ? err.message : 'Unable to load reports');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleExportSalesCSV = async () => {
    try {
      await downloadApiFile(
        '/admin/reports/sales/export',
        `Saitronics_Sales_Report_${new Date().toISOString().split('T')[0]}.csv`
      );
      toast.success('Sales Report CSV downloaded');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to export sales CSV');
    }
  };

  const handleExportStockCSV = async () => {
    try {
      await downloadApiFile(
        '/admin/reports/stock/export',
        `Saitronics_Stock_Report_${new Date().toISOString().split('T')[0]}.csv`
      );
      toast.success('Stock Report CSV downloaded');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to export stock CSV');
    }
  };

  const metrics = report?.summary || {
    totalRevenue: 0,
    validOrdersCount: 0,
    avgOrderValue: 0,
    totalUnitsSold: 0,
    inventoryValuation: 0,
    totalStockUnits: 0,
    lowStockCount: 0,
    outOfStockCount: 0,
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#252525] flex items-center gap-2.5">
            <BarChart3 className="w-6 h-6 text-[#B5122A]" />
            Sales &amp; Stock Reports
          </h1>
          <p className="text-xs text-[#666666] mt-0.5">
            Live MongoDB revenue analytics, category share, SKU sales, and warehouse stock valuation.
          </p>
        </div>

        {canExport && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleExportSalesCSV()}
              className="px-4 py-2.5 bg-[#B5122A] hover:bg-[#8F1024] text-white font-semibold rounded-[8px] text-xs flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Sales CSV
            </button>
            <button
              type="button"
              onClick={() => void handleExportStockCSV()}
              className="px-4 py-2.5 bg-white hover:bg-[#FFF1F2] text-[#252525] hover:text-[#B5122A] border border-[#E9E9E9] font-semibold rounded-[8px] text-xs flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4 text-[#B5122A]" />
              Stock CSV
            </button>
          </div>
        )}
      </div>

      {loading && !report ? (
        <div className="p-8 rounded-[10px] bg-white border border-[#E9E9E9] text-center text-xs text-[#666666]">
          Aggregating live sales and stock analytics...
        </div>
      ) : (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 rounded-[10px] bg-white border border-[#E9E9E9]">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#666666]">Net Sales Revenue</span>
                <IndianRupee className="w-4 h-4 text-[#B5122A]" />
              </div>
              <p className="text-2xl font-display font-bold text-[#252525] mt-2 tabular-nums">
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
              <p className="text-2xl font-display font-bold text-[#252525] mt-2 tabular-nums">
                ₹{metrics.avgOrderValue.toLocaleString('en-IN')}
              </p>
              <p className="text-[11px] text-[#666666] mt-1">Excludes cancelled &amp; rejected</p>
            </div>

            <div className="p-5 rounded-[10px] bg-white border border-[#E9E9E9]">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#666666]">Units Sold</span>
                <ShoppingBag className="w-4 h-4 text-[#198754]" />
              </div>
              <p className="text-2xl font-display font-bold text-[#252525] mt-2 tabular-nums">
                {metrics.totalUnitsSold}
              </p>
              <p className="text-[11px] text-[#666666] mt-1">Flagship &amp; accessory units</p>
            </div>

            <div className="p-5 rounded-[10px] bg-white border border-[#E9E9E9]">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#666666]">Stock Valuation</span>
                <Package className="w-4 h-4 text-[#B7791F]" />
              </div>
              <p className="text-2xl font-display font-bold text-[#252525] mt-2 tabular-nums">
                ₹{metrics.inventoryValuation.toLocaleString('en-IN')}
              </p>
              <p className="text-[11px] text-[#666666] mt-1">
                {metrics.totalStockUnits} units ({metrics.lowStockCount} low, {metrics.outOfStockCount} out)
              </p>
            </div>
          </div>

          {/* Category & Brand Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="p-5 rounded-[10px] bg-white border border-[#E9E9E9] space-y-4">
              <h2 className="text-sm font-bold text-[#252525]">Revenue Share by Category</h2>
              <div className="space-y-3.5">
                {(report?.categoryRows || []).map((row) => (
                  <div key={row.slug} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#252525]">{row.name}</span>
                      <span className="text-[#666666] tabular-nums">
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
              {(report?.brandRows || []).length === 0 ? (
                <p className="text-xs text-[#666666]">No brand sales recorded yet.</p>
              ) : (
                <div className="space-y-3.5">
                  {(report?.brandRows || []).slice(0, 6).map((row) => (
                    <div key={row.name} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#252525]">{row.name}</span>
                        <span className="text-[#666666] tabular-nums">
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

          {/* Product Sales Leaderboard */}
          <div className="rounded-[10px] bg-white border border-[#E9E9E9] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E9E9E9] flex items-center gap-2">
              <Award className="w-4 h-4 text-[#B5122A]" />
              <h2 className="text-sm font-bold text-[#252525]">Top Performing Products</h2>
            </div>

            {/* Mobile Leaderboard Cards (< 768px) */}
            <div className="p-4 space-y-2.5 md:hidden">
              {(report?.topProducts || []).slice(0, 10).map((item) => (
                <div key={item.id} className="p-3.5 rounded-[8px] bg-[#FAFAFA] border border-[#EEEEEE] space-y-1.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-[#252525] truncate">{item.name}</p>
                      <p className="text-[11px] text-[#666666]">{item.brand} • {item.category}</p>
                    </div>
                    <span className="font-mono font-bold text-[#198754] shrink-0">
                      ₹{item.revenue.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#666666]">
                    <span>Sold: <strong className="text-[#252525]">{item.unitsSold}</strong></span>
                    <span className="font-semibold">{item.stockCount} units left</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden md:block overflow-x-auto">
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
                  {(report?.topProducts || []).slice(0, 10).map((item) => (
                    <tr key={item.id} className="hover:bg-[#FAFAFA] transition-colors">
                      <td className="py-3 px-4 font-semibold text-[#252525]">{item.name}</td>
                      <td className="py-3 px-4 text-[#666666]">{item.brand}</td>
                      <td className="py-3 px-4 text-[#666666]">{item.category}</td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-[#252525]">{item.unitsSold}</td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-[#198754]">
                        ₹{item.revenue.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <span
                          className={`px-2 py-0.5 rounded-[5px] text-[10px] font-bold ${
                            item.stockCount <= 0
                              ? 'bg-[#FDECEC] text-[#C62828]'
                              : item.stockCount <= item.lowStockThreshold
                              ? 'bg-[#FFF6E5] text-[#B7791F]'
                              : 'bg-[#E8F5EC] text-[#198754]'
                          }`}
                        >
                          {item.stockCount} units
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Stock Valuation Report */}
          <div className="rounded-[10px] bg-white border border-[#E9E9E9] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E9E9E9] flex items-center gap-2">
              <Warehouse className="w-4 h-4 text-[#B5122A]" />
              <h2 className="text-sm font-bold text-[#252525]">Stock Health &amp; Valuation Breakdown</h2>
            </div>

            {/* Mobile Stock Valuation Cards (< 768px) */}
            <div className="p-4 space-y-2.5 md:hidden">
              {(report?.stockRows || []).slice(0, 12).map((row) => (
                <div key={row.id} className="p-3.5 rounded-[8px] bg-[#FAFAFA] border border-[#EEEEEE] space-y-1.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-[#252525] truncate">{row.name}</p>
                      <p className="text-[11px] text-[#666666]">{row.brand} • {row.sku}</p>
                    </div>
                    <span className="font-mono font-bold text-[#252525] shrink-0">
                      ₹{row.stockValue.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#666666]">
                    <span>Avail: <strong>{row.stockCount}</strong> • Reserved: <strong>{row.reservedCount}</strong></span>
                    <span className="uppercase font-bold text-[#252525]">{row.stockStatus.replace(/_/g, ' ')}</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F7F7F7] border-b border-[#E9E9E9] text-[11px] font-bold uppercase tracking-wider text-[#666666]">
                    <th className="py-3 px-4">SKU / Device</th>
                    <th className="py-3 px-4">Brand</th>
                    <th className="py-3 px-4 text-right">Available</th>
                    <th className="py-3 px-4 text-right">Reserved</th>
                    <th className="py-3 px-4 text-right">Stock Value</th>
                    <th className="py-3 px-4 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEEEEE] text-xs">
                  {(report?.stockRows || []).slice(0, 12).map((row) => (
                    <tr key={row.id} className="hover:bg-[#FAFAFA] transition-colors">
                      <td className="py-3 px-4">
                        <span className="font-semibold text-[#252525] block">{row.name}</span>
                        <span className="text-[10px] font-mono text-[#666666]">{row.sku}</span>
                      </td>
                      <td className="py-3 px-4 text-[#666666]">{row.brand}</td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-[#252525]">{row.stockCount}</td>
                      <td className="py-3 px-4 text-right font-mono text-[#666666]">{row.reservedCount}</td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-[#252525]">
                        ₹{row.stockValue.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <span
                          className={`px-2 py-0.5 rounded-[5px] text-[10px] font-bold uppercase ${
                            row.stockStatus === 'out_of_stock'
                              ? 'bg-[#FDECEC] text-[#C62828]'
                              : row.stockStatus === 'low_stock'
                              ? 'bg-[#FFF6E5] text-[#B7791F]'
                              : 'bg-[#E8F5EC] text-[#198754]'
                          }`}
                        >
                          {row.stockStatus.replace(/_/g, ' ')}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
