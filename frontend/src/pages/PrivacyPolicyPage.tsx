import { Link } from 'react-router-dom';
import { ArrowLeft, Lock } from 'lucide-react';
import { useStoreSettingsStore } from '@/store/storeSettingsStore';

export default function PrivacyPolicyPage() {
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
              Privacy Policy
            </h1>
            <p className="text-xs text-[#666666] mt-0.5 font-sans">
              How {storeName} collects, uses, stores, and protects customer information
            </p>
          </div>
        </div>

        <div className="space-y-6 font-sans text-sm leading-relaxed text-[#444444]">
          <div className="bg-white border border-[#E9E9E9] rounded-[10px] p-6 sm:p-8 space-y-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <section className="space-y-2">
              <p>
                {storeName} (Saitronics Retail Pvt Ltd) respects your privacy and is committed to protecting the personal information you share while browsing our website, creating an account, placing orders, or contacting our showroom support team.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-heading text-base font-bold text-[#252525]">
                1. Information We Collect
              </h2>
              <ul className="list-disc pl-5 space-y-1.5 text-[#555555]">
                <li>
                  <strong>Account Information:</strong> Name, email address, phone number, and encrypted password when you register or manage your account.
                </li>
                <li>
                  <strong>OTP Authentication Data:</strong> One-time verification codes (stored securely as time-limited verification records) sent to your email address for registration, login, password reset, and offline order confirmation.
                </li>
                <li>
                  <strong>Order &amp; Fulfillment Information:</strong> Items ordered, selected variants, quantities, pricing, discounts, GST amounts, shipping address, city, state, PIN code, optional delivery location coordinates (when you choose to check delivery radius or use live GPS), and order status history.
                </li>
                <li>
                  <strong>Payment References &amp; Status:</strong> Payment method selected, gateway order ID, payment transaction ID, verification signature reference, and payment status (e.g., pending, paid, failed, refunded).
                </li>
                <li>
                  <strong>Customer Support Inquiries:</strong> Information you submit through our Contact Us form, email, or phone calls regarding product inquiries, demos, orders, or payment support.
                </li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="font-heading text-base font-bold text-[#252525]">
                2. Third-Party Payment Processing (Razorpay)
              </h2>
              <div className="bg-[#FAFAFA] border border-[#E9E9E9] rounded-[8px] p-4 flex items-start gap-3">
                <Lock className="w-4 h-4 text-[#B5122A] flex-shrink-0 mt-0.5" />
                <p className="text-xs text-[#555555]">
                  Online payments are processed through <strong>Razorpay</strong>. Sensitive payment instrument details (such as full card numbers, CVV, UPI PINs, or net banking credentials) are entered directly on Razorpay&apos;s checkout interface and are <strong>not stored on {storeName}&apos;s servers</strong>. We receive and store only payment transaction references, payment method category, and verification status needed to fulfill and reconcile orders.
                </p>
              </div>
            </section>

            <section className="space-y-2">
              <h2 className="font-heading text-base font-bold text-[#252525]">
                3. How We Use Your Information
              </h2>
              <ul className="list-disc pl-5 space-y-1.5 text-[#555555]">
                <li>To create and secure your customer account and authenticate logins via password and email OTP.</li>
                <li>To process orders, reserve inventory, verify delivery eligibility, generate tax invoices, and coordinate home delivery or showroom pickup.</li>
                <li>To verify online payments, prevent duplicate charges, reconcile payment webhooks, and handle cancellations or refund requests.</li>
                <li>To send transactional emails such as OTP codes, order confirmations, payment confirmations, and order status updates.</li>
                <li>To respond to customer support requests and warranty or invoice inquiries.</li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="font-heading text-base font-bold text-[#252525]">
                4. Information Sharing
              </h2>
              <p>
                We do not sell your personal information. We share only the minimum necessary information with trusted service providers strictly required to operate our store:
              </p>
              <ul className="list-disc pl-5 space-y-1.5 text-[#555555]">
                <li><strong>Payment Gateway:</strong> Razorpay, for processing online payments and verifying transaction status.</li>
                <li><strong>Email Delivery (SMTP):</strong> Our configured email provider, for sending OTPs, order receipts, and status notifications.</li>
                <li><strong>Delivery &amp; Mapping Services:</strong> Geocoding/mapping services when you check delivery eligibility or use live location lookup, and delivery personnel fulfilling your order.</li>
                <li><strong>Legal &amp; Compliance:</strong> Government authorities or regulators when required under applicable Indian law.</li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="font-heading text-base font-bold text-[#252525]">
                5. Data Protection &amp; Retention
              </h2>
              <p>
                We apply reasonable technical and organizational safeguards including password hashing, HTTP-only authentication cookies, CSRF protection, rate limiting, server-side payment signature verification, and restricted administrative access.
              </p>
              <p>
                We retain account, order, invoice, and payment reference records for as long as necessary to provide services, honor warranty verification, resolve payment disputes, and comply with applicable tax and legal obligations in India.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-heading text-base font-bold text-[#252525]">
                6. Your Privacy Rights
              </h2>
              <p>
                You may review and update your account profile and saved delivery addresses directly under{' '}
                <Link to="/account" className="text-[#B5122A] font-semibold hover:underline">
                  My Account
                </Link>
                . To request access, correction, or deletion of your personal information (subject to statutory record-keeping requirements for completed orders and invoices), please contact us using the details below.
              </p>
            </section>

            <section className="space-y-2 border-t border-[#EEEEEE] pt-4">
              <h2 className="font-heading text-base font-bold text-[#252525]">
                7. Contact for Privacy Queries
              </h2>
              <p className="text-xs text-[#555555]">
                <strong>Business:</strong> {storeName} (Saitronics Retail Pvt Ltd)
                <br />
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
          </div>
        </div>
      </div>
    </div>
  );
}
