import { Link } from 'react-router-dom';
import { ArrowLeft, MapPin, Phone, Mail, Clock, ShieldCheck, Store, Truck, Award } from 'lucide-react';
import { useStoreSettingsStore } from '@/store/storeSettingsStore';

export default function AboutPage() {
  const settings = useStoreSettingsStore((state) => state.settings);
  const storeName = settings.storeName || 'Saitronics';
  const fullAddress = [settings.address, settings.city, settings.state, settings.pincode]
    .filter(Boolean)
    .join(', ');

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
              About {storeName}
            </h1>
            <p className="text-xs font-semibold text-[#555555] mt-0.5 font-sans">
              Registered Business: <strong>Saitronics Retail Pvt Ltd</strong> &bull; {settings.city || 'Uttarpara'}, {settings.state || 'West Bengal'}
            </p>
          </div>
        </div>

        <div className="space-y-8 font-sans text-sm leading-relaxed text-[#444444]">
          {/* Overview */}
          <section className="bg-white border border-[#E9E9E9] rounded-[10px] p-6 sm:p-8 space-y-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <span className="text-[11px] text-[#B5122A] font-bold uppercase tracking-wider block">
              Who We Are
            </span>
            <h2 className="font-heading text-xl font-bold text-[#252525]">
              {storeName} — Technology, Style &amp; Experience
            </h2>
            <p>
              <strong>{storeName}</strong> (Saitronics Retail Pvt Ltd) is an electronics retail showroom and online storefront serving customers from our flagship location in {settings.city || 'Uttarpara'}, {settings.state || 'West Bengal'}. We specialize in flagship smartphones, laptops, tablets, smartwatches, audiophile headphones, speakers, and fast-charging accessories.
            </p>
            <p>
              Every device sold through {storeName} is factory-sealed and backed by applicable official manufacturer warranties in India. Customers can browse transparent INR pricing online, choose insured local home delivery or free in-store pickup, and complete purchases using supported online or in-store payment methods.
            </p>
          </section>

          {/* What We Offer */}
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-[#F7F7F7] border border-[#E9E9E9] rounded-[10px] p-5 space-y-2">
              <Store className="w-5 h-5 text-[#B5122A]" />
              <h3 className="font-heading text-base font-bold text-[#252525]">Physical Showroom</h3>
              <p className="text-xs text-[#666666]">
                Visit our showroom to experience devices in person, check available variants, and receive assisted product guidance.
              </p>
            </div>
            <div className="bg-[#F7F7F7] border border-[#E9E9E9] rounded-[10px] p-5 space-y-2">
              <ShieldCheck className="w-5 h-5 text-[#B5122A]" />
              <h3 className="font-heading text-base font-bold text-[#252525]">Genuine Warranty Support</h3>
              <p className="text-xs text-[#666666]">
                Tax invoices are generated for every order to support manufacturer warranty claims and customer service verification.
              </p>
            </div>
            <div className="bg-[#F7F7F7] border border-[#E9E9E9] rounded-[10px] p-5 space-y-2">
              <Truck className="w-5 h-5 text-[#B5122A]" />
              <h3 className="font-heading text-base font-bold text-[#252525]">Delivery &amp; Store Pickup</h3>
              <p className="text-xs text-[#666666]">
                Standard home delivery is available within {settings.deliveryRadiusKm || 10} km of our showroom (subject to eligibility check), alongside free showroom pickup.
              </p>
            </div>
            <div className="bg-[#F7F7F7] border border-[#E9E9E9] rounded-[10px] p-5 space-y-2">
              <Award className="w-5 h-5 text-[#B5122A]" />
              <h3 className="font-heading text-base font-bold text-[#252525]">Transparent Pricing</h3>
              <p className="text-xs text-[#666666]">
                All product prices are displayed clearly in INR on our catalogue. Applicable taxes and shipping fees are calculated server-side prior to payment.
              </p>
            </div>
          </section>

          {/* Business Details */}
          <section className="bg-white border border-[#E9E9E9] rounded-[10px] p-6 sm:p-8 space-y-4">
            <h2 className="font-heading text-lg font-bold text-[#252525] border-b border-[#EEEEEE] pb-3">
              Business &amp; Showroom Details
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-[#B5122A] flex-shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-[#252525] block">Showroom Address</span>
                  <span className="text-[#666666]">
                    {fullAddress || '58/3, New GT Road, Near College Bus Stop, Uttarpara, West Bengal, 712258'}
                  </span>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Clock className="w-4 h-4 text-[#B5122A] flex-shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-[#252525] block">Operating Hours</span>
                  <span className="text-[#666666]">
                    {settings.hours || 'Monday – Sunday: 10:30 AM – 9:00 PM'}
                  </span>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Phone className="w-4 h-4 text-[#B5122A] flex-shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-[#252525] block">Customer Support Phone</span>
                  <a
                    href={`tel:${settings.phone || '09831250575'}`}
                    className="text-[#B5122A] font-semibold hover:underline tabular-nums"
                  >
                    {settings.phone || '09831250575'}
                  </a>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Mail className="w-4 h-4 text-[#B5122A] flex-shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-[#252525] block">Official Support Email</span>
                  <a
                    href={`mailto:${settings.email || 'support@saitronics.com'}`}
                    className="text-[#B5122A] font-semibold hover:underline break-all"
                  >
                    {settings.email || 'support@saitronics.com'}
                  </a>
                </div>
              </div>
            </div>

            {settings.gst?.gstin && (
              <p className="text-xs text-[#666666] pt-2 border-t border-[#EEEEEE] font-mono">
                GSTIN: <span className="font-bold text-[#252525]">{settings.gst.gstin}</span>
              </p>
            )}

            <div className="pt-3 flex flex-wrap gap-3">
              <Link to="/pricing" className="btn-primary text-xs">
                View Pricing Details
              </Link>
              <Link to="/products" className="btn-secondary text-xs">
                Browse Catalogue
              </Link>
              <Link to="/contact" className="btn-secondary text-xs">
                Contact Our Showroom
              </Link>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
