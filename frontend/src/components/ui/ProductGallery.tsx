'use client';

import { useState, useEffect, useCallback, useRef, TouchEvent } from 'react';
import Image from 'next/image';
import { ChevronLeft, ChevronRight, ZoomIn, X, Maximize2 } from 'lucide-react';
import { ProductImage, ColorVariant } from '@/types';
import { FALLBACK_PRODUCT_IMAGE } from '@/data/productImages';
import ImageZoom from './ImageZoom';

interface ProductGalleryProps {
  images: ProductImage[];
  colorVariants?: ColorVariant[];
  selectedColor?: string;
  productName: string;
}

export default function ProductGallery({
  images: defaultImages,
  colorVariants,
  selectedColor,
  productName,
}: ProductGalleryProps) {
  const activeImages: ProductImage[] = (() => {
    if (selectedColor && colorVariants) {
      const variant = colorVariants.find(v => v.name === selectedColor);
      if (variant && variant.images && variant.images.length > 0) return variant.images;
    }
    return defaultImages && defaultImages.length > 0
      ? defaultImages
      : [{ id: 'fallback', url: FALLBACK_PRODUCT_IMAGE, alt: productName, angle: 'front' }];
  })();

  const [activeIndex, setActiveIndex] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isZoomMode, setIsZoomMode] = useState(false);
  const [imgErrorMap, setImgErrorMap] = useState<Record<string, boolean>>({});

  const touchStartX = useRef<number>(0);
  const touchEndX = useRef<number>(0);

  useEffect(() => {
    setActiveIndex(0);
  }, [selectedColor]);

  useEffect(() => {
    if (isFullscreen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isFullscreen]);

  const prev = useCallback(() => {
    setActiveIndex(i => (i === 0 ? activeImages.length - 1 : i - 1));
  }, [activeImages.length]);

  const next = useCallback(() => {
    setActiveIndex(i => (i === activeImages.length - 1 ? 0 : i + 1));
  }, [activeImages.length]);

  useEffect(() => {
    if (!isFullscreen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') prev();
      if (e.key === 'ArrowRight') next();
      if (e.key === 'Escape') {
        setIsFullscreen(false);
        setIsZoomMode(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isFullscreen, activeIndex, activeImages.length, prev, next]);

  const handleTouchStart = (e: TouchEvent) => {
    touchStartX.current = e.targetTouches[0].clientX;
  };
  const handleTouchMove = (e: TouchEvent) => {
    touchEndX.current = e.targetTouches[0].clientX;
  };
  const handleTouchEnd = () => {
    const diff = touchStartX.current - touchEndX.current;
    if (Math.abs(diff) > 40) {
      if (diff > 0) next();
      else prev();
    }
  };

  const currentImage = activeImages[activeIndex] || activeImages[0];
  const currentUrl = imgErrorMap[currentImage.id] ? FALLBACK_PRODUCT_IMAGE : currentImage.url;

  return (
    <div className="flex flex-col-reverse sm:flex-row gap-4">
      {/* Vertical Thumbnails List */}
      {activeImages.length > 1 && (
        <div className="flex flex-row sm:flex-col gap-2.5 overflow-x-auto sm:overflow-y-auto sm:max-h-[560px] pb-2 sm:pb-0 scrollbar-hide">
          {activeImages.map((img, i) => {
            const isSelected = i === activeIndex;
            const thumbUrl = imgErrorMap[img.id] ? FALLBACK_PRODUCT_IMAGE : img.url;
            return (
              <button
                key={img.id}
                type="button"
                onClick={() => setActiveIndex(i)}
                className={`relative flex-shrink-0 w-16 h-16 sm:w-20 sm:h-20 rounded-[8px] overflow-hidden bg-[#FAFAFA] transition-all duration-200 focus:outline-none cursor-pointer ${
                  isSelected
                    ? 'border-2 border-[#B5122A] shadow-sm'
                    : 'border border-[#E9E9E9] opacity-75 hover:opacity-100 hover:border-[#252525]/30'
                }`}
                aria-label={`View ${img.angle} angle`}
              >
                <Image
                  src={thumbUrl}
                  alt={img.alt}
                  fill
                  className="object-contain p-1.5"
                  sizes="80px"
                  onError={() => setImgErrorMap(prev => ({ ...prev, [img.id]: true }))}
                  unoptimized
                />
              </button>
            );
          })}
        </div>
      )}

      {/* Main White Studio Showcase Stage */}
      <div
        className="relative flex-1 aspect-square bg-[#FFFFFF] border border-[#E9E9E9] rounded-[10px] overflow-hidden group shadow-[0_1px_3px_rgba(0,0,0,0.04)]"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        {/* Counter Badge */}
        <div className="absolute top-3.5 left-3.5 z-10 px-2.5 py-1 rounded-[6px] bg-[#F7F7F7] border border-[#E9E9E9] text-[#252525] font-mono text-[10px] font-bold tabular-nums">
          {activeIndex + 1} / {activeImages.length}
        </div>

        {/* Fullscreen Expand Action */}
        <button
          type="button"
          onClick={() => setIsFullscreen(true)}
          className="absolute top-3.5 right-3.5 z-10 w-8 h-8 rounded-[6px] bg-white border border-[#E9E9E9] text-[#666666] hover:text-[#B5122A] hover:border-[#B5122A]/40 flex items-center justify-center transition-all shadow-sm cursor-pointer"
          aria-label="Full screen viewer"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>

        {/* Angle Tag */}
        <div className="absolute bottom-3.5 left-3.5 z-10 px-2.5 py-1 rounded-[6px] bg-[#FFF1F2] border border-[#B5122A]/20 text-[#B5122A] text-[10px] font-bold uppercase tracking-wider">
          {currentImage.angle || 'Front View'}
        </div>

        {/* Zoom Hint */}
        <div className="absolute bottom-3.5 right-3.5 z-10 hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] bg-[#F7F7F7] border border-[#E9E9E9] text-[#666666] text-[10px] font-semibold">
          <ZoomIn className="w-3 h-3 text-[#B5122A]" />
          <span>Hover to zoom</span>
        </div>

        {/* Main Image */}
        <div className="w-full h-full p-8 flex items-center justify-center">
          <ImageZoom
            src={currentUrl}
            alt={currentImage.alt}
            zoomScale={2.2}
          />
        </div>

        {/* Previous / Next Controls */}
        {activeImages.length > 1 && (
          <>
            <button
              type="button"
              onClick={prev}
              className="absolute left-3 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-white border border-[#E9E9E9] text-[#252525] flex items-center justify-center transition-all opacity-0 group-hover:opacity-100 hover:border-[#B5122A] hover:text-[#B5122A] shadow-md cursor-pointer"
              aria-label="Previous Image"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={next}
              className="absolute right-3 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-white border border-[#E9E9E9] text-[#252525] flex items-center justify-center transition-all opacity-0 group-hover:opacity-100 hover:border-[#B5122A] hover:text-[#B5122A] shadow-md cursor-pointer"
              aria-label="Next Image"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </>
        )}
      </div>

      {/* Fullscreen Lightbox Modal (Clean White Gallery View) */}
      {isFullscreen && (
        <div
          className="fixed inset-0 z-[100] bg-white/95 backdrop-blur-xl flex flex-col p-4 sm:p-6 animate-in fade-in duration-200"
          role="dialog"
          aria-label={`${productName} Lightbox Gallery`}
        >
          {/* Header */}
          <div className="flex items-center justify-between pb-4 border-b border-[#E9E9E9]">
            <div>
              <p className="text-[#252525] font-heading font-bold text-base sm:text-lg">{productName}</p>
              <p className="text-xs text-[#666666] font-mono mt-0.5">
                0{activeIndex + 1} / 0{activeImages.length} • Angle: <span className="text-[#B5122A] uppercase font-semibold">{currentImage.angle}</span>
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setIsZoomMode(z => !z)}
                className={`px-3 py-1.5 rounded-[6px] text-xs font-semibold border transition-all cursor-pointer ${
                  isZoomMode
                    ? 'bg-[#B5122A] text-white border-[#B5122A]'
                    : 'bg-[#F7F7F7] border-[#E9E9E9] text-[#252525] hover:border-[#B5122A]'
                }`}
              >
                {isZoomMode ? 'Zoom 3x (Active)' : 'Enable 3x Zoom'}
              </button>
              <button
                type="button"
                onClick={() => { setIsFullscreen(false); setIsZoomMode(false); }}
                className="w-9 h-9 rounded-[6px] bg-[#F7F7F7] border border-[#E9E9E9] hover:bg-[#B5122A] hover:border-[#B5122A] hover:text-white text-[#252525] flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Close Lightbox"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Main Stage */}
          <div
            className="flex-1 relative flex items-center justify-center my-4 overflow-hidden"
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
          >
            {isZoomMode ? (
              <ImageZoom src={currentUrl} alt={currentImage.alt} zoomScale={3.2} />
            ) : (
              <div className="relative w-full h-full max-h-[75vh]">
                <Image
                  src={currentUrl}
                  alt={currentImage.alt}
                  fill
                  className="object-contain"
                  sizes="100vw"
                  unoptimized
                  priority
                />
              </div>
            )}

            {activeImages.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={prev}
                  className="absolute left-4 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white border border-[#E9E9E9] text-[#252525] flex items-center justify-center hover:bg-[#B5122A] hover:border-[#B5122A] hover:text-white shadow-md transition-all cursor-pointer"
                  aria-label="Previous"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={next}
                  className="absolute right-4 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white border border-[#E9E9E9] text-[#252525] flex items-center justify-center hover:bg-[#B5122A] hover:border-[#B5122A] hover:text-white shadow-md transition-all cursor-pointer"
                  aria-label="Next"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </>
            )}
          </div>

          {/* Bottom Thumbnails Strip */}
          <div className="flex items-center justify-center gap-2.5 overflow-x-auto py-3 scrollbar-hide border-t border-[#E9E9E9]">
            {activeImages.map((img, i) => (
              <button
                key={img.id}
                type="button"
                onClick={() => setActiveIndex(i)}
                className={`relative w-12 h-12 rounded-[6px] overflow-hidden border bg-[#FAFAFA] transition-all cursor-pointer ${
                  i === activeIndex
                    ? 'border-2 border-[#B5122A] scale-105 shadow-sm'
                    : 'border-[#E9E9E9] opacity-60 hover:opacity-100'
                }`}
              >
                <Image src={img.url} alt={img.alt} fill className="object-contain p-1" sizes="48px" unoptimized />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
