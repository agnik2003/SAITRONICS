'use client';

import React from 'react';
import Link from 'next/link';

interface SaitronicsLogoProps {
  href?: string;
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
  subtitle?: string;
  className?: string;
}

/**
 * Official Saitronics Brand Logo adapted for Clean White / Soft-Light surfaces.
 * Features the Cherry Red (#B5122A) geometric precision emblem paired with
 * Dark Charcoal (#252525) & Cherry Red wordmark.
 */
export default function SaitronicsLogo({
  href = '/',
  size = 'md',
  showTagline = true,
  subtitle = 'Technology. Style. Experience.',
  className = '',
}: SaitronicsLogoProps) {
  const dimensions = {
    sm: { box: 'w-7 h-7 sm:w-8 sm:h-8', svg: 'w-3.5 h-3.5 sm:w-4 sm:h-4', title: 'text-sm sm:text-base', tag: 'text-[8px]' },
    md: { box: 'w-7 h-7 sm:w-9 sm:h-9', svg: 'w-4 h-4 sm:w-5 sm:h-5', title: 'text-base sm:text-xl', tag: 'text-[9px]' },
    lg: { box: 'w-10 h-10 sm:w-11 sm:h-11', svg: 'w-5 h-5 sm:w-6 sm:h-6', title: 'text-xl sm:text-2xl', tag: 'text-[10px]' },
  }[size];

  const inner = (
    <div className={`inline-flex items-center gap-2 sm:gap-2.5 flex-shrink-0 group ${className}`}>
      {/* Architectural Cherry Red Emblem */}
      <div
        className={`relative ${dimensions.box} rounded-[8px] bg-[#B5122A] group-hover:bg-[#8F1024] flex items-center justify-center shadow-sm transition-colors duration-200`}
      >
        <svg
          viewBox="0 0 32 32"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={dimensions.svg}
          aria-hidden="true"
        >
          <path
            d="M21.5 9.5C20.2 8.4 18.2 7.8 15.8 7.8C11.9 7.8 9.5 9.7 9.5 12.3C9.5 15.1 12.1 16.2 16.2 17.1C19.8 17.9 21.5 18.9 21.5 20.9C21.5 22.8 19.6 24.2 16.1 24.2C13.3 24.2 10.9 23.2 9.4 21.7"
            stroke="#FFFFFF"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="24" cy="24" r="2.2" fill="#FFFFFF" />
        </svg>
      </div>

      {/* Typography Wordmark */}
      <div className="flex flex-col text-left">
        <span className={`font-heading ${dimensions.title} font-extrabold tracking-tight text-[#252525] leading-none`}>
          SAI<span className="text-[#B5122A]">TRONICS</span>
        </span>
        {showTagline && (
          <span
            className={`${dimensions.tag} uppercase tracking-[0.18em] text-[#666666] font-semibold mt-0.5 leading-none`}
          >
            {subtitle}
          </span>
        )}
      </div>
    </div>
  );

  if (href) {
    return (
      <Link href={href} aria-label="Saitronics Home">
        {inner}
      </Link>
    );
  }

  return inner;
}
