import { Link } from 'react-router-dom';
import { ArrowLeft, BadgeIndianRupee, CheckCircle2, Receipt, ShieldCheck, Truck } from 'lucide-react';
import { useStoreSettingsStore } from '@/store/storeSettingsStore';

export default function PricingDetailsPage() {
  const settings = useStoreSettingsStore((state) => state.settings);
  const storeName = settings.storeName || 'Saitronics';
  const supportEmail = settings.email || 'support@saitronics.com';
  const supportPhone = settings.phone || '09831250575';
  const fullAddress =
    [settings.address, settings.city, settings.state, settings.pincode].filter(Boolean).join(', ') ||
    '58/3, New GT Road, Near College Bus Stop, Uttarpara, West Bengal, 712258';

  const gstRate = settings.gst?.ratePercent ?? 18;
  const gstInclusive = settings.gst?.priceInclusive ?? true;

  return (
    <div className="bg-[#FFFFFF] text-[#252525] min-h-screen py-10 px-4">
      <div className="container-custom max-w-4xl">
        {/* Header */}
        <div className="flex items-center gap-3 mb-8 pb-4 border-b border-[#E9E9E9]">
          <Link
            to="/"
            className="p-2 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[6px] text-[#252525] hover:text-[#B5122A] transition-colors"
            aria-label="Back to home"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-[#252525]">
              Pricing Details &amp; Fee Transparency
            </h1>
            <p className="text-xs font-semibold text-[#555555] mt-0.5 font-sans">
              Clear INR pricing, GST billing, shipping charges, and payment gateway disclosures at {storeName}
            </p>
          </div>
        </div>

        <div className="space-y-6 font-sans text-sm leading-relaxed text-[#333333]">
          <div className="bg-white border border-[#E9E9E9] rounded-[10px] p-6 sm:p-8 space-y-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            {/* Key Highlights */}
            <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-[#F7F7F7] border border-[#E9E9E9] rounded-[8px] p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-[#B5122A]">
                  <BadgeIndianRupee className="w-4 h-4" />
                  <h2 className="font-heading text-sm font-extrabold text-[#252525]">
                    Currency: INR (₹)
                  </h2>
                </div>
                <p className="text-xs text-[#444444] font-medium">
                  All devices and accessories are billed strictly in <strong>Indian Rupees (INR)</strong>.
                </p>
              </div>

              <div className="bg-[#F7F7F7] border border-[#E9E9E9] rounded-[8px] p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-[#B5122A]">
                  <Receipt className="w-4 h-4" />
                  <h2 className="font-heading text-sm font-extrabold text-[#252525]">
                    GST Tax Invoice
                  </h2>
                </div>
                <p className="text-xs text-[#444444] font-medium">
                  Prices are <strong>{gstInclusive ? 'inclusive of GST' : `exclusive of ${gstRate}% GST`}</strong> with official tax invoices generated per order.
                </p>
              </div>

              <div className="bg-[#F7F7F7] border border-[#E9E9E9] rounded-[8px] p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-[#B5122A]">
                  <Truck className="w-4 h-4" />
                  <h2 className="font-heading text-sm font-extrabold text-[#252525]">
                    Flat Transparent Shipping
                  </h2>
                </div>
                <p className="text-xs text-[#444444] font-medium">
                  <strong>₹0 Free Pickup</strong> &amp; free local delivery on orders <strong>₹999+</strong>; <strong>₹99</strong> below ₹999.
                </p>
              </div>
            </section>

            <section className="space-y-2">
              <h2 className="font-heading text-base font-extrabold text-[#252525]">
                1. Product Pricing &amp; Variants
              </h2>
              <p>
                <strong>{storeName} (Saitronics Retail Pvt Ltd)</strong> displays exact selling prices and comparative Manufacturer&apos;s Suggested Retail Price (MRP) where applicable in <strong>Indian Rupees (INR / ₹)</strong> across product listings, detail pages, shopping cart, and checkout summary.
              </p>
              <ul className="list-disc pl-5 space-y-1.5 text-[#444444]">
                <li>
                  <strong>Variant-Specific Pricing:</strong> Different storage capacities, RAM tiers, or special editions of a device display updated real-time INR pricing before adding to cart.
                </li>
                <li>
                  <strong>Typical Product Price Range:</strong> Consumer electronics, smartphones, audio gear, wearables, and accessories listed in our catalogue generally range from <strong>₹499 to ₹2,49,999</strong> depending on category and brand.
                </li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="font-heading text-base font-extrabold text-[#252525]">
                2. Taxes, GST &amp; Invoice Breakdown
              </h2>
              <p>
                Applicable <strong>Goods &amp; Services Tax (GST at {gstRate}%)</strong> is computed on our backend server cleanly and shown inside your order breakdown.{' '}
                {gstInclusive
                  ? 'Displayed retail prices already include applicable GST so there are no surprise tax markups at checkout.'
                  : 'Applicable GST is itemized explicitly prior to final payment authorization.'}{' '}
                {settings.gst?.gstin ? (
                  <>
                    Store <strong>GSTIN: <span className="font-mono">{settings.gst.gstin}</span></strong>.
                  </>
                ) : null}
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-heading text-base font-extrabold text-[#252525]">
                3. Shipping Charges &amp; Promotional Discounts
              </h2>
              <ul className="list-disc pl-5 space-y-1.5 text-[#444444]">
                <li>
                  <strong>Showroom Pickup:</strong> Always <strong>FREE (₹0)</strong> at our Uttarpara showroom.
                </li>
                <li>
                  <strong>Eligible Local Delivery (₹999 and above after discounts):</strong> <strong>FREE (₹0)</strong>.
                </li>
                <li>
                  <strong>Eligible Local Delivery (Below ₹999 after discounts):</strong> <strong>₹99 flat delivery charge</strong>.
                </li>
                <li>
                  <strong>Coupons &amp; Discounts:</strong> Any valid promotional discount code is validated server-side and deducted transparently prior to final Razorpay payment creation.
                </li>
              </ul>
            </section>

            <section className="bg-[#FAFAFA] border border-[#E9E9E9] rounded-[8px] p-5 space-y-2">
              <div className="flex items-center gap-2 text-[#B5122A]">
                <ShieldCheck className="w-4 h-4 flex-shrink-0" />
                <h2 className="font-heading text-base font-extrabold text-[#252525]">
                  4. Zero Hidden Payment Gateway Surcharges
                </h2>
              </div>
              <p className="text-xs text-[#444444]">
                <strong>{storeName} does not add hidden convenience fees or extra surcharges</strong> on UPI, Debit/Credit Cards, NetBanking, or Wallet transactions processed through <strong>Razorpay</strong>. The exact Grand Total displayed in your Checkout Order Summary is the exact final INR amount charged.
              </p>
              <div className="flex flex-wrap gap-4 pt-1 text-xs font-bold text-[#252525]">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#198754]" /> Exact Checkout Quote
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#198754]" /> Server-Verified Totals
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#198754]" /> Instant Digital Receipt
                </span>
              </div>
            </section>

            <section className="space-y-2 border-t border-[#EEEEEE] pt-4 text-xs text-[#444444]">
              <p>
                <strong>Merchant Legal Entity:</strong> {storeName} (<strong>Saitronics Retail Pvt Ltd</strong>)
                <br />
                <strong>Billing Support Email:</strong>{' '}
                <a href={`mailto:${supportEmail}`} className="text-[#B5122A] font-bold hover:underline">
                  {supportEmail}
                </a>
                {' • '}
                <strong>Phone:</strong>{' '}
                <a href={`tel:${supportPhone}`} className="text-[#B5122A] font-bold hover:underline tabular-nums">
                  {supportPhone}
                </a>
                <br />
                <strong>Address:</strong> {fullAddress}
              </p>
              <div className="pt-2">
                <Link to="/products" className="btn-primary text-xs">
                  Browse Live Catalogue &amp; Prices
                </Link>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
