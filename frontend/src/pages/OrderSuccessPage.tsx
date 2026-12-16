import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Package, ArrowRight, Clock, ShieldCheck, Printer } from 'lucide-react';
import toast from 'react-hot-toast';
import { openPrintableApiDocument } from '@/lib/api';
import { Order } from '@/types';
import { useOrderStore } from '@/store/orderStore';
import { useStoreSettingsStore } from '@/store/storeSettingsStore';

function OrderSuccessContent() {
  const [searchParams] = useSearchParams();
  const orderNumberParam = searchParams.get('orderNumber') || '';
  const tokenParam = searchParams.get('token') || '';
  const trackGuestOrder = useOrderStore((state) => state.trackGuestOrder);
  const settings = useStoreSettingsStore((state) => state.settings);

  const [order, setOrder] = useState<Order | null>(null);
  const [guestToken, setGuestToken] = useState(tokenParam);

  useEffect(() => {
    try {
      const stored = sessionStorage.getItem('latest-order');
      if (stored) {
        const parsed = JSON.parse(stored) as { order?: Order; guestAccessToken?: string };
        if (parsed.order) setOrder(parsed.order);
        if (!tokenParam && parsed.guestAccessToken) setGuestToken(parsed.guestAccessToken);
      }
    } catch {
      // storage unavailable
    }
  }, [tokenParam]);

  useEffect(() => {
    if (orderNumberParam && guestToken && !order) {
      void trackGuestOrder(orderNumberParam, guestToken)
        .then(setOrder)
        .catch(() => {});
    }
  }, [orderNumberParam, guestToken, order, trackGuestOrder]);

  const displayRef = order?.orderNumber || orderNumberParam || order?.id || 'ST-ORDER';
  const trackUrl = guestToken
    ? `/my-orders?orderNumber=${encodeURIComponent(displayRef)}&token=${encodeURIComponent(guestToken)}`
    : '/my-orders';

  const statusHeadline =
    order?.status === 'pending_delivery_approval'
      ? 'Delivery Approval Requested'
      : order?.status === 'pending_payment'
      ? 'Stock Reserved (15 Minutes)'
      : order?.status === 'ready_for_pickup'
      ? 'Reserved for Showroom Pickup'
      : 'Order Confirmed & Logged';

  return (
    <div className="max-w-xl w-full bg-white border border-[#E9E9E9] rounded-[10px] p-8 sm:p-12 text-center shadow-[0_8px_24px_rgba(0,0,0,0.05)]">
      <div className="w-16 h-16 bg-[#E8F5EC] border border-[#198754]/20 rounded-[10px] flex items-center justify-center mx-auto mb-6 text-[#198754]">
        {order?.status === 'pending_payment' || order?.status === 'pending_delivery_approval' ? (
          <Clock className="w-8 h-8 text-[#B5122A]" />
        ) : (
          <CheckCircle2 className="w-8 h-8" />
        )}
      </div>

      <span className="text-xs font-bold uppercase tracking-wider text-[#B5122A]">
        {statusHeadline}
      </span>

      <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-[#252525] mt-2 mb-3">
        Thank You For Shopping at {settings.storeName}
      </h1>

      <p className="text-xs sm:text-sm text-[#666666] leading-relaxed max-w-md mx-auto font-sans">
        Your order <span className="font-mono text-[#252525] font-bold">{displayRef}</span> has been recorded. Keep your reference and guest access token safe to track or manage this order anytime.
      </p>

      <div className="mt-8 p-5 rounded-[8px] bg-[#F7F7F7] border border-[#E9E9E9] text-left space-y-2.5 text-xs">
        <div className="flex justify-between text-[#666666]">
          <span className="uppercase tracking-wider text-[10px] font-semibold">Order Reference</span>
          <span className="font-mono font-bold text-[#252525]">{displayRef}</span>
        </div>
        {order && (
          <>
            <div className="flex justify-between text-[#666666]">
              <span className="uppercase tracking-wider text-[10px] font-semibold">Status &amp; Payment</span>
              <span className="font-bold uppercase text-[#B5122A]">
                {order.status.replace(/_/g, ' ')} {order.paymentStatus ? `(${order.paymentStatus})` : ''}
              </span>
            </div>
            <div className="flex justify-between text-[#666666]">
              <span className="uppercase tracking-wider text-[10px] font-semibold">Customer Name</span>
              <span className="font-semibold text-[#252525]">{order.customerName}</span>
            </div>
            <div className="flex justify-between text-[#666666]">
              <span className="uppercase tracking-wider text-[10px] font-semibold">Total Amount</span>
              <span className="font-heading font-bold text-[#B5122A] tabular-nums">
                ₹{order.grandTotal?.toLocaleString('en-IN')}
              </span>
            </div>
          </>
        )}
        {guestToken && (
          <div className="pt-2 border-t border-[#E9E9E9] space-y-1">
            <span className="uppercase tracking-wider text-[10px] font-semibold text-[#666666] flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-[#B5122A]" /> Secure Guest Access Token
            </span>
            <p className="font-mono text-[11px] text-[#252525] break-all bg-white p-2 rounded border border-[#E9E9E9]">
              {guestToken}
            </p>
          </div>
        )}
        <div className="flex justify-between text-[#666666] pt-2 border-t border-[#E9E9E9]">
          <span className="uppercase tracking-wider text-[10px] font-semibold">Showroom Inquiries</span>
          <a href={`tel:${settings.phone}`} className="text-[#252525] hover:text-[#B5122A] hover:underline font-bold tabular-nums">
            {settings.phone || '09831250575'}
          </a>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 mt-8">
        <Link
          to={trackUrl}
          className="flex-1 btn-primary py-3.5 text-xs font-semibold flex items-center justify-center gap-2"
        >
          <Package className="w-4 h-4" /> View &amp; Track Order
        </Link>
        {order?.id && (
          <button
            type="button"
            onClick={() => {
              void openPrintableApiDocument(
                `/orders/${order.id}/invoice`,
                guestToken ? { 'X-Order-Token': guestToken } : undefined
              ).catch((err) => {
                toast.error(err instanceof Error ? err.message : 'Unable to load tax invoice');
              });
            }}
            className="flex-1 btn-secondary py-3.5 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
          >
            <Printer className="w-4 h-4" /> Tax Invoice
          </button>
        )}
        <Link
          to="/products"
          className="flex-1 btn-secondary py-3.5 text-xs font-semibold flex items-center justify-center gap-2"
        >
          Continue Shopping <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    </div>
  );
}

export default function OrderSuccessPage() {
  return (
    <div className="bg-[#F7F7F7] text-[#252525] min-h-[80vh] flex items-center justify-center py-16 px-4">
      <OrderSuccessContent />
    </div>
  );
}
