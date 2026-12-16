import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Package, Heart, MapPin, Phone, LogOut, Store } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuthStore } from '@/store/authStore';

export default function AccountPage() {
  const navigate = useNavigate();
  const { user, isInitialized, isLoading, fetchMe, logout } = useAuthStore();

  useEffect(() => {
    if (!isInitialized) {
      void fetchMe();
    }
  }, [isInitialized, fetchMe]);

  useEffect(() => {
    if (isInitialized && !isLoading && !user) {
      navigate('/login', { replace: true });
    }
  }, [isInitialized, isLoading, user, navigate]);

  const handleLogout = async () => {
    await logout();
    toast.success('Logged out successfully');
    navigate('/');
  };

  if (!isInitialized || !user) {
    return (
      <div className="bg-[#FFFFFF] text-[#666666] min-h-[60vh] flex items-center justify-center text-xs">
        Verifying your account session...
      </div>
    );
  }

  return (
    <div className="bg-[#FFFFFF] text-[#252525] min-h-screen py-8 sm:py-10 px-4">
      <div className="container-custom max-w-4xl">

        {/* Profile Card */}
        <div className="bg-[#F7F7F7] border border-[#E9E9E9] border-l-4 border-l-[#B5122A] rounded-[10px] py-5 px-6 sm:px-7 mb-6 sm:mb-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-4 text-center sm:text-left">
            <div className="w-12 h-12 rounded-[8px] bg-[#B5122A] flex items-center justify-center text-lg font-heading font-black text-white shadow-sm shrink-0">
              {user.name.charAt(0).toUpperCase()}
            </div>
            <div>
              <div className="flex items-center gap-2 justify-center sm:justify-start flex-wrap">
                <h1 className="font-heading text-lg sm:text-xl font-bold text-[#252525]">
                  {user.name}
                </h1>
                <span className="px-2 py-0.5 rounded-[5px] text-[10px] font-bold uppercase tracking-wider bg-[#FFF1F2] text-[#B5122A] border border-[#B5122A]/20">
                  {user.role.replace('_', ' ')}
                </span>
              </div>
              <p className="text-xs text-[#666666] mt-0.5 font-sans">{user.email}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="px-3.5 py-2 rounded-[6px] bg-white hover:bg-[#FFF1F2] text-xs font-semibold text-[#666666] hover:text-[#B5122A] flex items-center gap-2 border border-[#E9E9E9] hover:border-[#B5122A]/40 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>

        {/* Quick Action Tiles */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
          <Link
            to="/my-orders"
            className="p-6 rounded-[8px] bg-white border border-[#E9E9E9] hover:border-[#B5122A]/40 hover:shadow-md transition-all flex flex-col justify-between group"
          >
            <Package className="w-6 h-6 text-[#B5122A] mb-3 group-hover:scale-105 transition-transform" />
            <div>
              <p className="font-heading font-bold text-sm text-[#252525]">My Orders</p>
              <p className="text-xs text-[#666666] mt-0.5 font-sans">Track shipment & showroom deliveries</p>
            </div>
          </Link>

          <Link
            to="/wishlist"
            className="p-6 rounded-[8px] bg-white border border-[#E9E9E9] hover:border-[#B5122A]/40 hover:shadow-md transition-all flex flex-col justify-between group"
          >
            <Heart className="w-6 h-6 text-[#B5122A] mb-3 group-hover:scale-105 transition-transform" />
            <div>
              <p className="font-heading font-bold text-sm text-[#252525]">Saved Wishlist</p>
              <p className="text-xs text-[#666666] mt-0.5 font-sans">Review saved flagship items</p>
            </div>
          </Link>

          <Link
            to="/contact"
            className="p-6 rounded-[8px] bg-white border border-[#E9E9E9] hover:border-[#B5122A]/40 hover:shadow-md transition-all flex flex-col justify-between group"
          >
            <Store className="w-6 h-6 text-[#B5122A] mb-3 group-hover:scale-105 transition-transform" />
            <div>
              <p className="font-heading font-bold text-sm text-[#252525]">Showroom & Map</p>
              <p className="text-xs text-[#666666] mt-0.5 font-sans">Visit Uttarpara retail experience center</p>
            </div>
          </Link>
        </div>

        {/* Showroom Contact Card */}
        <div className="bg-[#F7F7F7] border border-[#E9E9E9] rounded-[10px] p-6 sm:p-8">
          <h2 className="font-heading text-base font-bold text-[#252525] flex items-center gap-2 mb-4">
            <Store className="w-4 h-4 text-[#B5122A]" />
            Your Designated Showroom
          </h2>
          <div className="space-y-2 text-xs text-[#666666] font-sans">
            <p className="text-[#252525] font-semibold">Saitronics Uttarpara Flagship Experience Center</p>
            <p className="flex items-center gap-2">
              <MapPin className="w-3.5 h-3.5 text-[#B5122A]" />
              58/3, New GT Road, Near College Bus Stop, Uttarpara, West Bengal – 712258
            </p>
            <p className="flex items-center gap-2">
              <Phone className="w-3.5 h-3.5 text-[#B5122A]" />
              Store Helpline: <a href="tel:09831250575" className="text-[#B5122A] font-bold hover:underline tabular-nums">09831250575</a>
            </p>
          </div>
        </div>

      </div>
    </div>
  );
}
