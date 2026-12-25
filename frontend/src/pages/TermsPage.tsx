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
            <p className="text-xs font-semibold text-[#555555] mt-0.5 font-sans">
              Last Updated: December 2026 &bull; Governing website access, orders, Razorpay payments &amp; delivery at <strong>{storeName}</strong>
            </p>
          </div>
        </div>

        <div className="space-y-6 font-sans text-sm leading-relaxed text-[#333333]">
          <div className="bg-white border border-[#E9E9E9] rounded-[10px] p-6 sm:p-8 space-y-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <section className="space-y-2">
              <h2 className="font-heading text-base font-extrabold text-[#252525]">
                1. Acceptance of Terms
              </h2>
              <p>
                By accessing or purchasing from the <strong>{storeName}</strong> website, operated by <strong>Saitronics Retail Pvt Ltd</strong> ({fullAddress}), you agree to be bound by these <strong>Terms &amp; Conditions</strong> alongside our{' '}
                <Link to="/pricing" className="text-[#B5122A] font-bold hover:underline">
                  Pricing Details
                </Link>
                ,{' '}
                <Link to="/privacy" className="text-[#B5122A] font-bold hover:underline">
                  Privacy Policy
                </Link>
                ,{' '}
                <Link to="/refund-policy" className="text-[#B5122A] font-bold hover:underline">
                  Cancellation &amp; Refund Policy
                </Link>
                , and{' '}
                <Link to="/shipping-policy" className="text-[#B5122A] font-bold hover:underline">
                  Shipping &amp; Delivery Policy
                </Link>
                .
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-heading text-base font-extrabold text-[#252525]">
                2. Customer Obligations &amp; Accuracy
              </h2>
              <ul className="list-disc pl-5 space-y-1.5 text-[#444444]">
                <li>Provide accurate contact details including a valid <strong>10-digit Indian mobile number</strong>, active email address, and complete shipping address.</li>
                <li>Keep account passwords and email OTP codes confidential.</li>
                <li>Verify model specifications, variant selections (storage/color), and final INR totals before completing payment.</li>
                <li>Refrain from automated scraping, fraudulent disputes, or attempting to alter client-side prices or checkout payloads.</li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="font-heading text-base font-extrabold text-[#252525]">
                3. Pricing, Taxes (GST) &amp; Shipping Charges
              </h2>
              <p>
                All prices on this storefront are listed strictly in <strong>Indian Rupees (INR / ₹)</strong>. Applicable Goods &amp; Services Tax (GST) is computed server-side ({settings.gst?.priceInclusive ? 'inclusive of GST where specified' : 'itemized prior to payment'}). Home delivery is <strong>FREE (₹0) on orders of ₹999 or above</strong> and for <strong>Showroom Pickup</strong>; eligible home delivery orders below ₹999 incur a flat <strong>₹99 shipping charge</strong>. Full details are published on our{' '}
                <Link to="/pricing" className="text-[#B5122A] font-bold hover:underline">
                  Pricing Details
                </Link>{' '}
                page.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-heading text-base font-extrabold text-[#252525]">
                4. Order Placement &amp; Stock Reservation
              </h2>
              <p>
                Order submissions represent an offer to purchase subject to inventory availability and order verification. For online payment orders, stock is held cleanly for <strong>up to 15 minutes</strong> while Razorpay checkout completes; expired unpaid holds release inventory automatically without charging you.
              </p>
              <p>
                Addresses beyond our standard <strong>{settings.deliveryRadiusKm || 10} km</strong> showroom radius that request delivery approval remain subject to showroom team review prior to dispatch or online payment collection.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-heading text-base font-extrabold text-[#252525]">
                5. Supported Payment Instruments
              </h2>
              <p>
                Depending on order eligibility, customers may pay via online instruments powered by <strong>Razorpay</strong> (<strong>UPI, Credit/Debit Cards, NetBanking, Wallets</strong>) or available offline methods (<strong>Cash on Delivery / Pay at Store</strong> verified via email OTP).
              </p>
            </section>

            {/* Mandatory Razorpay Payment Gateway Disclosure */}
            <section className="bg-[#FAFAFA] border border-[#E9E9E9] rounded-[8px] p-5 space-y-2.5">
              <div className="flex items-center gap-2 text-[#B5122A]">
                <ShieldCheck className="w-4 h-4 flex-shrink-0" />
                <h2 className="font-heading text-base font-extrabold text-[#252525]">
                  6. Online Payment Gateway Disclosure (Razorpay)
                </h2>
              </div>
              <ul className="list-disc pl-5 space-y-1.5 text-[#444444]">
                <li>
                  Online transactions are processed securely through <strong>Razorpay Software Private Limited (&ldquo;Razorpay&rdquo;)</strong>.
                </li>
                <li>
                  Availability of specific payment instruments (UPI, Visa/Mastercard/RuPay, NetBanking, Wallets) depends on Razorpay and participating banks or card networks.
                </li>
                <li>
                  An online order is deemed <strong>paid and confirmed only upon server-side cryptographic verification of Razorpay&apos;s payment signature</strong> or an authenticated server webhook.
                </li>
                <li>
                  Transactions delayed by bank/NPCI network processing should not be retried immediately; check{' '}
                  <Link to="/my-orders" className="text-[#B5122A] font-bold hover:underline">
                    My Orders
                  </Link>{' '}
                  or contact customer support with your Order Number and Razorpay Payment ID.
                </li>
                <li>
                  Cancellations and approved refunds follow our{' '}
                  <Link to="/refund-policy" className="text-[#B5122A] font-bold hover:underline">
                    Cancellation &amp; Refund Policy
                  </Link>
                  .
                </li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="font-heading text-base font-extrabold text-[#252525]">
                7. Manufacturer Warranty &amp; Invoices
              </h2>
              <p>
                All devices are genuine, factory-sealed products covered by <strong>official brand manufacturer warranty in India</strong>. Please retain the GST tax invoice generated for your order for authorized service center warranty claims.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-heading text-base font-extrabold text-[#252525]">
                8. Governing Law, Jurisdiction &amp; Support
              </h2>
              <p>
                These Terms &amp; Conditions are governed by the laws of <strong>India</strong>. Any unresolved disputes shall fall under the exclusive jurisdiction of the competent courts in <strong>Hooghly / West Bengal, India</strong>.
              </p>
              <p className="text-xs text-[#444444] pt-1">
                <strong>Legal Entity:</strong> Saitronics Retail Pvt Ltd ({storeName})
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
                <strong>Address:</strong> {fullAddress}
              </p>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
