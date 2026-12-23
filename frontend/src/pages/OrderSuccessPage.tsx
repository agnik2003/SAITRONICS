import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Loader2,
  Package,
  Printer,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { ApiClientError, apiRequest, openPrintableApiDocument } from '@/lib/api';
import { Order } from '@/types';
import { useStoreSettingsStore } from '@/store/storeSettingsStore';
import { formatPaymentMethodLabel } from '@/utils/paymentMethod';

function OrderSuccessContent() {
  const [searchParams] = useSearchParams();
  const orderIdParam = searchParams.get('id') || '';
  const orderNumberParam = searchParams.get('orderNumber') || '';
  const settings = useStoreSettingsStore((state) => state.settings);

  const [order, setOrder] = useState<Order | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(Boolean(orderIdParam));
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const fetchAuthoritativeOrder = useCallback(
    async (opts: { silent?: boolean } = {}) => {
      if (!orderIdParam) {
        try {
          const stored = sessionStorage.getItem('latest-order');
          if (stored) {
            const parsed = JSON.parse(stored) as { order?: Order };
            if (parsed.order) setOrder(parsed.order);
          }
        } catch {
          // storage unavailable
        }
        setIsLoading(false);
        return;
      }

      if (!opts.silent) setIsLoading(true);
      else setIsRefreshing(true);
      setLoadError(null);

      try {
        const res = await apiRequest<{ order: Order }>(
          `/orders/${encodeURIComponent(orderIdParam)}`
        );
        setOrder(res.data.order);
        try {
          sessionStorage.setItem('latest-order', JSON.stringify({ order: res.data.order }));
        } catch {
          // storage unavailable
        }
      } catch (err) {
        if (err instanceof ApiClientError && err.status === 404) {
          setLoadError('Order not found. Please check your order list under My Orders.');
        } else {
          setLoadError(
            err instanceof Error
              ? err.message
              : 'Unable to verify your order status right now. Please try again.'
          );
        }
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [orderIdParam]
  );

  useEffect(() => {
    void fetchAuthoritativeOrder();
  }, [fetchAuthoritativeOrder]);

  // If the customer lands/refreshes while payment is still pending, poll briefly for webhook confirmation
  useEffect(() => {
    if (!orderIdParam || !order || order.status !== 'pending_payment') return;
    let cancelled = false;
    let attempts = 0;

    const timer = setInterval(() => {
      attempts += 1;
      if (cancelled || attempts > 8) {
        clearInterval(timer);
        return;
      }
      void apiRequest<{ order: Order }>(`/orders/${encodeURIComponent(orderIdParam)}`)
        .then((res) => {
          if (!cancelled) {
            setOrder(res.data.order);
            if (res.data.order.status !== 'pending_payment') {
              clearInterval(timer);
            }
          }
        })
        .catch(() => {});
    }, 3000);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [orderIdParam, order?.status]);

  if (isLoading) {
    return (
      <div className="max-w-xl w-full bg-white border border-[#E9E9E9] rounded-[10px] p-8 sm:p-12 text-center shadow-[0_8px_24px_rgba(0,0,0,0.05)] space-y-4">
        <div className="w-16 h-16 bg-[#FFF1F2] border border-[#B5122A]/20 rounded-full flex items-center justify-center mx-auto text-[#B5122A]">
          <Loader2 className="w-8 h-8 animate-spin" />
        </div>
        <h1 className="font-heading text-xl sm:text-2xl font-extrabold text-[#252525]">
          Loading order status
        </h1>
        <p className="text-xs sm:text-sm text-[#666666] font-sans">
          Fetching the latest confirmed details from the server...
        </p>
      </div>
    );
  }

  if (loadError && !order) {
    return (
      <div className="max-w-xl w-full bg-white border border-[#E9E9E9] rounded-[10px] p-8 sm:p-12 text-center shadow-[0_8px_24px_rgba(0,0,0,0.05)] space-y-5">
        <div className="w-16 h-16 bg-[#FFF6E5] border border-[#B7791F]/25 rounded-[10px] flex items-center justify-center mx-auto text-[#B7791F]">
          <AlertTriangle className="w-8 h-8" />
        </div>
        <div>
          <h1 className="font-heading text-2xl font-extrabold text-[#252525]">
            Unable to Load Order Details
          </h1>
          <p className="text-xs sm:text-sm text-[#666666] mt-2 leading-relaxed font-sans">
            {loadError}
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3 pt-2">
          <button
            type="button"
            onClick={() => void fetchAuthoritativeOrder()}
            className="flex-1 btn-primary py-3.5 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" /> Retry
          </button>
          <Link
            to="/my-orders"
            className="flex-1 btn-secondary py-3.5 text-xs font-semibold flex items-center justify-center gap-2"
          >
            <Package className="w-4 h-4" /> View My Orders
          </Link>
        </div>
      </div>
    );
  }

  const displayRef = order?.orderNumber || orderNumberParam || order?.id || 'ST-ORDER';
  const trackUrl = '/my-orders';

  const isFailed =
    order?.paymentStatus === 'failed' ||
    order?.status === 'cancelled' ||
    order?.status === 'delivery_rejected';
  const isRefunded = order?.paymentStatus === 'refunded' || order?.status === 'refunded';
  const isPendingPayment = order?.status === 'pending_payment' && order?.paymentStatus !== 'paid';
  const isPendingApproval = order?.status === 'pending_delivery_approval';

  const statusHeadline = isRefunded
    ? 'Payment Queued for Refund'
    : isFailed
    ? 'Payment Not Completed'
    : isPendingApproval
    ? 'Delivery Approval Requested'
    : isPendingPayment
    ? 'Payment Pending (15-Minute Hold)'
    : order?.status === 'ready_for_pickup'
    ? 'Reserved for Showroom Pickup'
    : 'Order Confirmed & Logged';

  const pageTitle = isRefunded
    ? 'Order Cancelled — Refund Initiated'
    : isFailed
    ? 'Payment Failed or Cancelled'
    : isPendingPayment
    ? 'Awaiting Payment Confirmation'
    : `Thank You For Shopping at ${settings.storeName}`;

  const pageDescription = isRefunded
    ? `Your payment arrived after the 15-minute stock lock expired and has been queued for refund.`
    : isFailed
    ? `Payment was not completed for this order. Reserved stock has been released.`
    : isPendingPayment
    ? `Your payment has not been confirmed yet. If you already paid, wait a moment and click "Check Status Again".`
    : order?.paymentStatus === 'paid'
    ? `has been paid and confirmed via Razorpay.`
    : `has been confirmed and recorded to your account.`;

  return (
    <div className="max-w-xl w-full bg-white border border-[#E9E9E9] rounded-[10px] p-8 sm:p-12 text-center shadow-[0_8px_24px_rgba(0,0,0,0.05)]">
      <div
        className={`w-16 h-16 rounded-[10px] flex items-center justify-center mx-auto mb-6 border ${
          isFailed || isRefunded
            ? 'bg-[#FDECEC] border-[#C62828]/20 text-[#C62828]'
            : isPendingPayment || isPendingApproval
            ? 'bg-[#FFF6E5] border-[#B7791F]/25 text-[#B7791F]'
            : 'bg-[#E8F5EC] border-[#198754]/20 text-[#198754]'
        }`}
      >
        {isFailed || isRefunded ? (
          <XCircle className="w-8 h-8" />
        ) : isPendingPayment || isPendingApproval ? (
          <Clock className="w-8 h-8" />
        ) : (
          <CheckCircle2 className="w-8 h-8" />
        )}
      </div>

      <span className="text-xs font-bold uppercase tracking-wider text-[#B5122A]">
        {statusHeadline}
      </span>

      <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-[#252525] mt-2 mb-3">
        {pageTitle}
      </h1>

      <p className="text-xs sm:text-sm text-[#666666] leading-relaxed max-w-md mx-auto font-sans">
        Your order <span className="font-mono text-[#252525] font-bold">{displayRef}</span>{' '}
        {pageDescription}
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
              <span className="uppercase tracking-wider text-[10px] font-semibold">Payment Method</span>
              <span className="font-semibold text-[#252525]">
                {formatPaymentMethodLabel(order.paymentMethod, order.paymentMethodDetail)}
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
        <div className="flex justify-between text-[#666666] pt-2 border-t border-[#E9E9E9]">
          <span className="uppercase tracking-wider text-[10px] font-semibold">Showroom Inquiries</span>
          <a href={`tel:${settings.phone}`} className="text-[#252525] hover:text-[#B5122A] hover:underline font-bold tabular-nums">
            {settings.phone || '09831250575'}
          </a>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 mt-8">
        {isPendingPayment && orderIdParam && (
          <button
            type="button"
            disabled={isRefreshing}
            onClick={() => void fetchAuthoritativeOrder({ silent: true })}
            className="flex-1 btn-primary py-3.5 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
            {isRefreshing ? 'Checking...' : 'Check Status Again'}
          </button>
        )}
        <Link
          to={trackUrl}
          className={`flex-1 ${isPendingPayment ? 'btn-secondary' : 'btn-primary'} py-3.5 text-xs font-semibold flex items-center justify-center gap-2`}
        >
          <Package className="w-4 h-4" /> View &amp; Track Order
        </Link>
        {order?.id && !isFailed && !isPendingPayment && (
          <button
            type="button"
            onClick={() => {
              void openPrintableApiDocument(`/orders/${order.id}/invoice`).catch((err) => {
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
