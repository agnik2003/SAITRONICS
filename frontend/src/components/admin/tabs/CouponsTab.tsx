import React, { useState } from 'react';
import {
  Ticket, Plus, Edit3, Trash2, Copy, X
} from 'lucide-react';
import { Coupon } from '@/types';
import { useCouponStore } from '@/store/couponStore';
import toast from 'react-hot-toast';

export default function CouponsTab() {
  const coupons = useCouponStore((state) => state.coupons);
  const addCoupon = useCouponStore((state) => state.addCoupon);
  const updateCoupon = useCouponStore((state) => state.updateCoupon);
  const deleteCoupon = useCouponStore((state) => state.deleteCoupon);
  const toggleCouponActive = useCouponStore((state) => state.toggleCouponActive);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<Coupon | null>(null);

  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [discountType, setDiscountType] = useState<'percentage' | 'flat'>('percentage');
  const [discountValue, setDiscountValue] = useState<number>(10);
  const [minOrderAmount, setMinOrderAmount] = useState<number>(5000);
  const [maxDiscount, setMaxDiscount] = useState<number | undefined>(2000);
  const [expiryDate, setExpiryDate] = useState('2026-12-31');
  const [usageLimit, setUsageLimit] = useState<number>(100);
  const [isActive, setIsActive] = useState(true);

  const handleOpenAdd = () => {
    setEditingCoupon(null);
    setCode('');
    setDescription('');
    setDiscountType('percentage');
    setDiscountValue(10);
    setMinOrderAmount(5000);
    setMaxDiscount(2000);
    setExpiryDate('2026-12-31');
    setUsageLimit(100);
    setIsActive(true);
    setModalOpen(true);
  };

  const handleOpenEdit = (c: Coupon) => {
    setEditingCoupon(c);
    setCode(c.code);
    setDescription(c.description || '');
    setDiscountType(c.type);
    setDiscountValue(c.value);
    setMinOrderAmount(c.minOrder);
    setMaxDiscount(c.maxDiscount);
    setExpiryDate(c.endDate ? c.endDate.split('T')[0] : '2026-12-31');
    setUsageLimit(c.usageLimit);
    setIsActive(c.isActive);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = code.trim().toUpperCase();
    if (!cleanCode) {
      toast.error('Coupon code is mandatory.');
      return;
    }

    const couponData: Partial<Coupon> = {
      code: cleanCode,
      description: description.trim() || undefined,
      type: discountType,
      value: discountValue,
      minOrder: minOrderAmount,
      maxDiscount: discountType === 'percentage' ? maxDiscount : undefined,
      startDate: editingCoupon ? editingCoupon.startDate : new Date().toISOString().split('T')[0],
      endDate: expiryDate,
      usageLimit: usageLimit || 1000,
      isActive,
    };

    try {
      if (editingCoupon) {
        await updateCoupon(editingCoupon.id, couponData);
        toast.success(`Coupon ${cleanCode} updated.`);
      } else {
        await addCoupon(couponData);
        toast.success(`Coupon ${cleanCode} active and live.`);
      }
      setModalOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save coupon');
    }
  };

  const handleCopyCode = (c: string) => {
    navigator.clipboard.writeText(c);
    toast.success(`Copied "${c}" to clipboard`);
  };

  const handleDelete = async (id: string, codeStr: string) => {
    if (confirm(`Delete promotional code "${codeStr}"?`)) {
      try {
        await deleteCoupon(id);
        toast.success(`Coupon ${codeStr} deleted.`);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Failed to delete coupon');
      }
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-[10px] bg-white border border-[#E9E9E9] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div>
          <h2 className="text-base font-bold text-[#252525] tracking-tight">
            Promotional Engine & Coupons
          </h2>
          <p className="text-xs text-[#666666]">
            Create instant discount incentives validated live during checkout
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenAdd}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[6px] bg-[#B5122A] hover:bg-[#8F1024] text-white text-xs font-semibold tracking-wide transition-all shadow-sm self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Create Coupon</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {coupons.map((c) => (
          <div
            key={c.id}
            className={`p-5 rounded-[10px] bg-white border flex flex-col justify-between transition-all shadow-[0_1px_2px_rgba(0,0,0,0.03)] ${
              c.isActive ? 'border-[#E9E9E9] hover:border-[#B5122A]/40' : 'border-[#EEEEEE] opacity-65'
            }`}
          >
            <div>
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-2.5">
                  <div className="p-2.5 rounded-[8px] bg-[#FFF1F2] border border-[#B5122A]/20 text-[#B5122A]">
                    <Ticket className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-extrabold font-mono text-[#252525] tracking-wider">
                        {c.code}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyCode(c.code)}
                        className="text-[#858585] hover:text-[#B5122A] cursor-pointer"
                        title="Copy code"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <span className="text-[11px] text-[#198754] font-bold block">
                      {c.type === 'percentage'
                        ? `${c.value}% OFF`
                        : `₹${c.value.toLocaleString('en-IN')} FLAT OFF`}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await toggleCouponActive(c.id);
                    } catch (err) {
                      toast.error(err instanceof Error ? err.message : 'Could not update coupon');
                    }
                  }}
                  className={`px-2 py-0.5 rounded-[5px] text-[10px] font-bold uppercase border transition-colors cursor-pointer ${
                    c.isActive
                      ? 'bg-[#E8F5EC] text-[#198754] border-[#198754]/20'
                      : 'bg-[#F1F1F1] text-[#666666] border-[#E9E9E9]'
                  }`}
                >
                  {c.isActive ? 'Active' : 'Disabled'}
                </button>
              </div>

              <p className="text-xs text-[#666666] line-clamp-2 mb-4">
                {c.description || 'Promotional incentive for store purchases.'}
              </p>

              <div className="space-y-1.5 p-3 rounded-[8px] bg-[#F7F7F7] border border-[#EEEEEE] text-[11px] text-[#666666]">
                <div className="flex justify-between">
                  <span>Minimum Spend:</span>
                  <span className="font-mono text-[#252525] font-semibold">
                    ₹{c.minOrder.toLocaleString('en-IN')}
                  </span>
                </div>
                {c.maxDiscount && (
                  <div className="flex justify-between">
                    <span>Max Cap:</span>
                    <span className="font-mono text-[#252525] font-semibold">
                      ₹{c.maxDiscount.toLocaleString('en-IN')}
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Usage Count:</span>
                  <span className="font-mono text-[#252525] font-semibold">
                    {c.usageCount} / {c.usageLimit}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Expires:</span>
                  <span className="text-[#666666] font-mono">{c.endDate}</span>
                </div>
              </div>
            </div>

            <div className="pt-3 mt-4 border-t border-[#EEEEEE] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => handleOpenEdit(c)}
                className="p-1.5 rounded-[6px] text-[#666666] hover:text-[#B5122A] hover:bg-[#FFF1F2] transition-colors cursor-pointer"
                title="Edit coupon"
              >
                <Edit3 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleDelete(c.id, c.code)}
                className="p-1.5 rounded-[6px] text-[#666666] hover:text-[#C62828] hover:bg-[#FDECEC] transition-colors cursor-pointer"
                title="Delete coupon"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            onClick={() => setModalOpen(false)}
            className="fixed inset-0 bg-[#252525]/40 backdrop-blur-sm"
          />
          <div className="relative w-full max-w-md bg-white border border-[#E9E9E9] rounded-[10px] p-6 shadow-2xl z-10 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-4 border-b border-[#E9E9E9] mb-4">
              <h3 className="text-sm font-bold text-[#252525] tracking-wide uppercase">
                {editingCoupon ? 'Edit Coupon' : 'Create Coupon'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-[#858585] hover:text-[#252525] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#666666] uppercase mb-1.5">
                  Coupon Code *
                </label>
                <input
                  type="text"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="e.g. FESTIVE2026"
                  required
                  className="w-full bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] px-3 py-2 text-xs text-[#252525] font-mono uppercase focus:bg-white focus:outline-none focus:border-[#B5122A]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#666666] uppercase mb-1.5">
                    Discount Type
                  </label>
                  <select
                    value={discountType}
                    onChange={(e) => setDiscountType(e.target.value as 'percentage' | 'flat')}
                    className="w-full bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] px-3 py-2 text-xs text-[#252525] focus:bg-white focus:outline-none focus:border-[#B5122A]"
                  >
                    <option value="percentage">Percentage (%)</option>
                    <option value="flat">Flat Amount (â‚¹)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#666666] uppercase mb-1.5">
                    Discount Value *
                  </label>
                  <input
                    type="number"
                    value={discountValue}
                    onChange={(e) => setDiscountValue(Number(e.target.value))}
                    required
                    className="w-full bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] px-3 py-2 text-xs text-[#252525] font-mono focus:bg-white focus:outline-none focus:border-[#B5122A]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#666666] uppercase mb-1.5">
                    Min Order Spend (â‚¹)
                  </label>
                  <input
                    type="number"
                    value={minOrderAmount}
                    onChange={(e) => setMinOrderAmount(Number(e.target.value))}
                    className="w-full bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] px-3 py-2 text-xs text-[#252525] font-mono focus:bg-white focus:outline-none focus:border-[#B5122A]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#666666] uppercase mb-1.5">
                    Max Discount Cap (â‚¹)
                  </label>
                  <input
                    type="number"
                    value={maxDiscount || ''}
                    onChange={(e) => setMaxDiscount(e.target.value ? Number(e.target.value) : undefined)}
                    placeholder="None"
                    disabled={discountType === 'flat'}
                    className="w-full bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] px-3 py-2 text-xs text-[#252525] font-mono focus:bg-white focus:outline-none focus:border-[#B5122A] disabled:opacity-40"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#666666] uppercase mb-1.5">
                    Expiry Date
                  </label>
                  <input
                    type="date"
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    className="w-full bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] px-3 py-2 text-xs text-[#252525] focus:bg-white focus:outline-none focus:border-[#B5122A]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#666666] uppercase mb-1.5">
                    Usage Cap Limit
                  </label>
                  <input
                    type="number"
                    value={usageLimit || ''}
                    onChange={(e) => setUsageLimit(Number(e.target.value) || 100)}
                    placeholder="100"
                    className="w-full bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] px-3 py-2 text-xs text-[#252525] font-mono focus:bg-white focus:outline-none focus:border-[#B5122A]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#666666] uppercase mb-1.5">
                  Coupon Description
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g. 10% instant checkout discount"
                  className="w-full bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] px-3 py-2 text-xs text-[#252525] focus:bg-white focus:outline-none focus:border-[#B5122A]"
                />
              </div>

              <div className="flex items-center justify-between p-3 rounded-[8px] bg-[#F7F7F7] border border-[#E9E9E9]">
                <span className="text-xs font-semibold text-[#252525]">Active at Checkout</span>
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="w-4 h-4 accent-[#B5122A]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-[6px] bg-[#F7F7F7] border border-[#E9E9E9] text-xs font-semibold text-[#666666] hover:text-[#252525] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-[6px] bg-[#B5122A] hover:bg-[#8F1024] text-xs font-semibold text-white cursor-pointer"
                >
                  Save Coupon
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
