'use client';

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import { motion, AnimatePresence } from 'framer-motion';
import { HeroSlide } from '@/types';
import { HeroTiltState } from '@/hooks/useHeroTilt';
import { FALLBACK_PRODUCT_IMAGE } from '@/data/productImages';

interface HeroStage3DProps {
  slide: HeroSlide;
  slideIndex: number;
  tilt: HeroTiltState;
  onPointerMove: (e: React.PointerEvent<HTMLElement>) => void;
  onPointerEnter: () => void;
  onPointerLeave: () => void;
}

const EASE_OUT_EXPO = [0.22, 1, 0.36, 1] as const;
const EASE_IN_EXPO = [0.55, 0, 0.1, 1] as const;

export default function HeroStage3D({
  slide,
  slideIndex,
  tilt,
  onPointerMove,
  onPointerEnter,
  onPointerLeave,
}: HeroStage3DProps) {
  const [imageError, setImageError] = useState(false);

  useEffect(() => {
    setImageError(false);
  }, [slide.image]);

  const restingTilt = slide.stageTilt || { x: -4, y: 10 };
  const callout = slide.callout || {
    label: 'CAMERA SYSTEM',
    text: slide.badgeCamera || 'Flagship Pro Optics',
    anchor: 'camera' as const,
  };

  const currentImageUrl = (!imageError && slide.image) ? slide.image : FALLBACK_PRODUCT_IMAGE;

  const calloutParallaxX = tilt.parallaxX * 0.8;
  const calloutParallaxY = tilt.parallaxY * 0.8;

  return (
    <div className="relative w-full flex flex-col items-center">
      {/* MOBILE SPEC CALLOUT PILL */}
      <div className="sm:hidden w-full flex justify-center px-2 mb-3 z-30 pointer-events-none">
        <AnimatePresence initial={false}>
          <motion.div
            key={`callout-m-${slide.id || slideIndex}`}
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4, transition: { duration: 0.18 } }}
            transition={{ delay: 0.1, duration: 0.35, ease: EASE_OUT_EXPO }}
            className="max-w-full"
          >
            <div className="px-3 py-1.5 rounded-[8px] bg-white border border-[#E9E9E9] shadow-sm flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-center">
              <span className="w-2 h-2 rounded-full bg-[#B5122A] shrink-0" />
              <span className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#B5122A] shrink-0">
                {callout.label}
              </span>
              <span className="w-1 h-1 rounded-full bg-[#E9E9E9] shrink-0 hidden xs:inline-block" />
              <span className="text-[11px] font-semibold text-[#252525]">
                {callout.text}
              </span>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* CLEAN STUDIO SHOWCASE STAGE */}
      <div
        className="relative w-full aspect-square max-w-[280px] xs:max-w-[330px] sm:max-w-[420px] lg:max-w-[480px] mx-auto flex items-center justify-center select-none"
        style={{ perspective: '1200px' }}
        onPointerMove={onPointerMove}
        onPointerEnter={onPointerEnter}
        onPointerLeave={onPointerLeave}
      >
        <div
          className="relative w-full h-full flex items-center justify-center"
          style={{ transformStyle: 'preserve-3d' }}
        >
          {/* SOFT STUDIO BACKDROP DISC */}
          <div
            className="absolute w-[86%] h-[86%] rounded-full pointer-events-none"
            style={{
              background: 'radial-gradient(circle at 35% 30%, #FFFFFF 0%, #F5F5F5 65%, #EBEBEB 100%)',
              border: '1px solid #E9E9E9',
              boxShadow: 'inset 0 2px 10px rgba(255,255,255,0.9), 0 18px 40px rgba(0, 0, 0, 0.06)',
              transform: 'translateZ(-100px)',
            }}
          >
            <div className="absolute inset-[10%] rounded-full border border-[#E9E9E9]/70" />
          </div>

          {/* SUBTLE STUDIO FLOOR SHADOW */}
          <div
            className="absolute bottom-3 sm:bottom-5 w-[58%] h-5 sm:h-7 rounded-full pointer-events-none blur-md transition-all duration-300"
            style={{
              background: 'radial-gradient(ellipse at center, rgba(0,0,0,0.14) 0%, transparent 75%)',
              transform: `translateZ(-20px) scale(${1 + Math.abs(tilt.tiltX) * 0.015})`,
            }}
          />

          {/* PRIMARY PRODUCT PRESENTATION */}
          <div
            className="relative w-[78%] h-[82%] sm:w-[76%] sm:h-[84%] flex items-center justify-center z-10"
            style={{
              transformStyle: 'preserve-3d',
              transform: `rotateX(${tilt.tiltX * 0.65}deg) rotateY(${tilt.tiltY * 0.65}deg) translate3d(${tilt.parallaxX * 0.5}px, ${tilt.parallaxY * 0.5}px, 20px)`,
              willChange: 'transform',
            }}
          >
            <AnimatePresence initial={false}>
              <motion.div
                key={`phone-${slide.id || slideIndex}`}
                className="absolute inset-0 flex items-center justify-center"
                initial={
                  tilt.reducedMotion
                    ? { opacity: 0 }
                    : { rotateY: 20, x: 40, scale: 0.96, opacity: 0 }
                }
                animate={
                  tilt.reducedMotion
                    ? { opacity: 1 }
                    : { rotateY: restingTilt.y * 0.5, x: 0, scale: 1, opacity: 1 }
                }
                exit={
                  tilt.reducedMotion
                    ? { opacity: 0 }
                    : {
                        rotateY: -18,
                        x: -36,
                        scale: 0.96,
                        opacity: 0,
                        transition: { duration: 0.35, ease: EASE_IN_EXPO },
                      }
                }
                transition={{
                  duration: tilt.reducedMotion ? 0.25 : 0.55,
                  ease: EASE_OUT_EXPO,
                }}
                style={{ transformStyle: 'preserve-3d' }}
              >
                <div className="relative w-full h-full drop-shadow-[0_18px_28px_rgba(0,0,0,0.16)]">
                  <Image
                    src={currentImageUrl}
                    alt={slide.subtitle || slide.title}
                    fill
                    sizes="(max-width: 640px) 260px, (max-width: 1024px) 420px, 500px"
                    className="object-contain p-2 sm:p-4 select-none pointer-events-none"
                    priority
                    unoptimized
                    onError={() => setImageError(true)}
                  />
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* DESKTOP CALLOUT CARD */}
          <div className="hidden sm:block">
            <AnimatePresence initial={false}>
              <motion.div
                key={`callout-d-${slide.id || slideIndex}`}
                initial={{ opacity: 0, y: -8, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4, scale: 0.94, transition: { duration: 0.2 } }}
                transition={{ delay: 0.2, duration: 0.4, ease: EASE_OUT_EXPO }}
                className="absolute sm:top-5 sm:-right-2 md:top-6 md:-right-4 lg:top-8 lg:-right-6 z-30 pointer-events-auto"
                style={{
                  transform: `translate3d(${calloutParallaxX}px, ${calloutParallaxY}px, 50px)`,
                  transformStyle: 'preserve-3d',
                }}
              >
                <div className="px-3.5 py-2.5 rounded-[8px] bg-white border border-[#E9E9E9] shadow-[0_6px_20px_rgba(0,0,0,0.06)] text-left min-w-[155px] sm:min-w-[175px] hover:border-[#B5122A]/40 transition-colors">
                  <div className="flex items-center gap-1.5 mb-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#B5122A]" />
                    <span className="text-[9px] font-bold uppercase tracking-[0.14em] text-[#B5122A]">
                      {callout.label}
                    </span>
                  </div>
                  <p className="text-[11px] font-bold text-[#252525] tracking-tight leading-snug">
                    {callout.text}
                  </p>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  );
}
