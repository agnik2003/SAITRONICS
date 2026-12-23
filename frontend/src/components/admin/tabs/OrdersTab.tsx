import React, { useEffect, useState } from 'react';
import {
  Search, Download, Printer, ChevronRight, X, PackageCheck, AlertTriangle, Loader2
} from 'lucide-react';
import { openPrintableApiDocument } from '@/lib/api';
import { downloadCsvFile } from '@/lib/csv';
import { Order, OrderStatus } from '@/types';
import { useOrderStore } from '@/store/orderStore';
import { useAdminSessionStore } from '@/store/adminSessionStore';
import { useProductStore } from '@/store/productStore';
import OrderInvoiceModal from './OrderInvoiceModal';
import { TableSkeleton } from '@/components/ui/Loading';
import { formatPaymentMethodLabel } from '@/utils/paymentMethod';
import toast from 'react-hot-toast';

interface OrdersTabProps {
  searchTerm: string;
}

export default function OrdersTab({ searchTerm: globalSearch }: OrdersTabProps) {
  const orders = useOrderStore((state) => state.orders);
  const ordersLoading = useOrderStore((state) => state.isLoading);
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
  const [updatingStatus, setUpdatingStatus] = useState<OrderStatus | null>(null);
  const [showCancelPrompt, setShowCancelPrompt] = useState(false);
  const [cancelReason, setCancelReason] = useState('');

  useEffect(() => {
    if (!selectedOrder) return;
    const latest = orders.find((o) => o.id === selectedOrder.id);
    if (
      latest &&
      (latest.status !== selectedOrder.status ||
        latest.paymentStatus !== selectedOrder.paymentStatus ||
        (latest.timeline?.length || 0) !== (selectedOrder.timeline?.length || 0) ||
        latest.cancellationReason !== selectedOrder.cancellationReason)
    ) {
      setSelectedOrder(latest);
    }
  }, [orders, selectedOrder]);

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

  const getPipelineButtons = (order: Order): Array<{ status: OrderStatus; label: string; disabled: boolean }> => {
    const isPickup = order.fulfillmentType === 'pickup';
    const isOwnerOrManager = staffUser?.role === 'owner' || staffUser?.role === 'manager';
    const cur = order.status;

    if (cur === 'delivery_rejected' || cur === 'refunded') {
      return [{ status: cur, label: cur.replace(/_/g, ' '), disabled: true }];
    }

    if (cur === 'cancelled') {
      const list: Array<{ status: OrderStatus; label: string; disabled: boolean }> = [
        { status: 'cancelled', label: 'Cancelled', disabled: true },
      ];
      if (order.paymentStatus === 'paid' && isOwnerOrManager) {
        list.push({ status: 'refunded', label: 'Mark Refunded', disabled: false });
      }
      return list;
    }

    if (cur === 'delivered' || cur === 'return_requested' || cur === 'returned') {
      const list: Array<{ status: OrderStatus; label: string; disabled: boolean }> = [
        { status: 'delivered', label: 'Delivered', disabled: cur !== 'delivered' },
        { status: 'returned', label: 'Returned', disabled: cur === 'returned' },
      ];
      if (isOwnerOrManager) {
        list.push({ status: 'refunded', label: 'Refunded', disabled: false });
      }
      return list;
    }

    const activeFlow: Array<{ status: OrderStatus; label: string }> = isPickup
      ? [
          { status: 'placed', label: 'Placed' },
          { status: 'ready_for_pickup', label: 'Ready for Pickup' },
          { status: 'delivered', label: 'Picked Up / Delivered' },
        ]
      : [
          { status: 'placed', label: 'Placed' },
          { status: 'processing', label: 'Processing' },
          { status: 'shipped', label: 'Shipped' },
          { status: 'delivered', label: 'Delivered' },
        ];

    const curIdx = activeFlow.findIndex((s) => s.status === cur);
    const buttons = activeFlow.map((step, idx) => ({
      ...step,
      disabled: curIdx >= 0 && idx < curIdx,
    }));

    if (cur !== 'pending_delivery_approval') {
      buttons.push({ status: 'cancelled', label: 'Cancel Order', disabled: false });
    }
    return buttons;
  };

  const handleOpenOrder = (o: Order) => {
    void markAsRead(o.id);
    setSelectedOrder(o);
    setShowCancelPrompt(false);
    setCancelReason('');
    setCourierName(o.courierName || 'BlueDart Express');
    setTrackingNumber(o.trackingNumber || '');
    setInternalNote(o.internalNotes || '');
  };

  const executeStatusTransition = async (
    newStatus: OrderStatus,
    note?: string,
    cancellationReason?: string
  ) => {
    if (!selectedOrder || updatingStatus) return;
    setUpdatingStatus(newStatus);
    try {
      const updated = await updateOrderStatus(
        selectedOrder.id,
        newStatus,
        note,
        cancellationReason
      );
      setSelectedOrder(updated);
      setShowCancelPrompt(false);
      setCancelReason('');
      toast.success(
        `Order #${updated.orderNumber || updated.id} updated to ${newStatus.replace(/_/g, ' ').toUpperCase()} & customer emailed.`
      );
      if (newStatus === 'cancelled' || newStatus === 'returned' || newStatus === 'refunded') {
        void fetchAdminProducts().catch(() => {});
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Status update failed');
    } finally {
      setUpdatingStatus(null);
    }
  };

  const handleStatusChange = async (newStatus: OrderStatus) => {
    if (!selectedOrder || updatingStatus) return;
    if (newStatus === 'cancelled') {
      if (selectedOrder.status === 'cancelled') return;
      setCancelReason(selectedOrder.cancellationReason || '');
      setShowCancelPrompt(true);
      return;
    }

    setShowCancelPrompt(false);
    await executeStatusTransition(newStatus);
  };

  const handleConfirmCancellation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    const trimmed = cancelReason.trim();
    if (selectedOrder.paymentStatus === 'paid' && trimmed.length < 3) {
      toast.error(
        'Please enter a clear reason why this paid order is being cancelled (minimum 3 characters).'
      );
      return;
    }
    await executeStatusTransition('cancelled', trimmed || undefined, trimmed || undefined);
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
      o.orderNumber || o.id,
      o.date,
      o.customerName,
      o.customerPhone,
      o.customerEmail,
      o.shippingAddress,
      o.status,
      o.grandTotal,
      o.paymentMethod,
      o.trackingNumber || '',
    ]);

    downloadCsvFile(
      `Saitronics_Orders_${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-[12px] bg-white border border-[#E9E9E9] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div>
          <h2 className="text-lg font-extrabold text-[#252525] tracking-tight">
            Customer Orders
          </h2>
          <p className="text-sm text-[#666666] mt-0.5">
            Click any order row below to mark it Processing, Shipped, Delivered, Cancelled, or print the bill.
          </p>
        </div>

        {(staffUser?.role === 'owner' || staffUser?.role === 'manager') && (
          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[8px] bg-[#F7F7F7] hover:bg-[#FFF1F2] text-[#252525] hover:text-[#B5122A] text-sm font-bold border border-[#E9E9E9] hover:border-[#B5122A]/30 transition-all self-start sm:self-auto cursor-pointer"
          >
            <Download className="w-4 h-4 text-[#B5122A]" />
            <span>Download Excel (CSV)</span>
          </button>
        )}
      </div>

      {/* Quick One-Tap Status Tabs + Search */}
      <div className="p-4 sm:p-5 rounded-[12px] bg-white border border-[#E9E9E9] space-y-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { value: 'all', label: 'All Orders' },
              { value: 'placed', label: 'New / Placed' },
              { value: 'processing', label: 'Processing' },
              { value: 'shipped', label: 'Shipped' },
              { value: 'delivered', label: 'Delivered' },
              { value: 'cancelled', label: 'Cancelled' },
            ] as Array<{ value: 'all' | OrderStatus; label: string }>
          ).map((tab) => {
            const active = statusFilter === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                onClick={() => setStatusFilter(tab.value)}
                className={`px-4 py-2 rounded-full text-xs sm:text-sm font-bold border transition-all cursor-pointer ${
                  active
                    ? 'bg-[#B5122A] text-white border-[#B5122A] shadow-xs'
                    : 'bg-[#F7F7F7] text-[#252525] border-[#E9E9E9] hover:border-[#B5122A] hover:text-[#B5122A]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 flex-1">
            <div className="relative min-w-0">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#858585]">
                <Search className="w-4 h-4" />
              </div>
              <input
                type="text"
                value={localSearch}
                onChange={(e) => setLocalSearch(e.target.value)}
                placeholder="Type Order ID, customer, or phone..."
                className="w-full bg-[#F7F7F7] border border-[#E9E9E9] rounded-[8px] pl-10 pr-3 py-2.5 text-sm text-[#252525] placeholder-[#858585] focus:bg-white focus:outline-none focus:border-[#B5122A]"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              className="w-full bg-[#F7F7F7] border border-[#E9E9E9] rounded-[8px] px-3 py-2.5 text-sm font-semibold text-[#252525] focus:bg-white focus:outline-none focus:border-[#B5122A]"
            >
              <option value="all">More Status Filters</option>
              <option value="pending_delivery_approval">Needs Delivery Approval</option>
              <option value="pending_payment">Waiting for Payment</option>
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
              className="w-full bg-[#F7F7F7] border border-[#E9E9E9] rounded-[8px] px-3 py-2.5 text-sm font-semibold text-[#252525] focus:bg-white focus:outline-none focus:border-[#B5122A]"
            >
              <option value="all">All Payments</option>
              <option value="upi">UPI</option>
              <option value="card">Card</option>
              <option value="cod">Cash on Delivery</option>
              <option value="pay_at_store">Pay at Store</option>
            </select>
          </div>

          <div className="text-sm text-[#666666] shrink-0">
            Showing <strong className="text-[#252525] font-extrabold tabular-nums">{filteredOrders.length}</strong> orders
          </div>
        </div>
      </div>

      {/* Mobile Order Cards (< 768px) */}
      <div className="space-y-3 md:hidden">
        {ordersLoading && orders.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#666666] bg-white rounded-[12px] border border-[#E9E9E9]">
            Loading orders...
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#666666] bg-white rounded-[12px] border border-[#E9E9E9]">
            No orders match the selected filters.
          </div>
        ) : (
          filteredOrders.map((o) => {
            const style = statusStyles[o.status] || statusStyles.placed;
            return (
              <div
                key={o.id}
                onClick={() => handleOpenOrder(o)}
                className="p-4 rounded-[12px] bg-white border border-[#E9E9E9] shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3 cursor-pointer"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-extrabold text-sm text-[#252525]">
                        #{o.orderNumber || o.id}
                      </span>
                      {o.isNew && (
                        <span className="px-1.5 py-0.5 rounded-[4px] text-[10px] font-bold bg-[#B5122A] text-white uppercase">
                          New
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#666666] mt-0.5">{o.date}</p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-[6px] text-[11px] font-bold uppercase border shrink-0 ${style.bg} ${style.text} ${style.border}`}
                  >
                    {o.status.replace(/_/g, ' ')}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#F1F1F1]">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#252525] truncate">{o.customerName}</p>
                    <p className="text-xs text-[#666666] font-mono">{o.customerPhone}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-base font-black text-[#B5122A] tabular-nums">
                      ₹{o.grandTotal.toLocaleString('en-IN')}
                    </p>
                    <p className="text-[11px] font-bold uppercase text-[#666666]">
                      {formatPaymentMethodLabel(o.paymentMethod, o.paymentMethodDetail)}
                      {o.paymentStatus ? ` • ${o.paymentStatus}` : ''}
                    </p>
                  </div>
                </div>

                <p className="text-xs text-[#666666] line-clamp-1">
                  {o.items.map((it) => `${it.product.name} (x${it.quantity})`).join(', ')}
                </p>

                <div className="grid grid-cols-2 gap-2 pt-1" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    onClick={() => setInvoiceOrder(o)}
                    className="py-2.5 px-3 rounded-[8px] bg-[#F7F7F7] text-[#252525] border border-[#E9E9E9] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-4 h-4" />
                    <span>Print Bill</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenOrder(o)}
                    className="py-2.5 px-3 rounded-[8px] bg-[#B5122A] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <span>Open Order</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Orders Table (Tablet / Laptop / Desktop >= 768px) */}
      <div className="hidden md:block rounded-[12px] bg-white border border-[#E9E9E9] overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#E9E9E9] bg-[#F7F7F7] text-[#555555] uppercase tracking-wider text-xs">
                <th className="py-4 px-4 font-bold">Order ID</th>
                <th className="py-4 px-4 font-bold">Date</th>
                <th className="py-4 px-4 font-bold">Customer</th>
                <th className="py-4 px-4 font-bold">Items</th>
                <th className="py-4 px-4 font-bold">Amount</th>
                <th className="py-4 px-4 font-bold">Payment</th>
                <th className="py-4 px-4 font-bold">Status</th>
                <th className="py-4 px-4 font-bold text-right">Open / Bill</th>
              </tr>
            </thead>
            {ordersLoading && orders.length === 0 ? (
              <TableSkeleton rows={6} columns={8} />
            ) : (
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
                          {formatPaymentMethodLabel(o.paymentMethod, o.paymentMethodDetail)}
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

                      <td className="py-4 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setInvoiceOrder(o)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[8px] bg-[#F7F7F7] text-[#252525] hover:text-[#B5122A] hover:bg-[#FFF1F2] border border-[#E9E9E9] text-xs font-bold transition-colors cursor-pointer"
                          >
                            <Printer className="w-4 h-4" />
                            <span>Bill</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenOrder(o)}
                            className="inline-flex items-center gap-1 px-3.5 py-2 rounded-[8px] bg-[#B5122A] hover:bg-[#8F1024] text-white text-xs font-bold transition-colors cursor-pointer"
                          >
                            <span>Open</span>
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            )}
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
          <div className="relative ml-auto w-full max-w-2xl bg-white border-l border-[#E9E9E9] h-full flex flex-col shadow-2xl z-10 animate-in slide-in-from-right duration-200">
            <div className="min-h-[4.5rem] px-4 sm:px-6 py-3 border-b border-[#E9E9E9] flex flex-wrap items-center justify-between gap-2 shrink-0 bg-[#F7F7F7]">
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
                <div className="flex flex-wrap gap-2">
                  {getPipelineButtons(selectedOrder).map((btn) => {
                    const isActive = selectedOrder.status === btn.status;
                    const isBusy = updatingStatus === btn.status;
                    const isCancelBtn = btn.status === 'cancelled';
                    return (
                      <button
                        key={btn.status}
                        type="button"
                        disabled={Boolean(updatingStatus) || (btn.disabled && !isActive)}
                        onClick={() => void handleStatusChange(btn.status)}
                        className={`py-3 px-4 rounded-[8px] text-xs font-extrabold uppercase transition-all border inline-flex items-center justify-center gap-1.5 ${
                          isActive
                            ? 'bg-[#B5122A] text-white border-[#B5122A]'
                            : btn.disabled
                            ? 'bg-[#F5F5F5] text-[#AAAAAA] border-[#EEEEEE] cursor-not-allowed'
                            : isCancelBtn
                            ? showCancelPrompt
                              ? 'bg-[#B5122A] text-white border-[#B5122A] cursor-pointer'
                              : 'bg-white text-[#C62828] hover:bg-[#FFF1F2] border-[#C62828]/30 cursor-pointer'
                            : 'bg-white text-[#252525] hover:border-[#B5122A] hover:text-[#B5122A] border-[#E9E9E9] cursor-pointer'
                        }`}
                      >
                        {isBusy && <Loader2 className="w-3 h-3 animate-spin" />}
                        {btn.label}
                      </button>
                    );
                  })}
                </div>

                {showCancelPrompt && (
                  <form
                    onSubmit={(e) => void handleConfirmCancellation(e)}
                    className={`mt-2 p-3.5 rounded-[8px] border space-y-2.5 text-xs ${
                      selectedOrder.paymentStatus === 'paid'
                        ? 'bg-[#FFF1F2] border-[#B5122A]/40'
                        : 'bg-white border-[#E9E9E9]'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-[#B5122A] shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold text-[#B5122A]">
                          {selectedOrder.paymentStatus === 'paid'
                            ? `Payment Already Done (PAID — ₹${selectedOrder.grandTotal.toLocaleString('en-IN')}) — Still Cancelling?`
                            : 'Confirm Order Cancellation & Restock'}
                        </p>
                        <p className="text-[11px] text-[#666666] mt-0.5">
                          {selectedOrder.paymentStatus === 'paid'
                            ? `Provide a cancellation reason. This reason and the showroom helpline number will be emailed immediately to ${selectedOrder.customerEmail}.`
                            : `Cancelling releases reserved hardware stock and emails ${selectedOrder.customerEmail}.`}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {[
                        'Out of stock / inventory mismatch',
                        'Customer requested cancellation',
                        'Showroom verification issue',
                        'Delivery unavailable at pin code',
                      ].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setCancelReason(preset)}
                          className="px-2.5 py-1 rounded-full bg-white border border-[#E9E9E9] hover:border-[#B5122A] text-[10px] font-semibold text-[#252525] cursor-pointer"
                        >
                          {preset}
                        </button>
                      ))}
                    </div>

                    <textarea
                      rows={2}
                      required={selectedOrder.paymentStatus === 'paid'}
                      minLength={selectedOrder.paymentStatus === 'paid' ? 3 : 0}
                      value={cancelReason}
                      onChange={(e) => setCancelReason(e.target.value)}
                      placeholder={
                        selectedOrder.paymentStatus === 'paid'
                          ? 'Enter required reason to send to customer (e.g., unit unavailable, refund initiated)...'
                          : 'Optional cancellation reason for customer...'
                      }
                      className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[6px] text-xs text-[#252525] focus:outline-none focus:border-[#B5122A]"
                    />

                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setShowCancelPrompt(false);
                          setCancelReason('');
                        }}
                        className="px-3 py-1.5 rounded-[6px] bg-white border border-[#E9E9E9] text-[11px] font-semibold text-[#666666] cursor-pointer"
                      >
                        Keep Order
                      </button>
                      <button
                        type="submit"
                        disabled={Boolean(updatingStatus)}
                        className="px-3.5 py-1.5 rounded-[6px] bg-[#B5122A] hover:bg-[#8F1024] text-white text-[11px] font-bold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                      >
                        {updatingStatus === 'cancelled' ? (
                          <>
                            <Loader2 className="w-3 h-3 animate-spin" /> Cancelling &amp; Emailing...
                          </>
                        ) : selectedOrder.paymentStatus === 'paid' ? (
                          'Confirm Cancel & Email Reason'
                        ) : (
                          'Confirm Cancel Order'
                        )}
                      </button>
                    </div>
                  </form>
                )}

                {selectedOrder.cancellationReason && (
                  <div className="p-2.5 rounded-[6px] bg-[#FDECEC] border border-[#C62828]/25 text-[11px] text-[#C62828]">
                    <strong>Cancellation Reason:</strong> {selectedOrder.cancellationReason}
                  </div>
                )}

                <p className="text-[11px] text-[#666666]">
                  Every status update saves timestamped events to Customer Tracker and emails the customer automatically.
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
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
