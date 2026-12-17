import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Lock, Mail, Phone, ShieldCheck, ArrowRight, RotateCcw } from 'lucide-react';
import toast from 'react-hot-toast';
import SaitronicsLogo from '@/components/ui/SaitronicsLogo';
import { completeAuthenticatedRedirect } from '@/lib/authRedirect';
import { OtpChallengeResponse, useAuthStore } from '@/store/authStore';

export default function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectTarget = searchParams.get('redirect') || '/account';

  const {
    user,
    isLoading,
    requestLoginOtp,
    loginWithPassword,
    verifyLoginOtp,
    resendOtp,
  } = useAuthStore();

  const [mode, setMode] = useState<'phone' | 'password'>('phone');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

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

  const startOtpChallenge = (data: OtpChallengeResponse) => {
    setChallenge(data);
    setOtp('');
    setCooldownLeft(data.resendCooldownSeconds || 60);
    setExpiryLeft(data.expiresInSeconds || 300);
  };

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res =
        mode === 'phone'
          ? await requestLoginOtp(phone.trim())
          : await loginWithPassword(email.trim(), password);
      startOtpChallenge(res);
      toast.success(`SMS OTP sent to ${res.maskedPhone}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to send login OTP';
      setError(message);
      toast.error(message);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!challenge) return;
    setError(null);
    try {
      await verifyLoginOtp({
        verificationId: challenge.verificationId,
        phone: mode === 'phone' && phone.trim() ? phone.trim() : undefined,
        otp: otp.trim(),
      });
      toast.success('Phone OTP verified! Welcome to Saitronics.');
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
        phone: mode === 'phone' && phone.trim() ? phone.trim() : undefined,
        purpose: 'login',
      });
      startOtpChallenge(res);
      toast.success(`Fresh OTP sent to ${res.maskedPhone}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not resend OTP';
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
          {challenge ? 'Verify Your Mobile OTP' : 'Sign In to Your Account'}
        </h1>
        <p className="text-xs text-[#666666] mt-1 mb-6 font-sans">
          {challenge
            ? `Enter the 6-digit SMS code sent to ${challenge.maskedPhone}.`
            : 'Phone OTP verification is required to access your bag, wishlist, addresses, and orders.'}
        </p>

        {error && (
          <div className="mb-4 p-3 rounded-[6px] bg-[#FDECEC] border border-[#C62828]/25 text-xs text-[#C62828] font-medium">
            {error}
          </div>
        )}

        {!challenge ? (
          <>
            {/* Login Method Tabs */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-[8px] bg-[#F7F7F7] border border-[#E9E9E9] mb-5 text-xs font-bold">
              <button
                type="button"
                onClick={() => {
                  setMode('phone');
                  setError(null);
                }}
                className={`py-2 rounded-[6px] transition-colors cursor-pointer ${
                  mode === 'phone'
                    ? 'bg-[#B5122A] text-white'
                    : 'text-[#666666] hover:text-[#252525]'
                }`}
              >
                Mobile OTP
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('password');
                  setError(null);
                }}
                className={`py-2 rounded-[6px] transition-colors cursor-pointer ${
                  mode === 'password'
                    ? 'bg-[#B5122A] text-white'
                    : 'text-[#666666] hover:text-[#252525]'
                }`}
              >
                Email + Password
              </button>
            </div>

            <form onSubmit={handleRequestOtp} className="space-y-4">
              {mode === 'phone' ? (
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-[#666666] block mb-1.5">
                    Registered Mobile Number *
                  </label>
                  <div className="relative">
                    <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#858585]" />
                    <input
                      type="tel"
                      required
                      minLength={10}
                      autoComplete="tel"
                      placeholder="+91 98312 50575"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full pl-10 pr-4 py-3 bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] text-xs text-[#252525] focus:bg-white focus:outline-none focus:border-[#B5122A] focus:ring-2 focus:ring-[#B5122A]/15 tabular-nums"
                    />
                  </div>
                </div>
              ) : (
                <>
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider text-[#666666] block mb-1.5">
                      Email Address *
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#858585]" />
                      <input
                        type="email"
                        required
                        autoComplete="email"
                        placeholder="you@example.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full pl-10 pr-4 py-3 bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] text-xs text-[#252525] focus:bg-white focus:outline-none focus:border-[#B5122A] focus:ring-2 focus:ring-[#B5122A]/15"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider text-[#666666] block mb-1.5">
                      Password *
                    </label>
                    <div className="relative">
                      <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#858585]" />
                      <input
                        type="password"
                        required
                        autoComplete="current-password"
                        placeholder="Enter your password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full pl-10 pr-4 py-3 bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] text-xs text-[#252525] focus:bg-white focus:outline-none focus:border-[#B5122A] focus:ring-2 focus:ring-[#B5122A]/15"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-end text-xs text-[#666666]">
                    <Link to="/forgot-password" className="hover:text-[#B5122A] font-medium">
                      Forgot password?
                    </Link>
                  </div>
                </>
              )}

              <button
                type="submit"
                disabled={isLoading}
                className="w-full btn-primary py-3.5 text-xs font-semibold uppercase tracking-wider flex items-center justify-center gap-2 mt-4 disabled:opacity-50"
              >
                {isLoading ? 'Sending OTP...' : (
                  <>
                    Send SMS Verification OTP <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          </>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div className="p-3.5 rounded-[8px] bg-[#FFF1F2]/70 border border-[#B5122A]/20 text-xs flex items-center justify-between">
              <span className="font-semibold text-[#252525] flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#B5122A]" /> {challenge.maskedPhone}
              </span>
              <span className="font-mono font-bold text-[#B5122A]">
                {expiryLeft > 0 ? `Expires ${formatTimer(expiryLeft)}` : 'Expired'}
              </span>
            </div>

            <div>
              <label className="text-[11px] font-bold uppercase tracking-wider text-[#666666] block mb-1.5">
                6-Digit SMS OTP *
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
              {isLoading ? 'Verifying OTP...' : (
                <>
                  Verify &amp; Sign In <ArrowRight className="w-4 h-4" />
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
                ← Change Details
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
          Don&apos;t have an account?{' '}
          <Link
            to={`/register${
              redirectTarget !== '/account'
                ? `?redirect=${encodeURIComponent(redirectTarget)}`
                : ''
            }`}
            className="text-[#B5122A] font-bold hover:underline"
          >
            Create Verified Account
          </Link>
        </p>
      </div>
    </div>
  );
}
