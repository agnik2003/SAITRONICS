import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Trash2, Plus, Minus, ShoppingBag, ArrowLeft, ShieldCheck, Tag, ArrowRight, X } from 'lucide-react';
import { useCartStore } from '@/store/cartStore';
import { useCouponStore } from '@/store/couponStore';
import { ServerCartQuote, useOrderStore } from '@/store/orderStore';
import toast from 'react-hot-toast';

export default function CartPage() {
  const navigate = useNavigate();
  const { items, updateQuantity, removeItem, total, clearCart } = useCartStore();
  const validateCoupon = useCouponStore((state) => state.validateCoupon);
  const quoteCart = useOrderStore((state) => state.quoteCart);

  const [couponInput, setCouponInput] = useState('');
  const [appliedCode, setAppliedCode] = useState<string | undefined>(undefined);
  const [serverQuote, setServerQuote] = useState<ServerCartQuote | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [quoting, setQuoting] = useState(false);

  const fallbackSubtotal = total();

  useEffect(() => {
    if (items.length === 0) {
      setServerQuote(null);
      return;
    }

    let active = true;
    setQuoting(true);
    setQuoteError(null);
    quoteCart({
      items: items.map((i) => ({
        productId: i.product.id,
        variantId: i.variantId,
        selectedColor: i.selectedColor,
        selectedStorage: i.selectedStorage,
        quantity: i.quantity,
      })),
      couponCode: appliedCode,
      fulfillmentType: 'delivery',
    })
      .then((q) => {
        if (active) setServerQuote(q);
      })
      .catch((err) => {
        if (active) {
          setServerQuote(null);
          setQuoteError(err instanceof Error ? err.message : 'Unable to refresh live cart totals');
        }
      })
      .finally(() => {
        if (active) setQuoting(false);
      });

    return () => {
      active = false;
    };
  }, [items, appliedCode, quoteCart]);

  const subtotal = serverQuote ? serverQuote.subtotal : fallbackSubtotal;
  const discountAmount = serverQuote ? serverQuote.discount : 0;
  const shipping = serverQuote ? serverQuote.shipping : subtotal >= 999 ? 0 : 99;
  const grandTotal = serverQuote ? serverQuote.grandTotal : Math.max(0, subtotal - discountAmount + shipping);

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = couponInput.trim().toUpperCase();
    if (!clean) {
      toast.error('Please enter a coupon code');
      return;
    }

    try {
      const res = await validateCoupon(clean, subtotal);
      if (res.valid && res.coupon) {
        setAppliedCode(res.coupon.code);
        toast.success(res.message);
      } else {
        toast.error(res.message);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Coupon check failed');
    }
  };

  if (items.length === 0) {
    return (
      <div className="bg-[#FFFFFF] text-[#252525] min-h-[75vh] flex items-center justify-center py-20 px-4">
        <div className="max-w-md w-full text-center bg-[#F7F7F7] border border-[#E9E9E9] rounded-[10px] p-10">
          <div className="w-16 h-16 bg-white border border-[#E9E9E9] rounded-[8px] flex items-center justify-center mx-auto mb-6 text-[#666666] shadow-sm">
            <ShoppingBag className="w-8 h-8 text-[#B5122A]" />
          </div>
          <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-[#252525] mb-2">
            Your Bag Is Empty
          </h1>
          <p className="text-xs sm:text-sm text-[#666666] mb-8 leading-relaxed font-sans">
            Explore our curated flagship smartphones, spatial acoustics, and high-performance computing hardware.
          </p>
          <Link to="/products" className="btn-primary text-xs font-semibold uppercase tracking-wider py-3.5 px-8 w-full inline-flex justify-center">
            Discover Collection
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[#FFFFFF] text-[#252525] min-h-screen py-10 px-4">
      <div className="container-custom">
        {/* Header */}
        <div className="flex items-center gap-3 mb-8 pb-4 border-b border-[#E9E9E9]">
          <Link to="/products" className="p-2 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[6px] text-[#252525] hover:text-[#B5122A] transition-colors">
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-[#252525]">
            Shopping Bag
          </h1>
          <span className="text-xs font-mono text-[#B5122A] font-bold tabular-nums">
            ({items.reduce((sum, i) => sum + i.quantity, 0)} Items)
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* LEFT: Item List */}
          <div className="lg:col-span-8 space-y-4">
            {quoteError && (
              <div className="p-3.5 rounded-[8px] bg-[#FDECEC] border border-[#C62828]/25 text-xs font-semibold text-[#C62828]">
                {quoteError}
              </div>
            )}
            {items.map((item) => {
              const quoteLine = serverQuote?.items.find(
                (qi) =>
                  qi.productId === item.product.id &&
                  (!item.variantId || !qi.variantId || qi.variantId === item.variantId) &&
                  (!item.selectedStorage || !qi.selectedStorage || qi.selectedStorage === item.selectedStorage)
              );
              const unitPrice = quoteLine?.unitPrice ?? item.product.price;
              const maxStock = quoteLine?.availableStock ?? item.product.stockCount;

              return (
                <div
                  key={`${item.product.id}-${item.selectedColor || 'default'}-${item.selectedStorage || 'std'}`}
                  className="bg-white border border-[#E9E9E9] rounded-[8px] p-4 sm:p-6 flex flex-col sm:flex-row gap-5 items-center justify-between shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
                >
                  <div className="flex items-center gap-4 w-full sm:w-auto">
                    <div className="relative w-20 h-20 sm:w-24 sm:h-24 bg-[#FAFAFA] border border-[#EEEEEE] rounded-[8px] overflow-hidden flex-shrink-0 p-2">
                      <img
                        src={item.product.images?.[0]?.url || '/products/apple/iphone-15-pro-max/front.webp'}
                        alt={item.product.name}
                        className="absolute inset-0 w-full h-full object-contain p-1"
                      />
                    </div>
                    <div>
                      <span className="text-[11px] text-[#B5122A] font-bold uppercase tracking-wider">{item.product.brand}</span>
                      <h3 className="font-heading font-bold text-sm sm:text-base text-[#252525] mt-0.5">
                        {item.product.name}
                      </h3>
                      {(item.selectedColor || item.selectedStorage) && (
                        <p className="text-xs text-[#666666] mt-1 font-sans">
                          {[item.selectedStorage, item.selectedColor].filter(Boolean).join(' • ')}
                        </p>
                      )}
                      <p className="font-heading font-bold text-sm text-[#B5122A] mt-1 sm:hidden tabular-nums">
                        ₹{(unitPrice * item.quantity).toLocaleString('en-IN')}
                      </p>
                    </div>
                  </div>

                  {/* Quantity Controls & Total */}
                  <div className="flex items-center justify-between w-full sm:w-auto sm:gap-6 pt-3 sm:pt-0 border-t border-[#EEEEEE] sm:border-0">
                    <div className="flex items-center bg-[#F7F7F7] border border-[#E9E9E9] rounded-[6px] overflow-hidden">
                      <button
                        type="button"
                        onClick={() =>
                          updateQuantity(
                            item.product.id,
                            item.quantity - 1,
                            maxStock,
                            item.selectedColor,
                            item.selectedStorage
                          )
                        }
                        className="w-8 h-8 flex items-center justify-center text-[#666666] hover:text-[#252525] cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-8 h-8 flex items-center justify-center text-xs font-bold text-[#252525] bg-white border-x border-[#E9E9E9] tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateQuantity(
                            item.product.id,
                            item.quantity + 1,
                            maxStock,
                            item.selectedColor,
                            item.selectedStorage
                          )
                        }
                        className="w-8 h-8 flex items-center justify-center text-[#666666] hover:text-[#252525] cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>

                    <div className="hidden sm:block text-right">
                      <p className="font-heading font-bold text-base text-[#252525] tabular-nums">
                        ₹{(unitPrice * item.quantity).toLocaleString('en-IN')}
                      </p>
                      <span className="text-[11px] text-[#666666] tabular-nums">₹{unitPrice.toLocaleString('en-IN')} each</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        removeItem(item.product.id, item.selectedColor, item.selectedStorage);
                        toast.success('Item removed');
                      }}
                      className="p-2 text-[#858585] hover:text-[#B5122A] transition-colors cursor-pointer"
                      aria-label="Remove item"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}

            <div className="flex items-center justify-between pt-2">
              <Link to="/products" className="text-xs font-semibold text-[#666666] hover:text-[#B5122A] flex items-center gap-1.5">
                <ArrowLeft className="w-3.5 h-3.5" /> Continue Shopping
              </Link>
              <button
                type="button"
                onClick={() => {
                  clearCart();
                  toast.success('Bag cleared');
                }}
                className="text-xs font-semibold text-[#B5122A] hover:underline cursor-pointer"
              >
                Clear Entire Bag
              </button>
            </div>
          </div>

          {/* RIGHT: Server-Verified Order Summary */}
          <div className="lg:col-span-4">
            <div className="bg-[#F7F7F7] border border-[#E9E9E9] rounded-[10px] p-6 sm:p-7 sticky top-24 space-y-6">
              <h2 className="font-heading text-lg font-bold text-[#252525] pb-3 border-b border-[#E9E9E9]">
                Order Summary
              </h2>

              <form onSubmit={handleApplyCoupon} className="space-y-2">
                <label className="text-[11px] font-bold text-[#666666] block uppercase tracking-wider">Have a promo code?</label>
                {appliedCode ? (
                  <div className="flex items-center justify-between px-3 py-2 rounded-[6px] bg-[#E8F5EC] border border-[#198754]/25 text-xs text-[#198754] font-semibold">
                    <span className="flex items-center gap-1.5 font-mono">
                      <Tag className="w-3.5 h-3.5" /> {appliedCode}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setAppliedCode(undefined);
                        setCouponInput('');
                      }}
                      className="text-[#C62828] hover:underline cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="e.g. WELCOME10"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      className="flex-1 px-3 py-2 bg-white border border-[#E9E9E9] rounded-[6px] text-xs text-[#252525] uppercase placeholder-[#858585] focus:outline-none focus:border-[#B5122A]"
                    />
                    <button type="submit" className="px-4 py-2 bg-[#252525] hover:bg-[#B5122A] text-white text-xs font-semibold rounded-[6px] transition-colors cursor-pointer">
                      Apply
                    </button>
                  </div>
                )}
              </form>

              <div className="space-y-3 text-xs pt-2">
                <div className="flex justify-between text-[#666666]">
                  <span>Subtotal</span>
                  <span className="font-bold text-[#252525] tabular-nums">₹{subtotal.toLocaleString('en-IN')}</span>
                </div>

                {discountAmount > 0 && (
                  <div className="flex justify-between text-[#198754] font-semibold">
                    <span>Discount ({appliedCode})</span>
                    <span className="tabular-nums">-₹{discountAmount.toLocaleString('en-IN')}</span>
                  </div>
                )}

                {serverQuote && serverQuote.gstRatePercent > 0 && (
                  <div className="flex justify-between text-[#666666]">
                    <span>
                      GST ({serverQuote.gstRatePercent}%{serverQuote.gstInclusive ? ' incl.' : ''})
                    </span>
                    <span className="font-medium text-[#252525] tabular-nums">
                      ₹{serverQuote.gstAmount.toLocaleString('en-IN')}
                    </span>
                  </div>
                )}

                <div className="flex justify-between text-[#666666]">
                  <span>Standard Insured Delivery</span>
                  <span className="text-[#198754] font-bold tabular-nums">
                    {shipping === 0 ? 'FREE' : `₹${shipping}`}
                  </span>
                </div>

                <div className="pt-4 border-t border-[#E9E9E9] flex justify-between items-baseline">
                  <span className="font-heading text-sm font-bold text-[#252525]">
                    {quoting ? 'Updating Total...' : 'Estimated Total'}
                  </span>
                  <span className="font-heading text-2xl font-extrabold text-[#B5122A] tabular-nums">
                    ₹{grandTotal.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => navigate(appliedCode ? `/checkout?coupon=${encodeURIComponent(appliedCode)}` : '/checkout')}
                className="w-full btn-primary py-3.5 text-xs font-semibold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
              >
                Proceed To Checkout <ArrowRight className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-2 text-[11px] text-[#666666] justify-center pt-1">
                <ShieldCheck className="w-4 h-4 text-[#B5122A]" />
                <span>Server-verified pricing &amp; official GST billing</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
