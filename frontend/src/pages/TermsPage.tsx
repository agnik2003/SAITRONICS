import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { useStoreSettingsStore } from '@/store/storeSettingsStore';

export default function TermsPage() {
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
              Terms &amp; Conditions
            </h1>
            <p className="text-xs text-[#666666] mt-0.5 font-sans">
              Governing website use, orders, payments, delivery, and customer support at {storeName}
            </p>
          </div>
        </div>

        <div className="space-y-6 font-sans text-sm leading-relaxed text-[#444444]">
          <div className="bg-white border border-[#E9E9E9] rounded-[10px] p-6 sm:p-8 space-y-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <section className="space-y-2">
              <h2 className="font-heading text-base font-bold text-[#252525]">
                1. Website Usage &amp; Acceptance
              </h2>
              <p>
                By accessing or placing an order on the {storeName} website, operated by Saitronics Retail Pvt Ltd ({fullAddress}), you agree to be bound by these Terms &amp; Conditions, our{' '}
                <Link to="/privacy" className="text-[#B5122A] font-semibold hover:underline">
                  Privacy Policy
                </Link>
                ,{' '}
                <Link to="/refund-policy" className="text-[#B5122A] font-semibold hover:underline">
                  Cancellation &amp; Refund Policy
                </Link>
                , and{' '}
                <Link to="/shipping-policy" className="text-[#B5122A] font-semibold hover:underline">
                  Shipping &amp; Delivery Policy
                </Link>
                .
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-heading text-base font-bold text-[#252525]">
                2. Customer Responsibilities
              </h2>
              <ul className="list-disc pl-5 space-y-1.5 text-[#555555]">
                <li>Provide accurate and complete contact details, including a valid 10-digit Indian mobile number, email address, and delivery address.</li>
                <li>Keep your account credentials and email OTP verification codes confidential.</li>
                <li>Review product specifications, variant selections (color/storage), and order totals carefully before confirming payment.</li>
                <li>Use the website only for lawful purposes and refrain from attempting to tamper with pricing, orders, or payment requests.</li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="font-heading text-base font-bold text-[#252525]">
                3. Pricing, Taxes &amp; Fees
              </h2>
              <p>
                All product prices are displayed in Indian Rupees (INR). Applicable Goods &amp; Services Tax (GST) is calculated on our server according to the active store configuration ({settings.gst?.priceInclusive ? 'inclusive of GST where indicated' : 'added as disclosed at checkout'}). Any applicable delivery fee is shown clearly before payment confirmation (currently free on orders of ₹999 or above and for showroom pickup; ₹99 for eligible delivery orders below ₹999).
              </p>
              <p>
                Promotional coupon codes, if applied, are validated server-side and may be subject to minimum order values or eligibility rules.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-heading text-base font-bold text-[#252525]">
                4. Order Placement &amp; Acceptance
              </h2>
              <p>
                Placing an order constitutes an offer to purchase the selected products subject to stock availability and verification. For online payment orders, inventory is temporarily reserved while payment is completed (up to 15 minutes). If payment is not completed within that window, the pending reservation expires automatically and reserved stock is released.
              </p>
              <p>
                For delivery addresses outside our standard {settings.deliveryRadiusKm || 10} km showroom radius, orders requesting delivery approval remain subject to review and acceptance by our showroom team prior to dispatch or online payment collection.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-heading text-base font-bold text-[#252525]">
                5. Payment Methods
              </h2>
              <p>
                Depending on availability and order eligibility, customers may pay using supported online payment methods (such as UPI, credit/debit cards, net banking, and wallets) or available offline methods (such as Cash on Delivery or Pay at Store for showroom pickup). Offline orders require email OTP confirmation before placement.
              </p>
            </section>

            {/* Mandatory Razorpay Payment Gateway Disclosure */}
            <section className="bg-[#FAFAFA] border border-[#E9E9E9] rounded-[8px] p-5 space-y-2.5">
              <div className="flex items-center gap-2 text-[#B5122A]">
                <ShieldCheck className="w-4 h-4 flex-shrink-0" />
                <h2 className="font-heading text-base font-bold text-[#252525]">
                  6. Online Payment Processing &amp; Third-Party Payment Gateway Disclosure
                </h2>
              </div>
              <ul className="list-disc pl-5 space-y-1.5 text-[#555555]">
                <li>
                  Online payments on this website are processed through <strong>Razorpay</strong>, an independent third-party payment gateway.
                </li>
                <li>
                  Available online payment methods (UPI, cards, net banking, wallets) are subject to availability on the payment gateway and your bank or issuer.
                </li>
                <li>
                  Payment processing may involve participating banks, card networks, UPI networks, and associated payment infrastructure.
                </li>
                <li>
                  Transactions may occasionally remain pending, fail, or experience confirmation delays due to bank or network processing.
                </li>
                <li>
                  An online order is treated as <strong>paid and confirmed only after our backend server successfully verifies the payment signature and payment details</strong> with the gateway (or via a verified server-to-server webhook).
                </li>
                <li>
                  For failed, pending, or duplicate debit issues, customers should contact {storeName} support directly with their order reference number and payment transaction reference.
                </li>
                <li>
                  Eligible cancellations and refunds are governed by our published{' '}
                  <Link to="/refund-policy" className="text-[#B5122A] font-semibold hover:underline">
                    Cancellation &amp; Refund Policy
                  </Link>
                  .
                </li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="font-heading text-base font-bold text-[#252525]">
                7. Order Cancellation &amp; Refunds
              </h2>
              <p>
                Requests to cancel an order or report payment/order discrepancies are handled in accordance with our{' '}
                <Link to="/refund-policy" className="text-[#B5122A] font-semibold hover:underline">
                  Cancellation &amp; Refund Policy
                </Link>
                .
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-heading text-base font-bold text-[#252525]">
                8. Delivery &amp; Showroom Pickup Conditions
              </h2>
              <p>
                Home delivery is offered within our eligible service radius (currently {settings.deliveryRadiusKm || 10} km around our {settings.city || 'Uttarpara'} showroom, with optional approval requests for farther locations). Showroom pickup orders must be collected from our store during operating hours ({settings.hours || 'Monday – Sunday: 10:30 AM – 9:00 PM'}). See our{' '}
                <Link to="/shipping-policy" className="text-[#B5122A] font-semibold hover:underline">
                  Shipping &amp; Delivery Policy
                </Link>{' '}
                for full details.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-heading text-base font-bold text-[#252525]">
                9. Warranty
              </h2>
              <p>
                Products carry official manufacturer warranty as provided by the respective brand in India. Warranty claims and after-sales hardware service are governed by the manufacturer&apos;s warranty terms. Please retain the computer-generated tax invoice issued with your order.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-heading text-base font-bold text-[#252525]">
                10. Customer Support &amp; Dispute Resolution
              </h2>
              <p>
                For any questions, order concerns, or payment-related disputes, please contact our support desk first so we can work to resolve the issue promptly:
              </p>
              <p className="text-xs text-[#555555]">
                <strong>Email:</strong>{' '}
                <a href={`mailto:${supportEmail}`} className="text-[#B5122A] font-semibold hover:underline">
                  {supportEmail}
                </a>
                <br />
                <strong>Phone:</strong>{' '}
                <a href={`tel:${supportPhone}`} className="text-[#B5122A] font-semibold hover:underline tabular-nums">
                  {supportPhone}
                </a>
                <br />
                <strong>Address:</strong> {fullAddress}
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-heading text-base font-bold text-[#252525]">
                11. Governing Law &amp; Jurisdiction
              </h2>
              <p>
                These Terms &amp; Conditions are governed by and construed in accordance with the applicable laws of India. Any disputes that cannot be resolved amicably through customer support shall be subject to the jurisdiction of the competent courts in West Bengal, India.
              </p>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
