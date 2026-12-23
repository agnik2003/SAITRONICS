import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Truck,
  Lock,
  Tag,
  CheckCircle2,
  MapPin,
  LocateFixed,
  ExternalLink,
  Store,
  AlertTriangle,
  BookmarkCheck,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useCartStore } from '@/store/cartStore';
import { useCouponStore } from '@/store/couponStore';
import {
  DeliveryCheckResponse,
  OrderConfirmationChallenge,
  RazorpayOrderInit,
  ServerCartQuote,
  useOrderStore,
} from '@/store/orderStore';
import { useAuthStore } from '@/store/authStore';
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
import { ButtonSpinner } from '@/components/ui/Loading';
import OrderConfirmationOtpModal from '@/components/checkout/OrderConfirmationOtpModal';
import { formatPhoneForRazorpay, normalizeIndianPhone } from '@/utils/phone';
import { Order, UserAddress } from '@/types';

export default function CheckoutPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { items, total, clearCart } = useCartStore();
  const authUser = useAuthStore((state) => state.user);
  const addAddress = useAuthStore((state) => state.addAddress);
  const validateCoupon = useCouponStore((state) => state.validateCoupon);
  const {
    checkoutConfig,
    fetchCheckoutConfig,
    quoteCart,
    checkDelivery,
    requestOrderConfirmationOtp,
    placeDirectOrder,
    createRazorpayOrder,
    verifyRazorpayPayment,
    failPayment,
  } = useOrderStore();

  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    address: '',
    city: 'Uttarpara',
    state: 'West Bengal',
    pincode: '712258',
    fulfillmentType: 'delivery' as 'delivery' | 'pickup',
    paymentMethod: 'online' as Order['paymentMethod'],
  });

  const [deliveryResult, setDeliveryResult] = useState<DeliveryCheckResponse | null>(null);
  const [liveCoords, setLiveCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [checkingRadius, setCheckingRadius] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [requestOutOfRadius, setRequestOutOfRadius] = useState(false);
  const [selectedAddressId, setSelectedAddressId] = useState<string>('');
  const [saveAddressToAccount, setSaveAddressToAccount] = useState(false);

  const [couponInput, setCouponInput] = useState(searchParams.get('coupon') || '');
  const [appliedCoupon, setAppliedCoupon] = useState<string | undefined>(
    searchParams.get('coupon') || undefined
  );
  const [serverQuote, setServerQuote] = useState<ServerCartQuote | null>(null);
  const [isValidatingCoupon, setIsValidatingCoupon] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const verifyingRef = useRef(false);
  const [paymentOverlay, setPaymentOverlay] = useState<PaymentOverlayState | null>(null);
  const [otpChallenge, setOtpChallenge] = useState<OrderConfirmationChallenge | null>(null);
  const [pendingOnlineCheckout, setPendingOnlineCheckout] = useState<{
    order: Order;
    razorpay: RazorpayOrderInit;
  } | null>(null);
  const [mockGatewayState, setMockGatewayState] = useState<{
    order: Order;
    razorpayOrderId: string;
    amountPaise: number;
    method: 'upi' | 'card' | 'netbanking' | 'wallet';
  } | null>(null);

  useEffect(() => {
    void fetchCheckoutConfig().catch(() => {});
  }, [fetchCheckoutConfig]);

  useEffect(() => {
    if (authUser) {
      const parts = authUser.name.trim().split(/\s+/);
      const defaultAddr =
        authUser.addresses?.find((a) => a.isDefault) || authUser.addresses?.[0];
      const normalizedPhone = normalizeIndianPhone(authUser.phone).digits10;
      setFormData((prev) => ({
        ...prev,
        firstName: prev.firstName || parts[0] || '',
        lastName: prev.lastName || parts.slice(1).join(' ') || '',
        email: prev.email || authUser.email || '',
        phone: prev.phone || normalizedPhone || authUser.phone || '',
        address: prev.address || defaultAddr?.streetAddress || '',
        city: prev.address ? prev.city : defaultAddr?.city || prev.city,
        state: prev.address ? prev.state : defaultAddr?.state || prev.state,
        pincode: prev.address ? prev.pincode : defaultAddr?.pincode || prev.pincode,
      }));
      if (defaultAddr && !selectedAddressId) {
        setSelectedAddressId(defaultAddr.id);
      }
    }
  }, [authUser, selectedAddressId]);

  const handleSelectSavedAddress = (addr: UserAddress) => {
    setSelectedAddressId(addr.id);
    const parts = (addr.recipientName || '').trim().split(/\s+/);
    setFormData((prev) => ({
      ...prev,
      firstName: parts[0] || prev.firstName,
      lastName: parts.slice(1).join(' ') || prev.lastName,
      phone: addr.phone || prev.phone,
      address: addr.streetAddress,
      city: addr.city,
      state: addr.state,
      pincode: addr.pincode,
    }));
    setLiveCoords(
      typeof addr.lat === 'number' && typeof addr.lng === 'number'
        ? { lat: addr.lat, lng: addr.lng }
        : null
    );
    setDeliveryResult(null);
    setSaveAddressToAccount(false);
  };

  useEffect(() => {
    if (items.length === 0) return;
    let active = true;
    quoteCart({
      items: items.map((i) => ({
        productId: i.product.id,
        variantId: i.variantId,
        selectedColor: i.selectedColor,
        selectedStorage: i.selectedStorage,
        quantity: i.quantity,
      })),
      couponCode: appliedCoupon,
      fulfillmentType: formData.fulfillmentType,
    })
      .then((q) => {
        if (active) setServerQuote(q);
      })
      .catch(() => {
        if (active) setServerQuote(null);
      });
    return () => {
      active = false;
    };
  }, [items, appliedCoupon, formData.fulfillmentType, quoteCart]);

  useEffect(() => {
    setPendingOnlineCheckout(null);
  }, [
    appliedCoupon,
    formData.firstName,
    formData.lastName,
    formData.email,
    formData.phone,
    formData.address,
    formData.city,
    formData.state,
    formData.pincode,
    formData.fulfillmentType,
    formData.paymentMethod,
    liveCoords?.lat,
    liveCoords?.lng,
    requestOutOfRadius,
    items,
  ]);

  const subtotal = serverQuote ? serverQuote.subtotal : total();
  const discount = serverQuote ? serverQuote.discount : 0;
  const shipping = serverQuote
    ? serverQuote.shipping
    : formData.fulfillmentType === 'pickup'
    ? 0
    : subtotal >= 999
    ? 0
    : 99;
  const grandTotal = serverQuote ? serverQuote.grandTotal : Math.max(0, subtotal - discount + shipping);

  if (items.length === 0) {
    return (
      <div className="bg-[#FFFFFF] text-[#252525] min-h-[70vh] flex items-center justify-center py-20 px-4">
        <div className="max-w-md w-full text-center space-y-4 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[10px] p-10">
          <h2 className="font-heading text-2xl font-bold text-[#252525]">Your Shopping Bag is Empty</h2>
          <p className="text-xs text-[#666666]">
            Browse our verified collection to select flagship electronics.
          </p>
          <Link to="/products" className="btn-primary inline-block text-xs uppercase tracking-wider py-3 px-6">
            Explore Collection →
          </Link>
        </div>
      </div>
    );
  }

  const handleCheckRadius = async () => {
    if (!formData.pincode && !formData.address && !liveCoords) {
      toast.error('Enter your street address and pincode or use Live GPS first');
      return;
    }
    setCheckingRadius(true);
    try {
      const res = await checkDelivery({
        address: formData.address,
        city: formData.city,
        state: formData.state,
        pincode: formData.pincode,
        lat: liveCoords?.lat,
        lng: liveCoords?.lng,
      });
      setDeliveryResult(res);
      if (res.withinRadius) {
        setRequestOutOfRadius(false);
        toast.success(`Eligible! ${res.distanceKm} km from showroom (within ${res.radiusKm} km)`);
      } else {
        toast(`Address is ${res.distanceKm} km away (outside ${res.radiusKm} km standard radius)`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to check delivery radius');
    } finally {
      setCheckingRadius(false);
    }
  };

  const handleUseLiveLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      toast.error('Live GPS geolocation is not supported in this browser');
      return;
    }

    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = Number(position.coords.latitude.toFixed(6));
        const lng = Number(position.coords.longitude.toFixed(6));
        setLiveCoords({ lat, lng });

        void checkDelivery({ lat, lng })
          .then((res) => {
            setDeliveryResult(res);
            setFormData((prev) => ({
              ...prev,
              address:
                res.addressComponents?.streetAddress ||
                (res.resolvedAddress && !res.resolvedAddress.startsWith('Live GPS')
                  ? res.resolvedAddress
                  : prev.address || `GPS Pin (${lat}, ${lng})`),
              city: res.addressComponents?.city || prev.city,
              state: res.addressComponents?.state || prev.state,
              pincode: res.addressComponents?.pincode || prev.pincode,
            }));

            if (res.withinRadius) {
              setRequestOutOfRadius(false);
              toast.success(
                `Live location verified! ${res.distanceKm} km from showroom (within ${res.radiusKm} km)`
              );
            } else {
              toast(
                `Live location is ${res.distanceKm} km away (outside ${res.radiusKm} km radius)`
              );
            }
          })
          .catch((err) => {
            toast.error(
              err instanceof Error ? err.message : 'Unable to check live GPS delivery distance'
            );
          })
          .finally(() => {
            setLocatingGps(false);
          });
      },
      (geoErr) => {
        setLocatingGps(false);
        if (geoErr.code === geoErr.PERMISSION_DENIED) {
          toast.error('Location permission denied. Enable browser location access or enter address manually.');
        } else if (geoErr.code === geoErr.TIMEOUT) {
          toast.error('GPS location request timed out. Please try again or enter your pincode.');
        } else {
          toast.error('Unable to detect live GPS location.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  };

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isValidatingCoupon) return;
    const clean = couponInput.trim().toUpperCase();
    if (!clean) {
      toast.error('Please enter a coupon code');
      return;
    }
    setIsValidatingCoupon(true);
    try {
      const result = await validateCoupon(clean, subtotal);
      if (result.valid && result.coupon) {
        setAppliedCoupon(result.coupon.code);
        toast.success(result.message);
      } else {
        toast.error(result.message);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Coupon check failed');
    } finally {
      setIsValidatingCoupon(false);
    }
  };

  const isOnlinePaymentSelected =
    formData.paymentMethod !== 'cod' && formData.paymentMethod !== 'pay_at_store';

  const saveAddressIfRequested = () => {
    if (saveAddressToAccount && formData.fulfillmentType === 'delivery') {
      void addAddress({
        label: 'Checkout Address',
        recipientName: `${formData.firstName} ${formData.lastName}`.trim(),
        phone: formData.phone.trim(),
        streetAddress: formData.address.trim(),
        city: formData.city.trim() || 'Uttarpara',
        state: formData.state.trim() || 'West Bengal',
        pincode: formData.pincode.trim(),
        lat: liveCoords?.lat,
        lng: liveCoords?.lng,
      }).catch(() => {});
    }
  };

  const goToSuccess = (finalOrder: Order) => {
    setPendingOnlineCheckout(null);
    try {
      sessionStorage.setItem('latest-order', JSON.stringify({ order: finalOrder }));
    } catch {
      // storage unavailable
    }
    clearCart();
    navigate(
      `/order-success?id=${encodeURIComponent(finalOrder.id)}&orderNumber=${encodeURIComponent(
        finalOrder.orderNumber || finalOrder.id
      )}`
    );
  };

  const handleVerificationOutcome = (
    outcome: VerificationOutcome,
    fallbackOrder: Order
  ) => {
    verifyingRef.current = false;
    if (outcome.status === 'paid') {
      setPaymentOverlay(null);
      toast.success('Payment verified and order confirmed!');
      goToSuccess(outcome.order);
      return;
    }

    if (outcome.status === 'failed') {
      if (outcome.expired) {
        setPendingOnlineCheckout(null);
      }
      setPaymentOverlay({
        phase: 'failed',
        orderId: outcome.order?.id || fallbackOrder.id,
        orderNumber: outcome.order?.orderNumber || fallbackOrder.orderNumber,
        message: outcome.message,
        canRetry: !outcome.expired && outcome.order?.status !== 'cancelled',
      });
      return;
    }

    if (outcome.status === 'timeout') {
      setPaymentOverlay({
        phase: 'timeout',
        orderId: outcome.order?.id || fallbackOrder.id,
        orderNumber: outcome.order?.orderNumber || fallbackOrder.orderNumber,
      });
      return;
    }

    if (outcome.status === 'duplicate') {
      setPaymentOverlay({
        phase: 'duplicate',
        orderId: outcome.order?.id || fallbackOrder.id,
        orderNumber: outcome.order?.orderNumber || fallbackOrder.orderNumber,
        message: outcome.message,
      });
      return;
    }

    setPaymentOverlay({
      phase: 'network_error',
      orderId: outcome.order?.id || fallbackOrder.id,
      orderNumber: outcome.order?.orderNumber || fallbackOrder.orderNumber,
      message: outcome.message,
    });
  };

  const recheckActiveOrderStatus = async () => {
    const orderId = paymentOverlay?.orderId || pendingOnlineCheckout?.order.id;
    const orderNumber = paymentOverlay?.orderNumber || pendingOnlineCheckout?.order.orderNumber;
    if (!orderId || verifyingRef.current) return;

    verifyingRef.current = true;
    setPaymentOverlay({
      phase: 'confirming',
      orderId,
      orderNumber,
    });

    const outcome = await pollOrderPaymentStatus(orderId, {
      onSlow: () =>
        setPaymentOverlay((prev) =>
          prev ? { ...prev, phase: 'slow' } : prev
        ),
      slowAfterMs: 8000,
      maxDurationMs: 20000,
      pollIntervalMs: 2500,
    });

    const fallbackOrder = pendingOnlineCheckout?.order || ({
      id: orderId,
      orderNumber: orderNumber || orderId,
    } as Order);
    handleVerificationOutcome(outcome, fallbackOrder);
  };

  const launchRazorpayCheckout = async (order: Order, paymentInit: RazorpayOrderInit) => {
    const onlineMethod =
      formData.paymentMethod === 'card' ||
      formData.paymentMethod === 'netbanking' ||
      formData.paymentMethod === 'wallet'
        ? formData.paymentMethod
        : 'upi';

    if (paymentInit.mode === 'razorpay') {
      const loaded = await loadRazorpayCheckoutScript();
      const RazorpayCtor = getRazorpayConstructor();
      if (!loaded || !RazorpayCtor) {
        setPaymentOverlay({
          phase: 'network_error',
          orderId: order.id,
          orderNumber: order.orderNumber,
          message:
            'Could not load Razorpay Checkout. Check your internet connection and try again.',
          canRetry: true,
        });
        return;
      }

      const rzp = new RazorpayCtor({
        key: paymentInit.keyId,
        amount: paymentInit.amountPaise,
        currency: paymentInit.currency,
        name: 'Saitronics Electronics',
        description: `Order ${order.orderNumber || order.id}`,
        order_id: paymentInit.razorpayOrderId,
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
            method: onlineMethod,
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

      rzp.on('payment.failed', (failureEvt) => {
        if (verifyingRef.current) return;
        const reason = failureEvt.error?.description || 'Razorpay payment failed';
        setPendingOnlineCheckout(null);
        void failPayment(order.id, reason).catch(() => {});
        setPaymentOverlay({
          phase: 'failed',
          orderId: order.id,
          orderNumber: order.orderNumber,
          message: `${reason}. Any reserved stock has been released.`,
          canRetry: false,
        });
      });

      rzp.open();
      return;
    }

    // Fallback simulator only if Razorpay keys are unconfigured on server
    setMockGatewayState({
      order,
      razorpayOrderId: paymentInit.razorpayOrderId,
      amountPaise: paymentInit.amountPaise,
      method: onlineMethod,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || verifyingRef.current) return;
    if (!formData.firstName.trim() || !formData.email.trim() || !formData.phone.trim()) {
      toast.error('Please complete name, email, and phone details');
      return;
    }
    const phoneValidation = normalizeIndianPhone(formData.phone);
    if (!phoneValidation.valid || !phoneValidation.digits10) {
      toast.error(
        phoneValidation.error ||
          'Enter a valid 10-digit Indian mobile number starting with 6–9 for Razorpay checkout'
      );
      return;
    }
    if (formData.fulfillmentType === 'delivery' && !formData.address.trim()) {
      toast.error('Please enter a delivery street address');
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      if (isOnlinePaymentSelected && pendingOnlineCheckout) {
        const expiresAtMs = pendingOnlineCheckout.razorpay.reservationExpiresAt
          ? Date.parse(pendingOnlineCheckout.razorpay.reservationExpiresAt)
          : NaN;
        const isExpired = Number.isFinite(expiresAtMs) && expiresAtMs <= Date.now();
        if (!isExpired) {
          await launchRazorpayCheckout(
            pendingOnlineCheckout.order,
            pendingOnlineCheckout.razorpay
          );
          return;
        }
        setPendingOnlineCheckout(null);
      }

      let approvalFlag = requestOutOfRadius;
      let activeCheck = deliveryResult;
      if (formData.fulfillmentType === 'delivery' && !activeCheck) {
        const check = await checkDelivery({
          address: formData.address,
          city: formData.city,
          state: formData.state,
          pincode: formData.pincode,
          lat: liveCoords?.lat,
          lng: liveCoords?.lng,
        });
        setDeliveryResult(check);
        activeCheck = check;
        if (!check.withinRadius && !requestOutOfRadius) {
          toast.error(
            `Address is ${check.distanceKm} km away (outside ${check.radiusKm} km radius). Tick "Request Delivery Approval" or switch to Showroom Pickup.`
          );
          return;
        }
      }

      if (activeCheck && !activeCheck.withinRadius && !requestOutOfRadius && formData.fulfillmentType === 'delivery') {
        toast.error('Please tick "Request Out-of-Radius Delivery Approval" or choose Showroom Pickup.');
        return;
      }

      if (activeCheck && !activeCheck.withinRadius) {
        approvalFlag = requestOutOfRadius;
      }

      const orderPayload = {
        customerName: `${formData.firstName} ${formData.lastName}`.trim(),
        customerEmail: formData.email.trim(),
        customerPhone: phoneValidation.digits10,
        fulfillmentType: formData.paymentMethod === 'pay_at_store' ? ('pickup' as const) : formData.fulfillmentType,
        shippingAddress:
          formData.fulfillmentType === 'pickup' || formData.paymentMethod === 'pay_at_store'
            ? 'Showroom Pickup — Uttarpara'
            : `${formData.address}, ${formData.city}, ${formData.state} - ${formData.pincode}`,
        city: formData.city,
        state: formData.state,
        pincode: formData.pincode,
        lat: liveCoords?.lat ?? activeCheck?.lat,
        lng: liveCoords?.lng ?? activeCheck?.lng,
        requestDeliveryApproval: approvalFlag,
        paymentMethod: formData.paymentMethod,
        couponCode: appliedCoupon,
        items: items.map((i) => ({
          productId: i.product.id,
          variantId: i.variantId,
          selectedColor: i.selectedColor,
          selectedStorage: i.selectedStorage,
          quantity: i.quantity,
        })),
      };

      if (isOnlinePaymentSelected) {
        const directRes = await placeDirectOrder(orderPayload);
        saveAddressIfRequested();

        if (directRes.order.status === 'pending_payment' && directRes.razorpay) {
          setPendingOnlineCheckout({ order: directRes.order, razorpay: directRes.razorpay });
          await launchRazorpayCheckout(directRes.order, directRes.razorpay);
          return;
        }

        toast.success(`Order ${directRes.order.orderNumber || directRes.order.id} submitted!`);
        goToSuccess(directRes.order);
        return;
      }

      const challenge = await requestOrderConfirmationOtp(orderPayload);
      setOtpChallenge(challenge);
      toast.success(`Confirmation OTP sent to ${challenge.maskedEmail}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Checkout failed');
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleOrderConfirmedViaOtp = async (order: Order) => {
    setOtpChallenge(null);
    saveAddressIfRequested();

    try {
      if (order.status === 'pending_payment') {
        const paymentInit = await createRazorpayOrder(order.id);
        await launchRazorpayCheckout(order, paymentInit);
        return;
      }

      toast.success(`Order ${order.orderNumber || order.id} placed!`);
      goToSuccess(order);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Payment setup failed — view order under My Orders.');
      goToSuccess(order);
    }
  };

  return (
    <div className="bg-[#FFFFFF] text-[#252525] min-h-screen py-10 px-4">
      <div className="container-custom">
        <div className="flex items-center gap-3 mb-8 pb-4 border-b border-[#E9E9E9]">
          <Link to="/cart" className="p-2 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[6px] text-[#252525] hover:text-[#B5122A] transition-colors">
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-[#252525]">
              Express Checkout
            </h1>
            <p className="text-xs text-[#666666] mt-0.5 font-sans">
              Server-verified totals, {checkoutConfig?.deliveryRadiusKm ?? 10} km showroom radius check, and atomic stock reservation
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-7 space-y-6">
            {/* Step 1: Fulfillment & Address */}
            <div className="bg-white border border-[#E9E9E9] rounded-[10px] p-6 sm:p-8 space-y-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
              <h2 className="font-heading text-lg font-bold text-[#252525] flex items-center gap-2 pb-3 border-b border-[#EEEEEE]">
                <Truck className="w-4 h-4 text-[#B5122A]" /> Customer &amp; Fulfillment
              </h2>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <button
                  type="button"
                  onClick={() =>
                    setFormData((prev) => ({
                      ...prev,
                      fulfillmentType: 'delivery',
                      paymentMethod:
                        prev.paymentMethod === 'pay_at_store' ? 'online' : prev.paymentMethod,
                    }))
                  }
                  className={`p-3 rounded-[8px] border text-left font-bold flex items-center gap-2 cursor-pointer transition-all ${
                    formData.fulfillmentType === 'delivery'
                      ? 'bg-[#FFF1F2] border-[#B5122A] text-[#B5122A]'
                      : 'bg-[#FAFAFA] border-[#E9E9E9] text-[#666666]'
                  }`}
                >
                  <Truck className="w-4 h-4 shrink-0" /> Home Delivery ({checkoutConfig?.deliveryRadiusKm ?? 10} km Check)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFormData({ ...formData, fulfillmentType: 'pickup' });
                    setDeliveryResult(null);
                  }}
                  className={`p-3 rounded-[8px] border text-left font-bold flex items-center gap-2 cursor-pointer transition-all ${
                    formData.fulfillmentType === 'pickup'
                      ? 'bg-[#FFF1F2] border-[#B5122A] text-[#B5122A]'
                      : 'bg-[#FAFAFA] border-[#E9E9E9] text-[#666666]'
                  }`}
                >
                  <Store className="w-4 h-4 shrink-0" /> Free Showroom Pickup
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="text-[#666666] font-semibold block mb-1">First Name *</label>
                  <input
                    type="text"
                    required
                    value={formData.firstName}
                    onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] text-[#252525] focus:bg-white focus:border-[#B5122A] outline-none"
                    placeholder="e.g. Rahul"
                  />
                </div>
                <div>
                  <label className="text-[#666666] font-semibold block mb-1">Last Name</label>
                  <input
                    type="text"
                    value={formData.lastName}
                    onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] text-[#252525] focus:bg-white focus:border-[#B5122A] outline-none"
                    placeholder="e.g. Sen"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="text-[#666666] font-semibold block mb-1">
                    Indian Mobile Number (+91) *
                  </label>
                  <div className="flex items-center">
                    <span className="px-3 py-2.5 bg-[#F1F1F1] border border-r-0 border-[#E9E9E9] rounded-l-[6px] font-mono text-[#666666]">
                      +91
                    </span>
                    <input
                      type="tel"
                      required
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      className={`w-full px-3.5 py-2.5 bg-[#FAFAFA] border rounded-r-[6px] text-[#252525] focus:bg-white outline-none tabular-nums ${
                        formData.phone.trim() && !normalizeIndianPhone(formData.phone).valid
                          ? 'border-[#C62828] focus:border-[#C62828]'
                          : 'border-[#E9E9E9] focus:border-[#B5122A]'
                      }`}
                      placeholder="9831250575"
                    />
                  </div>
                  {formData.phone.trim() && !normalizeIndianPhone(formData.phone).valid && (
                    <p className="text-[11px] text-[#C62828] font-medium mt-1">
                      Razorpay rejects non-Indian numbers (e.g. 11-digit numbers starting with 1 are treated as +1 US). Enter a valid 10-digit Indian mobile starting with 6–9, or update it in{' '}
                      <Link to="/account" className="underline font-bold">
                        My Account
                      </Link>
                      .
                    </p>
                  )}
                </div>
                <div>
                  <label className="text-[#666666] font-semibold block mb-1">Email (Order Tracking &amp; Receipt) *</label>
                  <input
                    type="email"
                    required
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] text-[#252525] focus:bg-white focus:border-[#B5122A] outline-none"
                    placeholder="you@example.com"
                  />
                </div>
              </div>

              {formData.fulfillmentType === 'delivery' && (
                <>
                  {authUser?.addresses && authUser.addresses.length > 0 && (
                    <div className="space-y-2 pt-1">
                      <label className="text-[11px] font-bold uppercase tracking-wider text-[#666666] flex items-center gap-1.5">
                        <BookmarkCheck className="w-3.5 h-3.5 text-[#B5122A]" /> Saved Delivery Addresses
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {authUser.addresses.map((addr) => (
                          <button
                            key={addr.id}
                            type="button"
                            onClick={() => handleSelectSavedAddress(addr)}
                            className={`p-3 rounded-[8px] border text-left transition-all cursor-pointer ${
                              selectedAddressId === addr.id
                                ? 'bg-[#FFF1F2] border-[#B5122A]'
                                : 'bg-[#FAFAFA] border-[#E9E9E9] hover:border-[#CCCCCC]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-[#252525] truncate">
                                {addr.label}
                              </span>
                              {addr.isDefault && (
                                <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#B5122A]/10 text-[#B5122A]">
                                  Default
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-[#666666] truncate mt-0.5">
                              {addr.streetAddress}, {addr.city} - {addr.pincode}
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="text-xs">
                    <label className="text-[#666666] font-semibold block mb-1">Delivery Street Address *</label>
                    <textarea
                      required
                      rows={2}
                      value={formData.address}
                      onChange={(e) => {
                        setFormData({ ...formData, address: e.target.value });
                        setSelectedAddressId('');
                        setLiveCoords(null);
                        setDeliveryResult(null);
                      }}
                      className="w-full px-3.5 py-2.5 bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] text-[#252525] focus:bg-white focus:border-[#B5122A] outline-none"
                      placeholder="House/Flat No, Street, Landmark..."
                    />
                    <label className="inline-flex items-center gap-2 mt-2 text-[11px] text-[#666666] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={saveAddressToAccount}
                        onChange={(e) => setSaveAddressToAccount(e.target.checked)}
                        className="accent-[#B5122A]"
                      />
                      Save this address to my account for faster checkout
                    </label>
                  </div>

                  <div className="grid grid-cols-3 gap-3 text-xs">
                    <div>
                      <label className="text-[#666666] font-semibold block mb-1">City</label>
                      <input
                        type="text"
                        value={formData.city}
                        onChange={(e) => {
                          setFormData({ ...formData, city: e.target.value });
                          setLiveCoords(null);
                          setDeliveryResult(null);
                        }}
                        className="w-full px-3.5 py-2.5 bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] text-[#252525] focus:bg-white focus:border-[#B5122A] outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[#666666] font-semibold block mb-1">State</label>
                      <input
                        type="text"
                        value={formData.state}
                        onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                        className="w-full px-3.5 py-2.5 bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] text-[#252525] focus:bg-white focus:border-[#B5122A] outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[#666666] font-semibold block mb-1">PIN Code *</label>
                      <input
                        type="text"
                        required
                        value={formData.pincode}
                        onChange={(e) => {
                          setFormData({ ...formData, pincode: e.target.value });
                          setLiveCoords(null);
                          setDeliveryResult(null);
                        }}
                        className="w-full px-3.5 py-2.5 bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] text-[#252525] focus:bg-white focus:border-[#B5122A] outline-none font-mono"
                      />
                    </div>
                  </div>

                  {/* Delivery Radius Check & Live Google Maps Location */}
                  <div className="pt-2 flex flex-col gap-3">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={handleUseLiveLocation}
                        disabled={locatingGps || checkingRadius}
                        className="px-4 py-2 rounded-[6px] bg-[#B5122A] hover:bg-[#8F1024] disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <LocateFixed className="w-3.5 h-3.5" />
                        {locatingGps ? 'Detecting Live GPS...' : 'Use Live GPS Location'}
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleCheckRadius()}
                        disabled={checkingRadius || locatingGps}
                        className="px-4 py-2 rounded-[6px] bg-[#252525] hover:bg-[#444444] disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <MapPin className="w-3.5 h-3.5" />
                        {checkingRadius ? 'Checking Distance...' : 'Verify Delivery Eligibility (10 km Check)'}
                      </button>
                    </div>

                    {deliveryResult && (
                      <div
                        className={`p-3.5 rounded-[8px] border text-xs space-y-2.5 ${
                          deliveryResult.withinRadius
                            ? 'bg-[#E8F5EC] border-[#198754]/25 text-[#198754]'
                            : 'bg-[#FFF6E5] border-[#B7791F]/30 text-[#8A5A12]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
                          <span className="flex items-center gap-1.5">
                            {deliveryResult.withinRadius ? (
                              <CheckCircle2 className="w-4 h-4" />
                            ) : (
                              <AlertTriangle className="w-4 h-4" />
                            )}
                            {deliveryResult.withinRadius
                              ? `Within ${deliveryResult.radiusKm} km delivery zone (${deliveryResult.distanceKm} km away)`
                              : `Outside ${deliveryResult.radiusKm} km standard delivery zone (${deliveryResult.distanceKm} km away)`}
                          </span>
                          <span className="text-[10px] font-mono uppercase opacity-75">
                            via {deliveryResult.geocodeSource}
                          </span>
                        </div>
                        <p className="text-[11px] opacity-90">{deliveryResult.resolvedAddress}</p>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <span className="font-mono opacity-80">
                            Coordinates: {deliveryResult.lat.toFixed(5)}, {deliveryResult.lng.toFixed(5)}
                          </span>
                          {deliveryResult.googleMapsUrl && (
                            <a
                              href={deliveryResult.googleMapsUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-bold underline hover:opacity-80"
                            >
                              View Route on Google Maps <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>

                        <div className="rounded-[6px] overflow-hidden border border-black/10 bg-white h-40">
                          <iframe
                            title="Delivery Location Pin on Google Maps"
                            src={`https://maps.google.com/maps?q=${deliveryResult.lat},${deliveryResult.lng}&z=15&output=embed`}
                            className="w-full h-full border-0"
                            loading="lazy"
                            referrerPolicy="no-referrer-when-downgrade"
                          />
                        </div>

                        {!deliveryResult.withinRadius && (
                          <div className="pt-2 border-t border-[#B7791F]/20 flex flex-col gap-2">
                            <label className="inline-flex items-start gap-2 font-bold text-[#252525] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={requestOutOfRadius}
                                onChange={(e) => setRequestOutOfRadius(e.target.checked)}
                                className="w-4 h-4 mt-0.5 accent-[#B5122A]"
                              />
                              <span>
                                Request Delivery Approval (Owner/Manager will review and confirm dispatch eligibility)
                              </span>
                            </label>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* RIGHT: Order Summary */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-[#F7F7F7] border border-[#E9E9E9] rounded-[10px] p-6 sm:p-7 sticky top-24 space-y-6">
              <h2 className="font-heading text-lg font-bold text-[#252525] pb-3 border-b border-[#E9E9E9]">
                Order Review ({items.length} items)
              </h2>

              <div className="space-y-3 max-h-60 overflow-y-auto scrollbar-hide pr-1">
                {items.map((item) => {
                  const unitPrice =
                    serverQuote?.items.find(
                      (qi) =>
                        qi.productId === item.product.id &&
                        (!item.variantId || !qi.variantId || qi.variantId === item.variantId) &&
                        (!item.selectedStorage || !qi.selectedStorage || qi.selectedStorage === item.selectedStorage)
                    )?.unitPrice ?? item.product.price;
                  return (
                    <div
                      key={`${item.product.id}-${item.selectedColor}-${item.selectedStorage}`}
                      className="flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-center gap-3">
                        <div className="relative w-12 h-12 rounded-[6px] bg-white border border-[#E9E9E9] overflow-hidden flex-shrink-0 p-1">
                          <img
                            src={item.product.images?.[0]?.url || '/products/huawei/mate-70-rs/front.webp'}
                            alt={item.product.name}
                            className="absolute inset-0 w-full h-full object-contain"
                          />
                        </div>
                        <div>
                          <p className="font-bold text-[#252525] line-clamp-1">{item.product.name}</p>
                          <p className="text-[11px] text-[#666666]">
                            Qty: {item.quantity}{' '}
                            {item.selectedStorage ? `• ${item.selectedStorage}` : ''}{' '}
                            {item.selectedColor ? `• ${item.selectedColor}` : ''}
                          </p>
                        </div>
                      </div>
                      <span className="font-bold text-[#252525] tabular-nums">
                        ₹{(unitPrice * item.quantity).toLocaleString('en-IN')}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="pt-4 border-t border-[#E9E9E9]">
                <label className="text-[11px] font-bold uppercase tracking-wider text-[#666666] mb-2 flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-[#B5122A]" /> Have a Promotional Code?
                </label>

                {!appliedCoupon ? (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      placeholder="e.g. WELCOME10, FLAGSHIP5000"
                      className="flex-1 px-3 py-2 bg-white border border-[#E9E9E9] rounded-[6px] text-xs font-mono uppercase text-[#252525] focus:border-[#B5122A] outline-none"
                    />
                    <button
                      type="button"
                      disabled={isValidatingCoupon}
                      onClick={(e) => void handleApplyCoupon(e)}
                      className="px-4 py-2 bg-[#252525] hover:bg-[#B5122A] disabled:opacity-60 text-xs font-semibold text-white rounded-[6px] transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 min-w-[82px]"
                    >
                      {isValidatingCoupon ? (
                        <>
                          <ButtonSpinner className="w-3.5 h-3.5" /> Check
                        </>
                      ) : (
                        'Apply'
                      )}
                    </button>
                  </div>
                ) : (
                  <div className="p-3 rounded-[6px] bg-[#E8F5EC] border border-[#198754]/25 flex items-center justify-between text-xs">
                    <div>
                      <p className="font-mono font-bold text-[#198754] flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4" /> {appliedCoupon}
                      </p>
                      <p className="text-[11px] text-[#198754] mt-0.5">
                        Discount: ₹{discount.toLocaleString('en-IN')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setAppliedCoupon(undefined);
                        setCouponInput('');
                      }}
                      className="text-[11px] text-[#C62828] hover:underline font-bold cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-[#E9E9E9] space-y-2 text-xs">
                <div className="flex justify-between text-[#666666]">
                  <span>Subtotal</span>
                  <span className="font-bold text-[#252525] tabular-nums">₹{subtotal.toLocaleString('en-IN')}</span>
                </div>
                {discount > 0 && (
                  <div className="flex justify-between text-[#198754]">
                    <span>Coupon Savings ({appliedCoupon})</span>
                    <span className="font-bold tabular-nums">-₹{discount.toLocaleString('en-IN')}</span>
                  </div>
                )}
                {serverQuote && serverQuote.gstRatePercent > 0 && (
                  <div className="flex justify-between text-[#666666]">
                    <span>
                      GST ({serverQuote.gstRatePercent}%{serverQuote.gstInclusive ? ' incl.' : ''})
                    </span>
                    <span className="font-medium text-[#252525] tabular-nums">
                      ₹{serverQuote.gstAmount.toLocaleString('en-IN')}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-[#666666]">
                  <span>{formData.fulfillmentType === 'pickup' ? 'Showroom Pickup' : 'Insured Express Delivery'}</span>
                  <span className="text-[#198754] font-bold tabular-nums">{shipping === 0 ? 'FREE' : `₹${shipping}`}</span>
                </div>
                <div className="pt-3 border-t border-[#E9E9E9] flex justify-between items-baseline">
                  <span className="font-heading text-sm font-bold text-[#252525]">Grand Total</span>
                  <span className="font-heading text-2xl font-extrabold text-[#B5122A] tabular-nums">
                    ₹{grandTotal.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full btn-primary py-3.5 text-xs font-semibold uppercase tracking-wider disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
              >
                {isOnlinePaymentSelected
                  ? isSubmitting
                    ? (
                      <>
                        <ButtonSpinner /> Opening Razorpay Gateway...
                      </>
                    )
                    : `Proceed & Pay ₹${grandTotal.toLocaleString('en-IN')}`
                  : isSubmitting
                    ? (
                      <>
                        <ButtonSpinner /> Sending Order OTP...
                      </>
                    )
                    : 'Send Confirmation OTP & Place Order'}
              </button>

              <div className="text-[11px] text-[#666666] text-center space-y-1">
                <p className="flex items-center justify-center gap-1.5 text-[#252525] font-medium">
                  <Lock className="w-3.5 h-3.5 text-[#B5122A]" />{' '}
                  {isOnlinePaymentSelected ? 'Razorpay Secure Checkout' : 'Authoritative Server Checkout'}
                </p>
                <p>
                  {isOnlinePaymentSelected
                    ? 'Opens Razorpay gateway directly for UPI, Cards, Net Banking, and Wallets.'
                    : 'Protected by email OTP confirmation and server-verified pricing.'}
                </p>
                <p className="pt-1 leading-relaxed">
                  By placing this order, you agree to our{' '}
                  <Link to="/terms" className="text-[#B5122A] font-semibold hover:underline">
                    Terms &amp; Conditions
                  </Link>
                  ,{' '}
                  <Link to="/privacy" className="text-[#B5122A] font-semibold hover:underline">
                    Privacy Policy
                  </Link>
                  , and{' '}
                  <Link to="/refund-policy" className="text-[#B5122A] font-semibold hover:underline">
                    Cancellation &amp; Refund Policy
                  </Link>
                  .
                </p>
              </div>
            </div>
          </div>
        </form>
      </div>

      <OrderConfirmationOtpModal
        isOpen={Boolean(otpChallenge)}
        challenge={otpChallenge}
        onChallengeRefreshed={(updated) => setOtpChallenge(updated)}
        onVerified={handleOrderConfirmedViaOtp}
        onClose={() => setOtpChallenge(null)}
      />

      {mockGatewayState && (
        <RazorpayPaymentModal
          isOpen
          order={mockGatewayState.order}
          razorpayOrderId={mockGatewayState.razorpayOrderId}
          amountPaise={mockGatewayState.amountPaise}
          initialMethod={mockGatewayState.method}
          onSuccess={(paidOrder) => {
            setMockGatewayState(null);
            try {
              sessionStorage.setItem('latest-order', JSON.stringify({ order: paidOrder }));
            } catch {
              // ignore storage errors
            }
            clearCart();
            navigate(
              `/order-success?id=${encodeURIComponent(paidOrder.id)}&orderNumber=${encodeURIComponent(
                paidOrder.orderNumber || paidOrder.id
              )}`
            );
          }}
          onFailed={(failedOrder) => {
            setMockGatewayState(null);
            setPendingOnlineCheckout(null);
            setPaymentOverlay({
              phase: 'failed',
              orderId: failedOrder.id,
              orderNumber: failedOrder.orderNumber,
              message:
                failedOrder.cancellationReason ||
                'Payment failed. Reserved stock has been released back to the showroom.',
              canRetry: false,
            });
          }}
          onDefer={() => {
            const ord = mockGatewayState.order;
            setMockGatewayState(null);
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
        onCheckStatus={() => void recheckActiveOrderStatus()}
        onRetry={() => {
          const pending = pendingOnlineCheckout;
          setPaymentOverlay(null);
          if (pending) {
            void launchRazorpayCheckout(pending.order, pending.razorpay);
          }
        }}
        onClose={() => setPaymentOverlay(null)}
      />
    </div>
  );
}
