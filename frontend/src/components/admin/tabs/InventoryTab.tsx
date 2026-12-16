import React, { useState } from 'react';
import {
  Plus, Minus, History, Download, X, Search
} from 'lucide-react';
import { Product, StockAdjustment } from '@/types';
import { useProductStore } from '@/store/productStore';
import toast from 'react-hot-toast';

export default function InventoryTab() {
  const products = useProductStore((state) => state.products);
  const adjustStock = useProductStore((state) => state.adjustStock);
  const updateProduct = useProductStore((state) => state.updateProduct);
  const fetchStockAdjustments = useProductStore((state) => state.fetchStockAdjustments);

  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'in_stock' | 'low_stock' | 'out_of_stock'>('all');

  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [adjustAmount, setAdjustAmount] = useState<number>(5);
  const [adjustReason, setAdjustReason] = useState<StockAdjustment['reason']>('Restock');
  const [adjustNote, setAdjustNote] = useState('');

  const [historyProduct, setHistoryProduct] = useState<Product | null>(null);
  const [historyLogs, setHistoryLogs] = useState<StockAdjustment[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const filtered = products.filter((p) => {
    if (searchTerm && !p.name.toLowerCase().includes(searchTerm.toLowerCase()) && !p.brand.toLowerCase().includes(searchTerm.toLowerCase())) {
      return false;
    }
    const threshold = p.lowStockThreshold || 5;
    if (filterStatus === 'out_of_stock' && p.stockCount > 0) return false;
    if (filterStatus === 'low_stock' && (p.stockCount === 0 || p.stockCount > threshold)) return false;
    if (filterStatus === 'in_stock' && p.stockCount === 0) return false;
    return true;
  });

  const handleQuickDelta = async (p: Product, delta: number) => {
    const newQty = Math.max(0, p.stockCount + delta);
    if (newQty === p.stockCount) return;
    try {
      await adjustStock(p.id, delta, delta > 0 ? 'Restock' : 'Correction', `Quick inline adjustment (${delta > 0 ? '+1' : '-1'})`);
      toast.success(`${p.name} count updated to ${newQty}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Stock adjustment failed');
    }
  };

  const handleInlineInput = async (p: Product, newTotalStr: string) => {
    const newTotal = parseInt(newTotalStr, 10);
    if (isNaN(newTotal) || newTotal < 0) return;
    const delta = newTotal - p.stockCount;
    if (delta === 0) return;
    try {
      await adjustStock(p.id, delta, 'Correction', 'Direct inline count override');
      toast.success(`${p.name} updated to ${newTotal}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Stock update failed');
    }
  };

  const handlePerformAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct) return;

    const multiplier = (adjustReason === 'Damaged' || (adjustReason === 'Correction' && adjustAmount < 0)) ? -1 : 1;
    const finalChange = adjustAmount * multiplier;
    if (finalChange === 0) {
      toast.error('Quantity change cannot be zero');
      return;
    }

    try {
      await adjustStock(
        selectedProduct.id,
        finalChange,
        adjustReason,
        adjustNote.trim() || undefined
      );
      toast.success(`Inventory adjusted for ${selectedProduct.name}.`);
      setSelectedProduct(null);
      setAdjustAmount(5);
      setAdjustNote('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to adjust inventory');
    }
  };

  const handleOpenHistory = async (p: Product) => {
    setHistoryProduct(p);
    setHistoryLogs(p.stockAdjustments || []);
    setHistoryLoading(true);
    try {
      const logs = await fetchStockAdjustments(p.id);
      setHistoryLogs(logs);
    } catch {
      // keep fallback logs if any
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleExportCSV = () => {
    const headers = ['Product ID', 'Name', 'Brand', 'Category', 'Selling Price', 'Stock Count', 'Low Stock Threshold', 'Status'];
    const rows = products.map((p) => [
      `"${p.id}"`,
      `"${p.name.replace(/"/g, '""')}"`,
      `"${p.brand}"`,
      `"${p.category}"`,
      p.price,
      p.stockCount,
      p.lowStockThreshold || 5,
      p.stockCount === 0 ? 'Out of Stock' : p.stockCount <= (p.lowStockThreshold || 5) ? 'Low Stock' : 'In Stock'
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Saitronics_Inventory_${new Date().toISOString().slice(0,10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Inventory report exported as CSV.');
  };

  return (
    <div className="space-y-4">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-[10px] bg-white border border-[#E9E9E9] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div>
          <h2 className="text-base font-bold text-[#252525] tracking-tight">
            Showroom Real-Time Inventory
          </h2>
          <p className="text-xs text-[#666666]">
            Inline count controls, automated low-stock warnings, and historical adjustment logs
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCSV}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-[6px] bg-[#F7F7F7] hover:bg-[#FFF1F2] text-[#252525] hover:text-[#B5122A] text-xs font-semibold border border-[#E9E9E9] hover:border-[#B5122A]/30 transition-all cursor-pointer"
        >
          <Download className="w-4 h-4 text-[#B5122A]" />
          <span>Export CSV</span>
        </button>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-[10px] bg-white border border-[#E9E9E9] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="flex items-center gap-2 flex-1 max-w-md">
          <div className="relative flex-1">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#858585]">
              <Search className="w-3.5 h-3.5" />
            </div>
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search inventory items..."
              className="w-full bg-[#F7F7F7] border border-[#E9E9E9] rounded-[6px] pl-9 pr-3 py-2 text-xs text-[#252525] placeholder-[#858585] focus:bg-white focus:outline-none focus:border-[#B5122A]"
            />
          </div>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value as typeof filterStatus)}
            className="bg-[#F7F7F7] border border-[#E9E9E9] rounded-[6px] px-3 py-2 text-xs text-[#252525] focus:bg-white focus:outline-none focus:border-[#B5122A]"
          >
            <option value="all">All Levels</option>
            <option value="in_stock">In Stock (&gt;5)</option>
            <option value="low_stock">Low Stock (≤5)</option>
            <option value="out_of_stock">Out of Stock (0)</option>
          </select>
        </div>

        <div className="text-xs text-[#666666]">
          Showing <strong className="text-[#252525] font-bold tabular-nums">{filtered.length}</strong> showroom devices
        </div>
      </div>

      {/* Inventory Table */}
      <div className="rounded-[10px] bg-white border border-[#E9E9E9] overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E9E9E9] bg-[#F7F7F7] text-[#666666] uppercase tracking-wider text-[10px]">
                <th className="py-3.5 px-4 font-semibold">Device / SKU</th>
                <th className="py-3.5 px-4 font-semibold">Brand / Category</th>
                <th className="py-3.5 px-4 font-semibold">Unit Price</th>
                <th className="py-3.5 px-4 font-semibold">Current Count</th>
                <th className="py-3.5 px-4 font-semibold">Threshold</th>
                <th className="py-3.5 px-4 font-semibold">Status</th>
                <th className="py-3.5 px-4 font-semibold text-right">Adjustment</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEEEEE]">
              {filtered.map((p) => {
                const threshold = p.lowStockThreshold || 5;
                const isOut = p.stockCount === 0;
                const isLow = p.stockCount > 0 && p.stockCount <= threshold;

                return (
                  <tr key={p.id} className="hover:bg-[#F7F7F7] transition-colors">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="relative w-10 h-10 rounded-[6px] bg-[#FAFAFA] border border-[#E9E9E9] overflow-hidden shrink-0 flex items-center justify-center">
                          <img
                            src={p.images[0]?.url || '/products/apple/iphone-15-pro-max/front.webp'}
                            alt={p.name}
                            className="absolute inset-0 w-full h-full object-contain p-1"
                          />
                        </div>
                        <div className="min-w-0">
                          <span className="font-bold text-[#252525] block truncate max-w-[220px]">
                            {p.name}
                          </span>
                          <span className="text-[10px] text-[#666666] font-mono block">
                            SKU: {p.variants?.[0]?.sku || p.id.toUpperCase()}
                          </span>
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      <span className="text-[#252525] font-semibold block">{p.brand}</span>
                      <span className="text-[10px] text-[#666666] uppercase">{p.category}</span>
                    </td>

                    <td className="py-3 px-4 font-mono font-semibold text-[#252525] tabular-nums">
                      ₹{p.price.toLocaleString('en-IN')}
                    </td>

                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleQuickDelta(p, -1)}
                          disabled={p.stockCount === 0}
                          className="w-7 h-7 rounded-[6px] bg-[#F7F7F7] hover:bg-[#E9E9E9] text-[#252525] disabled:opacity-30 flex items-center justify-center transition-colors border border-[#E9E9E9] cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>

                        <input
                          type="number"
                          value={p.stockCount}
                          onChange={(e) => handleInlineInput(p, e.target.value)}
                          className="w-16 bg-white border border-[#E9E9E9] rounded-[6px] py-1 text-center font-mono font-bold text-xs text-[#252525] focus:outline-none focus:border-[#B5122A]"
                        />

                        <button
                          type="button"
                          onClick={() => handleQuickDelta(p, 1)}
                          className="w-7 h-7 rounded-[6px] bg-[#F7F7F7] hover:bg-[#E9E9E9] text-[#252525] flex items-center justify-center transition-colors border border-[#E9E9E9] cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      <input
                        type="number"
                        value={threshold}
                        onChange={(e) => {
                          const val = Math.max(1, parseInt(e.target.value, 10) || 1);
                          updateProduct(p.id, { lowStockThreshold: val });
                        }}
                        className="w-14 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[6px] py-1 text-center font-mono text-xs text-[#666666] focus:bg-white focus:text-[#252525] focus:outline-none focus:border-[#B5122A]"
                      />
                    </td>

                    <td className="py-3 px-4">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-[5px] text-[10px] font-bold border ${
                          isOut
                            ? 'bg-[#FDECEC] text-[#C62828] border-[#C62828]/25'
                            : isLow
                            ? 'bg-[#FFF6E5] text-[#B7791F] border-[#B7791F]/25'
                            : 'bg-[#E8F5EC] text-[#198754] border-[#198754]/25'
                        }`}
                      >
                        {isOut ? 'Out of Stock' : isLow ? 'Low Stock' : 'In Stock'}
                      </span>
                    </td>

                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedProduct(p)}
                          className="px-2.5 py-1 rounded-[6px] bg-[#FFF1F2] hover:bg-[#B5122A] text-[#B5122A] hover:text-white border border-[#B5122A]/25 text-xs font-semibold transition-colors cursor-pointer"
                        >
                          Adjust
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleOpenHistory(p)}
                          title="Adjustment Audit Log"
                          className="p-1.5 rounded-[6px] text-[#666666] hover:text-[#252525] hover:bg-[#F1F1F1] transition-colors cursor-pointer"
                        >
                          <History className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Stock Adjustment Dialog */}
      {selectedProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            onClick={() => setSelectedProduct(null)}
            className="fixed inset-0 bg-[#252525]/40 backdrop-blur-sm"
          />
          <div className="relative w-full max-w-md bg-white border border-[#E9E9E9] rounded-[10px] p-6 shadow-2xl z-10 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-4 border-b border-[#E9E9E9] mb-4">
              <div>
                <h3 className="text-sm font-bold text-[#252525] tracking-wide uppercase">
                  Adjust Inventory
                </h3>
                <p className="text-xs text-[#666666]">{selectedProduct.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
                className="text-[#858585] hover:text-[#252525] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handlePerformAdjustment} className="space-y-4">
              <div className="p-3 rounded-[8px] bg-[#F7F7F7] border border-[#E9E9E9] flex items-center justify-between">
                <span className="text-xs text-[#666666]">Current Showroom Stock:</span>
                <span className="text-sm font-extrabold text-[#252525] font-mono">
                  {selectedProduct.stockCount} units
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#666666] uppercase mb-1.5">
                  Adjustment Reason
                </label>
                <select
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value as StockAdjustment['reason'])}
                  className="w-full bg-white border border-[#E9E9E9] rounded-[6px] px-3 py-2 text-xs text-[#252525] focus:outline-none focus:border-[#B5122A]"
                >
                  <option value="Restock">Restock (Received shipment)</option>
                  <option value="Correction">Correction (Inventory count discrepancy)</option>
                  <option value="Damaged">Damaged / Defective (Removed from floor)</option>
                  <option value="Returned">Customer Return (Restocked)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#666666] uppercase mb-1.5">
                  Quantity Units
                </label>
                <input
                  type="number"
                  min="1"
                  value={adjustAmount}
                  onChange={(e) => setAdjustAmount(Math.max(1, Number(e.target.value)))}
                  required
                  className="w-full bg-white border border-[#E9E9E9] rounded-[6px] px-3 py-2 text-xs text-[#252525] font-mono focus:outline-none focus:border-[#B5122A]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#666666] uppercase mb-1.5">
                  Internal Showroom Note (Optional)
                </label>
                <input
                  type="text"
                  value={adjustNote}
                  onChange={(e) => setAdjustNote(e.target.value)}
                  placeholder="e.g. Verified by showroom manager"
                  className="w-full bg-white border border-[#E9E9E9] rounded-[6px] px-3 py-2 text-xs text-[#252525] focus:outline-none focus:border-[#B5122A]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedProduct(null)}
                  className="px-4 py-2 rounded-[6px] bg-[#F7F7F7] border border-[#E9E9E9] text-xs font-semibold text-[#666666] hover:text-[#252525] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-[6px] bg-[#B5122A] hover:bg-[#8F1024] text-xs font-semibold text-white cursor-pointer"
                >
                  Confirm Adjustment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* History Log Modal */}
      {historyProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            onClick={() => setHistoryProduct(null)}
            className="fixed inset-0 bg-[#252525]/40 backdrop-blur-sm"
          />
          <div className="relative w-full max-w-lg bg-white border border-[#E9E9E9] rounded-[10px] p-6 shadow-2xl z-10 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-4 border-b border-[#E9E9E9] mb-4">
              <div>
                <h3 className="text-sm font-bold text-[#252525] tracking-wide uppercase">
                  Stock Adjustment Audit Log
                </h3>
                <p className="text-xs text-[#666666]">{historyProduct.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryProduct(null)}
                className="text-[#858585] hover:text-[#252525] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-72 overflow-y-auto space-y-2.5 custom-scrollbar">
              {historyLoading ? (
                <p className="text-xs text-[#666666] text-center py-6">
                  Loading audit trail...
                </p>
              ) : historyLogs.length === 0 ? (
                <p className="text-xs text-[#666666] text-center py-6">
                  No adjustments recorded for this device yet.
                </p>
              ) : (
                historyLogs.map((adj) => (
                  <div
                    key={adj.id}
                    className="p-3 rounded-[8px] bg-[#F7F7F7] border border-[#EEEEEE] flex items-center justify-between"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-[#252525]">{adj.reason}</span>
                        <span className="text-[10px] text-[#666666]">{adj.date}</span>
                      </div>
                      {adj.note && (
                        <p className="text-[11px] text-[#666666] mt-0.5">{adj.note}</p>
                      )}
                    </div>
                    <div className="text-right">
                      <span
                        className={`text-xs font-mono font-bold block ${
                          adj.change >= 0 ? 'text-[#198754]' : 'text-[#C62828]'
                        }`}
                      >
                        {adj.change >= 0 ? `+${adj.change}` : adj.change} units
                      </span>
                      <span className="text-[10px] text-[#666666]">
                        Result: {adj.resultingQuantity}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
