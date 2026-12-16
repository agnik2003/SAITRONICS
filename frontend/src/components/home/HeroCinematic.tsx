import React, { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useSiteContentStore } from '@/store/siteContentStore';
import { useHeroTilt } from '@/hooks/useHeroTilt';
import { useAutoAdvance } from '@/hooks/useAutoAdvance';
import HeroStage3D from './HeroStage3D';
import HeroTextEditorial from './HeroTextEditorial';

export default function HeroCinematic() {
  const siteContent = useSiteContentStore((state) => state.content);
  const hasLoaded = useSiteContentStore((state) => state.hasLoaded);
  const rawSlides = siteContent?.heroSlides;
  const heroSlides = React.useMemo(() => {
    return rawSlides?.filter((s) => s.isActive) || [];
  }, [rawSlides]);

  const touchStartXRef = useRef<number | null>(null);
  const heroContainerRef = useRef<HTMLDivElement | null>(null);

  const {
    activeSlide,
    progress,
    isTransitioning,
    changeSlide,
    nextSlide,
    prevSlide,
  } = useAutoAdvance({
    totalSlides: heroSlides.length,
    intervalMs: 6500,
    transitionDurationMs: 500,
    isPaused: false,
  });

  const currentHero = heroSlides[activeSlide] || heroSlides[0];

  const { tilt, onPointerMove, onPointerEnter, onPointerLeave } = useHeroTilt({
    maxTiltX: 6,
    maxTiltY: 9,
    baseTilt: currentHero?.stageTilt || { x: -4, y: 10 },
  });

  useEffect(() => {
    if (heroSlides.length <= 1) return;
    const nextIdx = (activeSlide + 1) % heroSlides.length;
    const nextImg = heroSlides[nextIdx]?.image;
    if (nextImg && typeof window !== 'undefined') {
      const img = new window.Image();
      img.src = nextImg;
    }
  }, [activeSlide, heroSlides]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') {
        return;
      }
      if (e.key === 'ArrowLeft') prevSlide();
      else if (e.key === 'ArrowRight') nextSlide();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [nextSlide, prevSlide]);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current !== null) {
      const diff = touchStartXRef.current - e.changedTouches[0].clientX;
      if (Math.abs(diff) > 40) {
        if (diff > 0) nextSlide();
        else prevSlide();
      }
    }
    touchStartXRef.current = null;
  };

  if (!hasLoaded) {
    return (
      <section className="relative min-h-[480px] sm:min-h-[560px] lg:min-h-[620px] border-b border-[#E9E9E9] bg-[#FDFCFC] animate-pulse" />
    );
  }

  if (!currentHero) return null;

  return (
    <section
      ref={heroContainerRef}
      className="relative min-h-[480px] sm:min-h-[560px] lg:min-h-[620px] flex items-center justify-center overflow-hidden border-b border-[#E9E9E9] bg-[#FDFCFC] select-none"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      aria-label="Flagship Product Showcase"
    >
      {/* Muted Deep Wine-Crimson Architectural Studio Falloff (Zero Blob Edges) */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          backgroundImage: [
            'radial-gradient(ellipse 46% 58% at 74% 50%, rgba(132, 16, 35, 0.085) 0%, rgba(152, 22, 42, 0.045) 36%, rgba(170, 28, 50, 0.015) 62%, rgba(253, 252, 252, 0) 82%)',
            'radial-gradient(ellipse 36% 44% at 69% 46%, rgba(108, 11, 27, 0.055) 0%, rgba(140, 18, 38, 0.02) 48%, rgba(253, 252, 252, 0) 78%)',
          ].join(', '),
        }}
      />
      <div className="absolute top-0 inset-x-0 h-[1px] bg-gradient-to-r from-transparent via-[#B5122A]/15 to-transparent pointer-events-none" />

      <div className="container-custom py-8 sm:py-12 lg:py-14 relative z-10 w-full">
        <div className="grid grid-cols-12 gap-6 lg:gap-12 items-center">
          <div className="col-span-12 md:col-span-7 lg:col-span-7 order-2 md:order-1 min-w-0">
            <HeroTextEditorial
              slide={currentHero}
              slideIndex={activeSlide}
              reducedMotion={tilt.reducedMotion}
            />
          </div>

          <div className="col-span-12 md:col-span-5 lg:col-span-5 order-1 md:order-2 flex items-center justify-center min-w-0">
            <HeroStage3D
              slide={currentHero}
              slideIndex={activeSlide}
              tilt={tilt}
              onPointerMove={onPointerMove}
              onPointerEnter={onPointerEnter}
              onPointerLeave={onPointerLeave}
            />
          </div>

          {heroSlides.length > 1 && (
            <div className="col-span-12 order-3 pt-5 sm:pt-6 border-t border-[#E9E9E9] flex items-center justify-between gap-4 sm:gap-8">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-mono shrink-0">
                <div className="h-5 sm:h-6 overflow-hidden relative w-6 text-center">
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.span
                      key={activeSlide}
                      initial={{ y: 14, opacity: 0 }}
                      animate={{ y: 0, opacity: 1 }}
                      exit={{ y: -14, opacity: 0 }}
                      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                      className="block font-bold text-[#252525] tabular-nums"
                    >
                      {String(activeSlide + 1).padStart(2, '0')}
                    </motion.span>
                  </AnimatePresence>
                </div>
                <span className="text-[#E9E9E9]">/</span>
                <span className="text-[#858585] tabular-nums">
                  {String(heroSlides.length).padStart(2, '0')}
                </span>
              </div>

              <div className="flex items-center gap-2 flex-1 max-w-[240px] sm:max-w-[420px]">
                {heroSlides.map((slide, idx) => {
                  const isCurrent = idx === activeSlide;
                  const isPast = idx < activeSlide;

                  return (
                    <button
                      key={slide.id || idx}
                      type="button"
                      onClick={() => changeSlide(idx)}
                      disabled={isTransitioning && isCurrent}
                      aria-label={`Switch to slide ${idx + 1}`}
                      className="relative flex-1 h-1.5 rounded-full overflow-hidden bg-[#E9E9E9] hover:bg-[#D4D4D4] transition-colors cursor-pointer"
                    >
                      {isPast && <div className="h-full w-full bg-[#B5122A]" />}
                      {isCurrent && (
                        <div
                          className="h-full bg-[#B5122A] rounded-full will-change-[width]"
                          style={{ width: `${progress * 100}%` }}
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={prevSlide}
                  disabled={isTransitioning}
                  className="w-8 h-8 sm:w-9 sm:h-9 rounded-full border border-[#E9E9E9] bg-white hover:bg-[#B5122A] hover:border-[#B5122A] hover:text-white active:scale-95 flex items-center justify-center text-[#252525] transition-all cursor-pointer shadow-sm disabled:opacity-50"
                  aria-label="Previous Slide"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={nextSlide}
                  disabled={isTransitioning}
                  className="w-8 h-8 sm:w-9 sm:h-9 rounded-full border border-[#E9E9E9] bg-white hover:bg-[#B5122A] hover:border-[#B5122A] hover:text-white active:scale-95 flex items-center justify-center text-[#252525] transition-all cursor-pointer shadow-sm disabled:opacity-50"
                  aria-label="Next Slide"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
