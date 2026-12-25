import { Link } from 'react-router-dom';
import { ArrowLeft, Lock, ShieldCheck } from 'lucide-react';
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
            <p className="text-xs font-semibold text-[#555555] mt-0.5 font-sans">
              Last Updated: December 2026 &bull; How <strong>{storeName} (Saitronics Retail Pvt Ltd)</strong> collects, uses, and protects your data
            </p>
          </div>
        </div>

        <div className="space-y-6 font-sans text-sm leading-relaxed text-[#333333]">
          <div className="bg-white border border-[#E9E9E9] rounded-[10px] p-6 sm:p-8 space-y-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <section className="space-y-2">
              <p>
                <strong>{storeName} (operated by Saitronics Retail Pvt Ltd)</strong> respects your privacy and is committed to protecting the personal data you share while browsing our storefront, registering an account, making online or showroom purchases, or contacting our customer support desk.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-heading text-base font-extrabold text-[#252525]">
                1. Personal Information We Collect
              </h2>
              <ul className="list-disc pl-5 space-y-1.5 text-[#444444]">
                <li>
                  <strong>Identity &amp; Contact Information:</strong> Full name, email address, 10-digit Indian mobile number, and encrypted account password.
                </li>
                <li>
                  <strong>OTP &amp; Security Verification Data:</strong> Time-limited one-time passwords (OTP) issued for account registration, sign-in, password reset, and offline order confirmation.
                </li>
                <li>
                  <strong>Order, Billing &amp; Delivery Data:</strong> Selected products and variants, INR prices, GST invoice billing information, shipping address, city, state, PIN code, optional delivery location coordinates (for delivery radius verification), and order history.
                </li>
                <li>
                  <strong>Payment Transaction Metadata:</strong> Payment method category (UPI, Card, NetBanking, Wallet, COD, or Pay at Store), Razorpay order ID, payment transaction reference ID, verification signature status, and payment state.
                </li>
                <li>
                  <strong>Customer Support &amp; Inquiries:</strong> Details you submit via our Contact Us page, demo requests, support emails, or phone calls.
                </li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="font-heading text-base font-extrabold text-[#252525]">
                2. Payment Security &amp; Third-Party Gateway (Razorpay)
              </h2>
              <div className="bg-[#FAFAFA] border border-[#E9E9E9] rounded-[8px] p-4 flex items-start gap-3">
                <Lock className="w-4 h-4 text-[#B5122A] flex-shrink-0 mt-0.5" />
                <div className="text-xs text-[#444444] space-y-1.5">
                  <p>
                    All online transactions are processed securely through <strong>Razorpay Software Private Limited (&ldquo;Razorpay&rdquo;)</strong>, a PCI-DSS Level 1 compliant payment gateway.
                  </p>
                  <p>
                    <strong>Sensitive payment credentials</strong> (credit/debit card numbers, CVV, expiry dates, UPI PINs, or net banking passwords) are entered directly on Razorpay&apos;s encrypted checkout interface and are <strong>never collected or stored on {storeName}&apos;s servers</strong>. We retain only payment references, transaction status, and masked payment method labels required for order confirmation and refunds.
                  </p>
                </div>
              </div>
            </section>

            <section className="space-y-2">
              <h2 className="font-heading text-base font-extrabold text-[#252525]">
                3. How We Use Your Information
              </h2>
              <ul className="list-disc pl-5 space-y-1.5 text-[#444444]">
                <li>To authenticate accounts, verify OTP requests, and prevent unauthorized access.</li>
                <li>To confirm stock availability, issue GST-compliant tax invoices, and fulfill home deliveries or showroom pickups.</li>
                <li>To verify Razorpay payment signatures, prevent duplicate debits, handle webhook reconciliation, and process cancellations or refunds.</li>
                <li>To send transactional alerts (OTPs, order confirmations, payment receipts, and dispatch updates).</li>
                <li>To respond to customer support inquiries, warranty verification requests, and grievance escalations.</li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="font-heading text-base font-extrabold text-[#252525]">
                4. Cookies &amp; Essential Session Storage
              </h2>
              <p>
                We use <strong>strictly necessary HTTP-only session cookies and CSRF security tokens</strong> to keep your account signed in securely, protect forms against cross-site request forgery, and preserve your shopping cart, wishlist, and product comparison state. We do not sell cookie profiles or behavioral data to third-party ad networks.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-heading text-base font-extrabold text-[#252525]">
                5. Disclosure &amp; Third-Party Service Providers
              </h2>
              <p>
                We <strong>never sell or rent your personal information</strong>. Limited data is shared strictly with essential infrastructure partners:
              </p>
              <ul className="list-disc pl-5 space-y-1.5 text-[#444444]">
                <li><strong>Payment Processing:</strong> Razorpay, for processing online payments and issuing refunds.</li>
                <li><strong>Transactional Email Services:</strong> SMTP email providers delivering OTPs, order receipts, and shipment updates.</li>
                <li><strong>Delivery &amp; Mapping Partners:</strong> Geocoding/address lookup services and local dispatch personnel fulfilling deliveries.</li>
                <li><strong>Regulatory Compliance:</strong> Government, tax, or law-enforcement authorities where mandated under applicable Indian law.</li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="font-heading text-base font-extrabold text-[#252525]">
                6. Data Security, Retention &amp; Your Rights
              </h2>
              <p>
                We enforce <strong>HTTPS/TLS encryption</strong>, bcrypt password hashing, HTTP-only authentication cookies, CSRF validation, rate limiting, and server-side Razorpay HMAC signature verification. Order and tax invoice records are retained as required by Indian GST, accounting, and manufacturer warranty regulations.
              </p>
              <p>
                You may update your profile and addresses anytime inside{' '}
                <Link to="/account" className="text-[#B5122A] font-bold hover:underline">
                  My Account
                </Link>
                , or email us to request data access, correction, or deletion (subject to statutory billing retention laws).
              </p>
            </section>

            <section className="bg-[#FAFAFA] border border-[#E9E9E9] rounded-[8px] p-5 space-y-2">
              <div className="flex items-center gap-2 text-[#B5122A]">
                <ShieldCheck className="w-4 h-4 flex-shrink-0" />
                <h2 className="font-heading text-base font-extrabold text-[#252525]">
                  7. Privacy &amp; Grievance Officer Contact
                </h2>
              </div>
              <p className="text-xs text-[#444444] leading-relaxed">
                In accordance with the <strong>Information Technology Act, 2000</strong>, the <strong>Consumer Protection (E-Commerce) Rules, 2020</strong>, and applicable Indian data protection norms, privacy concerns or grievances may be addressed to our Grievance Desk:
                <br />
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
                <strong>Registered Showroom Address:</strong> {fullAddress}
                <br />
                <strong>Response Timeline:</strong> Acknowledged within <strong>24–48 business hours</strong>.
              </p>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
