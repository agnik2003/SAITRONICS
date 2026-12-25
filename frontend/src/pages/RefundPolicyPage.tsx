import { Link } from 'react-router-dom';
import { ArrowLeft, AlertCircle } from 'lucide-react';
import { useStoreSettingsStore } from '@/store/storeSettingsStore';

export default function RefundPolicyPage() {
  const settings = useStoreSettingsStore((state) => state.settings);
  const storeName = settings.storeName || 'Saitronics';
  const supportEmail = settings.email || 'support@saitronics.com';
  const supportPhone = settings.phone || '09831250575';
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
              Cancellation &amp; Refund Policy
            </h1>
            <p className="text-xs font-semibold text-[#555555] mt-0.5 font-sans">
              Last Updated: December 2026 &bull; Order cancellations, payment failures, duplicate charges &amp; <strong>5–7 working day</strong> refund timelines
            </p>
          </div>
        </div>

        <div className="space-y-6 font-sans text-sm leading-relaxed text-[#333333]">
          <div className="bg-white border border-[#E9E9E9] rounded-[10px] p-6 sm:p-8 space-y-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <section className="space-y-2">
              <h2 className="font-heading text-base font-extrabold text-[#252525]">
                1. Order Cancellation Policy
              </h2>
              <ul className="list-disc pl-5 space-y-1.5 text-[#444444]">
                <li>
                  <strong>Pending / Unpaid Online Orders:</strong> If you abandon Razorpay checkout prior to authorization, the temporary inventory hold expires automatically after <strong>15 minutes</strong> with no charge incurred.
                </li>
                <li>
                  <strong>Cancellation Before Dispatch / Showroom Handover:</strong> Customers may request cancellation of a paid order <strong>before the item is packed or dispatched</strong> (or prior to pickup handover) by contacting our support desk immediately with their Order Number. Approved pre-dispatch cancellations receive a <strong>100% full refund</strong>.
                </li>
                <li>
                  <strong>After Dispatch or Pickup Handover:</strong> Once a sealed electronics order has been dispatched or handed over at our showroom, cancellation is generally not available unless the product is defective on arrival, physically damaged during transit, or differs from the ordered specification.
                </li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="font-heading text-base font-extrabold text-[#252525]">
                2. Failed, Pending &amp; Duplicate Payments
              </h2>
              <ul className="list-disc pl-5 space-y-1.5 text-[#444444]">
                <li>
                  <strong>Failed Transactions:</strong> If a transaction fails at your bank or UPI app, the order is not marked paid. Any amount debited temporarily on a failed attempt is automatically reversed by your issuing bank/UPI provider within <strong>3–5 working days</strong>.
                </li>
                <li>
                  <strong>Amount Debited with Delayed Order Confirmation:</strong> <strong>Do not pay a second time immediately.</strong> Check{' '}
                  <Link to="/my-orders" className="text-[#B5122A] font-bold hover:underline">
                    My Orders
                  </Link>{' '}
                  or share your Order Number and Razorpay Payment ID with support; our automated reconciliation or team will confirm or initiate a refund cleanly.
                </li>
                <li>
                  <strong>Duplicate Payments:</strong> Our backend blocks duplicate verification for the same payment reference. If multiple debits ever occur for a single order, verified excess debits are <strong>refunded 100% to the original payment source</strong>.
                </li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="font-heading text-base font-extrabold text-[#252525]">
                3. Damaged, Defective, or Wrong Product Delivered
              </h2>
              <p>
                If you receive an incorrect model/variant, missing accessory, or transit-damaged package, notify <strong>{storeName}</strong> within <strong>48 hours of delivery</strong> along with your Order Number and clear photos/unboxing video. Following verification, we will arrange a <strong>replacement unit</strong> (subject to stock) or a <strong>full refund</strong>.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-heading text-base font-extrabold text-[#252525]">
                4. Refund Processing &amp; Settlement Timelines
              </h2>
              <div className="bg-[#FAFAFA] border border-[#E9E9E9] rounded-[8px] p-4 flex items-start gap-3">
                <AlertCircle className="w-4 h-4 text-[#B5122A] flex-shrink-0 mt-0.5" />
                <div className="text-xs text-[#444444] space-y-1.5">
                  <p>
                    <strong>Refund Initiation SLA:</strong> Once an eligible cancellation, duplicate payment, or return claim is approved, <strong>{storeName} initiates the refund within 1–2 business days</strong> via <strong>Razorpay</strong>.
                  </p>
                  <p>
                    <strong>Bank / Card / UPI Credit Timeline:</strong> All online refunds are credited strictly back to the <strong>original source payment method</strong> within <strong>5–7 working days</strong> (depending on issuing bank, card network, or UPI settlement cycles).
                  </p>
                </div>
              </div>
            </section>

            <section className="space-y-2 border-t border-[#EEEEEE] pt-4">
              <h2 className="font-heading text-base font-extrabold text-[#252525]">
                5. Request a Cancellation or Refund
              </h2>
              <p className="text-xs text-[#444444]">
                Contact our support team with your <strong>Order Number</strong>, registered email/phone, and Razorpay Payment ID:
                <br />
                <strong>Business:</strong> {storeName} (Saitronics Retail Pvt Ltd)
                <br />
                <strong>Email:</strong>{' '}
                <a href={`mailto:${supportEmail}`} className="text-[#B5122A] font-bold hover:underline">
                  {supportEmail}
                </a>
                {' • '}
                <strong>Phone:</strong>{' '}
                <a href={`tel:${supportPhone}`} className="text-[#B5122A] font-bold hover:underline tabular-nums">
                  {supportPhone}
                </a>
                <br />
                <strong>Showroom Hours:</strong> {settings.hours || 'Monday – Sunday: 10:30 AM – 9:00 PM'}
                <br />
                <strong>Address:</strong> {fullAddress}
              </p>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
