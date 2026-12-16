import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import toast from 'react-hot-toast';
import SaitronicsLogo from '@/components/ui/SaitronicsLogo';
import { useAuthStore } from '@/store/authStore';

export default function RegisterPage() {
  const navigate = useNavigate();
  const { register, isLoading } = useAuthStore();
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '' });
  const [error, setError] = useState<string | null>(null);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await register({
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || undefined,
        password: form.password,
      });
      toast.success('Account created successfully!');
      navigate('/account');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Registration failed';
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
          Create Member Account
        </h1>
        <p className="text-xs text-[#666666] mt-1 mb-6 font-sans">
          Register to receive exclusive launch invitations and express showroom servicing.
        </p>

        {error && (
          <div className="mb-4 p-3 rounded-[6px] bg-[#FDECEC] border border-[#C62828]/25 text-xs text-[#C62828] font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleRegister} className="space-y-4">
          <div>
            <label className="text-[11px] font-bold uppercase tracking-wider text-[#666666] block mb-1">
              Full Name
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
              Email Address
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
              Phone Number
            </label>
            <input
              type="tel"
              required
              minLength={7}
              autoComplete="tel"
              placeholder="09831250575"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full px-4 py-3 bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] text-xs text-[#252525] focus:bg-white focus:outline-none focus:border-[#B5122A] tabular-nums"
            />
          </div>

          <div>
            <label className="text-[11px] font-bold uppercase tracking-wider text-[#666666] block mb-1">
              Password (min. 8 characters)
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
            {isLoading ? 'Creating Account...' : (
              <>
                Register Account <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        <p className="text-center text-xs text-[#666666] mt-6 font-sans">
          Already have an account?{' '}
          <Link to="/login" className="text-[#B5122A] font-bold hover:underline">
            Sign In
          </Link>
        </p>
      </div>
    </div>
  );
}
