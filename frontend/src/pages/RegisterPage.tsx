import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, RotateCcw, ShieldCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import SaitronicsLogo from '@/components/ui/SaitronicsLogo';
import { ButtonSpinner } from '@/components/ui/Loading';
import { completeAuthenticatedRedirect } from '@/lib/authRedirect';
import { OtpChallengeResponse, useAuthStore } from '@/store/authStore';

export default function RegisterPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectTarget = searchParams.get('redirect') || '/account';

  const {
    user,
    requestRegistrationOtp,
    verifyRegistrationOtp,
    resendOtp,
    isLoading,
  } = useAuthStore();

  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '' });
  const [challenge, setChallenge] = useState<OtpChallengeResponse | null>(null);
  const [otp, setOtp] = useState('');
  const [cooldownLeft, setCooldownLeft] = useState(0);
  const [expiryLeft, setExpiryLeft] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      navigate(redirectTarget, { replace: true });
    }
  }, [user, navigate, redirectTarget]);

  useEffect(() => {
    if (!challenge) return;
    const timer = setInterval(() => {
      setCooldownLeft((prev) => Math.max(0, prev - 1));
      setExpiryLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [challenge]);

  const startOtpStep = (data: OtpChallengeResponse) => {
    setChallenge(data);
    setOtp('');
    setCooldownLeft(data.resendCooldownSeconds || 60);
    setExpiryLeft(data.expiresInSeconds || 300);
  };

  const handleRegisterRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await requestRegistrationOtp({
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || undefined,
        password: form.password,
      });
      startOtpStep(res);
      toast.success(`Verification OTP sent to ${res.maskedEmail}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Registration failed';
      setError(message);
      toast.error(message);
    }
  };

  const handleVerifyRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!challenge) return;
    setError(null);
    try {
      await verifyRegistrationOtp({
        verificationId: challenge.verificationId,
        email: form.email.trim(),
        otp: otp.trim(),
      });
      toast.success('Email verified and account created successfully!');
      await completeAuthenticatedRedirect(redirectTarget, navigate);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Invalid or expired OTP';
      setError(message);
      toast.error(message);
    }
  };

  const handleResend = async () => {
    if (!challenge || cooldownLeft > 0) return;
    setError(null);
    try {
      const res = await resendOtp({
        verificationId: challenge.verificationId,
        email: form.email.trim(),
        purpose: 'registration',
      });
      startOtpStep(res);
      toast.success(`Fresh OTP sent to ${res.maskedEmail}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to resend OTP';
      setError(message);
      toast.error(message);
    }
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="bg-[#F7F7F7] text-[#252525] min-h-[85vh] flex items-center justify-center py-16 px-4">
      <div className="max-w-md w-full bg-white border border-[#E9E9E9] rounded-[10px] p-6 sm:p-10 shadow-[0_8px_24px_rgba(0,0,0,0.05)]">
        <div className="mb-6">
          <SaitronicsLogo href="/" size="sm" showTagline={false} />
        </div>

        <h1 className="font-heading text-2xl font-extrabold text-[#252525]">
          {challenge ? 'Verify Your Email' : 'Create Member Account'}
        </h1>
        <p className="text-xs text-[#666666] mt-1 mb-6 font-sans">
          {challenge
            ? `Enter the 6-digit email verification code sent to ${challenge.maskedEmail} to activate your account.`
            : 'Email verification via OTP is mandatory to unlock cart, wishlist, and checkout.'}
        </p>

        {error && (
          <div className="mb-4 p-3 rounded-[6px] bg-[#FDECEC] border border-[#C62828]/25 text-xs text-[#C62828] font-medium">
            {error}
          </div>
        )}

        {!challenge ? (
          <form onSubmit={handleRegisterRequest} className="space-y-4">
            <div>
              <label className="text-[11px] font-bold uppercase tracking-wider text-[#666666] block mb-1">
                Full Name *
              </label>
              <input
                type="text"
                required
                minLength={2}
                autoComplete="name"
                placeholder="Your full name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full px-4 py-3 bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] text-xs text-[#252525] focus:bg-white focus:outline-none focus:border-[#B5122A]"
              />
            </div>

            <div>
              <label className="text-[11px] font-bold uppercase tracking-wider text-[#666666] block mb-1">
                Email Address (OTP Required) *
              </label>
              <input
                type="email"
                required
                autoComplete="email"
                placeholder="you@example.com"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-4 py-3 bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] text-xs text-[#252525] focus:bg-white focus:outline-none focus:border-[#B5122A]"
              />
            </div>

            <div>
              <label className="text-[11px] font-bold uppercase tracking-wider text-[#666666] block mb-1">
                Contact Number (Optional — for Delivery)
              </label>
              <input
                type="tel"
                autoComplete="tel"
                placeholder="+91 98312 50575"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full px-4 py-3 bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] text-xs text-[#252525] focus:bg-white focus:outline-none focus:border-[#B5122A] tabular-nums"
              />
            </div>

            <div>
              <label className="text-[11px] font-bold uppercase tracking-wider text-[#666666] block mb-1">
                Password (min. 8 characters) *
              </label>
              <input
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                placeholder="Create a strong password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="w-full px-4 py-3 bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] text-xs text-[#252525] focus:bg-white focus:outline-none focus:border-[#B5122A]"
              />
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full btn-primary py-3.5 text-xs font-semibold uppercase tracking-wider flex items-center justify-center gap-2 mt-4 disabled:opacity-50"
            >
              {isLoading ? (
                <>
                  <ButtonSpinner /> Sending Verification OTP...
                </>
              ) : (
                <>
                  Continue &amp; Verify Email <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyRegistration} className="space-y-4">
            <div className="p-3.5 rounded-[8px] bg-[#FFF1F2]/70 border border-[#B5122A]/20 text-xs flex items-center justify-between">
              <span className="font-semibold text-[#252525] flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#B5122A]" /> {challenge.maskedEmail}
              </span>
              <span className="font-mono font-bold text-[#B5122A]">
                {expiryLeft > 0 ? `Expires ${formatTimer(expiryLeft)}` : 'Expired'}
              </span>
            </div>

            <div>
              <label className="text-[11px] font-bold uppercase tracking-wider text-[#666666] block mb-1.5">
                6-Digit Verification OTP *
              </label>
              <input
                type="text"
                inputMode="numeric"
                required
                pattern="\d{6}"
                maxLength={6}
                autoFocus
                placeholder="123456"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className="w-full px-4 py-3 bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] text-center font-mono text-lg font-extrabold tracking-[0.4em] text-[#252525] focus:bg-white focus:outline-none focus:border-[#B5122A]"
              />
            </div>

            <button
              type="submit"
              disabled={isLoading || otp.length !== 6}
              className="w-full btn-primary py-3.5 text-xs font-semibold uppercase tracking-wider flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {isLoading ? (
                <>
                  <ButtonSpinner /> Activating Account...
                </>
              ) : (
                <>
                  Verify &amp; Activate Account <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>

            <div className="flex items-center justify-between pt-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  setChallenge(null);
                  setOtp('');
                  setError(null);
                }}
                className="text-[#666666] hover:text-[#252525] font-semibold cursor-pointer"
              >
                ← Edit Details
              </button>

              <button
                type="button"
                disabled={cooldownLeft > 0}
                onClick={() => void handleResend()}
                className="inline-flex items-center gap-1 font-bold text-[#B5122A] disabled:text-[#858585] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {cooldownLeft > 0 ? `Resend in ${cooldownLeft}s` : 'Resend OTP'}
              </button>
            </div>
          </form>
        )}

        <p className="text-center text-xs text-[#666666] mt-6 font-sans">
          Already have an account?{' '}
          <Link
            to={`/login${
              redirectTarget !== '/account'
                ? `?redirect=${encodeURIComponent(redirectTarget)}`
                : ''
            }`}
            className="text-[#B5122A] font-bold hover:underline"
          >
            Sign In
          </Link>
        </p>
      </div>
    </div>
  );
}
