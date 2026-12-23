import { useEffect, useState } from 'react';
import { Search, Download, ChevronRight, X } from 'lucide-react';
import { Customer } from '@/types';
import { useCustomerStore } from '@/store/customerStore';
import { useAdminSessionStore } from '@/store/adminSessionStore';
import toast from 'react-hot-toast';

export default function CustomersTab() {
  const customers = useCustomerStore((state) => state.customers);
  const selectedCustomerOrders = useCustomerStore((state) => state.selectedCustomerOrders);
  const isDetailLoading = useCustomerStore((state) => state.isDetailLoading);
  const fetchCustomers = useCustomerStore((state) => state.fetchCustomers);
  const fetchCustomerDetail = useCustomerStore((state) => state.fetchCustomerDetail);
  const exportCustomersCsv = useCustomerStore((state) => state.exportCustomersCsv);
  const staffUser = useAdminSessionStore((state) => state.user);

  const canExportCustomers =
    staffUser?.role === 'owner' || staffUser?.role === 'manager';

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);

  useEffect(() => {
    void fetchCustomers().catch(() => {});
  }, [fetchCustomers]);

  const filteredCustomers = customers.filter((c) => {
    if (!searchTerm) return true;
    const q = searchTerm.toLowerCase();
    return (
      c.name.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      c.phone.toLowerCase().includes(q)
    );
  });

  const handleSelectCustomer = (c: Customer) => {
    setSelectedCustomer(c);
    void fetchCustomerDetail(c.id).catch((err) => {
      toast.error(err instanceof Error ? err.message : 'Unable to load customer orders');
    });
  };

  const handleExportCSV = async () => {
    try {
      await exportCustomersCsv();
      toast.success('Customer directory exported as CSV.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to export customers');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-[10px] bg-white border border-[#E9E9E9] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div>
          <h2 className="text-base font-bold text-[#252525] tracking-tight">
            Customer Relationship Registry
          </h2>
          <p className="text-sm text-[#666666] mt-0.5">
            Click any customer row to check their phone number, email, and orders.
          </p>
        </div>

        {canExportCustomers && (
          <button
            type="button"
            onClick={() => void handleExportCSV()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[8px] bg-[#F7F7F7] hover:bg-[#FFF1F2] text-[#252525] hover:text-[#B5122A] text-sm font-bold border border-[#E9E9E9] hover:border-[#B5122A]/30 transition-all self-start sm:self-auto cursor-pointer"
          >
            <Download className="w-4 h-4 text-[#B5122A]" />
            <span>Download Customer Sheet</span>
          </button>
        )}
      </div>

      <div className="p-4 sm:p-5 rounded-[12px] bg-white border border-[#E9E9E9] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="relative flex-1 w-full sm:max-w-md">
          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#858585]">
            <Search className="w-4 h-4" />
          </div>
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search customer name, email, or phone..."
            className="w-full bg-[#F7F7F7] border border-[#E9E9E9] rounded-[8px] pl-10 pr-3 py-2.5 text-sm text-[#252525] placeholder-[#858585] focus:bg-white focus:outline-none focus:border-[#B5122A]"
          />
        </div>

        <div className="text-sm text-[#666666]">
          Showing <strong className="text-[#252525] font-extrabold tabular-nums">{filteredCustomers.length}</strong> customers
        </div>
      </div>

      {/* Mobile Customer Cards (< 768px) */}
      <div className="space-y-3 md:hidden">
        {filteredCustomers.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#666666] bg-white rounded-[12px] border border-[#E9E9E9]">
            No customer records matched your query.
          </div>
        ) : (
          filteredCustomers.map((c) => (
            <div
              key={c.id}
              onClick={() => handleSelectCustomer(c)}
              className="p-4 rounded-[12px] bg-white border border-[#E9E9E9] shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-2.5 cursor-pointer"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-bold text-sm text-[#252525] truncate">{c.name}</p>
                  <p className="text-xs text-[#666666] truncate">{c.email}</p>
                  <p className="text-xs text-[#666666] font-mono">{c.phone}</p>
                </div>
                <span className="font-mono font-extrabold text-sm text-[#198754] shrink-0">
                  ₹{c.totalSpend.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-[#F1F1F1] text-xs">
                <span className="text-[#666666] font-semibold">
                  {c.totalOrders} order(s) • {c.lastOrderDate || 'No orders yet'}
                </span>
                <span className="font-bold text-[#B5122A]">View →</span>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="hidden md:block rounded-[12px] bg-white border border-[#E9E9E9] overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#E9E9E9] bg-[#F7F7F7] text-[#555555] uppercase tracking-wider text-xs">
                <th className="py-4 px-4 font-bold">Customer Name</th>
                <th className="py-4 px-4 font-bold">Email</th>
                <th className="py-4 px-4 font-bold">Phone Number</th>
                <th className="py-4 px-4 font-bold">Orders</th>
                <th className="py-4 px-4 font-bold">Total Spent</th>
                <th className="py-4 px-4 font-bold">Last Order</th>
                <th className="py-4 px-4 font-bold text-right">Open</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEEEEE]">
              {filteredCustomers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-xs text-[#666666]">
                    No customer records matched your query.
                  </td>
                </tr>
              ) : (
                filteredCustomers.map((c) => (
                  <tr
                    key={c.id}
                    onClick={() => handleSelectCustomer(c)}
                    className="hover:bg-[#F7F7F7] cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-4 font-bold text-[#252525]">
                      {c.name}
                    </td>

                    <td className="py-3 px-4 text-[#666666]">
                      {c.email}
                    </td>

                    <td className="py-3 px-4 text-[#666666] font-mono">
                      {c.phone}
                    </td>

                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded-[5px] text-[10px] font-bold bg-[#F7F7F7] border border-[#E9E9E9] text-[#252525]">
                        {c.totalOrders} order(s)
                      </span>
                    </td>

                    <td className="py-3 px-4 font-mono font-bold text-[#198754] tabular-nums">
                      ₹{c.totalSpend.toLocaleString('en-IN')}
                    </td>

                    <td className="py-3 px-4 text-[#666666]">
                      {c.lastOrderDate || 'No orders yet'}
                    </td>

                    <td className="py-4 px-4 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelectCustomer(c);
                        }}
                        className="inline-flex items-center gap-1 px-3.5 py-2 rounded-[8px] bg-[#B5122A] hover:bg-[#8F1024] text-white text-xs font-bold transition-colors cursor-pointer"
                      >
                        <span>View</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Customer Detail Modal */}
      {selectedCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            onClick={() => setSelectedCustomer(null)}
            className="fixed inset-0 bg-[#252525]/40 backdrop-blur-sm"
          />
          <div className="relative w-full max-w-xl max-h-[90vh] overflow-y-auto bg-white border border-[#E9E9E9] rounded-[12px] p-5 sm:p-6 shadow-2xl z-10 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-4 border-b border-[#E9E9E9] mb-4">
              <div>
                <h3 className="text-sm font-bold text-[#252525] tracking-wide">
                  {selectedCustomer.name}
                </h3>
                <span className="text-xs text-[#666666]">Customer ID: {selectedCustomer.id}</span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                className="text-[#858585] hover:text-[#252525] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-[8px] bg-[#F7F7F7] border border-[#E9E9E9] text-xs">
                <div>
                  <span className="text-[10px] text-[#666666] font-semibold uppercase block">Email</span>
                  <span className="text-[#252525] font-medium break-all">{selectedCustomer.email}</span>
                </div>
                <div>
                  <span className="text-[10px] text-[#666666] font-semibold uppercase block">Phone</span>
                  <span className="text-[#252525] font-mono">{selectedCustomer.phone}</span>
                </div>
                <div>
                  <span className="text-[10px] text-[#666666] font-semibold uppercase block">Lifetime Value</span>
                  <span className="text-[#198754] font-bold font-mono tabular-nums">
                    ₹{selectedCustomer.totalSpend.toLocaleString('en-IN')}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-[#666666] font-semibold uppercase block">Orders Count</span>
                  <span className="text-[#252525] font-bold">{selectedCustomer.totalOrders}</span>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-bold text-[#252525] uppercase tracking-wider mb-2">
                  Order History ({selectedCustomerOrders.length})
                </h4>
                <div className="max-h-60 overflow-y-auto space-y-2 custom-scrollbar">
                  {isDetailLoading ? (
                    <p className="text-xs text-[#666666] py-4 text-center">
                      Loading customer order history...
                    </p>
                  ) : selectedCustomerOrders.length === 0 ? (
                    <p className="text-xs text-[#666666] py-4 text-center">
                      No linked orders recorded for this profile.
                    </p>
                  ) : (
                    selectedCustomerOrders.map((o) => (
                      <div
                        key={o.id}
                        className="p-3 rounded-[8px] bg-[#F7F7F7] border border-[#EEEEEE] flex items-center justify-between"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-[#252525] text-xs">#{o.orderNumber || o.id}</span>
                            <span className="text-[10px] text-[#666666]">{o.date}</span>
                          </div>
                          <span className="text-[11px] text-[#666666] line-clamp-1">
                            {o.items.map((i) => i.product.name).join(', ')}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="font-mono font-bold text-[#252525] text-xs block tabular-nums">
                            ₹{o.grandTotal.toLocaleString('en-IN')}
                          </span>
                          <span className="text-[10px] font-bold text-[#198754] uppercase">
                            {o.status.replace(/_/g, ' ')}
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
