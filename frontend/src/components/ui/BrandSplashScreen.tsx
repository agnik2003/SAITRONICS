import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

/**
 * Minimal, sleek brand splash featuring an optical hairline unveil
 * locked directly to the official SAITRONICS wordmark silhouette.
 */
export default function BrandSplashScreen() {
  const [visible, setVisible] = useState(true);
  const prefersReduced =
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(false), prefersReduced ? 240 : 1020);
    return () => window.clearTimeout(timer);
  }, [prefersReduced]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="saitronics-splash"
          initial={{ opacity: 1 }}
          exit={{
            opacity: 0,
            scale: 1.015,
            transition: { duration: 0.34, ease: [0.22, 1, 0.36, 1] },
          }}
          className="fixed inset-0 z-[100] bg-[#FFFFFF] flex flex-col items-center justify-center px-6 select-none pointer-events-none"
          role="status"
          aria-label="Loading SAITRONICS"
        >
          {/* Whisper-soft optical vignette behind centered mark */}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[radial-gradient(circle_at_50%_48%,rgba(181,18,42,0.03),transparent_56%)]"
          />

          <div className="relative flex flex-col items-center gap-6">
            {/* Optical Curtain Reveal */}
            <div className="relative inline-flex items-center justify-center">
              {/* Soft ghost mark present from frame 0 */}
              <img
                src="/saitronics-logo.png"
                alt=""
                aria-hidden="true"
                className="h-11 sm:h-[54px] w-auto max-w-[260px] sm:max-w-[304px] object-contain opacity-[0.08] grayscale"
              />

              {/* Laser-unveiled crisp brand mark */}
              <motion.img
                src="/saitronics-logo.png"
                alt="SAITRONICS — Elevating Your Mobile Experience"
                initial={
                  prefersReduced
                    ? { opacity: 1 }
                    : { clipPath: 'inset(0 100% 0 0)' }
                }
                animate={{ clipPath: 'inset(0 0% 0 0)' }}
                transition={{
                  duration: prefersReduced ? 0.01 : 0.62,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="absolute inset-0 w-full h-full object-contain"
              />

              {/* Specular light glint constrained inside exact logo silhouette */}
              {!prefersReduced && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 overflow-hidden saitronics-logo-mask"
                >
                  <motion.div
                    initial={{ x: '-110%' }}
                    animate={{ x: '115%' }}
                    transition={{
                      delay: 0.44,
                      duration: 0.56,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    className="w-full h-full bg-[linear-gradient(108deg,transparent_34%,rgba(255,255,255,0.72)_50%,transparent_66%)]"
                  />
                </div>
              )}

              {/* Razor-thin vertical optical scan hairline leading the unveil */}
              {!prefersReduced && (
                <motion.div
                  aria-hidden="true"
                  initial={{ left: '0%', opacity: 0 }}
                  animate={{ left: '100%', opacity: [0, 0.95, 0.95, 0] }}
                  transition={{ duration: 0.62, ease: [0.22, 1, 0.36, 1] }}
                  className="pointer-events-none absolute -top-2 -bottom-2 w-[1.5px] -translate-x-1/2 rounded-full bg-gradient-to-b from-transparent via-[#B5122A] to-transparent shadow-[0_0_10px_rgba(181,18,42,0.32)]"
                />
              )}
            </div>

            {/* Symmetrical center-origin precision hairline track */}
            <div className="relative w-36 sm:w-44 h-[1.5px] rounded-full bg-[#EFEFEF] overflow-hidden">
              <motion.div
                className="h-full w-full origin-center bg-gradient-to-r from-[#B5122A]/65 via-[#B5122A] to-[#B5122A]/65 rounded-full"
                initial={{ scaleX: prefersReduced ? 1 : 0 }}
                animate={{ scaleX: 1 }}
                transition={{
                  duration: prefersReduced ? 0.15 : 0.88,
                  ease: [0.22, 1, 0.36, 1],
                }}
              />
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
