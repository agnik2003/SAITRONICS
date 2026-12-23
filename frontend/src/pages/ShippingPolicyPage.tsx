import { Link } from 'react-router-dom';
import { ArrowLeft, Truck, Store } from 'lucide-react';
import { useStoreSettingsStore } from '@/store/storeSettingsStore';

export default function ShippingPolicyPage() {
  const settings = useStoreSettingsStore((state) => state.settings);
  const storeName = settings.storeName || 'Saitronics';
  const radiusKm = settings.deliveryRadiusKm || 10;
  const fullAddress =
    [settings.address, settings.city, settings.state, settings.pincode].filter(Boolean).join(', ') ||
    '58/3, New GT Road, Near College Bus Stop, Uttarpara, West Bengal, 712258';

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
              Shipping &amp; Delivery Policy
            </h1>
            <p className="text-xs text-[#666666] mt-0.5 font-sans">
              Home delivery coverage, charges, and showroom pickup at {storeName}
            </p>
          </div>
        </div>

        <div className="space-y-6 font-sans text-sm leading-relaxed text-[#444444]">
          <div className="bg-white border border-[#E9E9E9] rounded-[10px] p-6 sm:p-8 space-y-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="bg-[#F7F7F7] border border-[#E9E9E9] rounded-[8px] p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-[#B5122A]">
                  <Truck className="w-4 h-4" />
                  <h2 className="font-heading text-sm font-bold text-[#252525]">Home Delivery</h2>
                </div>
                <p className="text-xs text-[#555555]">
                  Available within our standard <strong>{radiusKm} km</strong> radius from our {settings.city || 'Uttarpara'} showroom, verified during checkout.
                </p>
              </div>
              <div className="bg-[#F7F7F7] border border-[#E9E9E9] rounded-[8px] p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-[#B5122A]">
                  <Store className="w-4 h-4" />
                  <h2 className="font-heading text-sm font-bold text-[#252525]">Free Showroom Pickup</h2>
                </div>
                <p className="text-xs text-[#555555]">
                  Collect your order directly from our showroom at ₹0 shipping charge during operating hours.
                </p>
              </div>
            </section>

            <section className="space-y-2">
              <h2 className="font-heading text-base font-bold text-[#252525]">
                1. Delivery Charges
              </h2>
              <ul className="list-disc pl-5 space-y-1.5 text-[#555555]">
                <li><strong>Showroom Pickup:</strong> FREE (₹0).</li>
                <li><strong>Eligible Home Delivery (Orders ₹999 and above after discounts):</strong> FREE (₹0).</li>
                <li><strong>Eligible Home Delivery (Orders below ₹999 after discounts):</strong> ₹99 flat shipping charge.</li>
              </ul>
              <p className="text-xs text-[#666666]">
                Exact shipping charges are calculated server-side and displayed in your checkout summary before payment.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-heading text-base font-bold text-[#252525]">
                2. Delivery Radius &amp; Out-of-Radius Requests
              </h2>
              <p>
                During checkout, customers selecting Home Delivery can verify their delivery address or live GPS location against our showroom&apos;s {radiusKm} km standard delivery radius.
              </p>
              <p>
                For addresses outside the {radiusKm} km radius, customers may optionally tick &ldquo;Request Delivery Approval&rdquo; or switch to Free Showroom Pickup. Out-of-radius delivery requests are reviewed by our showroom team before approval and payment collection.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-heading text-base font-bold text-[#252525]">
                3. Order Tracking &amp; Dispatch
              </h2>
              <p>
                Confirmed orders and status updates can be tracked under{' '}
                <Link to="/my-orders" className="text-[#B5122A] font-semibold hover:underline">
                  My Orders
                </Link>{' '}
                and via email notifications sent to your registered email address. For courier/tracking details or urgent delivery inquiries, please contact our showroom directly.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-heading text-base font-bold text-[#252525]">
                4. Showroom Pickup Location &amp; Support
              </h2>
              <p className="text-xs text-[#555555]">
                <strong>Address:</strong> {fullAddress}
                <br />
                <strong>Hours:</strong> {settings.hours || 'Monday – Sunday: 10:30 AM – 9:00 PM'}
                <br />
                <strong>Phone:</strong>{' '}
                <a href={`tel:${settings.phone || '09831250575'}`} className="text-[#B5122A] font-semibold hover:underline tabular-nums">
                  {settings.phone || '09831250575'}
                </a>
                <br />
                <strong>Email:</strong>{' '}
                <a href={`mailto:${settings.email || 'support@saitronics.com'}`} className="text-[#B5122A] font-semibold hover:underline">
                  {settings.email || 'support@saitronics.com'}
                </a>
              </p>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
