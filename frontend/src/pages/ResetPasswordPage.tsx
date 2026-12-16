import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Lock, ArrowRight, AlertCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import SaitronicsLogo from '@/components/ui/SaitronicsLogo';
import { useAuthStore } from '@/store/authStore';

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const resetPassword = useAuthStore((state) => state.resetPassword);
  const token = searchParams.get('token') || '';

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!token) {
      setError('Missing password reset token.');
      return;
    }

    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      const msg = await resetPassword(token, password);
      toast.success(msg);
      navigate('/login');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to reset password';
      setError(message);
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="bg-[#F7F7F7] text-[#252525] min-h-[85vh] flex items-center justify-center py-16 px-4">
      <div className="max-w-md w-full bg-white border border-[#E9E9E9] rounded-[10px] p-6 sm:p-10 shadow-[0_8px_24px_rgba(0,0,0,0.05)]">
        <div className="mb-6">
          <SaitronicsLogo href="/" size="sm" showTagline={false} />
        </div>

        <h1 className="font-heading text-2xl font-extrabold text-[#252525]">
          Choose a New Password
        </h1>
        <p className="text-xs text-[#666666] mt-1 mb-6 font-sans">
          Create a new password with at least 8 characters for your Saitronics account.
        </p>

        {!token && (
          <div className="mb-4 p-3 rounded-[6px] bg-[#FDECEC] border border-[#C62828]/25 text-xs text-[#C62828] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>Invalid or missing reset link token. Request a new reset link below.</span>
          </div>
        )}

        {error && (
          <div className="mb-4 p-3 rounded-[6px] bg-[#FDECEC] border border-[#C62828]/25 text-xs text-[#C62828] font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="text-[11px] font-bold uppercase tracking-wider text-[#666666] block mb-1.5">
              New Password
            </label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#858585]" />
              <input
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                placeholder="Minimum 8 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-10 pr-4 py-3 bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] text-xs text-[#252525] focus:bg-white focus:outline-none focus:border-[#B5122A] focus:ring-2 focus:ring-[#B5122A]/15"
              />
            </div>
          </div>

          <div>
            <label className="text-[11px] font-bold uppercase tracking-wider text-[#666666] block mb-1.5">
              Confirm Password
            </label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#858585]" />
              <input
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                placeholder="Re-enter new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full pl-10 pr-4 py-3 bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] text-xs text-[#252525] focus:bg-white focus:outline-none focus:border-[#B5122A] focus:ring-2 focus:ring-[#B5122A]/15"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting || !token}
            className="w-full btn-primary py-3.5 text-xs font-semibold uppercase tracking-wider flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {isSubmitting ? 'Updating Password...' : (
              <>
                Update Password <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        <p className="text-center text-xs text-[#666666] mt-6 font-sans">
          Need another link?{' '}
          <Link to="/forgot-password" className="text-[#B5122A] font-bold hover:underline">
            Request Reset
          </Link>
        </p>
      </div>
    </div>
  );
}
