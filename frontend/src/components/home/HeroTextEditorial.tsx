'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { HeroSlide } from '@/types';

interface HeroTextEditorialProps {
  slide: HeroSlide;
  slideIndex: number;
  reducedMotion?: boolean;
}

const EASE_OUT = [0.22, 1, 0.36, 1] as const;

export default function HeroTextEditorial({
  slide,
  slideIndex,
  reducedMotion = false,
}: HeroTextEditorialProps) {
  const numericPrice = parseInt(slide.price?.replace(/[^0-9]/g, '') || '0', 10);
  const [displayPrice, setDisplayPrice] = useState(numericPrice);

  useEffect(() => {
    if (reducedMotion || !numericPrice) {
      setDisplayPrice(numericPrice);
      return;
    }

    const durationMs = 500;
    const startTimestamp = performance.now();
    let frameId: number;

    const animateCounter = (now: number) => {
      const elapsed = now - startTimestamp;
      const progress = Math.min(1, elapsed / durationMs);
      const easedProgress = 1 - Math.pow(1 - progress, 3);
      const current = Math.round(numericPrice * easedProgress);
      setDisplayPrice(current);

      if (progress < 1) {
        frameId = requestAnimationFrame(animateCounter);
      }
    };

    frameId = requestAnimationFrame(animateCounter);
    return () => cancelAnimationFrame(frameId);
  }, [numericPrice, slideIndex, reducedMotion]);

  const formattedDisplayPrice = `₹${displayPrice.toLocaleString('en-IN')}`;

  const eyebrowRaw = slide.eyebrow || 'FLAGSHIP ARCHITECTURE';
  const cleanedEyebrow = eyebrowRaw
    .replace(/NEW\s*LAUNCH/gi, '')
    .replace(/^[\s•]+|[\s•]+$/g, '')
    .trim();
  const subBadgeText = cleanedEyebrow || 'FLAGSHIP ARCHITECTURE';

  return (
    <div className="flex flex-col justify-center min-h-[380px] xs:min-h-[410px] sm:min-h-[440px] lg:min-h-[470px] text-left">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div
          key={`content-${slide.id || slideIndex}`}
          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
          animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
          exit={
            reducedMotion
              ? { opacity: 0 }
              : { opacity: 0, y: -12, transition: { duration: 0.24, ease: EASE_OUT } }
          }
          transition={{ duration: 0.45, ease: EASE_OUT }}
          className="space-y-4 sm:space-y-5"
        >
          {/* 1. CLEAN CHERRY RED LAUNCH BADGE */}
          <div className="inline-flex max-w-full items-center">
            <div className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 px-3 py-1.5 rounded-[6px] bg-[#FFF1F2] border border-[#B5122A]/20">
              <span className="w-2 h-2 rounded-full bg-[#B5122A] shrink-0" />
              <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.12em] text-[#B5122A]">
                New Launch
              </span>
              {subBadgeText && (
                <>
                  <span className="w-1 h-1 rounded-full bg-[#B5122A]/30 shrink-0" />
                  <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.06em] text-[#666666]">
                    {subBadgeText}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* 2. EDITORIAL HEADLINE & PROMINENT MODEL TITLE */}
          <div className="space-y-2.5 min-w-0">
            <h1 className="font-heading text-[26px] xs:text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-[#252525] leading-[1.08] break-words">
              <span>{slide.title} </span>
              <span className="relative inline-block text-[#B5122A]">
                {slide.highlight}
                <span className="block w-full h-[3px] bg-[#B5122A]/85 rounded-full mt-1" />
              </span>
            </h1>

            {/* Brand & Model Showcase Strip */}
            <div className="pt-1 flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-1 rounded-[5px] bg-[#B5122A] text-white text-[11px] font-bold tracking-wider uppercase shrink-0">
                {slide.brand || 'FLAGSHIP'}
              </span>
              <h2 className="text-base xs:text-lg sm:text-xl lg:text-2xl font-heading font-bold text-[#252525] tracking-tight min-w-0">
                {slide.subtitle}
              </h2>
            </div>
          </div>

          {/* 3. DESCRIPTION */}
          <p className="text-xs sm:text-sm text-[#666666] leading-relaxed max-w-xl line-clamp-3 sm:line-clamp-none font-sans">
            {slide.description}
          </p>

          {/* 4. TECHNICAL SPEC CHIPS */}
          {slide.specs && slide.specs.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {slide.specs.map((spec) => (
                <span
                  key={spec}
                  className="px-3 py-1.5 rounded-[6px] bg-[#F7F7F7] border border-[#E9E9E9] text-xs font-medium text-[#252525]"
                >
                  {spec}
                </span>
              ))}
            </div>
          )}

          {/* 5. PRICING & PRIMARY ACTION */}
          <div className="pt-2 flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-8">
            <div>
              <span className="text-[11px] uppercase tracking-wider text-[#666666] block font-semibold">
                Showroom Price
              </span>
              <div className="flex items-baseline gap-2.5 mt-0.5">
                <span className="font-heading text-2xl sm:text-3xl font-extrabold text-[#B5122A] tabular-nums tracking-tight">
                  {formattedDisplayPrice}
                </span>
                {slide.originalPrice && (
                  <span className="text-xs sm:text-sm text-[#858585] line-through tabular-nums">
                    {slide.originalPrice}
                  </span>
                )}
                {slide.discount && (
                  <span className="px-2 py-0.5 rounded-[5px] bg-[#FFF1F2] border border-[#B5122A]/20 text-[#B5122A] text-[11px] font-bold uppercase">
                    {slide.discount}
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                href={slide.buttonLink || `/products/${slide.slug}`}
                className="btn-primary text-xs font-semibold py-3.5 px-6 group"
              >
                <span>{slide.buttonText || 'Discover Device'}</span>
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
              <Link
                href="/products"
                className="btn-secondary hidden xs:inline-flex text-xs font-semibold py-3.5 px-5"
              >
                All Models
              </Link>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
