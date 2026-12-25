import { Link, useLocation } from 'react-router-dom';
import { ArrowUpRight, ShieldCheck } from 'lucide-react';
import { useStoreSettingsStore } from '@/store/storeSettingsStore';
import { useTaxonomyStore } from '@/store/taxonomyStore';
import SaitronicsLogo from '@/components/ui/SaitronicsLogo';

export default function Footer() {
  const { pathname } = useLocation();
  const settings = useStoreSettingsStore((state) => state.settings);
  const categories = useTaxonomyStore((state) => state.categories);

  if (pathname?.startsWith('/admin')) return null;

  const visibleCategories = categories.filter((c) => c.isVisible).slice(0, 5);
  const fullAddress = [settings.address, settings.city, settings.state, settings.pincode]
    .filter(Boolean)
    .join(', ');

  return (
    <footer className="bg-[#F7F7F7] text-[#555555] border-t border-[#E9E9E9]">
      <div className="container-custom py-16 sm:py-20">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-12">
          {/* Column 1: Brand Statement */}
          <div className="lg:col-span-5 space-y-5">
            <SaitronicsLogo href="/" size="lg" showTagline={true} />

            <p className="text-sm text-[#555555] leading-relaxed max-w-sm">
              Authorized electronics showroom offering flagship smartphones, laptops, and high-resolution audio with genuine manufacturer warranty.
            </p>

            <div className="pt-2 space-y-1.5 text-sm">
              <p className="font-bold text-[#252525]">
                {fullAddress || '58/3, New GT Road, Near College Bus Stop, Uttarpara, West Bengal – 712258'}
              </p>
              <p className="text-[#555555]">
                <a href={`tel:${settings.phone}`} className="font-bold text-[#B5122A] hover:underline tabular-nums">
                  {settings.phone}
                </a>
                <span className="mx-2 text-[#CCCCCC]">•</span>
                <span className="font-medium">{settings.hours}</span>
              </p>
            </div>
          </div>

          {/* Column 2: Catalogue */}
          <div className="lg:col-span-2">
            <h4 className="font-heading text-sm font-extrabold text-[#252525] mb-5">
              Catalogue
            </h4>
            <ul className="space-y-3 text-sm font-medium">
              {visibleCategories.map((cat) => (
                <li key={cat.id}>
                  <Link to={`/category/${cat.slug}`} className="hover:text-[#B5122A] transition-colors">
                    {cat.name}
                  </Link>
                </li>
              ))}
              <li>
                <Link to="/products" className="text-[#B5122A] font-bold inline-flex items-center gap-1 hover:underline">
                  All Products <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Services */}
          <div className="lg:col-span-3">
            <h4 className="font-heading text-sm font-extrabold text-[#252525] mb-5">
              Showroom &amp; Care
            </h4>
            <ul className="space-y-3 text-sm font-medium">
              <li><Link to="/contact" className="hover:text-[#B5122A] transition-colors">Visit Uttarpara Showroom</Link></li>
              <li><Link to="/my-orders" className="hover:text-[#B5122A] transition-colors">Track Active Order</Link></li>
              <li><Link to="/wishlist" className="hover:text-[#B5122A] transition-colors">Saved Wishlist</Link></li>
              <li><Link to="/account" className="hover:text-[#B5122A] transition-colors">Member Account</Link></li>
            </ul>
          </div>

          {/* Column 4: Direct Contact */}
          <div className="lg:col-span-2">
            <h4 className="font-heading text-sm font-extrabold text-[#252525] mb-5">
              Support Desk
            </h4>
            <div className="space-y-3 text-sm font-medium">
              <p>
                <a href={`mailto:${settings.email}`} className="font-bold text-[#252525] hover:text-[#B5122A] transition-colors break-all">
                  {settings.email}
                </a>
              </p>
              <p>
                <a
                  href={settings.mapsDirectionsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#252525] font-bold hover:text-[#B5122A] inline-flex items-center gap-1"
                >
                  Directions <ArrowUpRight className="w-3.5 h-3.5" />
                </a>
              </p>
            </div>
          </div>
        </div>

        {/* Bold Mandatory Compliance & Policy Links (Razorpay Verification Ready) */}
        <div className="mt-14 pt-6 border-t border-[#E0E0E0] space-y-4">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-6 gap-y-2.5 text-xs sm:text-[13px] font-bold text-[#252525]">
            <Link to="/about" className="hover:text-[#B5122A] transition-colors">
              About Us
            </Link>
            <Link to="/contact" className="hover:text-[#B5122A] transition-colors">
              Contact Us
            </Link>
            <Link to="/pricing" className="hover:text-[#B5122A] transition-colors">
              Pricing Details
            </Link>
            <Link to="/terms" className="hover:text-[#B5122A] transition-colors">
              Terms &amp; Conditions
            </Link>
            <Link to="/privacy" className="hover:text-[#B5122A] transition-colors">
              Privacy Policy
            </Link>
            <Link to="/refund-policy" className="hover:text-[#B5122A] transition-colors">
              Cancellation &amp; Refund Policy
            </Link>
            <Link to="/shipping-policy" className="hover:text-[#B5122A] transition-colors">
              Shipping &amp; Delivery Policy
            </Link>
          </div>
        </div>

        {/* Clean Bottom Legal Bar */}
        <div className="mt-6 pt-6 border-t border-[#E0E0E0] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#555555]">
          <p className="font-semibold text-[#252525]">
            © {new Date().getFullYear()} Saitronics Retail Pvt Ltd. All rights reserved.
          </p>

          <div className="inline-flex items-center gap-2 font-bold text-[#252525]">
            <ShieldCheck className="w-4 h-4 text-[#B5122A]" />
            <span>INR (₹) Storefront • Secured Online Payments (UPI, Cards &amp; NetBanking)</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
