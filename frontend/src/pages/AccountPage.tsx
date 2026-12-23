import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Package,
  Heart,
  MapPin,
  Phone,
  LogOut,
  Store,
  ShieldCheck,
  Plus,
  Trash2,
  Pencil,
  AlertTriangle,
  X,
  Check,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuthStore } from '@/store/authStore';
import { useCartStore } from '@/store/cartStore';
import { useWishlistStore } from '@/store/wishlistStore';
import { normalizeIndianPhone } from '@/utils/phone';

export default function AccountPage() {
  const navigate = useNavigate();
  const {
    user,
    isInitialized,
    isLoading,
    fetchMe,
    logout,
    updateProfile,
    addAddress,
    updateAddress,
    deleteAddress,
  } = useAuthStore();
  const resetLocalCart = useCartStore((state) => state.resetLocalCart);
  const resetLocalWishlist = useWishlistStore((state) => state.resetLocalWishlist);

  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [profileForm, setProfileForm] = useState({ name: '', phone: '' });
  const [savingProfile, setSavingProfile] = useState(false);

  const [showAddressForm, setShowAddressForm] = useState(false);
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);
  const [addrForm, setAddrForm] = useState({
    label: 'Home',
    recipientName: '',
    phone: '',
    streetAddress: '',
    city: 'Uttarpara',
    state: 'West Bengal',
    pincode: '712258',
    isDefault: true,
  });
  const [savingAddr, setSavingAddr] = useState(false);

  useEffect(() => {
    if (!isInitialized) {
      void fetchMe();
    }
  }, [isInitialized, fetchMe]);

  useEffect(() => {
    if (user) {
      setProfileForm({
        name: user.name || '',
        phone: user.phone || '',
      });
      setAddrForm((prev) => ({
        ...prev,
        recipientName: prev.recipientName || user.name || '',
        phone: prev.phone || user.phone || '',
      }));
    }
  }, [user]);

  useEffect(() => {
    if (isInitialized && !isLoading && !user) {
      navigate('/login', { replace: true });
    }
  }, [isInitialized, isLoading, user, navigate]);

  const handleLogout = async () => {
    await logout();
    resetLocalCart();
    resetLocalWishlist();
    toast.success('Logged out successfully');
    navigate('/');
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = profileForm.name.trim();
    if (trimmedName.length < 2) {
      toast.error('Full name must be at least 2 characters');
      return;
    }

    const rawPhone = profileForm.phone.trim();
    let finalPhone = '';
    if (rawPhone) {
      const parsed = normalizeIndianPhone(rawPhone);
      if (!parsed.valid || !parsed.digits10) {
        toast.error(parsed.error || 'Enter a valid 10-digit Indian mobile number starting with 6–9');
        return;
      }
      finalPhone = parsed.digits10;
    }

    setSavingProfile(true);
    try {
      await updateProfile({ name: trimmedName, phone: finalPhone });
      toast.success('Profile details updated');
      setIsEditingProfile(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update profile');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedPhone = normalizeIndianPhone(addrForm.phone);
    if (!parsedPhone.valid || !parsedPhone.digits10) {
      toast.error(parsedPhone.error || 'Enter a valid 10-digit Indian mobile number starting with 6–9');
      return;
    }
    setSavingAddr(true);
    try {
      const payload = {
        label: addrForm.label.trim() || 'Home',
        recipientName: addrForm.recipientName.trim(),
        phone: parsedPhone.digits10,
        streetAddress: addrForm.streetAddress.trim(),
        city: addrForm.city.trim(),
        state: addrForm.state.trim(),
        pincode: addrForm.pincode.trim(),
        isDefault: addrForm.isDefault,
      };
      if (editingAddressId) {
        await updateAddress(editingAddressId, payload);
        toast.success('Delivery address updated');
      } else {
        await addAddress(payload);
        toast.success('Delivery address saved');
      }
      setEditingAddressId(null);
      setAddrForm({
        label: 'Home',
        recipientName: user?.name || '',
        phone: user?.phone || '',
        streetAddress: '',
        city: 'Uttarpara',
        state: 'West Bengal',
        pincode: '712258',
        isDefault: true,
      });
      setShowAddressForm(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save address');
    } finally {
      setSavingAddr(false);
    }
  };

  if (!isInitialized || !user) {
    return (
      <div className="bg-[#FFFFFF] text-[#666666] min-h-[60vh] flex items-center justify-center text-xs">
        Verifying your account session...
      </div>
    );
  }

  const addresses = user.addresses || [];
  const profilePhoneCheck = user.phone ? normalizeIndianPhone(user.phone) : null;
  const hasInvalidSavedPhone = Boolean(user.phone && profilePhoneCheck && !profilePhoneCheck.valid);

  return (
    <div className="bg-[#FFFFFF] text-[#252525] min-h-screen py-8 sm:py-10 px-4">
      <div className="container-custom max-w-4xl space-y-6 sm:space-y-8">
        {/* Profile Card */}
        <div className="bg-[#F7F7F7] border border-[#E9E9E9] border-l-4 border-l-[#B5122A] rounded-[10px] py-5 px-6 sm:px-7 space-y-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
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
                  {user.isEmailVerified && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[5px] text-[10px] font-bold uppercase tracking-wider bg-[#E8F5EC] text-[#198754] border border-[#198754]/20">
                      <ShieldCheck className="w-3 h-3" /> Email Verified
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#666666] mt-0.5 font-sans">
                  {user.email} {user.phone ? `• +91 ${user.phone}` : '• No phone saved'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setProfileForm({ name: user.name || '', phone: user.phone || '' });
                  setIsEditingProfile((v) => !v);
                }}
                className="px-3.5 py-2 rounded-[6px] bg-white hover:bg-[#FFF1F2] text-xs font-semibold text-[#252525] hover:text-[#B5122A] flex items-center gap-1.5 border border-[#E9E9E9] hover:border-[#B5122A]/40 transition-colors cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" /> {isEditingProfile ? 'Close Editor' : 'Edit Details'}
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="px-3.5 py-2 rounded-[6px] bg-white hover:bg-[#FFF1F2] text-xs font-semibold text-[#666666] hover:text-[#B5122A] flex items-center gap-2 border border-[#E9E9E9] hover:border-[#B5122A]/40 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" /> Sign Out
              </button>
            </div>
          </div>

          {hasInvalidSavedPhone && !isEditingProfile && (
            <div className="p-3 rounded-[8px] bg-[#FFF1F2] border border-[#B5122A]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <p className="text-[#B5122A] font-medium flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Your saved number (<span className="font-mono font-bold">{user.phone}</span>) is treated as an international phone by Razorpay and will block online payment. Update to a 10-digit Indian mobile number (starting with 6–9).
                </span>
              </p>
              <button
                type="button"
                onClick={() => {
                  setProfileForm({ name: user.name || '', phone: user.phone || '' });
                  setIsEditingProfile(true);
                }}
                className="px-3 py-1.5 rounded-[6px] bg-[#B5122A] text-white font-bold text-[11px] shrink-0 cursor-pointer self-start sm:self-auto"
              >
                Fix Phone Number
              </button>
            </div>
          )}

          {isEditingProfile && (
            <form
              onSubmit={handleSaveProfile}
              className="p-4 rounded-[8px] bg-white border border-[#E9E9E9] space-y-3 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-[#666666] mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={100}
                    value={profileForm.name}
                    onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                    className="w-full px-3 py-2 bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] focus:bg-white focus:border-[#B5122A] outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#666666] mb-1">
                    Indian Mobile Number (10 digits)
                  </label>
                  <div className="flex items-center">
                    <span className="px-2.5 py-2 bg-[#F1F1F1] border border-r-0 border-[#E9E9E9] rounded-l-[6px] font-mono text-[#666666]">
                      +91
                    </span>
                    <input
                      type="tel"
                      value={profileForm.phone}
                      onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                      placeholder="9831250575"
                      className="w-full px-3 py-2 bg-[#FAFAFA] border border-[#E9E9E9] rounded-r-[6px] font-mono focus:bg-white focus:border-[#B5122A] outline-none tabular-nums"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-[#666666] mb-1">Verified Email</label>
                  <input
                    type="email"
                    disabled
                    value={user.email}
                    className="w-full px-3 py-2 bg-[#F5F5F5] border border-[#E9E9E9] rounded-[6px] text-[#858585] cursor-not-allowed"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsEditingProfile(false)}
                  className="px-3.5 py-2 rounded-[6px] bg-[#F7F7F7] hover:bg-[#EEEEEE] text-[#666666] font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" /> Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="px-4 py-2 rounded-[6px] bg-[#B5122A] hover:bg-[#8F1024] text-white font-bold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" /> {savingProfile ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Quick Action Tiles */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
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

        {/* Saved Delivery Addresses */}
        <div className="bg-white border border-[#E9E9E9] rounded-[10px] p-6 sm:p-8 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#EEEEEE]">
            <div>
              <h2 className="font-heading text-base font-bold text-[#252525] flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#B5122A]" />
                Saved Delivery Addresses ({addresses.length})
              </h2>
              <p className="text-xs text-[#666666] mt-0.5">
                Used for instant 10 km showroom radius verification at checkout
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setEditingAddressId(null);
                setAddrForm({
                  label: 'Home',
                  recipientName: user.name || '',
                  phone: user.phone || '',
                  streetAddress: '',
                  city: 'Uttarpara',
                  state: 'West Bengal',
                  pincode: '712258',
                  isDefault: true,
                });
                setShowAddressForm((v) => !v);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[6px] bg-[#B5122A] hover:bg-[#8F1024] text-white text-xs font-bold cursor-pointer self-start sm:self-auto"
            >
              <Plus className="w-3.5 h-3.5" /> {showAddressForm ? 'Close' : 'Add Address'}
            </button>
          </div>

          {showAddressForm && (
            <form
              onSubmit={handleSaveAddress}
              className="p-4 rounded-[8px] bg-[#FAFAFA] border border-[#E9E9E9] space-y-3 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-[#666666] mb-1">Label</label>
                  <input
                    type="text"
                    required
                    value={addrForm.label}
                    onChange={(e) => setAddrForm({ ...addrForm, label: e.target.value })}
                    placeholder="Home / Office"
                    className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[6px]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#666666] mb-1">Recipient Name *</label>
                  <input
                    type="text"
                    required
                    value={addrForm.recipientName}
                    onChange={(e) => setAddrForm({ ...addrForm, recipientName: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[6px]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#666666] mb-1">Mobile *</label>
                  <input
                    type="tel"
                    required
                    value={addrForm.phone}
                    onChange={(e) => setAddrForm({ ...addrForm, phone: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[6px] tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#666666] mb-1">Street Address *</label>
                <input
                  type="text"
                  required
                  value={addrForm.streetAddress}
                  onChange={(e) => setAddrForm({ ...addrForm, streetAddress: e.target.value })}
                  placeholder="House/Flat No, Street, Landmark"
                  className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[6px]"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-[#666666] mb-1">City *</label>
                  <input
                    type="text"
                    required
                    value={addrForm.city}
                    onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[6px]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#666666] mb-1">State *</label>
                  <input
                    type="text"
                    required
                    value={addrForm.state}
                    onChange={(e) => setAddrForm({ ...addrForm, state: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[6px]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#666666] mb-1">PIN Code *</label>
                  <input
                    type="text"
                    required
                    pattern="\d{6}"
                    value={addrForm.pincode}
                    onChange={(e) => setAddrForm({ ...addrForm, pincode: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[6px] font-mono"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <label className="inline-flex items-center gap-2 font-semibold text-[#252525] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={addrForm.isDefault}
                    onChange={(e) => setAddrForm({ ...addrForm, isDefault: e.target.checked })}
                    className="w-4 h-4 accent-[#B5122A]"
                  />
                  Set as default delivery address
                </label>

                <button
                  type="submit"
                  disabled={savingAddr}
                  className="px-4 py-2 rounded-[6px] bg-[#B5122A] hover:bg-[#8F1024] text-white font-bold cursor-pointer"
                >
                  {savingAddr ? 'Saving...' : 'Save Address'}
                </button>
              </div>
            </form>
          )}

          {addresses.length === 0 ? (
            <p className="text-xs text-[#666666] py-3">
              No saved delivery addresses yet. Add one above or during checkout.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {addresses.map((addr) => (
                <div
                  key={addr.id}
                  className={`p-4 rounded-[8px] border space-y-1.5 ${
                    addr.isDefault
                      ? 'bg-[#FFF1F2]/40 border-[#B5122A]/40'
                      : 'bg-[#FAFAFA] border-[#E9E9E9]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-[#252525]">{addr.label}</span>
                      {addr.isDefault && (
                        <span className="px-1.5 py-0.5 rounded bg-[#B5122A] text-white text-[10px] font-bold uppercase">
                          Default
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {!addr.isDefault && (
                        <button
                          type="button"
                          onClick={() => void updateAddress(addr.id, { isDefault: true })}
                          className="text-[11px] font-semibold text-[#B5122A] hover:underline cursor-pointer"
                        >
                          Make Default
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingAddressId(addr.id);
                          setAddrForm({
                            label: addr.label || 'Home',
                            recipientName: addr.recipientName || '',
                            phone: addr.phone || '',
                            streetAddress: addr.streetAddress || '',
                            city: addr.city || 'Uttarpara',
                            state: addr.state || 'West Bengal',
                            pincode: addr.pincode || '712258',
                            isDefault: Boolean(addr.isDefault),
                          });
                          setShowAddressForm(true);
                        }}
                        className="p-1 text-[#858585] hover:text-[#B5122A] cursor-pointer"
                        title="Edit address"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void deleteAddress(addr.id)
                            .then(() => toast.success('Address removed'))
                            .catch((err) => toast.error(err instanceof Error ? err.message : 'Delete failed'));
                        }}
                        className="p-1 text-[#858585] hover:text-[#C62828] cursor-pointer"
                        title="Remove address"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="font-semibold text-[#252525]">
                    {addr.recipientName} &bull; <span className="font-mono">{addr.phone}</span>
                  </p>
                  <p className="text-[#666666]">
                    {addr.streetAddress}, {addr.city}, {addr.state} - {addr.pincode}
                  </p>
                </div>
              ))}
            </div>
          )}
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
              Store Helpline:{' '}
              <a href="tel:09831250575" className="text-[#B5122A] font-bold hover:underline tabular-nums">
                09831250575
              </a>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
