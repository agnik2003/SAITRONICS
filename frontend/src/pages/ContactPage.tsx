import { Link } from 'react-router-dom';
import { MapPin, Phone, Mail, Clock, ArrowLeft, Building2 } from 'lucide-react';
import { useStoreSettingsStore } from '@/store/storeSettingsStore';
import InquiryForm from '@/components/inquiry/InquiryForm';

export default function ContactPage() {
  const settings = useStoreSettingsStore((state) => state.settings);

  const fullAddress = [settings.address, settings.city, settings.state, settings.pincode]
    .filter(Boolean)
    .join(', ');
  const googleMapsUrl =
    settings.mapsDirectionsUrl ||
    `https://maps.google.com/?q=${encodeURIComponent(fullAddress || 'Saitronics Uttarpara')}`;
  const embedMapUrl = `https://maps.google.com/maps?q=${encodeURIComponent(
    `${settings.storeName}, ${fullAddress || 'Uttarpara, West Bengal'}`
  )}&t=&z=16&ie=UTF8&iwloc=&output=embed`;

  return (
    <div className="bg-[#FFFFFF] text-[#252525] min-h-screen py-10 px-4">
      <div className="container-custom">

        {/* Top Bar */}
        <div className="flex items-center gap-3 mb-8 pb-4 border-b border-[#E9E9E9]">
          <Link to="/" className="p-2 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[6px] text-[#252525] hover:text-[#B5122A] transition-colors">
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-[#252525]">
              Contact Us &amp; Showroom Support
            </h1>
            <p className="text-xs font-semibold text-[#555555] mt-0.5 font-sans">
              Registered Business: <strong>Saitronics Retail Pvt Ltd ({settings.storeName || 'Saitronics'})</strong> &bull; Uttarpara, West Bengal
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start mb-12">

          {/* LEFT: Showroom Info & Map */}
          <div className="lg:col-span-7 space-y-6">
            <div className="bg-white border border-[#E9E9E9] rounded-[10px] p-6 sm:p-8 space-y-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
              <div className="flex items-center justify-between border-b border-[#EEEEEE] pb-4">
                <div>
                  <span className="text-[11px] text-[#B5122A] font-bold uppercase tracking-wider block">
                    Flagship Store
                  </span>
                  <h2 className="font-heading text-xl font-bold text-[#252525] mt-0.5">
                    {settings.storeName} {settings.city}
                  </h2>
                </div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[6px] bg-[#E8F5EC] border border-[#198754]/20 text-[#198754] text-[11px] font-bold uppercase tracking-wider">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#198754]" /> Open Today
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-sans">
                <div className="space-y-1">
                  <span className="text-[10px] uppercase font-bold text-[#666666] tracking-wider block">Legal Business Entity</span>
                  <p className="text-[#252525] font-bold flex items-start gap-2">
                    <Building2 className="w-4 h-4 text-[#B5122A] flex-shrink-0 mt-0.5" />
                    <span>Saitronics Retail Pvt Ltd ({settings.storeName || 'Saitronics'})</span>
                  </p>
                </div>

                <div className="space-y-1">
                  <span className="text-[10px] uppercase font-bold text-[#666666] tracking-wider block">Support Response SLA</span>
                  <p className="text-[#252525] font-bold">
                    24–48 business hours via email &amp; phone
                  </p>
                </div>

                <div className="space-y-1">
                  <span className="text-[10px] uppercase font-bold text-[#666666] tracking-wider block">Showroom Address</span>
                  <p className="text-[#252525] font-semibold flex items-start gap-2">
                    <MapPin className="w-4 h-4 text-[#B5122A] flex-shrink-0 mt-0.5" />
                    <span>{fullAddress || '58/3, New GT Road, Near College Bus Stop, Uttarpara, West Bengal, 712258'}</span>
                  </p>
                </div>

                <div className="space-y-1">
                  <span className="text-[10px] uppercase font-bold text-[#666666] tracking-wider block">Store Timings</span>
                  <p className="text-[#252525] font-semibold flex items-start gap-2">
                    <Clock className="w-4 h-4 text-[#B5122A] flex-shrink-0 mt-0.5" />
                    <span>{settings.hours || 'Monday – Sunday: 10:30 AM – 9:00 PM'}</span>
                  </p>
                </div>

                <div className="space-y-1">
                  <span className="text-[10px] uppercase font-bold text-[#666666] tracking-wider block">Direct Phone Line</span>
                  <p className="text-[#252525] font-medium flex items-center gap-2">
                    <Phone className="w-4 h-4 text-[#B5122A] flex-shrink-0" />
                    <a href={`tel:${settings.phone}`} className="text-[#B5122A] font-bold hover:underline tabular-nums">
                      {settings.phone || '09831250575'}
                    </a>
                  </p>
                </div>

                <div className="space-y-1">
                  <span className="text-[10px] uppercase font-bold text-[#666666] tracking-wider block">Customer Support &amp; Grievance Email</span>
                  <p className="text-[#252525] font-medium flex items-center gap-2">
                    <Mail className="w-4 h-4 text-[#B5122A] flex-shrink-0" />
                    <a href={`mailto:${settings.email}`} className="font-bold text-[#252525] hover:text-[#B5122A]">
                      {settings.email || 'support@saitronics.com'}
                    </a>
                  </p>
                </div>
              </div>

              <div className="pt-2 flex flex-wrap gap-3">
                <a href={`tel:${settings.phone}`} className="btn-primary">
                  <Phone className="w-3.5 h-3.5" /> Call Showroom Now
                </a>
                <a
                  href={googleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-secondary"
                >
                  <MapPin className="w-3.5 h-3.5 text-[#B5122A]" /> Open Google Maps Directions
                </a>
              </div>
            </div>

            {/* Embedded Interactive Google Map */}
            <div className="bg-white border border-[#E9E9E9] rounded-[10px] overflow-hidden shadow-sm">
              <div className="px-4 py-3 bg-[#F7F7F7] border-b border-[#E9E9E9] flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-[#B5122A]" />
                  <span className="font-heading font-bold text-[#252525] text-xs">
                    Live Location Map ({settings.city || 'Showroom'})
                  </span>
                </div>
                <a
                  href={googleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] text-[#B5122A] hover:underline font-semibold"
                >
                  View on Google Maps ↗
                </a>
              </div>

              <div className="w-full h-[360px] sm:h-[400px] bg-[#F7F7F7]">
                <iframe
                  src={embedMapUrl}
                  width="100%"
                  height="100%"
                  style={{ border: 0 }}
                  allowFullScreen={false}
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  title="Saitronics Showroom Google Map"
                  className="w-full h-full"
                />
              </div>
            </div>
          </div>

          {/* RIGHT: Showroom Inquiry Form */}
          <div className="lg:col-span-5">
            <div className="bg-[#F7F7F7] border border-[#E9E9E9] rounded-[10px] p-6 sm:p-8 space-y-6 sticky top-24">
              <div>
                <span className="text-[11px] text-[#B5122A] font-bold uppercase tracking-wider block">
                  Express Inquiry
                </span>
                <h2 className="font-heading text-lg font-bold text-[#252525] mt-0.5">
                  Request Demonstration / Stock Reservation
                </h2>
                <p className="text-xs text-[#666666] mt-1 font-sans">
                  Let us know what flagship model or audio gear you are looking for. We will have it ready for demo at our Uttarpara store.
                </p>
              </div>

              <InquiryForm
                defaultType="demo_request"
                sourcePage="/contact"
                submitLabel="Submit Showroom Inquiry"
              />
            </div>
          </div>

        </div>

      </div>
    </div>
  );
}
