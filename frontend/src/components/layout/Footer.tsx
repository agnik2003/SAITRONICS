'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowUpRight } from 'lucide-react';
import { useStoreSettingsStore } from '@/store/storeSettingsStore';
import { useTaxonomyStore } from '@/store/taxonomyStore';
import SaitronicsLogo from '@/components/ui/SaitronicsLogo';

export default function Footer() {
  const pathname = usePathname();
  const settings = useStoreSettingsStore((state) => state.settings);
  const categories = useTaxonomyStore((state) => state.categories);

  if (pathname?.startsWith('/admin')) return null;

  const visibleCategories = categories.filter((c) => c.isVisible).slice(0, 5);

  return (
    <footer className="bg-[#F7F7F7] text-[#666666] border-t border-[#E9E9E9]">
      <div className="container-custom py-16 sm:py-20">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-12">
          {/* Column 1: Brand Statement */}
          <div className="lg:col-span-5 space-y-5">
            <SaitronicsLogo href="/" size="md" showTagline={false} />

            <p className="text-sm text-[#666666] leading-relaxed max-w-sm">
              Authorized electronics showroom offering flagship smartphones, laptops, and high-resolution audio with genuine manufacturer warranty.
            </p>

            <div className="pt-2 space-y-1.5 text-sm">
              <p className="font-bold text-[#252525]">
                {settings.address}, {settings.city}, {settings.state} – {settings.pincode}
              </p>
              <p className="text-[#666666]">
                <a href={`tel:${settings.phone}`} className="font-bold text-[#B5122A] hover:underline tabular-nums">
                  {settings.phone}
                </a>
                <span className="mx-2 text-[#CCCCCC]">•</span>
                <span>{settings.hours}</span>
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
                  <Link href={`/category/${cat.slug}`} className="hover:text-[#B5122A] transition-colors">
                    {cat.name}
                  </Link>
                </li>
              ))}
              <li>
                <Link href="/products" className="text-[#B5122A] font-bold inline-flex items-center gap-1 hover:underline">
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
              <li><Link href="/contact" className="hover:text-[#B5122A] transition-colors">Visit Uttarpara Showroom</Link></li>
              <li><Link href="/my-orders" className="hover:text-[#B5122A] transition-colors">Track Active Order</Link></li>
              <li><Link href="/wishlist" className="hover:text-[#B5122A] transition-colors">Saved Wishlist</Link></li>
              <li><Link href="/account" className="hover:text-[#B5122A] transition-colors">Member Account</Link></li>
            </ul>
          </div>

          {/* Column 4: Direct Contact */}
          <div className="lg:col-span-2">
            <h4 className="font-heading text-sm font-extrabold text-[#252525] mb-5">
              Support Desk
            </h4>
            <div className="space-y-3 text-sm font-medium">
              <p>
                <a href={`mailto:${settings.email}`} className="hover:text-[#B5122A] transition-colors break-all">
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

        {/* Clean Bottom Legal Bar */}
        <div className="mt-14 pt-8 border-t border-[#E9E9E9] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#858585]">
          <p>© {new Date().getFullYear()} Saitronics Retail Pvt Ltd. All rights reserved.</p>

          <div className="flex items-center gap-4">
            <Link href="/admin" className="text-[#666666] hover:text-[#B5122A] font-semibold transition-colors">
              Staff Portal
            </Link>
            <span className="text-[#E0E0E0]">•</span>
            <span>Developed by SM Software Resource Capital (SMSRC)</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
