import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Package, ArrowLeft, Phone, Truck, AlertTriangle, RotateCcw, XCircle, CreditCard, Printer } from 'lucide-react';
import toast from 'react-hot-toast';
import { openPrintableApiDocument } from '@/lib/api';
import { useOrderStore } from '@/store/orderStore';
import { useAuthStore } from '@/store/authStore';
import { useStoreSettingsStore } from '@/store/storeSettingsStore';
import { subscribeRealtimeInvalidation } from '@/store/syncEngine';
import { formatPhoneForRazorpay } from '@/utils/phone';
import { getRazorpayConstructor, loadRazorpayCheckoutScript } from '@/lib/razorpay';
import {
  confirmRazorpayPaymentWithPolling,
  pollOrderPaymentStatus,
  VerificationOutcome,
} from '@/lib/paymentVerification';
import PaymentStatusOverlay, {
  PaymentOverlayState,
} from '@/components/checkout/PaymentStatusOverlay';
import RazorpayPaymentModal from '@/components/checkout/RazorpayPaymentModal';
import { OrderListSkeleton } from '@/components/ui/Loading';
import { CartItem, Order } from '@/types';
import { formatPaymentMethodLabel } from '@/utils/paymentMethod';

const CANCELLABLE_STATUSES = new Set([
  'pending_payment',
  'pending_delivery_approval',
  'ready_for_pickup',
  'placed',
  'processing',
]);

export default function MyOrdersPage() {
  const authUser = useAuthStore((state) => state.user);
  const fetchMe = useAuthStore((state) => state.fetchMe);
  const {
    orders,
    isLoading,
    fetchMyOrders,
    cancelOrder,
    requestReturn,
    createRazorpayOrder,
    verifyRazorpayPayment,
    failPayment,
  } = useOrderStore();
  const settings = useStoreSettingsStore((state) => state.settings);

  const [returnTargetId, setReturnTargetId] = useState<string | null>(null);
  const [returnReason, setReturnReason] = useState('');
  const verifyingRef = useRef(false);
  const [paymentOverlay, setPaymentOverlay] = useState<PaymentOverlayState | null>(null);
  const [activeRetryOrder, setActiveRetryOrder] = useState<Order | null>(null);
  const [payModalState, setPayModalState] = useState<{
    order: Order;
    razorpayOrderId: string;
    amountPaise: number;
  } | null>(null);

  useEffect(() => {
    if (!authUser) return;
    void fetchMyOrders().catch(() => {});
    const unsub = subscribeRealtimeInvalidation((event) => {
      if (event.domain === 'orders') {
        void fetchMyOrders().catch(() => {});
      }
    });
    const handleFocusRefresh = () => {
      if (document.visibilityState === 'visible') {
        void fetchMe();
        void fetchMyOrders().catch(() => {});
      }
    };
    window.addEventListener('focus', handleFocusRefresh);
    document.addEventListener('visibilitychange', handleFocusRefresh);
    return () => {
      unsub();
      window.removeEventListener('focus', handleFocusRefresh);
      document.removeEventListener('visibilitychange', handleFocusRefresh);
    };
  }, [authUser, fetchMe, fetchMyOrders]);

  const handleCancel = async (orderId: string) => {
    if (!confirm('Cancel this order and restore reserved stock?')) return;
    try {
      await cancelOrder(orderId, 'Cancelled by customer');
      toast.success('Order cancelled');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not cancel order');
    }
  };

  const handleVerificationOutcome = (outcome: VerificationOutcome, targetOrder: Order) => {
    verifyingRef.current = false;
    if (outcome.status === 'paid') {
      setPaymentOverlay(null);
      toast.success('Payment verified and order confirmed!');
      void fetchMyOrders().catch(() => {});
      return;
    }
    if (outcome.status === 'failed') {
      setPaymentOverlay({
        phase: 'failed',
        orderId: outcome.order?.id || targetOrder.id,
        orderNumber: outcome.order?.orderNumber || targetOrder.orderNumber,
        message: outcome.message,
        canRetry: false,
      });
      void fetchMyOrders().catch(() => {});
      return;
    }
    if (outcome.status === 'timeout') {
      setPaymentOverlay({
        phase: 'timeout',
        orderId: outcome.order?.id || targetOrder.id,
        orderNumber: outcome.order?.orderNumber || targetOrder.orderNumber,
      });
      return;
    }
    if (outcome.status === 'duplicate') {
      setPaymentOverlay({
        phase: 'duplicate',
        orderId: outcome.order?.id || targetOrder.id,
        orderNumber: outcome.order?.orderNumber || targetOrder.orderNumber,
        message: outcome.message,
      });
      return;
    }
    setPaymentOverlay({
      phase: 'network_error',
      orderId: outcome.order?.id || targetOrder.id,
      orderNumber: outcome.order?.orderNumber || targetOrder.orderNumber,
      message: outcome.message,
    });
  };

  const recheckOrderStatus = async () => {
    const orderId = paymentOverlay?.orderId || activeRetryOrder?.id;
    if (!orderId || verifyingRef.current) return;
    verifyingRef.current = true;
    setPaymentOverlay({
      phase: 'confirming',
      orderId,
      orderNumber: paymentOverlay?.orderNumber || activeRetryOrder?.orderNumber,
    });
    const outcome = await pollOrderPaymentStatus(orderId, {
      onSlow: () => setPaymentOverlay((prev) => (prev ? { ...prev, phase: 'slow' } : prev)),
      slowAfterMs: 8000,
      maxDurationMs: 20000,
      pollIntervalMs: 2500,
    });
    handleVerificationOutcome(
      outcome,
      activeRetryOrder || ({ id: orderId, orderNumber: paymentOverlay?.orderNumber || orderId } as Order)
    );
  };

  const handlePayNow = async (order: Order) => {
    if (verifyingRef.current) return;
    setActiveRetryOrder(order);
    try {
      const init = await createRazorpayOrder(order.id);
      if (init.mode === 'razorpay') {
        const loaded = await loadRazorpayCheckoutScript();
        const RazorpayCtor = getRazorpayConstructor();
        if (!loaded || !RazorpayCtor) {
          setPaymentOverlay({
            phase: 'network_error',
            orderId: order.id,
            orderNumber: order.orderNumber,
            message: 'Razorpay Checkout failed to load. Check your connection and try again.',
            canRetry: true,
          });
          return;
        }
        const rzp = new RazorpayCtor({
          key: init.keyId,
          amount: init.amountPaise,
          currency: init.currency,
          name: 'Saitronics Electronics',
          description: `Order ${order.orderNumber || order.id}`,
          order_id: init.razorpayOrderId,
          prefill: {
            name: order.customerName,
            email: order.customerEmail,
            ...(formatPhoneForRazorpay(order.customerPhone)
              ? { contact: formatPhoneForRazorpay(order.customerPhone) }
              : {}),
          },
          theme: { color: '#B5122A' },
          handler: async (rsp) => {
            if (verifyingRef.current) return;
            verifyingRef.current = true;
            setPaymentOverlay({
              phase: 'confirming',
              orderId: order.id,
              orderNumber: order.orderNumber,
            });
            const outcome = await confirmRazorpayPaymentWithPolling({
              orderId: order.id,
              razorpayOrderId: rsp.razorpay_order_id,
              razorpayPaymentId: rsp.razorpay_payment_id,
              razorpaySignature: rsp.razorpay_signature,
              verifyFn: verifyRazorpayPayment,
              onSlow: () =>
                setPaymentOverlay((prev) =>
                  prev && (prev.phase === 'confirming' || prev.phase === 'slow')
                    ? { ...prev, phase: 'slow' }
                    : prev
                ),
            });
            handleVerificationOutcome(outcome, order);
          },
          modal: {
            ondismiss: () => {
              if (verifyingRef.current) return;
              setPaymentOverlay({
                phase: 'cancelled',
                orderId: order.id,
                orderNumber: order.orderNumber,
                canRetry: true,
              });
            },
          },
        });
        rzp.on('payment.failed', (evt) => {
          if (verifyingRef.current) return;
          const reason = evt.error?.description || 'Payment failed';
          void failPayment(order.id, reason).catch(() => {});
          setPaymentOverlay({
            phase: 'failed',
            orderId: order.id,
            orderNumber: order.orderNumber,
            message: `${reason}. Reserved stock has been released.`,
            canRetry: false,
          });
          void fetchMyOrders().catch(() => {});
        });
        rzp.open();
        return;
      }

      setPayModalState({
        order,
        razorpayOrderId: init.razorpayOrderId,
        amountPaise: init.amountPaise,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to start payment');
    }
  };

  const handleReturnSubmit = async (e: React.FormEvent, orderId: string) => {
    e.preventDefault();
    if (!returnReason.trim()) {
      toast.error('Please enter a return reason');
      return;
    }
    try {
      await requestReturn(orderId, returnReason.trim());
      setReturnTargetId(null);
      setReturnReason('');
      toast.success('Return request submitted');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not request return');
    }
  };

  const displayedOrders: Order[] = orders;

  return (
    <div className="bg-[#FFFFFF] text-[#252525] min-h-screen py-10 px-4">
      <div className="container-custom max-w-4xl space-y-6">
        <div className="flex items-center gap-3 pb-4 border-b border-[#E9E9E9]">
          <Link to="/account" className="p-2 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[6px] text-[#252525] hover:text-[#B5122A] transition-colors">
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-[#252525]">
              My Orders &amp; Tracking
            </h1>
            <p className="text-xs text-[#666666] mt-0.5 font-sans">
              Real-time synchronization with {settings.storeName} showroom dispatch terminal
            </p>
          </div>
        </div>

        {authUser && authUser.role !== 'customer' && (
          <div className="p-4 rounded-[10px] bg-[#FFF8E6] border border-[#F3D89B] text-xs text-[#6B4E00] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span>
              You are currently viewing Customer Orders under staff session (<strong>{authUser.email}</strong>). To see your customer orders (e.g. <strong>agnik.m03@gmail.com</strong>), sign in once on the customer storefront — Admin and Customer sessions are now kept separate automatically.
            </span>
            <Link
              to="/account"
              className="px-3 py-1.5 rounded-[6px] bg-white border border-[#E9E9E9] font-bold text-[#252525] hover:text-[#B5122A] shrink-0 self-start sm:self-auto"
            >
              Switch Account
            </Link>
          </div>
        )}

        {isLoading ? (
          <OrderListSkeleton count={3} />
        ) : displayedOrders.length === 0 ? (
          <div className="bg-[#F7F7F7] border border-[#E9E9E9] rounded-[10px] p-12 text-center">
            <Package className="w-12 h-12 text-[#B5122A] mx-auto mb-4 opacity-70" />
            <h2 className="font-heading text-lg font-bold text-[#252525] mb-2">No Orders Yet</h2>
            <p className="text-xs text-[#666666] mb-6 font-sans">
              You have not placed any orders yet.
            </p>
            <Link to="/products" className="btn-primary text-xs font-semibold px-6 py-3 uppercase tracking-wider inline-block">
              Browse Collection
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            {displayedOrders.map((order) => {
              const statusStep =
                order.status === 'placed'
                  ? 1
                  : order.status === 'processing' || order.status === 'ready_for_pickup'
                  ? 2
                  : order.status === 'shipped'
                  ? 3
                  : order.status === 'delivered' ||
                    order.status === 'return_requested' ||
                    order.status === 'returned' ||
                    order.status === 'refunded'
                  ? 4
                  : 0;

              const isTerminalIssue =
                order.status === 'cancelled' || order.status === 'delivery_rejected';

              return (
                <div key={order.id} className="bg-white border border-[#E9E9E9] rounded-[10px] p-6 sm:p-7 space-y-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#EEEEEE]">
                    <div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="font-mono text-sm font-bold text-[#252525] bg-[#F7F7F7] px-2.5 py-1 rounded-[6px] border border-[#E9E9E9]">
                          {order.orderNumber || order.id}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-[5px] text-[10px] font-bold uppercase tracking-wider border ${
                            order.status === 'shipped'
                              ? 'bg-[#EAF3FA] text-[#2874A6] border-[#2874A6]/20'
                              : order.status === 'delivered' || order.status === 'ready_for_pickup'
                              ? 'bg-[#E8F5EC] text-[#198754] border-[#198754]/20'
                              : isTerminalIssue
                              ? 'bg-[#FDECEC] text-[#C62828] border-[#C62828]/20'
                              : 'bg-[#FFF6E5] text-[#B7791F] border-[#B7791F]/20'
                          }`}
                        >
                          {order.status.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <p className="text-xs text-[#666666] mt-1.5 font-sans">
                        Placed on {order.date} • Payment: {formatPaymentMethodLabel(order.paymentMethod, order.paymentMethodDetail)}
                        {order.paymentStatus && (
                          <span className="ml-2 font-bold uppercase text-[#252525]">
                            ({order.paymentStatus})
                          </span>
                        )}
                        {order.couponCode && (
                          <span className="text-[#198754] ml-2 font-mono font-semibold">
                            ({order.couponCode} applied)
                          </span>
                        )}
                      </p>
                    </div>

                    <div className="text-left sm:text-right">
                      <span className="text-[10px] text-[#666666] uppercase tracking-wider font-semibold block">Total Amount</span>
                      <span className="font-heading text-xl font-extrabold text-[#B5122A] tabular-nums">
                        ₹{order.grandTotal?.toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>

                  {order.trackingNumber && (
                    <div className="p-3 bg-[#EAF3FA] border border-[#2874A6]/20 rounded-[6px] flex items-center justify-between text-xs text-[#2874A6]">
                      <span className="flex items-center gap-2">
                        <Truck className="w-4 h-4" />
                        {order.courierName ? `${order.courierName}: ` : 'Courier Consignment: '}
                        <strong className="font-mono text-[#252525]">{order.trackingNumber}</strong>
                      </span>
                      <span className="text-[10px] uppercase tracking-wider font-bold">Trackable</span>
                    </div>
                  )}

                  {/* Items */}
                  <div className="space-y-3">
                    {order.items?.map((item: CartItem, i: number) => (
                      <div key={i} className="flex items-center gap-4 bg-[#F7F7F7] p-3 rounded-[8px] border border-[#EEEEEE]">
                        <div className="relative w-16 h-16 rounded-[6px] overflow-hidden bg-white border border-[#E9E9E9] flex-shrink-0 p-1">
                          <img
                            src={item.product?.images?.[0]?.url || '/products/apple/iphone-15-pro-max/front.webp'}
                            alt={item.product?.name || 'Product'}
                            className="absolute inset-0 w-full h-full object-contain"
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <h4 className="font-heading font-bold text-sm text-[#252525] truncate">
                            {item.product?.name}
                          </h4>
                          <p className="text-xs text-[#666666] font-sans">
                            Qty: {item.quantity}
                            {item.selectedStorage ? ` • ${item.selectedStorage}` : ''}
                            {item.selectedColor ? ` • ${item.selectedColor}` : ''}
                          </p>
                        </div>
                        <span className="font-heading font-bold text-sm text-[#252525] tabular-nums">
                          ₹{((item.product?.price || 0) * item.quantity).toLocaleString('en-IN')}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Progress / Status Callout */}
                  {isTerminalIssue ? (
                    <div className="p-3.5 bg-[#FDECEC] border border-[#C62828]/20 rounded-[6px] text-xs text-[#C62828] flex items-start gap-2.5">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <p className="font-semibold">
                          {order.status === 'delivery_rejected'
                            ? 'Out-of-radius delivery request could not be fulfilled; reserved stock was released.'
                            : order.paymentStatus === 'paid'
                            ? 'Order cancelled by showroom even though payment was completed.'
                            : 'This order was cancelled and inventory was returned to stock.'}
                        </p>
                        {order.cancellationReason && (
                          <p className="text-[11px] text-[#252525]">
                            <strong>Reason:</strong> {order.cancellationReason}
                          </p>
                        )}
                        {order.paymentStatus === 'paid' && (
                          <p className="text-[11px] text-[#666666]">
                            For immediate refund assistance, call Showroom Support directly at{' '}
                            <a href={`tel:${settings.phone}`} className="font-bold text-[#B5122A] underline">
                              {settings.phone}
                            </a>
                            .
                          </p>
                        )}
                      </div>
                    </div>
                  ) : order.status === 'return_requested' ||
                    order.status === 'returned' ||
                    order.status === 'refunded' ? (
                    <div className="p-3 bg-[#EAF3FA] border border-[#2874A6]/25 rounded-[6px] text-xs text-[#2874A6] font-semibold">
                      {order.status === 'return_requested'
                        ? 'Return request submitted — showroom team is reviewing your request.'
                        : order.status === 'returned'
                        ? 'Returned hardware received by showroom.'
                        : 'Refund processed for this order.'}
                    </div>
                  ) : (
                    <div className="pt-2">
                      <div className="grid grid-cols-4 text-center text-[10px] font-semibold uppercase tracking-wider mb-2">
                        <span className={statusStep >= 1 ? 'text-[#B5122A]' : 'text-[#858585]'}>1. Confirmed</span>
                        <span className={statusStep >= 2 ? 'text-[#B5122A]' : 'text-[#858585]'}>
                          {order.status === 'ready_for_pickup' || order.fulfillmentType === 'pickup'
                            ? '2. Pickup Ready'
                            : '2. Processing'}
                        </span>
                        <span className={statusStep >= 3 ? 'text-[#B5122A]' : 'text-[#858585]'}>3. Dispatched</span>
                        <span className={statusStep >= 4 ? 'text-[#198754]' : 'text-[#858585]'}>4. Delivered</span>
                      </div>
                      <div className="w-full h-1.5 bg-[#E9E9E9] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#B5122A] transition-all duration-500"
                          style={{ width: `${(statusStep / 4) * 100}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Timeline Log */}
                  {order.timeline && order.timeline.length > 0 && (
                    <div className="pt-3 border-t border-[#EEEEEE]">
                      <p className="text-[10px] uppercase font-bold tracking-wider text-[#666666] mb-2">
                        Fulfillment History:
                      </p>
                      <div className="space-y-2 border-l-2 border-[#E9E9E9] ml-2 pl-3">
                        {order.timeline.map((event) => (
                          <div key={event.id} className="text-xs">
                            <span className="text-[#252525] font-semibold">{event.title}</span>
                            <span className="text-[#858585] text-[10px] font-mono ml-2">({event.date} • {event.time})</span>
                            <p className="text-[#666666] text-[11px] mt-0.5">{event.description}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Actions & Footer */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-[#EEEEEE] text-xs text-[#666666]">
                    <span className="truncate max-w-md">
                      {order.fulfillmentType === 'pickup' ? 'Pickup: ' : 'Delivery to: '}
                      {order.shippingAddress || 'Uttarpara Showroom'}
                    </span>

                    <div className="flex flex-wrap items-center gap-3">
                      {order.status === 'pending_payment' && order.paymentStatus !== 'paid' && (
                        <button
                          type="button"
                          onClick={() => void handlePayNow(order)}
                          className="px-3 py-1.5 rounded-[6px] bg-[#B5122A] hover:bg-[#8F1024] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <CreditCard className="w-3.5 h-3.5" /> Complete Payment
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          void openPrintableApiDocument(`/orders/${order.id}/invoice`).catch((err) => {
                            toast.error(err instanceof Error ? err.message : 'Unable to load tax invoice');
                          });
                        }}
                        className="px-3 py-1.5 rounded-[6px] bg-white hover:bg-[#FFF1F2] text-[#252525] hover:text-[#B5122A] border border-[#E9E9E9] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" /> Tax Invoice
                      </button>
                      {CANCELLABLE_STATUSES.has(order.status) && (
                        <button
                          type="button"
                          onClick={() => void handleCancel(order.id)}
                          className="px-3 py-1.5 rounded-[6px] bg-[#FDECEC] text-[#C62828] border border-[#C62828]/20 text-xs font-bold inline-flex items-center gap-1 cursor-pointer hover:bg-[#FADADA]"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Cancel Order
                        </button>
                      )}
                      {order.status === 'delivered' && (
                        <button
                          type="button"
                          onClick={() => setReturnTargetId(order.id)}
                          className="px-3 py-1.5 rounded-[6px] bg-[#FFF6E5] text-[#B7791F] border border-[#B7791F]/25 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" /> Request Return
                        </button>
                      )}
                      <a href={`tel:${settings.phone}`} className="text-[#B5122A] font-bold hover:underline flex items-center gap-1 text-xs flex-shrink-0">
                        <Phone className="w-3.5 h-3.5" /> Call Support ({settings.phone})
                      </a>
                    </div>
                  </div>

                  {returnTargetId === order.id && (
                    <form
                      onSubmit={(e) => void handleReturnSubmit(e, order.id)}
                      className="p-4 rounded-[8px] bg-[#FAFAFA] border border-[#E9E9E9] space-y-2.5"
                    >
                      <label className="block text-xs font-bold text-[#252525]">
                        Return Reason (minimum 5 characters)
                      </label>
                      <textarea
                        rows={2}
                        required
                        minLength={5}
                        value={returnReason}
                        onChange={(e) => setReturnReason(e.target.value)}
                        placeholder="Describe issue or return reason..."
                        className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[6px] text-xs text-[#252525] focus:outline-none focus:border-[#B5122A]"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setReturnTargetId(null)}
                          className="px-3 py-1.5 rounded-[6px] border border-[#E9E9E9] text-xs font-semibold text-[#666666]"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="px-3 py-1.5 rounded-[6px] bg-[#B5122A] text-white text-xs font-semibold cursor-pointer"
                        >
                          Submit Return Request
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {payModalState && (
        <RazorpayPaymentModal
          isOpen
          order={payModalState.order}
          razorpayOrderId={payModalState.razorpayOrderId}
          amountPaise={payModalState.amountPaise}
          onSuccess={() => {
            setPayModalState(null);
            void fetchMyOrders().catch(() => {});
          }}
          onFailed={(failedOrder) => {
            setPayModalState(null);
            setPaymentOverlay({
              phase: 'failed',
              orderId: failedOrder.id,
              orderNumber: failedOrder.orderNumber,
              message: failedOrder.cancellationReason || 'Payment failed.',
              canRetry: false,
            });
            void fetchMyOrders().catch(() => {});
          }}
          onDefer={() => {
            const ord = payModalState.order;
            setPayModalState(null);
            setPaymentOverlay({
              phase: 'cancelled',
              orderId: ord.id,
              orderNumber: ord.orderNumber,
              canRetry: true,
            });
          }}
        />
      )}

      <PaymentStatusOverlay
        state={paymentOverlay}
        onCheckStatus={() => void recheckOrderStatus()}
        onRetry={() => {
          const target = activeRetryOrder;
          setPaymentOverlay(null);
          if (target) void handlePayNow(target);
        }}
        onClose={() => setPaymentOverlay(null)}
      />
    </div>
  );
}
