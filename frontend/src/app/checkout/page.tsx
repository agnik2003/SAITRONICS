'use client';

import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft, Truck, Lock, CreditCard,
  Smartphone, Building, Tag, CheckCircle2
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useCartStore } from '@/store/cartStore';
import { useOrderStore } from '@/store/orderStore';
import { useProductStore } from '@/store/productStore';
import { useCouponStore } from '@/store/couponStore';
import { useCustomerStore } from '@/store/customerStore';
import { Order } from '@/types';

export default function CheckoutPage() {
  const router = useRouter();
  const { items, total, clearCart } = useCartStore();
  const addOrder = useOrderStore((state) => state.addOrder);
  const adjustStock = useProductStore((state) => state.adjustStock);
  const validateCoupon = useCouponStore((state) => state.validateCoupon);
  const incrementCouponUsage = useCouponStore((state) => state.incrementCouponUsage);
  const recordOrderForCustomer = useCustomerStore((state) => state.recordOrderForCustomer);

  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    address: '',
    city: 'Kolkata',
    state: 'West Bengal',
    pincode: '700001',
    paymentMethod: 'upi' as 'cod' | 'upi' | 'card'
  });

  const [isSubmitting, setIsSubmitting] = useState(false);

  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discount: number; note: string } | null>(null);

  const subtotal = total();
  const discount = appliedCoupon ? appliedCoupon.discount : 0;
  const shipping = subtotal > 15000 ? 0 : 499;
  const grandTotal = Math.max(0, subtotal - discount + shipping);

  if (items.length === 0) {
    return (
      <div className="bg-[#FFFFFF] text-[#252525] min-h-[70vh] flex items-center justify-center py-20 px-4">
        <div className="max-w-md w-full text-center space-y-4 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[10px] p-10">
          <h2 className="font-heading text-2xl font-bold text-[#252525]">Your Shopping Bag is Empty</h2>
          <p className="text-xs text-[#666666]">
            Browse our verified collection to select flagship electronics.
          </p>
          <Link href="/products" className="btn-primary inline-block text-xs uppercase tracking-wider py-3 px-6">
            Explore Collection →
          </Link>
        </div>
      </div>
    );
  }

  const handleApplyCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    if (!couponInput.trim()) {
      toast.error('Please enter a coupon code');
      return;
    }

    const result = validateCoupon(couponInput, subtotal);
    if (result.valid) {
      setAppliedCoupon({
        code: result.coupon!.code,
        discount: result.discountAmount,
        note: result.message
      });
      toast.success(result.message);
    } else {
      toast.error(result.message);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponInput('');
    toast('Coupon removed');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.firstName || !formData.phone || !formData.address) {
      toast.error('Please complete all required shipping fields');
      return;
    }

    setIsSubmitting(true);

    const orderId = `ST-${Math.floor(100000 + Math.random() * 900000)}`;
    const newOrder: Order = {
      id: orderId,
      date: new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
      customerName: `${formData.firstName} ${formData.lastName}`.trim(),
      customerEmail: formData.email,
      customerPhone: formData.phone,
      shippingAddress: `${formData.address}, ${formData.city}, ${formData.state} - ${formData.pincode}`,
      items: [...items],
      total: subtotal,
      discount: discount,
      couponCode: appliedCoupon?.code,
      shipping: shipping,
      grandTotal: grandTotal,
      status: 'placed',
      paymentMethod: formData.paymentMethod,
      isNew: true,
      timeline: [
        {
          id: `t-${Date.now()}`,
          date: new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          status: 'placed',
          title: 'Order Received',
          description: `Authorized via ${formData.paymentMethod.toUpperCase()} (Online Store Checkout)`
        }
      ]
    };

    items.forEach((item) => {
      adjustStock(item.product.id, -item.quantity, 'Order Placed', `Decremented for Order #${orderId}`);
    });

    if (appliedCoupon) {
      incrementCouponUsage(appliedCoupon.code);
    }

    addOrder(newOrder);
    recordOrderForCustomer(newOrder);

    try {
      sessionStorage.setItem('latest-order', JSON.stringify(newOrder));
    } catch {}

    setTimeout(() => {
      clearCart();
      setIsSubmitting(false);
      router.push(`/order-success?id=${orderId}`);
    }, 800);
  };

  return (
    <div className="bg-[#FFFFFF] text-[#252525] min-h-screen py-10 px-4">
      <div className="container-custom">

        {/* Header */}
        <div className="flex items-center gap-3 mb-8 pb-4 border-b border-[#E9E9E9]">
          <Link href="/cart" className="p-2 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[6px] text-[#252525] hover:text-[#B5122A] transition-colors">
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-[#252525]">
            Secure Checkout
          </h1>
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10">

          {/* LEFT: Shipping & Payment Form */}
          <div className="lg:col-span-7 space-y-6">

            {/* Step 1: Delivery Info */}
            <div className="bg-white border border-[#E9E9E9] rounded-[10px] p-6 sm:p-8 space-y-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
              <h2 className="font-heading text-lg font-bold text-[#252525] flex items-center gap-2 pb-3 border-b border-[#EEEEEE]">
                <Truck className="w-4 h-4 text-[#B5122A]" /> 1. Showroom Delivery Destination
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="text-[#666666] font-semibold block mb-1">First Name *</label>
                  <input
                    type="text"
                    required
                    value={formData.firstName}
                    onChange={e => setFormData({ ...formData, firstName: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] text-[#252525] focus:bg-white focus:border-[#B5122A] focus:ring-2 focus:ring-[#B5122A]/15 outline-none"
                    placeholder="e.g. Marcus"
                  />
                </div>
                <div>
                  <label className="text-[#666666] font-semibold block mb-1">Last Name</label>
                  <input
                    type="text"
                    value={formData.lastName}
                    onChange={e => setFormData({ ...formData, lastName: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] text-[#252525] focus:bg-white focus:border-[#B5122A] focus:ring-2 focus:ring-[#B5122A]/15 outline-none"
                    placeholder="e.g. Arilius"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="text-[#666666] font-semibold block mb-1">Phone Number (Required for dispatch) *</label>
                  <input
                    type="tel"
                    required
                    value={formData.phone}
                    onChange={e => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] text-[#252525] focus:bg-white focus:border-[#B5122A] focus:ring-2 focus:ring-[#B5122A]/15 outline-none font-mono"
                    placeholder="e.g. 09831250575"
                  />
                </div>
                <div>
                  <label className="text-[#666666] font-semibold block mb-1">Email (Order Receipt)</label>
                  <input
                    type="email"
                    value={formData.email}
                    onChange={e => setFormData({ ...formData, email: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] text-[#252525] focus:bg-white focus:border-[#B5122A] focus:ring-2 focus:ring-[#B5122A]/15 outline-none"
                    placeholder="marcus@example.com"
                  />
                </div>
              </div>

              <div className="text-xs">
                <label className="text-[#666666] font-semibold block mb-1">Delivery Street Address / Showroom Pickup Note *</label>
                <textarea
                  required
                  rows={2}
                  value={formData.address}
                  onChange={e => setFormData({ ...formData, address: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] text-[#252525] focus:bg-white focus:border-[#B5122A] focus:ring-2 focus:ring-[#B5122A]/15 outline-none"
                  placeholder="Apartment, building, street, or write 'Store Pickup in Uttarpara'"
                />
              </div>

              <div className="grid grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="text-[#666666] font-semibold block mb-1">City</label>
                  <input
                    type="text"
                    value={formData.city}
                    onChange={e => setFormData({ ...formData, city: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] text-[#252525] focus:bg-white focus:border-[#B5122A] outline-none"
                  />
                </div>
                <div>
                  <label className="text-[#666666] font-semibold block mb-1">State</label>
                  <input
                    type="text"
                    value={formData.state}
                    onChange={e => setFormData({ ...formData, state: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] text-[#252525] focus:bg-white focus:border-[#B5122A] outline-none"
                  />
                </div>
                <div>
                  <label className="text-[#666666] font-semibold block mb-1">PIN Code</label>
                  <input
                    type="text"
                    value={formData.pincode}
                    onChange={e => setFormData({ ...formData, pincode: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] text-[#252525] focus:bg-white focus:border-[#B5122A] outline-none font-mono"
                  />
                </div>
              </div>
            </div>

            {/* Step 2: Payment Method */}
            <div className="bg-white border border-[#E9E9E9] rounded-[10px] p-6 sm:p-8 space-y-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
              <h2 className="font-heading text-lg font-bold text-[#252525] flex items-center gap-2 pb-3 border-b border-[#EEEEEE]">
                <CreditCard className="w-4 h-4 text-[#B5122A]" /> 2. Payment Method
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {[
                  { id: 'upi', name: 'Instant UPI / QR', desc: 'Google Pay, PhonePe, Paytm', icon: Smartphone },
                  { id: 'card', name: 'Credit / Debit Card', desc: 'Visa, Mastercard, RuPay', icon: CreditCard },
                  { id: 'cod', name: 'Cash On Delivery', desc: 'Verify before payment', icon: Building },
                ].map(m => (
                  <label
                    key={m.id}
                    className={`p-4 rounded-[8px] border cursor-pointer transition-all flex flex-col justify-between ${
                      formData.paymentMethod === m.id
                        ? 'bg-[#FFF1F2] border-[#B5122A] text-[#252525] ring-1 ring-[#B5122A]/20'
                        : 'bg-[#FAFAFA] border-[#E9E9E9] text-[#666666] hover:border-[#252525]/30'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <m.icon className="w-5 h-5 text-[#B5122A]" />
                      <input
                        type="radio"
                        name="paymentMethod"
                        value={m.id}
                        checked={formData.paymentMethod === m.id}
                        onChange={() => setFormData({ ...formData, paymentMethod: m.id as 'upi' | 'card' | 'cod' })}
                        className="accent-[#B5122A]"
                      />
                    </div>
                    <div>
                      <p className="font-bold text-xs text-[#252525]">{m.name}</p>
                      <p className="text-[11px] text-[#666666] mt-0.5">{m.desc}</p>
                    </div>
                  </label>
                ))}
              </div>
            </div>
          </div>

          {/* RIGHT: Order Summary & Coupon Module */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-[#F7F7F7] border border-[#E9E9E9] rounded-[10px] p-6 sm:p-7 sticky top-24 space-y-6">
              <h2 className="font-heading text-lg font-bold text-[#252525] pb-3 border-b border-[#E9E9E9]">
                Order Review ({items.length} items)
              </h2>

              {/* Items List */}
              <div className="space-y-3 max-h-60 overflow-y-auto scrollbar-hide pr-1">
                {items.map(item => (
                  <div key={`${item.product.id}-${item.selectedColor}-${item.selectedStorage}`} className="flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-3">
                      <div className="relative w-12 h-12 rounded-[6px] bg-white border border-[#E9E9E9] overflow-hidden flex-shrink-0 p-1">
                        <Image src={item.product.images[0]?.url || '/products/huawei/mate-70-rs/front.webp'} alt={item.product.name} fill className="object-contain" unoptimized />
                      </div>
                      <div>
                        <p className="font-bold text-[#252525] line-clamp-1">{item.product.name}</p>
                        <p className="text-[11px] text-[#666666]">
                          Qty: {item.quantity} {item.selectedStorage ? `• ${item.selectedStorage}` : ''} {item.selectedColor ? `• ${item.selectedColor}` : ''}
                        </p>
                      </div>
                    </div>
                    <span className="font-bold text-[#252525] tabular-nums">
                      ₹{(item.product.price * item.quantity).toLocaleString('en-IN')}
                    </span>
                  </div>
                ))}
              </div>

              {/* Coupon Redemption Section */}
              <div className="pt-4 border-t border-[#E9E9E9]">
                <label className="text-[11px] font-bold uppercase tracking-wider text-[#666666] mb-2 flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-[#B5122A]" /> Have a Promotional Code?
                </label>

                {!appliedCoupon ? (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={couponInput}
                      onChange={e => setCouponInput(e.target.value.toUpperCase())}
                      placeholder="e.g. WELCOME10, FLAGSHIP5000"
                      className="flex-1 px-3 py-2 bg-white border border-[#E9E9E9] rounded-[6px] text-xs font-mono uppercase text-[#252525] focus:border-[#B5122A] outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleApplyCoupon}
                      className="px-4 py-2 bg-[#252525] hover:bg-[#B5122A] text-xs font-semibold text-white rounded-[6px] transition-colors cursor-pointer"
                    >
                      Apply
                    </button>
                  </div>
                ) : (
                  <div className="p-3 rounded-[6px] bg-[#E8F5EC] border border-[#198754]/25 flex items-center justify-between text-xs">
                    <div>
                      <p className="font-mono font-bold text-[#198754] flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4" /> {appliedCoupon.code}
                      </p>
                      <p className="text-[11px] text-[#198754] mt-0.5">Discount: ₹{appliedCoupon.discount.toLocaleString('en-IN')}</p>
                    </div>
                    <button
                      type="button"
                      onClick={handleRemoveCoupon}
                      className="text-[11px] text-[#C62828] hover:underline font-bold cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                )}
              </div>

              {/* Cost Summary */}
              <div className="pt-4 border-t border-[#E9E9E9] space-y-2 text-xs">
                <div className="flex justify-between text-[#666666]">
                  <span>Subtotal</span>
                  <span className="font-bold text-[#252525] tabular-nums">₹{subtotal.toLocaleString('en-IN')}</span>
                </div>
                {appliedCoupon && (
                  <div className="flex justify-between text-[#198754]">
                    <span>Coupon Savings ({appliedCoupon.code})</span>
                    <span className="font-bold tabular-nums">-₹{appliedCoupon.discount.toLocaleString('en-IN')}</span>
                  </div>
                )}
                <div className="flex justify-between text-[#666666]">
                  <span>Insured Express Delivery</span>
                  <span className="text-[#198754] font-bold tabular-nums">{shipping === 0 ? 'FREE' : `₹${shipping}`}</span>
                </div>
                <div className="pt-3 border-t border-[#E9E9E9] flex justify-between items-baseline">
                  <span className="font-heading text-sm font-bold text-[#252525]">Grand Total</span>
                  <span className="font-heading text-2xl font-extrabold text-[#B5122A] tabular-nums">
                    ₹{grandTotal.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full btn-primary py-3.5 text-xs font-semibold uppercase tracking-wider disabled:opacity-50 cursor-pointer"
              >
                {isSubmitting ? 'Securing Your Order...' : 'Place Order Now'}
              </button>

              <div className="text-[11px] text-[#666666] text-center space-y-1">
                <p className="flex items-center justify-center gap-1.5 text-[#252525] font-medium">
                  <Lock className="w-3.5 h-3.5 text-[#B5122A]" /> 256-Bit SSL Encrypted Transaction
                </p>
                <p>Authentic factory-sealed shipment from Uttarpara showroom.</p>
              </div>
            </div>
          </div>

        </form>
      </div>
    </div>
  );
}
