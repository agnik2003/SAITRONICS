import { Link } from 'react-router-dom';
import { ArrowLeft, Truck, Store, Clock } from 'lucide-react';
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
            <p className="text-xs font-semibold text-[#555555] mt-0.5 font-sans">
              Last Updated: December 2026 &bull; Dispatch timelines (<strong>1–3 business days</strong> local), shipping fees &amp; showroom pickup at <strong>{storeName}</strong>
            </p>
          </div>
        </div>

        <div className="space-y-6 font-sans text-sm leading-relaxed text-[#333333]">
          <div className="bg-white border border-[#E9E9E9] rounded-[10px] p-6 sm:p-8 space-y-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-[#F7F7F7] border border-[#E9E9E9] rounded-[8px] p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-[#B5122A]">
                  <Truck className="w-4 h-4" />
                  <h2 className="font-heading text-sm font-extrabold text-[#252525]">Home Delivery</h2>
                </div>
                <p className="text-xs text-[#444444]">
                  Delivered in <strong>1–3 business days</strong> within our <strong>{radiusKm} km</strong> {settings.city || 'Uttarpara'} showroom radius.
                </p>
              </div>
              <div className="bg-[#F7F7F7] border border-[#E9E9E9] rounded-[8px] p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-[#B5122A]">
                  <Store className="w-4 h-4" />
                  <h2 className="font-heading text-sm font-extrabold text-[#252525]">Showroom Pickup</h2>
                </div>
                <p className="text-xs text-[#444444]">
                  Ready for collection within <strong>2–4 hours</strong> of order confirmation at <strong>₹0 shipping charge</strong>.
                </p>
              </div>
              <div className="bg-[#F7F7F7] border border-[#E9E9E9] rounded-[8px] p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-[#B5122A]">
                  <Clock className="w-4 h-4" />
                  <h2 className="font-heading text-sm font-extrabold text-[#252525]">Dispatch Window</h2>
                </div>
                <p className="text-xs text-[#444444]">
                  Confirmed orders are packed and dispatched within <strong>24 hours (1 business day)</strong>.
                </p>
              </div>
            </section>

            <section className="space-y-2">
              <h2 className="font-heading text-base font-extrabold text-[#252525]">
                1. Delivery Timelines &amp; Coverage
              </h2>
              <ul className="list-disc pl-5 space-y-1.5 text-[#444444]">
                <li>
                  <strong>Standard Local Home Delivery (within {radiusKm} km of showroom):</strong> Packed within <strong>24 hours</strong> of payment confirmation and delivered within <strong>1–3 business days</strong>.
                </li>
                <li>
                  <strong>Approved Out-of-Radius Deliveries (beyond {radiusKm} km):</strong> Delivered via insured courier within <strong>3–7 business days</strong> following showroom team approval.
                </li>
                <li>
                  <strong>Showroom Pickup:</strong> Generally ready within <strong>2–4 hours</strong> during store hours ({settings.hours || 'Monday – Sunday: 10:30 AM – 9:00 PM'}).
                </li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="font-heading text-base font-extrabold text-[#252525]">
                2. Shipping &amp; Handling Charges
              </h2>
              <ul className="list-disc pl-5 space-y-1.5 text-[#444444]">
                <li><strong>Showroom Pickup:</strong> <strong>FREE (₹0)</strong> on all orders.</li>
                <li><strong>Home Delivery (Orders ₹999 and above after discounts):</strong> <strong>FREE (₹0)</strong>.</li>
                <li><strong>Home Delivery (Orders below ₹999 after discounts):</strong> <strong>₹99 flat delivery charge</strong>.</li>
              </ul>
              <p className="text-xs text-[#555555]">
                Exact shipping charges are calculated server-side and displayed transparently in Checkout before Razorpay payment.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-heading text-base font-extrabold text-[#252525]">
                3. Order Tracking, Confirmation &amp; Support
              </h2>
              <p>
                Upon order confirmation, email notifications are dispatched to your registered email address and live fulfillment progress can be tracked anytime under{' '}
                <Link to="/my-orders" className="text-[#B5122A] font-bold hover:underline">
                  My Orders
                </Link>
                . All packages are tamper-evident sealed prior to dispatch.
              </p>
            </section>

            <section className="space-y-2 border-t border-[#EEEEEE] pt-4">
              <h2 className="font-heading text-base font-extrabold text-[#252525]">
                4. Showroom Pickup Address &amp; Dispatch Desk
              </h2>
              <p className="text-xs text-[#444444]">
                <strong>Business:</strong> {storeName} (Saitronics Retail Pvt Ltd)
                <br />
                <strong>Address:</strong> {fullAddress}
                <br />
                <strong>Operating Hours:</strong> {settings.hours || 'Monday – Sunday: 10:30 AM – 9:00 PM'}
                <br />
                <strong>Phone:</strong>{' '}
                <a href={`tel:${settings.phone || '09831250575'}`} className="text-[#B5122A] font-bold hover:underline tabular-nums">
                  {settings.phone || '09831250575'}
                </a>
                {' • '}
                <strong>Email:</strong>{' '}
                <a href={`mailto:${settings.email || 'support@saitronics.com'}`} className="text-[#B5122A] font-bold hover:underline">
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
