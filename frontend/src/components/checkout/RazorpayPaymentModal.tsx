import { useRef, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  ShieldCheck,
  Smartphone,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Order } from '@/types';
import { useOrderStore } from '@/store/orderStore';

interface RazorpayPaymentModalProps {
  isOpen: boolean;
  order: Order;
  razorpayOrderId: string;
  amountPaise: number;
  initialMethod?: 'upi' | 'card' | 'netbanking' | 'wallet';
  onSuccess: (updatedOrder: Order) => void;
  onFailed: (updatedOrder: Order) => void;
  onDefer: () => void;
}

export default function RazorpayPaymentModal({
  isOpen,
  order,
  razorpayOrderId,
  amountPaise,
  initialMethod = 'upi',
  onSuccess,
  onFailed,
  onDefer,
}: RazorpayPaymentModalProps) {
  const { completeMockPayment, failPayment } = useOrderStore();
  const [selectedMethod, setSelectedMethod] = useState<
    'upi' | 'card' | 'netbanking' | 'wallet'
  >(initialMethod);
  const [processing, setProcessing] = useState(false);
  const processingRef = useRef(false);

  if (!isOpen) return null;

  const handleSimulateSuccess = async () => {
    if (processingRef.current) return;
    processingRef.current = true;
    setProcessing(true);
    try {
      const res = await completeMockPayment(order.id, selectedMethod);
      toast.success('Test payment verified cleanly!');
      onSuccess(res.order);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Payment verification failed');
    } finally {
      processingRef.current = false;
      setProcessing(false);
    }
  };

  const handleSimulateFailure = async () => {
    if (processingRef.current) return;
    processingRef.current = true;
    setProcessing(true);
    try {
      const updated = await failPayment(
        order.id,
        `Simulated ${selectedMethod.toUpperCase()} failure in test gateway`
      );
      toast.error('Payment failed — reserved stock released back to showroom');
      onFailed(updated);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not record payment failure');
    } finally {
      processingRef.current = false;
      setProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border border-[#E9E9E9] rounded-[14px] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-[#B5122A] text-white flex items-center justify-between">
          <div>
            <span className="text-[10px] font-extrabold uppercase tracking-widest opacity-90 block">
              [TEST MOCK GATEWAY] RAZORPAY CHECKOUT
            </span>
            <h3 className="font-heading text-base font-bold mt-0.5">
              Saitronics Electronics — ₹{(amountPaise / 100).toLocaleString('en-IN')}
            </h3>
          </div>
          <button
            type="button"
            onClick={onDefer}
            className="p-1.5 rounded-[6px] hover:bg-white/15 cursor-pointer"
            title="Close and keep 15-min hold"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 text-xs">
          <div className="p-3 rounded-[8px] bg-[#FFF6E5] border border-[#B7791F]/25 text-[#8A5A12] flex items-start gap-2">
            <Clock className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">15-Minute Stock Lock Active</p>
              <p className="text-[11px] mt-0.5">
                Order <span className="font-mono font-bold">{order.orderNumber || order.id}</span> ({razorpayOrderId}).
                Razorpay API keys are not set in `.env`, so this test simulator signs and verifies via server HMAC.
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#666666]">
              Select Razorpay Instrument
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              {[
                { id: 'upi' as const, label: 'UPI / QR', icon: Smartphone },
                { id: 'card' as const, label: 'Card', icon: CreditCard },
                { id: 'netbanking' as const, label: 'Net Banking', icon: Building2 },
                { id: 'wallet' as const, label: 'Wallets', icon: Wallet },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedMethod(m.id)}
                  className={`p-3 rounded-[8px] border text-left font-bold flex items-center gap-2 transition-colors cursor-pointer ${
                    selectedMethod === m.id
                      ? 'bg-[#FFF1F2] border-[#B5122A] text-[#B5122A]'
                      : 'bg-[#FAFAFA] border-[#E9E9E9] text-[#252525]'
                  }`}
                >
                  <m.icon className="w-4 h-4 shrink-0" />
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-[#EEEEEE]">
            <button
              type="button"
              disabled={processing}
              onClick={() => void handleSimulateSuccess()}
              className="w-full py-3 rounded-[8px] bg-[#198754] hover:bg-[#146c43] text-white font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              {processing ? 'Verifying Signature...' : `Simulate ${selectedMethod.toUpperCase()} Success`}
            </button>

            <button
              type="button"
              disabled={processing}
              onClick={() => void handleSimulateFailure()}
              className="w-full py-2.5 rounded-[8px] bg-[#FDECEC] hover:bg-[#FADADA] text-[#C62828] border border-[#C62828]/20 font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
            >
              <XCircle className="w-4 h-4" />
              Simulate Payment Failure (Release Stock)
            </button>

            <button
              type="button"
              disabled={processing}
              onClick={onDefer}
              className="w-full py-2 text-[11px] font-semibold text-[#666666] hover:text-[#252525] cursor-pointer"
            >
              Pay Later (Keep Pending 15-Minute Hold)
            </button>
          </div>

          <p className="text-[10px] text-center text-[#858585] flex items-center justify-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-[#B5122A]" />
            Verified server-side with HMAC-SHA256 &amp; idempotent webhook support
          </p>
        </div>
      </div>
    </div>
  );
}
