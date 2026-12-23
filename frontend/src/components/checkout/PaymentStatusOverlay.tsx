import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Clock,
  Loader2,
  Phone,
  RefreshCw,
  ShieldCheck,
  WifiOff,
  XCircle,
} from 'lucide-react';
import { useStoreSettingsStore } from '@/store/storeSettingsStore';

export type PaymentOverlayPhase =
  | 'confirming'
  | 'slow'
  | 'timeout'
  | 'failed'
  | 'cancelled'
  | 'network_error'
  | 'duplicate';

export interface PaymentOverlayState {
  phase: PaymentOverlayPhase;
  orderNumber?: string;
  orderId?: string;
  message?: string;
  canRetry?: boolean;
}

interface PaymentStatusOverlayProps {
  state: PaymentOverlayState | null;
  onRetry?: () => void;
  onCheckStatus?: () => void;
  onClose?: () => void;
}

export default function PaymentStatusOverlay({
  state,
  onRetry,
  onCheckStatus,
  onClose,
}: PaymentStatusOverlayProps) {
  const storePhone = useStoreSettingsStore((s) => s.settings.phone) || '09831250575';
  const isBlocking = state?.phase === 'confirming' || state?.phase === 'slow';

  useEffect(() => {
    if (!isBlocking) return;

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [isBlocking]);

  if (!state) return null;

  const isSpinner = state.phase === 'confirming' || state.phase === 'slow';

  return (
    <div
      className="fixed inset-0 z-[100] bg-white/95 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-live="assertive"
      aria-busy={isSpinner}
    >
      <div className="w-full max-w-md bg-white border border-[#E9E9E9] rounded-[12px] p-7 sm:p-8 text-center shadow-[0_12px_36px_rgba(0,0,0,0.08)] space-y-5">
        {/* Icon */}
        <div className="flex justify-center">
          {isSpinner ? (
            <div className="w-16 h-16 rounded-full bg-[#FFF1F2] border border-[#B5122A]/20 flex items-center justify-center text-[#B5122A]">
              <Loader2 className="w-8 h-8 animate-spin" />
            </div>
          ) : state.phase === 'failed' ? (
            <div className="w-16 h-16 rounded-full bg-[#FDECEC] border border-[#C62828]/20 flex items-center justify-center text-[#C62828]">
              <XCircle className="w-8 h-8" />
            </div>
          ) : state.phase === 'network_error' ? (
            <div className="w-16 h-16 rounded-full bg-[#FFF6E5] border border-[#B7791F]/25 flex items-center justify-center text-[#B7791F]">
              <WifiOff className="w-8 h-8" />
            </div>
          ) : state.phase === 'timeout' ? (
            <div className="w-16 h-16 rounded-full bg-[#FFF6E5] border border-[#B7791F]/25 flex items-center justify-center text-[#B7791F]">
              <Clock className="w-8 h-8" />
            </div>
          ) : (
            <div className="w-16 h-16 rounded-full bg-[#FFF6E5] border border-[#B7791F]/25 flex items-center justify-center text-[#B7791F]">
              <AlertTriangle className="w-8 h-8" />
            </div>
          )}
        </div>

        {/* Heading & Message */}
        <div className="space-y-2">
          <h2 className="font-heading text-xl font-extrabold text-[#252525]">
            {state.phase === 'confirming' && 'Confirming your payment'}
            {state.phase === 'slow' && 'Still confirming your payment. Please wait...'}
            {state.phase === 'timeout' && 'Payment Confirmation Delayed'}
            {state.phase === 'failed' && 'Payment Failed'}
            {state.phase === 'cancelled' && 'Payment Cancelled'}
            {state.phase === 'network_error' && 'Connection Interrupted'}
            {state.phase === 'duplicate' && 'Payment Already Submitted'}
          </h2>

          <p className="text-xs sm:text-sm text-[#666666] leading-relaxed font-sans">
            {isSpinner && "Please don't close or refresh this page"}
            {state.phase === 'timeout' &&
              (state.message ||
                'Your bank or Razorpay is taking longer than usual to confirm. Please check your order status before attempting another payment.')}
            {state.phase === 'failed' &&
              (state.message ||
                'Your payment could not be completed. Reserved stock has been released if applicable.')}
            {state.phase === 'cancelled' &&
              (state.message ||
                'You closed the Razorpay checkout window before completing payment. Your stock hold remains active for 15 minutes so you can resume without creating a duplicate order.')}
            {state.phase === 'network_error' &&
              (state.message ||
                'We could not reach the server to verify your payment. Please check your order status before paying again.')}
            {state.phase === 'duplicate' &&
              (state.message ||
                'This payment is already being verified. Please check your order status.')}
          </p>

          {state.orderNumber && (
            <p className="text-[11px] text-[#666666] font-mono pt-1">
              Order Reference: <span className="font-bold text-[#252525]">{state.orderNumber}</span>
            </p>
          )}
        </div>

        {/* Actions */}
        {!isSpinner && (
          <div className="space-y-2.5 pt-2">
            {(state.phase === 'timeout' ||
              state.phase === 'network_error' ||
              state.phase === 'duplicate') &&
              onCheckStatus && (
                <button
                  type="button"
                  onClick={onCheckStatus}
                  className="w-full btn-primary py-3 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" /> Check Status Again
                </button>
              )}

            {(state.phase === 'failed' || state.phase === 'cancelled') &&
              state.canRetry !== false &&
              onRetry && (
                <button
                  type="button"
                  onClick={onRetry}
                  className="w-full btn-primary py-3 text-xs font-semibold cursor-pointer"
                >
                  {state.phase === 'cancelled' ? 'Resume Payment' : 'Retry Payment'}
                </button>
              )}

            <Link
              to="/my-orders"
              className="w-full btn-secondary py-3 text-xs font-semibold block"
            >
              View My Orders
            </Link>

            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2 text-[11px] font-semibold text-[#666666] hover:text-[#252525] cursor-pointer"
              >
                {state.phase === 'cancelled' ? 'Return to Checkout' : 'Close'}
              </button>
            )}
          </div>
        )}

        {/* Footer trust / support line */}
        <div className="pt-3 border-t border-[#EEEEEE] text-[11px] text-[#666666] flex items-center justify-center gap-1.5">
          {isSpinner ? (
            <>
              <ShieldCheck className="w-3.5 h-3.5 text-[#B5122A]" />
              <span>Verifying securely with Razorpay &amp; server</span>
            </>
          ) : (
            <>
              <Phone className="w-3.5 h-3.5 text-[#B5122A]" />
              <span>
                Need help? Call{' '}
                <a
                  href={`tel:${storePhone}`}
                  className="font-bold text-[#252525] hover:text-[#B5122A] hover:underline tabular-nums"
                >
                  {storePhone}
                </a>
              </span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
