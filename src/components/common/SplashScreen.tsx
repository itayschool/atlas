import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { getSplashStyleOption } from '../../services/splashStyles';
import type { SplashStyleId } from '../../types/library';

interface SplashScreenProps {
  enabled: boolean;
  durationMs: number;
  styleId?: SplashStyleId;
  previewNonce?: number;
  reduceMotion?: boolean;
  wallpaperUrl?: string;
  onActiveChange?: (active: boolean) => void;
}

const ATLAS_WORD = ['A', 'T', 'L', 'A', 'S'];

/**
 * Opening Atlas splash screen with 6 customizable animated intro themes
 * rendered with the real Atlas vector icon over an opaque copy of the active wallpaper.
 * Click, tap, or press Enter/Space/Escape to enter immediately.
 */
export const SplashScreen: React.FC<SplashScreenProps> = ({
  enabled,
  durationMs,
  styleId = 'glass-fold',
  previewNonce = 0,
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

  // Trigger a live preview whenever the user clicks "Preview" in Settings
  useEffect(() => {
    if (previewNonce > 0) {
      setVisible(true);
    }
  }, [previewNonce]);

  useEffect(() => {
    onActiveChange?.(visible);
  }, [visible, onActiveChange]);

  useEffect(() => {
    if (!visible) return;
    const baseMs = Math.max(500, Math.min(4000, Number.isFinite(durationMs) ? durationMs : 1200));
    const clamped = previewNonce > 0 ? Math.max(1800, baseMs) : baseMs;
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
  }, [visible, durationMs, previewNonce]);

  const style = getSplashStyleOption(styleId);
  const rm = reduceMotion;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key={`atlas-splash-${styleId}-${previewNonce}`}
          data-testid="atlas-splash"
          data-splash-style={styleId}
          role="dialog"
          aria-modal="true"
          aria-label="Atlas"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, scale: rm ? 1 : 1.03 }}
          transition={{ duration: rm ? 0.14 : 0.44, ease: [0.22, 1, 0.36, 1] }}
          onClick={() => setVisible(false)}
          className="fixed inset-0 z-[120] flex flex-col items-center justify-center px-6 select-none cursor-pointer overflow-hidden"
          style={{ backgroundColor: 'var(--bg-canvas)' }}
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
                  'radial-gradient(circle at 22% 18%, var(--mesh-a), transparent 48%), radial-gradient(circle at 78% 26%, var(--mesh-b), transparent 44%), var(--bg-canvas)',
              }}
            />
          )}

          {/* Style-matched atmospheric scrim */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                styleId === 'minimal-fade'
                  ? 'radial-gradient(circle at 50% 48%, rgba(4, 8, 20, 0.22), rgba(4, 8, 20, 0.56) 86%)'
                  : 'radial-gradient(circle at 50% 46%, rgba(4, 8, 20, 0.26), rgba(4, 8, 20, 0.68) 85%)',
            }}
          />

          {/* Ambient glow layer for Aurora Rise */}
          {styleId === 'aurora-rise' && !rm && (
            <motion.div
              aria-hidden="true"
              initial={{ opacity: 0, scale: 0.6, y: 70 }}
              animate={{ opacity: 0.72, scale: 1.15, y: 0 }}
              transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
              className="absolute w-[420px] h-[420px] rounded-full blur-3xl pointer-events-none"
              style={{
                background: `radial-gradient(circle, ${style.accentFrom}aa, ${style.accentTo}44 55%, transparent 75%)`,
              }}
            />
          )}

          {/* Expanding concentric rings for Echo Pulse */}
          {styleId === 'pulse-halo' && !rm && (
            <div aria-hidden="true" className="absolute inset-0 flex items-center justify-center pointer-events-none">
              {[0, 0.22, 0.44].map((delay, i) => (
                <motion.span
                  key={i}
                  initial={{ opacity: 0.55, scale: 0.6 }}
                  animate={{ opacity: 0, scale: 2.35 }}
                  transition={{
                    duration: 1.15,
                    delay,
                    ease: [0.16, 1, 0.3, 1],
                    repeat: Infinity,
                    repeatDelay: 0.25,
                  }}
                  className="absolute w-32 h-32 rounded-[40px] border-2"
                  style={{ borderColor: i % 2 === 0 ? style.accentFrom : style.accentTo }}
                />
              ))}
            </div>
          )}

          {/* Center Emblem + Brand Lockup */}
          <div className="relative z-10 flex flex-col items-center text-center">
            <div className="relative flex items-center justify-center mb-6">
              {/* Orbital spinning arc for Orbit Ring */}
              {styleId === 'orbit-ring' && !rm && (
                <motion.svg
                  viewBox="0 0 144 144"
                  className="absolute w-[132px] h-[132px] sm:w-[148px] sm:h-[148px] pointer-events-none"
                  initial={{ rotate: -90, opacity: 0 }}
                  animate={{ rotate: 270, opacity: 1 }}
                  transition={{ duration: 1.15, ease: [0.22, 1, 0.36, 1] }}
                >
                  <defs>
                    <linearGradient id="atlasOrbitGrad" x1="0" y1="0" x2="144" y2="144">
                      <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
                      <stop offset="55%" stopColor={style.accentFrom} stopOpacity="0.9" />
                      <stop offset="100%" stopColor={style.accentTo} stopOpacity="0.15" />
                    </linearGradient>
                  </defs>
                  <motion.circle
                    cx="72"
                    cy="72"
                    r="64"
                    fill="none"
                    stroke="url(#atlasOrbitGrad)"
                    strokeWidth="3"
                    strokeLinecap="round"
                    initial={{ pathLength: 0.08 }}
                    animate={{ pathLength: 0.92 }}
                    transition={{ duration: 0.95, ease: [0.22, 1, 0.36, 1] }}
                  />
                </motion.svg>
              )}

              {/* Layered echo sheet for Liquid Fold */}
              {styleId === 'glass-fold' && !rm && (
                <motion.img
                  src="./icons/app-icon.svg"
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  initial={{ opacity: 0, rotate: -22, scale: 0.72, x: -16 }}
                  animate={{ opacity: 0.34, rotate: -10, scale: 0.92, x: -10 }}
                  transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                  className="absolute w-22 h-22 sm:w-26 sm:h-26 rounded-[26px] blur-[1px] pointer-events-none"
                />
              )}

              {/* Primary Real Atlas Icon */}
              <motion.img
                src="./icons/app-icon.svg"
                alt="Atlas icon"
                draggable={false}
                initial={
                  rm
                    ? { opacity: 1 }
                    : styleId === 'glass-fold'
                      ? { opacity: 0, scale: 0.72, rotate: 8, y: 12 }
                      : styleId === 'aurora-rise'
                        ? { opacity: 0, y: 28, scale: 0.88 }
                        : styleId === 'kinetic-wordmark'
                          ? { opacity: 0, scale: 0.65 }
                          : styleId === 'minimal-fade'
                            ? { opacity: 0, scale: 0.96 }
                            : { opacity: 0, scale: 0.82 }
                }
                animate={{ opacity: 1, scale: 1, rotate: 0, y: 0 }}
                transition={{
                  duration: rm ? 0.12 : styleId === 'minimal-fade' ? 0.38 : 0.58,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="relative w-22 h-22 sm:w-26 sm:h-26 rounded-[26px] shadow-[0_24px_56px_-12px_rgba(0,0,0,0.6),0_0_32px_rgba(59,130,246,0.34)]"
              />
            </div>

            {/* Wordmark */}
            {styleId === 'kinetic-wordmark' && !rm ? (
              <div className="flex items-center justify-center gap-1.5 sm:gap-2.5">
                {ATLAS_WORD.map((ch, idx) => (
                  <motion.span
                    key={ch + idx}
                    initial={{ opacity: 0, y: 24, filter: 'blur(8px)' }}
                    animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                    transition={{
                      delay: 0.12 + idx * 0.065,
                      duration: 0.45,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    className="font-display text-5xl sm:text-7xl font-bold tracking-[0.06em] text-white drop-shadow-[0_12px_36px_rgba(0,0,0,0.5)]"
                  >
                    {ch}
                  </motion.span>
                ))}
              </div>
            ) : (
              <motion.h1
                initial={rm ? { opacity: 1 } : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: rm ? 0 : 0.14, duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                className="font-display text-5xl sm:text-7xl font-bold tracking-[0.14em] text-white drop-shadow-[0_12px_36px_rgba(0,0,0,0.5)]"
              >
                ATLAS
              </motion.h1>
            )}

            <motion.p
              initial={rm ? { opacity: 1 } : { opacity: 0, y: 8 }}
              animate={{ opacity: 0.9, y: 0 }}
              transition={{ delay: rm ? 0 : 0.28, duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
              className="mt-3 text-sm sm:text-lg font-medium tracking-wide text-white/90 drop-shadow-[0_4px_14px_rgba(0,0,0,0.45)]"
            >
              A brand new library experience
            </motion.p>
          </div>

          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.78 }}
            transition={{ delay: rm ? 0 : 0.35, duration: 0.35 }}
            className="z-10 absolute bottom-8 inset-x-0 text-center text-[11px] font-medium tracking-[0.2em] uppercase text-white/85 drop-shadow-[0_2px_8px_rgba(0,0,0,0.5)]"
          >
            now in beta
          </motion.p>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
