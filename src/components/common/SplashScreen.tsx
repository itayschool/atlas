import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

interface SplashScreenProps {
  enabled: boolean;
  durationMs: number;
  reduceMotion?: boolean;
  wallpaperUrl?: string;
  onActiveChange?: (active: boolean) => void;
}

/**
 * Opening Atlas splash screen rendered over an opaque copy of the active wallpaper
 * so the homepage is completely hidden until the transition reveals it.
 * Click, tap, or press Enter/Space/Escape to enter immediately.
 */
export const SplashScreen: React.FC<SplashScreenProps> = ({
  enabled,
  durationMs,
  reduceMotion = false,
  wallpaperUrl,
  onActiveChange,
}) => {
  const [visible, setVisible] = useState<boolean>(() => {
    if (!enabled) return false;
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') return false;
    }
    return true;
  });

  useEffect(() => {
    onActiveChange?.(visible);
  }, [visible, onActiveChange]);

  useEffect(() => {
    if (!visible) return;
    const clamped = Math.max(400, Math.min(4000, Number.isFinite(durationMs) ? durationMs : 1000));
    const timer = window.setTimeout(() => setVisible(false), clamped);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        setVisible(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [visible, durationMs]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="atlas-splash"
          data-testid="atlas-splash"
          role="dialog"
          aria-modal="true"
          aria-label="Atlas"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, scale: reduceMotion ? 1 : 1.02 }}
          transition={{ duration: reduceMotion ? 0.12 : 0.48, ease: [0.22, 1, 0.36, 1] }}
          onClick={() => setVisible(false)}
          className="fixed inset-0 z-[120] flex flex-col items-center justify-center px-6 select-none cursor-pointer overflow-hidden"
          style={{
            backgroundColor: 'var(--bg-canvas)',
          }}
        >
          {/* Opaque current wallpaper layer so homepage never bleeds through */}
          {wallpaperUrl ? (
            <img
              src={encodeURI(wallpaperUrl)}
              alt=""
              draggable={false}
              className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none"
            />
          ) : (
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background:
                  'radial-gradient(circle at 20% 15%, var(--mesh-a), transparent 48%), radial-gradient(circle at 80% 25%, var(--mesh-b), transparent 44%), var(--bg-canvas)',
              }}
            />
          )}

          {/* Subtle legibility vignette over the wallpaper */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'radial-gradient(circle at 50% 45%, rgba(4, 8, 20, 0.14), rgba(4, 8, 20, 0.44) 86%)',
            }}
          />

          <motion.div
            initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: reduceMotion ? 0.1 : 0.48, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 text-center"
          >
            <h1 className="font-display text-6xl sm:text-8xl font-bold tracking-[0.14em] text-white drop-shadow-[0_12px_40px_rgba(0,0,0,0.55)]">
              ATLAS
            </h1>
            <p className="mt-4 text-base sm:text-xl font-medium tracking-wide text-white/90 drop-shadow-[0_4px_16px_rgba(0,0,0,0.45)]">
              A brand new library experience
            </p>
          </motion.div>

          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.85 }}
            transition={{ delay: reduceMotion ? 0 : 0.2, duration: 0.35 }}
            className="z-10 absolute bottom-8 inset-x-0 text-center text-xs font-medium tracking-[0.18em] uppercase text-white/90 drop-shadow-[0_2px_10px_rgba(0,0,0,0.5)]"
          >
            now in beta!
          </motion.p>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
