import { useState } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Phone, Mail, Clock, ShieldCheck, ArrowLeft, Send, CheckCircle2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { useStoreSettingsStore } from '@/store/storeSettingsStore';

export default function ContactPage() {
  const settings = useStoreSettingsStore((state) => state.settings);
  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    email: '',
    productInterest: 'Smartphones & Flagships',
    message: ''
  });
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.phone) {
      toast.error('Please provide your name and phone number');
      return;
    }
    setSubmitted(true);
    toast.success('Inquiry submitted! Our showroom team will call you shortly.');
  };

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
              Saitronics Showroom & Contact
            </h1>
            <p className="text-xs text-[#666666] mt-0.5 font-sans">
              Visit our premier electronics retail experience center in Uttarpara, Hooghly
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
                  <span className="text-[10px] uppercase font-bold text-[#666666] tracking-wider block">Showroom Address</span>
                  <p className="text-[#252525] font-medium flex items-start gap-2">
                    <MapPin className="w-4 h-4 text-[#B5122A] flex-shrink-0 mt-0.5" />
                    <span>{fullAddress || 'Showroom address updating...'}</span>
                  </p>
                </div>

                <div className="space-y-1">
                  <span className="text-[10px] uppercase font-bold text-[#666666] tracking-wider block">Store Timings</span>
                  <p className="text-[#252525] font-medium flex items-start gap-2">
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
                  <span className="text-[10px] uppercase font-bold text-[#666666] tracking-wider block">Customer Support</span>
                  <p className="text-[#252525] font-medium flex items-center gap-2">
                    <Mail className="w-4 h-4 text-[#B5122A] flex-shrink-0" />
                    <a href={`mailto:${settings.email}`} className="text-[#666666] hover:text-[#B5122A]">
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

              {submitted ? (
                <div className="p-6 bg-white border border-[#198754]/30 rounded-[8px] text-center space-y-3">
                  <CheckCircle2 className="w-10 h-10 text-[#198754] mx-auto" />
                  <h3 className="font-heading font-bold text-base text-[#252525]">Inquiry Received</h3>
                  <p className="text-xs text-[#666666] font-sans">
                    Thank you, <span className="text-[#252525] font-semibold">{formData.name}</span>. Our store manager will call you at <span className="text-[#252525] font-semibold">{formData.phone}</span> with stock reservation details.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSubmitted(false)}
                    className="text-xs text-[#B5122A] hover:underline font-bold pt-2 block mx-auto cursor-pointer"
                  >
                    Send Another Inquiry
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider text-[#666666] block mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Rahul Sen"
                      value={formData.name}
                      onChange={e => setFormData({ ...formData, name: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-white border border-[#E9E9E9] rounded-[6px] text-xs text-[#252525] placeholder-[#858585] focus:outline-none focus:border-[#B5122A]"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider text-[#666666] block mb-1">
                      Phone Number *
                    </label>
                    <input
                      type="tel"
                      required
                      placeholder="e.g. 09831250575"
                      value={formData.phone}
                      onChange={e => setFormData({ ...formData, phone: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-white border border-[#E9E9E9] rounded-[6px] text-xs text-[#252525] placeholder-[#858585] focus:outline-none focus:border-[#B5122A] tabular-nums"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider text-[#666666] block mb-1">
                      Product of Interest
                    </label>
                    <select
                      value={formData.productInterest}
                      onChange={e => setFormData({ ...formData, productInterest: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-white border border-[#E9E9E9] rounded-[6px] text-xs text-[#252525] focus:outline-none focus:border-[#B5122A]"
                    >
                      <option>Smartphones & Flagships</option>
                      <option>Huawei Mate 70 RS Ultimate Design</option>
                      <option>Apple iPhone 15 Pro Max</option>
                      <option>Samsung Galaxy S24 Ultra</option>
                      <option>MacBooks & OLED Laptops</option>
                      <option>Audiophile Headphones & Marshall Speakers</option>
                      <option>Smartwatches & GaN Fast Chargers</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider text-[#666666] block mb-1">
                      Message / Special Request
                    </label>
                    <textarea
                      rows={3}
                      placeholder="Specify color variant, storage, or estimated visit timing..."
                      value={formData.message}
                      onChange={e => setFormData({ ...formData, message: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-white border border-[#E9E9E9] rounded-[6px] text-xs text-[#252525] placeholder-[#858585] focus:outline-none focus:border-[#B5122A]"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full btn-primary py-3.5 text-xs font-semibold uppercase tracking-wider flex items-center justify-center gap-2"
                  >
                    <Send className="w-3.5 h-3.5" /> Submit Showroom Inquiry
                  </button>
                </form>
              )}

              <div className="pt-2 border-t border-[#E9E9E9] text-[11px] text-[#666666] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#B5122A] flex-shrink-0" />
                <span>Authorized retail warranty & factory sealed inventory guaranteed.</span>
              </div>
            </div>
          </div>

        </div>

      </div>
    </div>
  );
}
