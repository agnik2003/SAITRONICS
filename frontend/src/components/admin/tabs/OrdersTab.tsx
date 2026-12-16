import React, { useState } from 'react';
import {
  Search, Download, Printer, ChevronRight, X, PackageCheck
} from 'lucide-react';
import { openPrintableApiDocument } from '@/lib/api';
import { Order, OrderStatus } from '@/types';
import { useOrderStore } from '@/store/orderStore';
import { useAdminSessionStore } from '@/store/adminSessionStore';
import { useProductStore } from '@/store/productStore';
import OrderInvoiceModal from './OrderInvoiceModal';
import toast from 'react-hot-toast';

interface OrdersTabProps {
  searchTerm: string;
}

export default function OrdersTab({ searchTerm: globalSearch }: OrdersTabProps) {
  const orders = useOrderStore((state) => state.orders);
  const updateOrderStatus = useOrderStore((state) => state.updateOrderStatus);
  const decideDeliveryApproval = useOrderStore((state) => state.decideDeliveryApproval);
  const setTrackingNumberAction = useOrderStore((state) => state.setTrackingNumber);
  const addInternalNoteAction = useOrderStore((state) => state.addInternalNote);
  const markAsRead = useOrderStore((state) => state.markAsRead);
  const fetchAdminProducts = useProductStore((state) => state.fetchAdminProducts);
  const staffUser = useAdminSessionStore((state) => state.user);

  const [localSearch, setLocalSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [paymentFilter, setPaymentFilter] = useState('all');

  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);

  const [courierName, setCourierName] = useState('');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [internalNote, setInternalNote] = useState('');

  const query = (localSearch || globalSearch).toLowerCase().trim();

  const filteredOrders = orders.filter((o) => {
    if (query) {
      const ref = (o.orderNumber || o.id).toLowerCase();
      const matchId = ref.includes(query) || o.id.toLowerCase().includes(query);
      const matchName = o.customerName.toLowerCase().includes(query);
      const matchPhone = o.customerPhone.toLowerCase().includes(query);
      if (!matchId && !matchName && !matchPhone) return false;
    }

    if (statusFilter !== 'all' && o.status !== statusFilter) return false;
    if (paymentFilter !== 'all' && o.paymentMethod.toLowerCase() !== paymentFilter.toLowerCase()) return false;

    return true;
  });

  const handleOpenOrder = (o: Order) => {
    void markAsRead(o.id);
    setSelectedOrder(o);
    setCourierName(o.courierName || 'BlueDart Express');
    setTrackingNumber(o.trackingNumber || '');
    setInternalNote(o.internalNotes || '');
  };

  const handleStatusChange = async (newStatus: OrderStatus) => {
    if (!selectedOrder) return;
    if (newStatus === 'cancelled') {
      if (!confirm('Cancelling this order will restore reserved device stock. Proceed?')) {
        return;
      }
    }

    try {
      const updated = await updateOrderStatus(selectedOrder.id, newStatus);
      setSelectedOrder(updated);
      toast.success(`Order #${updated.orderNumber || updated.id} status changed to ${newStatus.toUpperCase()}.`);
      if (newStatus === 'cancelled' || newStatus === 'returned' || newStatus === 'refunded') {
        void fetchAdminProducts().catch(() => {});
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Status update failed');
    }
  };

  const handleDeliveryDecision = async (decision: 'approved' | 'rejected') => {
    if (!selectedOrder) return;
    try {
      const updated = await decideDeliveryApproval(selectedOrder.id, decision);
      setSelectedOrder(updated);
      toast.success(`Out-of-radius delivery ${decision}.`);
      if (decision === 'rejected') {
        void fetchAdminProducts().catch(() => {});
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Delivery decision failed');
    }
  };

  const handleSaveTracking = async () => {
    if (!selectedOrder) return;
    try {
      const updated = await setTrackingNumberAction(
        selectedOrder.id,
        trackingNumber.trim(),
        courierName.trim()
      );
      setSelectedOrder(updated);
      toast.success('Fulfillment tracking reference saved.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save tracking');
    }
  };

  const handleSaveNotes = async () => {
    if (!selectedOrder) return;
    try {
      const updated = await addInternalNoteAction(selectedOrder.id, internalNote.trim());
      setSelectedOrder(updated);
      toast.success('Internal order notes saved.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save notes');
    }
  };

  const handleExportCSV = () => {
    const headers = ['Order ID', 'Date', 'Customer Name', 'Phone', 'Email', 'Shipping Address', 'Status', 'Grand Total', 'Payment Method', 'Tracking Number'];
    const rows = orders.map((o) => [
      `"${o.orderNumber || o.id}"`,
      `"${o.date}"`,
      `"${o.customerName.replace(/"/g, '""')}"`,
      `"${o.customerPhone}"`,
      `"${o.customerEmail}"`,
      `"${o.shippingAddress.replace(/"/g, '""')}"`,
      o.status,
      o.grandTotal,
      o.paymentMethod,
      `"${o.trackingNumber || ''}"`
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Saitronics_Orders_${new Date().toISOString().slice(0,10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Orders exported as CSV.');
  };

  const statusStyles: Record<OrderStatus, { bg: string; text: string; border: string }> = {
    pending_payment: { bg: 'bg-[#FFF6E5]', text: 'text-[#B7791F]', border: 'border-[#B7791F]/25' },
    pending_delivery_approval: { bg: 'bg-[#FFF1F2]', text: 'text-[#B5122A]', border: 'border-[#B5122A]/25' },
    delivery_rejected: { bg: 'bg-[#FDECEC]', text: 'text-[#C62828]', border: 'border-[#C62828]/25' },
    ready_for_pickup: { bg: 'bg-[#E8F5EC]', text: 'text-[#198754]', border: 'border-[#198754]/25' },
    placed: { bg: 'bg-[#FFF6E5]', text: 'text-[#B7791F]', border: 'border-[#B7791F]/25' },
    processing: { bg: 'bg-[#EAF3FA]', text: 'text-[#2874A6]', border: 'border-[#2874A6]/25' },
    shipped: { bg: 'bg-[#FFF1F2]', text: 'text-[#B5122A]', border: 'border-[#B5122A]/25' },
    delivered: { bg: 'bg-[#E8F5EC]', text: 'text-[#198754]', border: 'border-[#198754]/25' },
    cancelled: { bg: 'bg-[#FDECEC]', text: 'text-[#C62828]', border: 'border-[#C62828]/25' },
    return_requested: { bg: 'bg-[#FFF6E5]', text: 'text-[#B7791F]', border: 'border-[#B7791F]/25' },
    returned: { bg: 'bg-[#EAF3FA]', text: 'text-[#2874A6]', border: 'border-[#2874A6]/25' },
    refunded: { bg: 'bg-[#F1F1F1]', text: 'text-[#666666]', border: 'border-[#E9E9E9]' },
  };

  return (
    <div className="space-y-4">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-[10px] bg-white border border-[#E9E9E9] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div>
          <h2 className="text-base font-bold text-[#252525] tracking-tight">
            Orders & Delivery Dispatch
          </h2>
          <p className="text-xs text-[#666666]">
            Track retail shipments, manage customer timelines, and print GST tax invoices
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCSV}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-[6px] bg-[#F7F7F7] hover:bg-[#FFF1F2] text-[#252525] hover:text-[#B5122A] text-xs font-semibold border border-[#E9E9E9] hover:border-[#B5122A]/30 transition-all self-start sm:self-auto cursor-pointer"
        >
          <Download className="w-4 h-4 text-[#B5122A]" />
          <span>Export Orders CSV</span>
        </button>
      </div>

      {/* Filter Bar */}
      <div className="p-4 rounded-[10px] bg-white border border-[#E9E9E9] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="flex flex-wrap items-center gap-2 flex-1 max-w-2xl">
          <div className="relative flex-1 min-w-[200px]">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#858585]">
              <Search className="w-3.5 h-3.5" />
            </div>
            <input
              type="text"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Search by Order ID, customer, phone..."
              className="w-full bg-[#F7F7F7] border border-[#E9E9E9] rounded-[6px] pl-9 pr-3 py-2 text-xs text-[#252525] placeholder-[#858585] focus:bg-white focus:outline-none focus:border-[#B5122A]"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="bg-[#F7F7F7] border border-[#E9E9E9] rounded-[6px] px-3 py-2 text-xs text-[#252525] focus:bg-white focus:outline-none focus:border-[#B5122A]"
          >
            <option value="all">All Statuses</option>
            <option value="pending_delivery_approval">Pending Delivery Approval</option>
            <option value="pending_payment">Pending Payment</option>
            <option value="ready_for_pickup">Ready for Pickup</option>
            <option value="placed">Placed</option>
            <option value="processing">Processing</option>
            <option value="shipped">Shipped</option>
            <option value="delivered">Delivered</option>
            <option value="cancelled">Cancelled</option>
            <option value="delivery_rejected">Delivery Rejected</option>
            <option value="return_requested">Return Requested</option>
            <option value="returned">Returned</option>
            <option value="refunded">Refunded</option>
          </select>

          <select
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value)}
            className="bg-[#F7F7F7] border border-[#E9E9E9] rounded-[6px] px-3 py-2 text-xs text-[#252525] focus:bg-white focus:outline-none focus:border-[#B5122A]"
          >
            <option value="all">Payment: All</option>
            <option value="upi">UPI</option>
            <option value="card">Card</option>
            <option value="cod">COD</option>
            <option value="pay_at_store">Pay at Store</option>
          </select>
        </div>

        <div className="text-xs text-[#666666]">
          Found <strong className="text-[#252525] font-bold tabular-nums">{filteredOrders.length}</strong> orders
        </div>
      </div>

      {/* Orders Table */}
      <div className="rounded-[10px] bg-white border border-[#E9E9E9] overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E9E9E9] bg-[#F7F7F7] text-[#666666] uppercase tracking-wider text-[10px]">
                <th className="py-3.5 px-4 font-semibold">Order ID</th>
                <th className="py-3.5 px-4 font-semibold">Date</th>
                <th className="py-3.5 px-4 font-semibold">Customer</th>
                <th className="py-3.5 px-4 font-semibold">Items</th>
                <th className="py-3.5 px-4 font-semibold">Amount</th>
                <th className="py-3.5 px-4 font-semibold">Payment</th>
                <th className="py-3.5 px-4 font-semibold">Status</th>
                <th className="py-3.5 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEEEEE]">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-xs text-[#666666]">
                    No orders match the selected filters.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((o) => {
                  const style = statusStyles[o.status] || statusStyles.placed;
                  const isRowSelected = selectedOrder?.id === o.id;

                  return (
                    <tr
                      key={o.id}
                      onClick={() => handleOpenOrder(o)}
                      className={`hover:bg-[#F7F7F7] cursor-pointer transition-colors ${
                        isRowSelected ? 'bg-[#FFF1F2]/60 border-l-2 border-l-[#B5122A]' : ''
                      }`}
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-[#252525]">#{o.orderNumber || o.id}</span>
                          {o.isNew && (
                            <span className="px-1.5 py-0.5 rounded-[4px] text-[9px] font-bold bg-[#B5122A] text-white uppercase">
                              New
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-4 text-[#666666] whitespace-nowrap">
                        {o.date}
                      </td>

                      <td className="py-3 px-4">
                        <span className="font-semibold text-[#252525] block">{o.customerName}</span>
                        <span className="text-[10px] text-[#666666]">{o.customerPhone}</span>
                      </td>

                      <td className="py-3 px-4 text-[#666666] max-w-[200px] truncate">
                        {o.items.map((it) => `${it.product.name} (x${it.quantity})`).join(', ')}
                      </td>

                      <td className="py-3 px-4 font-mono font-bold text-[#252525] tabular-nums">
                        ₹{o.grandTotal.toLocaleString('en-IN')}
                      </td>

                      <td className="py-3 px-4">
                        <span className="text-[10px] font-bold uppercase text-[#666666] block">
                          {o.paymentMethod}
                        </span>
                        {o.paymentStatus && (
                          <span
                            className={`text-[9px] font-extrabold uppercase ${
                              o.paymentStatus === 'paid'
                                ? 'text-[#198754]'
                                : o.paymentStatus === 'failed' || o.paymentStatus === 'refunded'
                                ? 'text-[#C62828]'
                                : 'text-[#B7791F]'
                            }`}
                          >
                            {o.paymentStatus}
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-[5px] text-[10px] font-bold uppercase border ${style.bg} ${style.text} ${style.border}`}
                        >
                          {o.status}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setInvoiceOrder(o)}
                            title="Print Tax Invoice"
                            className="p-1.5 rounded-[6px] text-[#666666] hover:text-[#B5122A] hover:bg-[#FFF1F2] transition-colors cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenOrder(o)}
                            title="Inspect Details"
                            className="p-1.5 rounded-[6px] text-[#666666] hover:text-[#252525] hover:bg-[#F1F1F1] transition-colors cursor-pointer"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Order Detail Drawer */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 overflow-hidden flex">
          <div
            onClick={() => setSelectedOrder(null)}
            className="fixed inset-0 bg-[#252525]/40 backdrop-blur-sm"
          />
          <div className="relative ml-auto w-full max-w-xl bg-white border-l border-[#E9E9E9] h-full flex flex-col shadow-2xl z-10 animate-in slide-in-from-right duration-200">
            <div className="h-16 px-6 border-b border-[#E9E9E9] flex items-center justify-between shrink-0 bg-[#F7F7F7]">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-[#252525] tracking-wide font-mono">
                    Order #{selectedOrder.orderNumber || selectedOrder.id}
                  </h3>
                  <span
                    className={`px-2 py-0.5 rounded-[5px] text-[10px] font-bold uppercase border ${
                      statusStyles[selectedOrder.status].bg
                    } ${statusStyles[selectedOrder.status].text} ${
                      statusStyles[selectedOrder.status].border
                    }`}
                  >
                    {selectedOrder.status.replace(/_/g, ' ')}
                  </span>
                </div>
                <span className="text-[10px] text-[#666666]">Submitted on {selectedOrder.date}</span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void openPrintableApiDocument(`/admin/orders/${selectedOrder.id}/packing-slip`).catch((err) => {
                      toast.error(err instanceof Error ? err.message : 'Unable to open packing slip');
                    });
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-white hover:bg-[#FFF1F2] text-xs font-semibold text-[#252525] hover:text-[#B5122A] border border-[#E9E9E9] cursor-pointer"
                >
                  <PackageCheck className="w-3.5 h-3.5" />
                  <span>Packing Slip</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInvoiceOrder(selectedOrder)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-white hover:bg-[#FFF1F2] text-xs font-semibold text-[#252525] hover:text-[#B5122A] border border-[#E9E9E9] cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Invoice</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedOrder(null)}
                  className="p-1.5 rounded-[6px] text-[#666666] hover:text-[#252525] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar">
              {/* Out-of-radius Delivery Approval Workflow (Owner & Manager Only) */}
              {selectedOrder.status === 'pending_delivery_approval' && (
                <div className="p-4 rounded-[8px] bg-[#FFF1F2] border border-[#B5122A]/25 space-y-3">
                  <div>
                    <p className="text-xs font-bold text-[#B5122A] uppercase tracking-wider">
                      Out-of-Radius Delivery Request
                    </p>
                    <p className="text-[11px] text-[#252525] mt-1">
                      Distance: <strong>{selectedOrder.deliveryCheck?.distanceKm ?? '—'} km</strong> (Showroom radius: {selectedOrder.deliveryCheck?.radiusKm ?? 10} km)
                    </p>
                  </div>
                  {staffUser?.role === 'owner' || staffUser?.role === 'manager' ? (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => void handleDeliveryDecision('approved')}
                        className="flex-1 py-2 rounded-[6px] bg-[#198754] hover:bg-[#146c43] text-white text-xs font-bold cursor-pointer"
                      >
                        Approve Delivery
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeliveryDecision('rejected')}
                        className="flex-1 py-2 rounded-[6px] bg-[#C62828] hover:bg-[#A61E1E] text-white text-xs font-bold cursor-pointer"
                      >
                        Reject &amp; Release Stock
                      </button>
                    </div>
                  ) : (
                    <p className="text-[11px] text-[#B5122A] font-semibold">
                      Only Owner or Manager can approve or reject out-of-radius delivery requests.
                    </p>
                  )}
                </div>
              )}

              {/* Status Workflow */}
              <div className="p-4 rounded-[8px] bg-[#F7F7F7] border border-[#E9E9E9] space-y-3">
                <label className="block text-xs font-bold text-[#252525] uppercase tracking-wider">
                  Update Order Pipeline Status
                </label>
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                  {(
                    [
                      'placed',
                      'ready_for_pickup',
                      'processing',
                      'shipped',
                      'delivered',
                      'cancelled',
                      'returned',
                      'refunded',
                    ] as OrderStatus[]
                  ).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => void handleStatusChange(st)}
                      className={`py-2 px-1 rounded-[6px] text-[10px] font-bold uppercase transition-all border cursor-pointer ${
                        selectedOrder.status === st
                          ? 'bg-[#B5122A] text-white border-[#B5122A]'
                          : 'bg-white text-[#666666] hover:text-[#252525] border-[#E9E9E9]'
                      }`}
                    >
                      {st.replace(/_/g, ' ')}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-[#666666]">
                  Status transitions automatically write timestamped events to the customer tracker.
                </p>
              </div>

              {/* Items List */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold text-[#252525] uppercase tracking-wider">
                  Purchased Hardware
                </h4>
                <div className="space-y-2">
                  {selectedOrder.items.map((it, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-[8px] bg-[#F7F7F7] border border-[#EEEEEE] flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3">
                        <div className="relative w-10 h-10 rounded-[6px] bg-white border border-[#E9E9E9] overflow-hidden shrink-0 flex items-center justify-center">
                          <img
                            src={it.product.images[0]?.url || '/products/apple/iphone-15-pro-max/front.webp'}
                            alt={it.product.name}
                            className="absolute inset-0 w-full h-full object-contain p-1"
                          />
                        </div>
                        <div>
                          <span className="text-xs font-bold text-[#252525] block">{it.product.name}</span>
                          <span className="text-[10px] text-[#666666]">
                            {it.selectedStorage || 'Standard'} • {it.selectedColor || 'Default'}
                          </span>
                        </div>
                      </div>

                      <div className="text-right font-mono">
                        <span className="text-xs font-bold text-[#252525] block tabular-nums">
                          ₹{(it.product.price * it.quantity).toLocaleString('en-IN')}
                        </span>
                        <span className="text-[10px] text-[#666666]">Qty: {it.quantity}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Customer Coordinates */}
              <div className="p-4 rounded-[8px] bg-[#F7F7F7] border border-[#E9E9E9] space-y-2">
                <h4 className="text-xs font-bold text-[#252525] uppercase tracking-wider mb-2">
                  Customer Information
                </h4>
                <div className="text-xs space-y-1 text-[#666666]">
                  <p><strong className="text-[#252525]">Name:</strong> {selectedOrder.customerName}</p>
                  <p><strong className="text-[#252525]">Phone:</strong> {selectedOrder.customerPhone}</p>
                  <p><strong className="text-[#252525]">Email:</strong> {selectedOrder.customerEmail}</p>
                  <p><strong className="text-[#252525]">Shipping Address:</strong> {selectedOrder.shippingAddress}</p>
                </div>
              </div>

              {/* Tracking & Courier */}
              <div className="p-4 rounded-[8px] bg-[#F7F7F7] border border-[#E9E9E9] space-y-3">
                <h4 className="text-xs font-bold text-[#252525] uppercase tracking-wider">
                  Logistics & Tracking Info
                </h4>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-semibold text-[#666666] uppercase mb-1">Courier Partner</label>
                    <input
                      type="text"
                      value={courierName}
                      onChange={(e) => setCourierName(e.target.value)}
                      placeholder="e.g. BlueDart Express"
                      className="w-full bg-white border border-[#E9E9E9] rounded-[6px] px-2.5 py-2 text-xs text-[#252525] focus:outline-none focus:border-[#B5122A]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-[#666666] uppercase mb-1">Tracking Number</label>
                    <input
                      type="text"
                      value={trackingNumber}
                      onChange={(e) => setTrackingNumber(e.target.value)}
                      placeholder="e.g. BLU-984210"
                      className="w-full bg-white border border-[#E9E9E9] rounded-[6px] px-2.5 py-2 text-xs text-[#252525] font-mono focus:outline-none focus:border-[#B5122A]"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleSaveTracking}
                  className="py-2 px-3.5 rounded-[6px] bg-white hover:bg-[#B5122A] text-xs font-semibold text-[#252525] hover:text-white border border-[#E9E9E9] hover:border-[#B5122A] transition-colors cursor-pointer"
                >
                  Update Customer Tracking
                </button>
              </div>

              {/* Fulfillment History */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold text-[#252525] uppercase tracking-wider">
                  Fulfillment History
                </h4>
                <div className="relative pl-6 space-y-4 border-l-2 border-[#E9E9E9]">
                  {(selectedOrder.timeline || []).map((ev) => (
                    <div key={ev.id} className="relative">
                      <span className="absolute -left-[31px] top-0.5 w-3 h-3 rounded-full bg-[#B5122A] border-2 border-white" />
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-[#252525]">{ev.status.toUpperCase()}</span>
                        <span className="text-[10px] text-[#666666]">{ev.date} at {ev.time}</span>
                      </div>
                      <p className="text-[11px] text-[#666666] mt-0.5">{ev.description}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Internal Notes */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-[#252525] uppercase tracking-wider">
                  Internal Showroom Notes
                </h4>
                <textarea
                  rows={3}
                  value={internalNote}
                  onChange={(e) => setInternalNote(e.target.value)}
                  placeholder="Private showroom notes (not visible to customer)..."
                  className="w-full bg-[#F7F7F7] border border-[#E9E9E9] rounded-[8px] p-3 text-xs text-[#252525] focus:bg-white focus:outline-none focus:border-[#B5122A]"
                />
                <button
                  type="button"
                  onClick={handleSaveNotes}
                  className="py-2 px-3.5 rounded-[6px] bg-[#252525] hover:bg-[#B5122A] text-xs font-semibold text-white transition-colors cursor-pointer"
                >
                  Save Internal Note
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Printable Invoice Modal */}
      <OrderInvoiceModal
        order={invoiceOrder}
        isOpen={!!invoiceOrder}
        onClose={() => setInvoiceOrder(null)}
      />
    </div>
  );
}
