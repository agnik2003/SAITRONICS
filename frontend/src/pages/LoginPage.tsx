import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Lock, Mail, ArrowRight } from 'lucide-react';
import toast from 'react-hot-toast';
import SaitronicsLogo from '@/components/ui/SaitronicsLogo';
import { useAuthStore } from '@/store/authStore';

export default function LoginPage() {
  const navigate = useNavigate();
  const { login, isLoading } = useAuthStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await login(email.trim(), password);
      toast.success('Welcome back to Saitronics!');
      navigate('/account');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to sign in';
      setError(message);
      toast.error(message);
    }
  };

  return (
    <div className="bg-[#F7F7F7] text-[#252525] min-h-[85vh] flex items-center justify-center py-16 px-4">
      <div className="max-w-md w-full bg-white border border-[#E9E9E9] rounded-[10px] p-6 sm:p-10 shadow-[0_8px_24px_rgba(0,0,0,0.05)]">
        <div className="mb-6">
          <SaitronicsLogo href="/" size="sm" showTagline={false} />
        </div>

        <h1 className="font-heading text-2xl font-extrabold text-[#252525]">
          Sign In to Your Account
        </h1>
        <p className="text-xs text-[#666666] mt-1 mb-7 font-sans">
          Access your order history, saved wishlist, and showroom privileges.
        </p>

        {error && (
          <div className="mb-4 p-3 rounded-[6px] bg-[#FDECEC] border border-[#C62828]/25 text-xs text-[#C62828] font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="text-[11px] font-bold uppercase tracking-wider text-[#666666] block mb-1.5">
              Email Address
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
              Password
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

          <button
            type="submit"
            disabled={isLoading}
            className="w-full btn-primary py-3.5 text-xs font-semibold uppercase tracking-wider flex items-center justify-center gap-2 mt-4 disabled:opacity-50"
          >
            {isLoading ? 'Signing In...' : (
              <>
                Sign In <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        <p className="text-center text-xs text-[#666666] mt-6 font-sans">
          Don&apos;t have an account?{' '}
          <Link to="/register" className="text-[#B5122A] font-bold hover:underline">
            Create One
          </Link>
        </p>
      </div>
    </div>
  );
}
