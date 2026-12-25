import { Link } from 'react-router-dom';

interface SaitronicsLogoProps {
  href?: string;
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
  subtitle?: string;
  className?: string;
}

/**
 * Official SAITRONICS Brand Logo (transparent high-resolution asset cropped
 * tightly from the official brand mark with "Elevating Your Mobile Experience").
 */
export default function SaitronicsLogo({
  href = '/',
  size = 'md',
  showTagline = true,
  subtitle,
  className = '',
}: SaitronicsLogoProps) {
  const heightClasses = {
    sm: showTagline ? 'h-8 sm:h-9' : 'h-6 sm:h-7',
    md: showTagline ? 'h-9 sm:h-11 lg:h-12' : 'h-7 sm:h-9',
    lg: showTagline ? 'h-12 sm:h-14' : 'h-9 sm:h-11',
  }[size];

  const src = showTagline ? '/saitronics-logo.png' : '/saitronics-logo-compact.png';

  const inner = (
    <div className={`inline-flex flex-col items-start gap-1 shrink-0 group ${className}`}>
      <img
        src={src}
        alt="SAITRONICS — Elevating Your Mobile Experience"
        className={`${heightClasses} w-auto max-w-[185px] sm:max-w-[260px] object-contain object-left select-none transition-transform duration-200 group-hover:scale-[1.02]`}
        draggable={false}
      />
      {subtitle && (
        <span className="inline-block px-2 py-0.5 rounded-[4px] bg-[#FFF1F2] text-[#B5122A] border border-[#B5122A]/20 text-[9px] font-extrabold uppercase tracking-[0.12em] leading-none">
          {subtitle}
        </span>
      )}
    </div>
  );

  if (href) {
    return (
      <Link to={href} aria-label="Saitronics Home" className="inline-flex items-center shrink-0">
        {inner}
      </Link>
    );
  }

  return inner;
}
