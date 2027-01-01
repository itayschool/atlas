import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { DEFAULT_SPLASH_STYLE, getSplashStyleOption } from '../../services/splashStyles';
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
const COLUMBIA_RAYS = Array.from({ length: 12 }, (_, idx) => idx * 30);

/**
 * Opening Atlas splash screen with 11 customizable animated intro themes.
 * Every optical effect (sunburst rays, spotlight pool, horizon flare, aurora bloom,
 * concentric pulse rings, orbital arc, prism sweep) is anchored directly inside
 * the Atlas logo or wordmark container so effects stay laser-centered on the
 * logo and letters at every viewport size and aspect ratio.
 */
export const SplashScreen: React.FC<SplashScreenProps> = ({
  enabled,
  durationMs,
  styleId = DEFAULT_SPLASH_STYLE,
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
    const baseMs = Math.max(500, Math.min(4500, Number.isFinite(durationMs) ? durationMs : 1200));
    const clamped = previewNonce > 0 ? Math.max(2200, baseMs) : baseMs;
    let timer = 0;
    const rafId = window.requestAnimationFrame(() => {
      timer = window.setTimeout(() => setVisible(false), clamped);
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        setVisible(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.cancelAnimationFrame(rafId);
      if (timer) window.clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [visible, durationMs, previewNonce]);

  const style = getSplashStyleOption(styleId);
  const rm = reduceMotion;

  const showIconShine =
    !rm &&
    (styleId === 'prism-sweep' ||
      styleId === 'columbia-shine' ||
      styleId === 'emblem-snap' ||
      styleId === 'horizon-flare');

  const showLetterShine =
    !rm &&
    (styleId === 'columbia-shine' ||
      styleId === 'prism-sweep' ||
      styleId === 'horizon-flare' ||
      styleId === 'kinetic-wordmark');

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
          className="fixed inset-0 z-[120] w-full min-h-dvh min-h-[100lvh] flex flex-col items-center justify-center safe-px select-none cursor-pointer overflow-visible"
          style={{ backgroundColor: 'transparent' }}
        >
          {/* Opaque current wallpaper layer bleeding past display cutouts so blank bars never appear */}
          <div className="atlas-edge-bg" style={{ backgroundColor: 'var(--bg-canvas)' }} aria-hidden="true">
            {wallpaperUrl ? (
              <img
                src={
                  wallpaperUrl.startsWith('data:') || wallpaperUrl.startsWith('blob:')
                    ? wallpaperUrl
                    : encodeURI(wallpaperUrl)
                }
                alt=""
                loading="eager"
                decoding="async"
                draggable={false}
                className="w-full h-full object-cover object-center pointer-events-none"
              />
            ) : (
              <div
                className="w-full h-full pointer-events-none"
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
                  styleId === 'logo-spotlight'
                    ? 'rgba(2, 6, 16, 0.78)'
                    : styleId === 'columbia-shine'
                      ? 'rgba(3, 7, 18, 0.62)'
                      : styleId === 'minimal-fade'
                        ? 'rgba(4, 8, 20, 0.44)'
                        : 'rgba(4, 8, 20, 0.56)',
              }}
            />
          </div>

          {/* Center Emblem + Brand Lockup */}
          <div className="relative z-10 flex flex-col items-center text-center">
            {/* ═══ LOGO ANCHOR: All icon-centered optical effects live inside here ═══ */}
            <div
              data-testid="splash-logo-anchor"
              className="relative flex items-center justify-center mb-6"
            >
              {/* Columbia Pictures–inspired radiant sunburst rays anchored directly behind the icon center */}
              {styleId === 'columbia-shine' && !rm && (
                <>
                  <motion.div
                    data-testid="splash-columbia-rays"
                    aria-hidden="true"
                    initial={{ opacity: 0, scale: 0.35, rotate: -14 }}
                    animate={{ opacity: [0, 0.9, 0.68], scale: [0.35, 1.18, 1.04], rotate: 12 }}
                    transition={{ duration: 1.7, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[720px] h-[720px] flex items-center justify-center pointer-events-none"
                  >
                    {COLUMBIA_RAYS.map((deg, idx) => (
                      <span
                        key={deg}
                        className="absolute w-[18px] h-[380px] origin-bottom rounded-full"
                        style={{
                          bottom: '50%',
                          transform: `rotate(${deg}deg)`,
                          opacity: idx % 2 === 0 ? 0.58 : 0.28,
                          background:
                            'linear-gradient(to top, rgba(255,255,255,0.96) 0%, rgba(254,240,138,0.72) 28%, rgba(147,197,253,0.20) 60%, transparent 100%)',
                          filter: 'blur(3px)',
                        }}
                      />
                    ))}
                  </motion.div>

                  {/* Blazing core halo directly behind the Atlas icon */}
                  <motion.div
                    aria-hidden="true"
                    initial={{ opacity: 0, scale: 0.2 }}
                    animate={{ opacity: [0, 1, 0.72], scale: [0.2, 1.25, 1.02] }}
                    transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
                    className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[260px] h-[260px] rounded-full blur-2xl pointer-events-none"
                    style={{
                      background:
                        'radial-gradient(circle, rgba(255,255,255,0.98) 0%, rgba(254,243,199,0.82) 30%, rgba(96,165,250,0.36) 58%, transparent 78%)',
                    }}
                  />

                  {/* Diagonal cinema shimmer beam sweeping right across the icon */}
                  <motion.div
                    aria-hidden="true"
                    initial={{ opacity: 0, x: -240, rotate: -26 }}
                    animate={{ opacity: [0, 0.78, 0], x: 240, rotate: -26 }}
                    transition={{ duration: 1.25, delay: 0.16, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[110px] h-[520px] pointer-events-none"
                    style={{
                      background:
                        'linear-gradient(90deg, transparent, rgba(255,255,255,0.58), rgba(254,249,195,0.42), transparent)',
                      filter: 'blur(10px)',
                    }}
                  />
                </>
              )}

              {/* Theatrical vertical spotlight cone beaming directly down onto the Atlas icon */}
              {styleId === 'logo-spotlight' && !rm && (
                <>
                  <motion.div
                    aria-hidden="true"
                    initial={{ opacity: 0, scaleX: 0.32 }}
                    animate={{ opacity: [0, 0.94, 0.76], scaleX: [0.32, 1.05, 1] }}
                    transition={{ duration: 1.0, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute bottom-[-54px] left-1/2 -translate-x-1/2 w-[320px] h-[62vh] origin-top pointer-events-none"
                    style={{
                      clipPath: 'polygon(36% 0%, 64% 0%, 100% 100%, 0% 100%)',
                      background:
                        'linear-gradient(to bottom, rgba(255,255,255,0.72) 0%, rgba(191,219,254,0.34) 48%, rgba(59,130,246,0.14) 84%, transparent 100%)',
                      filter: 'blur(10px)',
                    }}
                  />
                  <motion.div
                    aria-hidden="true"
                    initial={{ opacity: 0, scale: 0.45 }}
                    animate={{ opacity: [0, 0.85, 0.56], scale: 1.05 }}
                    transition={{ duration: 0.9, delay: 0.12 }}
                    className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[230px] h-[230px] rounded-full blur-2xl pointer-events-none"
                    style={{
                      background:
                        'radial-gradient(circle, rgba(255,255,255,0.78), rgba(59,130,246,0.28) 54%, transparent 78%)',
                    }}
                  />
                </>
              )}

              {/* Horizontal anamorphic lens flare slicing straight through the Atlas icon center */}
              {styleId === 'horizon-flare' && !rm && (
                <>
                  <motion.div
                    data-testid="splash-horizon-beam"
                    aria-hidden="true"
                    initial={{ opacity: 0, scaleX: 0.04 }}
                    animate={{ opacity: [0, 1, 0.65], scaleX: [0.04, 1.18, 1] }}
                    transition={{ duration: 0.88, ease: [0.16, 1, 0.3, 1] }}
                    className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[110vw] h-[4px] rounded-full pointer-events-none"
                    style={{
                      background:
                        'linear-gradient(90deg, transparent 0%, rgba(56,189,248,0.48) 28%, #FFFFFF 50%, rgba(56,189,248,0.48) 72%, transparent 100%)',
                      boxShadow:
                        '0 0 26px 6px rgba(125,211,252,0.88), 0 0 56px 12px rgba(59,130,246,0.52)',
                    }}
                  />
                  <motion.div
                    aria-hidden="true"
                    initial={{ opacity: 0, scale: 0.3 }}
                    animate={{ opacity: [0, 0.94, 0.42], scale: [0.3, 1.32, 1.06] }}
                    transition={{ duration: 0.98, delay: 0.06 }}
                    className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-40 h-40 rounded-full blur-xl pointer-events-none"
                    style={{
                      background:
                        'radial-gradient(circle, rgba(255,255,255,0.96), rgba(56,189,248,0.46) 55%, transparent 76%)',
                    }}
                  />
                </>
              )}

              {/* Aurora Rise bloom centered directly behind the Atlas icon */}
              {styleId === 'aurora-rise' && !rm && (
                <motion.div
                  aria-hidden="true"
                  initial={{ opacity: 0, scale: 0.55, y: 40 }}
                  animate={{ opacity: 0.85, scale: 1.08, y: 0 }}
                  transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
                  className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[300px] h-[300px] rounded-full blur-3xl pointer-events-none"
                  style={{
                    background: `radial-gradient(circle, ${style.accentFrom}cc, ${style.accentTo}55 52%, transparent 76%)`,
                  }}
                />
              )}

              {/* Echo Pulse concentric rounded-square rings expanding directly out from the Atlas icon */}
              {styleId === 'pulse-halo' && !rm && (
                <>
                  {[0, 0.22, 0.44].map((delay, i) => (
                    <motion.span
                      key={i}
                      aria-hidden="true"
                      initial={{ opacity: 0.65, scale: 0.85 }}
                      animate={{ opacity: 0, scale: 2.35 }}
                      transition={{
                        duration: 1.15,
                        delay,
                        ease: [0.16, 1, 0.3, 1],
                        repeat: Infinity,
                        repeatDelay: 0.25,
                      }}
                      className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-24 h-24 sm:w-28 sm:h-28 rounded-[28px] border-2 pointer-events-none"
                      style={{ borderColor: i % 2 === 0 ? style.accentFrom : style.accentTo }}
                    />
                  ))}
                </>
              )}

              {/* Orbital spinning arc centered directly around the Atlas icon */}
              {styleId === 'orbit-ring' && !rm && (
                <motion.svg
                  viewBox="0 0 144 144"
                  className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[136px] h-[136px] sm:w-[156px] sm:h-[156px] pointer-events-none"
                  initial={{ rotate: -90, opacity: 0 }}
                  animate={{ rotate: 270, opacity: 1 }}
                  transition={{ duration: 1.15, ease: [0.22, 1, 0.36, 1] }}
                >
                  <defs>
                    <linearGradient id="atlasOrbitGrad" x1="0" y1="0" x2="144" y2="144">
                      <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
                      <stop offset="55%" stopColor={style.accentFrom} stopOpacity="0.92" />
                      <stop offset="100%" stopColor={style.accentTo} stopOpacity="0.18" />
                    </linearGradient>
                  </defs>
                  <motion.circle
                    cx="72"
                    cy="72"
                    r="64"
                    fill="none"
                    stroke="url(#atlasOrbitGrad)"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    initial={{ pathLength: 0.08 }}
                    animate={{ pathLength: 0.92 }}
                    transition={{ duration: 0.95, ease: [0.22, 1, 0.36, 1] }}
                  />
                </motion.svg>
              )}

              {/* Prism ambient halo directly behind the icon */}
              {styleId === 'prism-sweep' && !rm && (
                <motion.div
                  aria-hidden="true"
                  initial={{ opacity: 0, scale: 0.6 }}
                  animate={{ opacity: [0, 0.78, 0.45], scale: [0.6, 1.18, 1.04] }}
                  transition={{ duration: 0.95, ease: [0.22, 1, 0.36, 1] }}
                  className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[220px] h-[220px] rounded-full blur-2xl pointer-events-none"
                  style={{
                    background:
                      'conic-gradient(from 40deg, rgba(125,211,252,0.45), rgba(196,181,253,0.45), rgba(255,255,255,0.52), rgba(125,211,252,0.45))',
                  }}
                />
              )}

              {/* Layered echo sheet for Liquid Fold */}
              {styleId === 'glass-fold' && !rm && (
                <motion.img
                  src="./icons/app-icon.svg"
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  initial={{ opacity: 0, rotate: -22, scale: 0.72, x: -16 }}
                  animate={{ opacity: 0.38, rotate: -10, scale: 0.92, x: -10 }}
                  transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                  className="absolute w-22 h-22 sm:w-26 sm:h-26 rounded-[26px] blur-[1px] pointer-events-none"
                />
              )}

              {/* Crisp rim flash ring for Emblem Lock */}
              {styleId === 'emblem-snap' && !rm && (
                <motion.span
                  aria-hidden="true"
                  initial={{ opacity: 0, scale: 1.5 }}
                  animate={{ opacity: [0, 0.95, 0], scale: [1.5, 1.0, 1.28] }}
                  transition={{ duration: 0.72, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
                  className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-24 h-24 sm:w-28 sm:h-28 rounded-[30px] border-2 border-white shadow-[0_0_28px_rgba(255,255,255,0.9)] pointer-events-none"
                />
              )}

              {/* Starburst glint on top corner of logo for Columbia Shine */}
              {styleId === 'columbia-shine' && !rm && (
                <motion.span
                  aria-hidden="true"
                  initial={{ opacity: 0, scale: 0, rotate: 0 }}
                  animate={{ opacity: [0, 1, 0.75, 0], scale: [0, 1.48, 0.98, 0.25], rotate: 90 }}
                  transition={{ duration: 1.25, delay: 0.32, ease: [0.22, 1, 0.36, 1] }}
                  className="absolute -top-3.5 -end-3.5 z-20 pointer-events-none w-11 h-11 flex items-center justify-center"
                >
                  <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow-[0_0_12px_rgba(255,255,255,0.95)]">
                    <path
                      d="M32 2 L37 27 L62 32 L37 37 L32 62 L27 37 L2 32 L27 27 Z"
                      fill="#FFFFFF"
                    />
                  </svg>
                </motion.span>
              )}

              {/* Primary Real Atlas Icon + Clipped Light-Sweep Shine */}
              <motion.div
                initial={
                  rm
                    ? { opacity: 1 }
                    : styleId === 'glass-fold'
                      ? { opacity: 0, scale: 0.72, rotate: 8, y: 12 }
                      : styleId === 'aurora-rise'
                        ? { opacity: 0, y: 28, scale: 0.88 }
                        : styleId === 'emblem-snap'
                          ? { opacity: 0, scale: 1.65, y: -6 }
                          : styleId === 'columbia-shine'
                            ? { opacity: 0, scale: 0.76, y: 14 }
                            : styleId === 'logo-spotlight'
                              ? { opacity: 0.18, scale: 0.92, y: 8 }
                              : styleId === 'prism-sweep'
                                ? { opacity: 0, scale: 0.84 }
                                : styleId === 'horizon-flare'
                                  ? { opacity: 0, scale: 0.78 }
                                  : styleId === 'kinetic-wordmark'
                                    ? { opacity: 0, scale: 0.65 }
                                    : styleId === 'minimal-fade'
                                      ? { opacity: 0, scale: 0.96 }
                                      : { opacity: 0, scale: 0.82 }
                }
                animate={{ opacity: 1, scale: 1, rotate: 0, y: 0 }}
                transition={{
                  duration: rm
                    ? 0.12
                    : styleId === 'minimal-fade'
                      ? 0.38
                      : styleId === 'emblem-snap'
                        ? 0.52
                        : 0.68,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="relative z-10 w-22 h-22 sm:w-26 sm:h-26 rounded-[26px] overflow-hidden shadow-[0_24px_56px_-12px_rgba(0,0,0,0.6),0_0_36px_rgba(59,130,246,0.38)]"
              >
                <img
                  src="./icons/app-icon.svg"
                  alt="Atlas icon"
                  loading="eager"
                  decoding="sync"
                  fetchPriority="high"
                  draggable={false}
                  className="w-full h-full object-cover"
                />

                {showIconShine && (
                  <motion.span
                    aria-hidden="true"
                    initial={{ x: '-140%', skewX: -24, opacity: 0 }}
                    animate={{ x: '185%', skewX: -24, opacity: [0, 0.96, 0.96, 0] }}
                    transition={{
                      duration: styleId === 'columbia-shine' ? 0.95 : 0.78,
                      delay: styleId === 'columbia-shine' ? 0.32 : 0.22,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    className="pointer-events-none absolute inset-y-0 w-10"
                    style={{
                      background:
                        styleId === 'prism-sweep'
                          ? 'linear-gradient(90deg, transparent, rgba(125,211,252,0.62) 20%, rgba(255,255,255,0.98) 50%, rgba(196,181,253,0.62) 80%, transparent)'
                          : 'linear-gradient(90deg, transparent, rgba(255,255,255,0.94) 50%, transparent)',
                    }}
                  />
                )}
              </motion.div>
            </div>

            {/* ═══ WORDMARK ANCHOR: Always LTR + letter-centered shine sweep ═══ */}
            <div data-testid="splash-wordmark-anchor" className="relative inline-block overflow-hidden px-2">
              {styleId === 'kinetic-wordmark' && !rm ? (
                <div
                  dir="ltr"
                  className="relative z-10 flex items-center justify-center gap-1.5 sm:gap-2.5"
                  data-testid="splash-kinetic-word"
                >
                  {ATLAS_WORD.map((ch, idx) => (
                    <motion.span
                      key={ch + idx}
                      initial={{ opacity: 0, y: 26, scale: 0.88, filter: 'blur(8px)' }}
                      animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
                      transition={{
                        delay: 0.1 + idx * 0.065,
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
                  dir="ltr"
                  initial={rm ? { opacity: 1 } : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: rm ? 0 : 0.14, duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                  className="relative z-10 font-display text-5xl sm:text-7xl font-bold tracking-[0.14em] text-white drop-shadow-[0_12px_36px_rgba(0,0,0,0.5)]"
                >
                  ATLAS
                </motion.h1>
              )}

              {/* Letter-centered sheen beam sweeping squarely across ATLAS */}
              {showLetterShine && (
                <motion.span
                  aria-hidden="true"
                  initial={{ x: '-140%', skewX: -22, opacity: 0 }}
                  animate={{ x: '220%', skewX: -22, opacity: [0, 0.72, 0.72, 0] }}
                  transition={{
                    duration: 0.85,
                    delay: styleId === 'kinetic-wordmark' ? 0.56 : 0.42,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="pointer-events-none absolute inset-y-0 left-0 w-16 z-20 mix-blend-overlay"
                  style={{
                    background:
                      styleId === 'prism-sweep'
                        ? 'linear-gradient(90deg, transparent, rgba(125,211,252,0.85), rgba(255,255,255,1), rgba(196,181,253,0.85), transparent)'
                        : 'linear-gradient(90deg, transparent, rgba(255,255,255,0.95), transparent)',
                  }}
                />
              )}
            </div>

            <motion.p
              initial={rm ? { opacity: 1 } : { opacity: 0, y: 8 }}
              animate={{ opacity: 0.9, y: 0 }}
              transition={{ delay: rm ? 0 : 0.28, duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
              className="mt-3 text-sm sm:text-lg font-medium tracking-wide text-white/90 drop-shadow-[0_4px_14px_rgba(0,0,0,0.45)]"
            >
              A brand new library experience
            </motion.p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
