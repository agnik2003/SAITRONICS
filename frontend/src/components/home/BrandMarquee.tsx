'use client';

import React from 'react';
import Link from 'next/link';

interface MarqueeBrand {
  name: string;
  logo: string;
  sizeClass: string;
  queryBrand?: string;
}

const showcaseBrands: MarqueeBrand[] = [
  { name: 'Apple', logo: '/brands/apple.svg?v=2', sizeClass: 'h-10 sm:h-12', queryBrand: 'Apple' },
  { name: 'Samsung', logo: '/brands/samsung.svg?v=2', sizeClass: 'h-7 sm:h-8', queryBrand: 'Samsung' },
  { name: 'Huawei', logo: '/brands/huawei.svg?v=2', sizeClass: 'h-10 sm:h-12', queryBrand: 'Huawei' },
  { name: 'OnePlus', logo: '/brands/oneplus.svg?v=2', sizeClass: 'h-10 sm:h-12', queryBrand: 'OnePlus' },
  { name: 'Google', logo: '/brands/google.svg?v=2', sizeClass: 'h-9 sm:h-11', queryBrand: 'Google' },
  { name: 'Xiaomi', logo: '/brands/xiaomi.svg?v=2', sizeClass: 'h-10 sm:h-12', queryBrand: 'Xiaomi' },
  { name: 'Vivo', logo: '/brands/vivo.svg?v=2', sizeClass: 'h-7 sm:h-9', queryBrand: 'Vivo' },
  { name: 'Oppo', logo: '/brands/oppo.svg?v=2', sizeClass: 'h-7 sm:h-9', queryBrand: 'Oppo' },
  { name: 'Realme', logo: '/brands/realme.svg?v=2', sizeClass: 'h-8 sm:h-10', queryBrand: 'Realme' },
  { name: 'Motorola', logo: '/brands/motorola.svg?v=2', sizeClass: 'h-10 sm:h-12', queryBrand: 'Motorola' },
  { name: 'Sony', logo: '/brands/sony.svg?v=2', sizeClass: 'h-7 sm:h-8', queryBrand: 'Sony' },
  { name: 'Marshall', logo: '/brands/marshall.svg?v=2', sizeClass: 'h-8 sm:h-10', queryBrand: 'Marshall' },
  { name: 'Dell', logo: '/brands/dell.svg?v=2', sizeClass: 'h-10 sm:h-12', queryBrand: 'Dell' },
  { name: 'Asus', logo: '/brands/asus.svg?v=2', sizeClass: 'h-7 sm:h-8', queryBrand: 'Asus' },
  { name: 'Anker', logo: '/brands/anker.svg?v=2', sizeClass: 'h-7 sm:h-9', queryBrand: 'Anker' },
  { name: 'Bose', logo: '/brands/bose.svg?v=2', sizeClass: 'h-6 sm:h-7' },
  { name: 'JBL', logo: '/brands/jbl.svg?v=2', sizeClass: 'h-9 sm:h-11' },
  { name: 'Lenovo', logo: '/brands/lenovo.svg?v=2', sizeClass: 'h-8 sm:h-9' },
  { name: 'HP', logo: '/brands/hp.svg?v=2', sizeClass: 'h-10 sm:h-12' },
  { name: 'LG', logo: '/brands/lg.svg?v=2', sizeClass: 'h-9 sm:h-11' },
];

export default function BrandMarquee() {
  return (
    <section
      className="bg-[#FFFFFF] border-b border-[#E9E9E9] py-10 sm:py-12 overflow-hidden select-none"
      aria-label="Authorized Global Partners"
    >
      <div className="container-custom mb-8 text-center">
        <p className="text-xs font-extrabold uppercase tracking-[0.26em] text-[#858585]">
          Authorized Global Partners
        </p>
      </div>

      {/* Seamless Floating Logo-Only Marquee */}
      <div className="relative w-full overflow-hidden group">
        <div className="pointer-events-none absolute inset-y-0 left-0 w-16 sm:w-36 bg-gradient-to-r from-[#FFFFFF] to-transparent z-10" />
        <div className="pointer-events-none absolute inset-y-0 right-0 w-16 sm:w-36 bg-gradient-to-l from-[#FFFFFF] to-transparent z-10" />

        <div className="flex w-max items-center animate-brand-marquee group-hover:[animation-play-state:paused]">
          {[0, 1].map((trackIdx) => (
            <div
              key={trackIdx}
              className="flex items-center gap-14 sm:gap-20 md:gap-24 px-7 sm:px-10"
              aria-hidden={trackIdx === 1}
            >
              {showcaseBrands.map((brand) => {
                const href = brand.queryBrand
                  ? `/products?brand=${encodeURIComponent(brand.queryBrand)}`
                  : `/products?search=${encodeURIComponent(brand.name)}`;

                return (
                  <Link
                    key={`${trackIdx}-${brand.name}`}
                    href={href}
                    title={`Shop ${brand.name}`}
                    aria-label={`Shop ${brand.name}`}
                    className="flex items-center justify-center opacity-90 hover:opacity-100 hover:scale-110 transition-all duration-200 shrink-0"
                  >
                    <img
                      src={brand.logo}
                      alt={brand.name}
                      className={`${brand.sizeClass} w-auto max-w-none object-contain block`}
                      loading="eager"
                    />
                  </Link>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
