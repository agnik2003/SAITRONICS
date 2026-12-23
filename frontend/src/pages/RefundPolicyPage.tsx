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
            <p className="text-xs text-[#666666] mt-0.5 font-sans">
              Clear rules for order cancellations, payment failures, duplicate debits, and refunds at {storeName}
            </p>
          </div>
        </div>

        <div className="space-y-6 font-sans text-sm leading-relaxed text-[#444444]">
          <div className="bg-white border border-[#E9E9E9] rounded-[10px] p-6 sm:p-8 space-y-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <section className="space-y-2">
              <h2 className="font-heading text-base font-bold text-[#252525]">
                1. Order Cancellation
              </h2>
              <ul className="list-disc pl-5 space-y-1.5 text-[#555555]">
                <li>
                  <strong>Pending Online Payment Orders:</strong> If you close the payment window or do not complete online payment, your temporary stock reservation expires automatically after 15 minutes and the pending order is cancelled without charging you further.
                </li>
                <li>
                  <strong>Before Dispatch / Preparation:</strong> Customers wishing to cancel a confirmed order before it is packed, dispatched, or handed over should contact our showroom support desk immediately with their Order Number.
                </li>
                <li>
                  <strong>After Order Acceptance, Preparation, or Dispatch:</strong> Once an order has been prepared for handover, dispatched, or collected from the showroom, cancellation may not be possible. Please contact support to check the current fulfillment status and available options.
                </li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="font-heading text-base font-bold text-[#252525]">
                2. Failed, Pending &amp; Delayed Payments
              </h2>
              <ul className="list-disc pl-5 space-y-1.5 text-[#555555]">
                <li>
                  <strong>Failed Payments:</strong> If an online transaction fails, the order is not marked as paid and reserved stock is released. Any amount debited from your bank account on a failed transaction is typically reversed by your bank or payment provider according to their standard settlement process.
                </li>
                <li>
                  <strong>Successful Debit with Delayed Order Confirmation:</strong> If money was debited from your account but your order still appears as pending or confirmation is delayed, <strong>please do not make a second payment immediately</strong>. Check{' '}
                  <Link to="/my-orders" className="text-[#B5122A] font-semibold hover:underline">
                    My Orders
                  </Link>{' '}
                  or contact our support desk with your order reference and payment transaction ID so we can verify the status with Razorpay.
                </li>
                <li>
                  <strong>Late Payment After Reservation Expiry:</strong> If an online payment completes after the 15-minute stock reservation window has already expired, our system flags the payment for refund and records it on your order timeline.
                </li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="font-heading text-base font-bold text-[#252525]">
                3. Duplicate Payments
              </h2>
              <p>
                Our checkout system prevents duplicate confirmation of the same payment reference. If you believe you have been debited more than once for the same order, contact {storeName} support immediately with your Order Number, bank statement/UPI reference, and Razorpay payment ID(s). Verified duplicate debits are eligible for refund back to the original payment method.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-heading text-base font-bold text-[#252525]">
                4. Incorrect, Missing, or Damaged Items
              </h2>
              <p>
                If you receive an incorrect item, missing accessory, or visibly damaged package during delivery or pickup, please notify our support desk promptly with your Order Number and photos/unboxing details so our team can investigate and arrange an appropriate resolution (replacement, store verification, or eligible refund).
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-heading text-base font-bold text-[#252525]">
                5. Refund Eligibility &amp; Processing Timelines
              </h2>
              <div className="bg-[#FAFAFA] border border-[#E9E9E9] rounded-[8px] p-4 flex items-start gap-3">
                <AlertCircle className="w-4 h-4 text-[#B5122A] flex-shrink-0 mt-0.5" />
                <div className="text-xs text-[#555555] space-y-1.5">
                  <p>
                    Approved refunds for online payments are initiated back to the <strong>original source payment method</strong> used during checkout.
                  </p>
                  <p>
                    Actual credit timing depends on Razorpay settlement and your bank, card issuer, or UPI provider&apos;s processing timelines. We will confirm once a refund request is reviewed and initiated.
                  </p>
                </div>
              </div>
            </section>

            <section className="space-y-2">
              <h2 className="font-heading text-base font-bold text-[#252525]">
                6. How to Request a Cancellation or Refund
              </h2>
              <p>
                Please reach out to our customer support desk with your <strong>Order Number</strong>, registered email address or phone number, payment transaction reference (if applicable), and a brief description of the issue:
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
