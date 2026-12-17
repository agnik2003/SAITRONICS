import { useEffect, useState } from 'react';
import { Clock, Mail, RotateCcw, ShieldCheck, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { Order } from '@/types';
import {
  OrderConfirmationChallenge,
  useOrderStore,
} from '@/store/orderStore';

interface OrderConfirmationOtpModalProps {
  isOpen: boolean;
  challenge: OrderConfirmationChallenge | null;
  onChallengeRefreshed: (updated: OrderConfirmationChallenge) => void;
  onVerified: (confirmedOrder: Order) => Promise<void> | void;
  onClose: () => void;
}

export default function OrderConfirmationOtpModal({
  isOpen,
  challenge,
  onChallengeRefreshed,
  onVerified,
  onClose,
}: OrderConfirmationOtpModalProps) {
  const { confirmOrderWithOtp, resendOrderConfirmationOtp } = useOrderStore();

  const [otp, setOtp] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [expiryRemaining, setExpiryRemaining] = useState(0);
  const [resendRemaining, setResendRemaining] = useState(0);

  useEffect(() => {
    if (!challenge) return;
    setOtp('');
    setExpiryRemaining(challenge.expiresInSeconds);
    setResendRemaining(challenge.resendCooldownSeconds);
  }, [challenge?.verificationId, challenge]);

  useEffect(() => {
    if (!isOpen || !challenge) return;
    const timer = window.setInterval(() => {
      setExpiryRemaining((prev) => (prev > 0 ? prev - 1 : 0));
      setResendRemaining((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isOpen, challenge]);

  if (!isOpen || !challenge) return null;

  const formatCountdown = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(otp.trim())) {
      toast.error('Please enter the 6-digit email verification code');
      return;
    }

    setSubmitting(true);
    try {
      const { order } = await confirmOrderWithOtp({
        confirmationId: challenge.confirmationId,
        otp: otp.trim(),
      });
      toast.success('Order Email OTP verified!');
      await onVerified(order);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Order OTP verification failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (resendRemaining > 0 || resending) return;
    setResending(true);
    try {
      const refreshed = await resendOrderConfirmationOtp(challenge.confirmationId);
      onChallengeRefreshed({
        ...refreshed,
        quote: challenge.quote,
      });
      toast.success(`New confirmation OTP sent to ${refreshed.maskedEmail}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not resend confirmation OTP');
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border border-[#E9E9E9] rounded-[12px] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 bg-[#B5122A] text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5" />
            <div>
              <span className="text-[10px] font-bold uppercase tracking-widest opacity-90 block">
                Order Security Verification
              </span>
              <h3 className="font-heading text-base font-bold">
                Confirm Order via Email OTP
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="p-1.5 rounded-[6px] hover:bg-white/15 cursor-pointer disabled:opacity-50"
            aria-label="Close OTP dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div className="p-4 rounded-[8px] bg-[#FFF1F2] border border-[#B5122A]/20 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#666666] font-semibold">Verified Total</span>
              <span className="font-heading text-base font-extrabold text-[#B5122A] tabular-nums">
                ₹{challenge.quote.grandTotal.toLocaleString('en-IN')}
              </span>
            </div>
            <p className="text-[11px] text-[#252525] flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5 text-[#B5122A] shrink-0" />
              <span>
                Enter the 6-digit OTP emailed to{' '}
                <strong className="font-mono">{challenge.maskedEmail}</strong>
              </span>
            </p>
          </div>

          <div>
            <label
              htmlFor="order-confirm-otp"
              className="block text-[11px] font-bold uppercase tracking-wider text-[#666666] mb-1.5"
            >
              6-Digit Order Confirmation Email OTP
            </label>
            <input
              id="order-confirm-otp"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              required
              autoFocus
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              className="w-full px-4 py-3 bg-[#FAFAFA] border border-[#E9E9E9] focus:bg-white focus:border-[#B5122A] rounded-[8px] text-center text-2xl font-mono font-bold tracking-[0.45em] text-[#252525] outline-none"
            />
          </div>

          <div className="flex items-center justify-between text-xs text-[#666666]">
            <span className="inline-flex items-center gap-1.5 font-mono">
              <Clock className="w-3.5 h-3.5 text-[#B5122A]" />
              {expiryRemaining > 0
                ? `Expires in ${formatCountdown(expiryRemaining)}`
                : 'OTP expired — request a new code'}
            </span>

            <button
              type="button"
              onClick={handleResend}
              disabled={resendRemaining > 0 || resending || submitting}
              className="inline-flex items-center gap-1 font-bold text-[#B5122A] hover:underline disabled:text-[#999999] disabled:no-underline cursor-pointer disabled:cursor-not-allowed"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {resending
                ? 'Sending...'
                : resendRemaining > 0
                ? `Resend in ${resendRemaining}s`
                : 'Resend OTP'}
            </button>
          </div>

          <div className="flex gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="flex-1 btn-secondary py-3 text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              Back
            </button>
            <button
              type="submit"
              disabled={submitting || expiryRemaining === 0 || otp.trim().length !== 6}
              className="flex-[2] btn-primary py-3 text-xs font-semibold uppercase tracking-wider cursor-pointer disabled:opacity-50"
            >
              {submitting ? 'Verifying & Confirming...' : 'Verify & Confirm Order'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
