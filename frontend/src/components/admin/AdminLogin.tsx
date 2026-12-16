import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Lock, Mail, ArrowRight, AlertCircle, ArrowLeft } from 'lucide-react';
import { useAdminSessionStore } from '@/store/adminSessionStore';
import SaitronicsLogo from '@/components/ui/SaitronicsLogo';
import toast from 'react-hot-toast';

export default function AdminLogin() {
  const { login, isLoading } = useAdminSessionStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    try {
      await login(email.trim(), password);
      toast.success('Staff authentication verified. Access granted.');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Authentication failed';
      setError(message);
      toast.error(message);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F7F7] flex items-center justify-center p-4">
      <div className="relative w-full max-w-md">
        {/* Brand Card Header */}
        <div className="text-center mb-7">
          <div className="flex justify-center mb-3">
            <SaitronicsLogo href="/" size="lg" subtitle="Control Center" />
          </div>
          <div className="inline-flex items-center gap-2">
            <span className="px-2.5 py-0.5 text-[10px] font-bold tracking-wider uppercase bg-[#FFF1F2] text-[#B5122A] border border-[#B5122A]/20 rounded-[5px]">
              Retail Management Portal
            </span>
          </div>
        </div>

        {/* Login Panel */}
        <div className="bg-white border border-[#E9E9E9] rounded-[10px] p-6 sm:p-8 shadow-[0_8px_24px_rgba(0,0,0,0.05)]">
          <form onSubmit={handleLogin} className="space-y-5">
            {error && (
              <div className="flex items-center gap-2.5 p-3.5 rounded-[8px] bg-[#FDECEC] border border-[#C62828]/25 text-[#C62828] text-xs font-medium">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-bold tracking-wider text-[#666666] uppercase mb-2">
                Staff Email Address
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#858585]">
                  <Mail className="w-4 h-4" />
                </div>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="staff@saitronics.com"
                  required
                  autoComplete="email"
                  autoFocus
                  className="w-full bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] pl-10 pr-4 py-3 text-sm text-[#252525] placeholder-[#858585] focus:bg-white focus:outline-none focus:border-[#B5122A] focus:ring-2 focus:ring-[#B5122A]/15 transition-all"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold tracking-wider text-[#666666] uppercase mb-2">
                Password
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#858585]">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  required
                  autoComplete="current-password"
                  className="w-full bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] pl-10 pr-4 py-3 text-sm text-[#252525] placeholder-[#858585] focus:bg-white focus:outline-none focus:border-[#B5122A] focus:ring-2 focus:ring-[#B5122A]/15 transition-all"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full flex items-center justify-center gap-2 bg-[#B5122A] hover:bg-[#8F1024] active:scale-[0.99] text-white font-semibold py-3.5 px-4 rounded-[6px] text-sm tracking-wide transition-all shadow-sm disabled:opacity-50 cursor-pointer"
            >
              {isLoading ? (
                <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <>
                  <span>Sign In to Portal</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        </div>

        <div className="mt-5 text-center">
          <Link to="/" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#666666] hover:text-[#B5122A] transition-colors">
            <ArrowLeft className="w-3.5 h-3.5" /> Return to Storefront
          </Link>
        </div>
      </div>
    </div>
  );
}
