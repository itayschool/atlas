import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Copy, Palette, Pipette, RotateCcw, X } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import {
  DEFAULT_PICKER_SWATCHES,
  computePickerPosition,
  getAccessibleTextColor,
  hexToHsv,
  hexToRgb,
  hsvToHex,
  hsvToRgb,
  loadRecentColors,
  normalizeHex,
  pushRecentColor,
  rgbToHex,
  type HsvColor,
} from '../../services/colorUtils';

export interface ColorPickerPreset {
  hex: string;
  label?: string;
}

export interface ColorPickerProps {
  value: string;
  onChange: (hex: string) => void;
  fallbackHex?: string;
  label?: string;
  title?: string;
  ariaLabel?: string;
  variant?: 'swatch' | 'wheel' | 'icon';
  size?: 'xs' | 'sm' | 'md';
  presets?: Array<string | ColorPickerPreset>;
  allowClear?: boolean;
  onClear?: () => void;
  clearLabel?: string;
  className?: string;
  disabled?: boolean;
}

const POPOVER_WIDTH = 278;
const POPOVER_HEIGHT_ESTIMATE = 382;

type EyeDropperCtor = new () => { open: () => Promise<{ sRGBHex: string }> };

function getEyeDropper(): EyeDropperCtor | null {
  if (typeof window === 'undefined') return null;
  const ctor = (window as unknown as { EyeDropper?: EyeDropperCtor }).EyeDropper;
  return typeof ctor === 'function' ? ctor : null;
}

export const ColorPicker: React.FC<ColorPickerProps> = ({
  value,
  onChange,
  fallbackHex = '#2563EB',
  label,
  title,
  ariaLabel,
  variant = 'swatch',
  size = 'md',
  presets,
  allowClear = false,
  onClear,
  clearLabel,
  className = '',
  disabled = false,
}) => {
  const { preferences } = useWorkspace();
  const isHe = preferences.language === 'he';
  const calm = preferences.reduceMotion || preferences.simpleMode;

  const [open, setOpen] = useState(false);
  const [inputMode, setInputMode] = useState<'hex' | 'rgb'>('hex');
  const [copied, setCopied] = useState(false);
  const [isMobile, setIsMobile] = useState(
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );
  const [recentColors, setRecentColors] = useState<string[]>(() => loadRecentColors());

  const activeHex = useMemo(
    () => normalizeHex(value) ?? normalizeHex(fallbackHex) ?? '#2563EB',
    [value, fallbackHex]
  );

  // Local HSV state preserves hue cleanly when saturation/brightness hit 0 (white/black/gray)
  const [hsv, setHsv] = useState<HsvColor>(() => hexToHsv(activeHex));
  const [hexDraft, setHexDraft] = useState(activeHex);
  const [pos, setPos] = useState({ top: 80, left: 80, placement: 'bottom' as 'bottom' | 'top' });

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const spectrumRef = useRef<HTMLDivElement | null>(null);
  const hueRef = useRef<HTMLDivElement | null>(null);
  const lastCommittedHexRef = useRef<string>(activeHex);
  const changedDuringSessionRef = useRef(false);

  const normalizedPresets = useMemo<ColorPickerPreset[]>(() => {
    const src = presets && presets.length > 0 ? presets : DEFAULT_PICKER_SWATCHES;
    return src.map((item) => (typeof item === 'string' ? { hex: item } : item));
  }, [presets]);

  // Keep local state in sync when external value changes outside dragging
  useEffect(() => {
    if (activeHex.toLowerCase() !== lastCommittedHexRef.current.toLowerCase()) {
      setHsv(hexToHsv(activeHex));
      setHexDraft(activeHex);
      lastCommittedHexRef.current = activeHex;
    }
  }, [activeHex]);

  // Sync recent colors across pickers in real time
  useEffect(() => {
    const onUpdated = (e: Event) => {
      const detail = (e as CustomEvent<string[]>).detail;
      if (Array.isArray(detail)) setRecentColors(detail);
      else setRecentColors(loadRecentColors());
    };
    window.addEventListener('atlas:recent-colors-updated', onUpdated);
    return () => window.removeEventListener('atlas:recent-colors-updated', onUpdated);
  }, []);

  const commitColor = useCallback(
    (nextHsv: HsvColor) => {
      const clamped: HsvColor = {
        h: ((nextHsv.h % 360) + 360) % 360,
        s: Math.max(0, Math.min(100, nextHsv.s)),
        v: Math.max(0, Math.min(100, nextHsv.v)),
      };
      const nextHex = hsvToHex(clamped);
      setHsv(clamped);
      setHexDraft(nextHex);
      lastCommittedHexRef.current = nextHex;
      changedDuringSessionRef.current = true;
      onChange(nextHex);
    },
    [onChange]
  );

  const commitHexString = useCallback(
    (rawHex: string) => {
      const norm = normalizeHex(rawHex);
      if (!norm) return;
      const nextHsv = hexToHsv(norm, hsv);
      setHsv(nextHsv);
      setHexDraft(norm);
      lastCommittedHexRef.current = norm;
      changedDuringSessionRef.current = true;
      onChange(norm);
    },
    [hsv, onChange]
  );

  const closePicker = useCallback(() => {
    if (changedDuringSessionRef.current) {
      setRecentColors(pushRecentColor(lastCommittedHexRef.current));
      changedDuringSessionRef.current = false;
    }
    setOpen(false);
  }, []);

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const viewport = { width: window.innerWidth, height: window.innerHeight };
    setIsMobile(viewport.width < 640);
    const rect = trigger.getBoundingClientRect();
    const measuredHeight = popoverRef.current?.offsetHeight || POPOVER_HEIGHT_ESTIMATE;
    setPos(
      computePickerPosition(
        rect,
        { width: POPOVER_WIDTH, height: measuredHeight },
        viewport,
        { gap: 10, margin: 12, isRtl: isHe }
      )
    );
  }, [isHe]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    const raf = requestAnimationFrame(updatePosition);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open, updatePosition, inputMode]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      closePicker();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        closePicker();
        triggerRef.current?.focus();
      }
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open, closePicker]);

  const updateFromSpectrumPointer = useCallback(
    (clientX: number, clientY: number) => {
      const el = spectrumRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const s = ((clientX - rect.left) / Math.max(1, rect.width)) * 100;
      const v = (1 - (clientY - rect.top) / Math.max(1, rect.height)) * 100;
      commitColor({ h: hsv.h, s, v });
    },
    [commitColor, hsv.h]
  );

  const updateFromHuePointer = useCallback(
    (clientX: number) => {
      const el = hueRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
      const nextH = ratio >= 1 ? 359.5 : ratio * 360;
      commitColor({ h: nextH, s: hsv.s, v: hsv.v });
    },
    [commitColor, hsv.s, hsv.v]
  );

  const handleSpectrumPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromSpectrumPointer(e.clientX, e.clientY);
  };

  const handleSpectrumPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    updateFromSpectrumPointer(e.clientX, e.clientY);
  };

  const handleHuePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromHuePointer(e.clientX);
  };

  const handleHuePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    updateFromHuePointer(e.clientX);
  };

  const handleSpectrumKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 8 : 2;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      commitColor({ ...hsv, s: hsv.s + step });
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      commitColor({ ...hsv, s: hsv.s - step });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      commitColor({ ...hsv, v: hsv.v + step });
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      commitColor({ ...hsv, v: hsv.v - step });
    }
  };

  const handleHueKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 15 : 4;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      commitColor({ ...hsv, h: (hsv.h + step) % 360 });
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      commitColor({ ...hsv, h: (hsv.h - step + 360) % 360 });
    }
  };

  const handleEyeDropper = async () => {
    const EyeDropperClass = getEyeDropper();
    if (!EyeDropperClass) return;
    try {
      const dropper = new EyeDropperClass();
      const result = await dropper.open();
      if (result?.sRGBHex) {
        commitHexString(result.sRGBHex);
      }
    } catch {
      // User cancelled eyedropper
    }
  };

  const handleCopyHex = async () => {
    try {
      await navigator.clipboard.writeText(activeHex);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      // Ignore clipboard permission denial
    }
  };

  const rgb = useMemo(() => hexToRgb(activeHex) ?? hsvToRgb(hsv), [activeHex, hsv]);
  const pureHueHex = useMemo(() => hsvToHex({ h: hsv.h, s: 100, v: 100 }), [hsv.h]);
  const eyeDropperAvailable = useMemo(() => getEyeDropper() !== null, []);

  const sizeClass =
    size === 'xs' ? 'w-5.5 h-5.5' : size === 'sm' ? 'w-6 h-6' : 'w-7 h-7';
  const iconSizeClass =
    size === 'xs' ? 'w-3 h-3' : size === 'sm' ? 'w-3.5 h-3.5' : 'w-3.5 h-3.5';

  const accessibleTitle = title || label || (isHe ? 'בחירת צבע' : 'Choose color');
  const resolvedAriaLabel = ariaLabel || accessibleTitle;

  const renderTrigger = () => {
    if (variant === 'wheel') {
      return (
        <button
          ref={triggerRef}
          type="button"
          disabled={disabled}
          title={accessibleTitle}
          aria-label={resolvedAriaLabel}
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => (open ? closePicker() : setOpen(true))}
          className={`relative ${sizeClass} rounded-full border border-white/55 cursor-pointer shrink-0 transition-transform hover:scale-108 active:scale-95 flex items-center justify-center shadow-sm ${className}`}
          style={{
            background:
              'conic-gradient(#ef4444, #f59e0b, #eab308, #10b981, #38bdf8, #6366f1, #ec4899, #ef4444)',
            boxShadow: open ? '0 0 0 2px var(--accent-primary)' : undefined,
          }}
        >
          <span
            className="w-2.5 h-2.5 rounded-full border border-white/90 shadow-xs"
            style={{ backgroundColor: activeHex }}
          />
        </button>
      );
    }

    if (variant === 'icon') {
      return (
        <button
          ref={triggerRef}
          type="button"
          disabled={disabled}
          title={accessibleTitle}
          aria-label={resolvedAriaLabel}
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => (open ? closePicker() : setOpen(true))}
          className={`relative ${sizeClass} rounded-full flex items-center justify-center cursor-pointer shrink-0 bg-[var(--fill-tertiary)] border border-[var(--lg-rim-subtle)] transition-transform hover:scale-106 active:scale-95 ${className}`}
          style={{
            boxShadow: open ? '0 0 0 2px var(--accent-primary)' : undefined,
          }}
        >
          <Palette className={iconSizeClass} style={{ color: 'var(--text-secondary)' }} />
        </button>
      );
    }

    return (
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        title={accessibleTitle}
        aria-label={resolvedAriaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => (open ? closePicker() : setOpen(true))}
        className={`relative ${sizeClass} rounded-lg cursor-pointer shrink-0 border border-white/35 shadow-sm transition-transform hover:scale-106 active:scale-95 flex items-center justify-center overflow-hidden ${className}`}
        style={{
          backgroundColor: value ? activeHex : 'var(--fill-tertiary)',
          boxShadow: open
            ? '0 0 0 2px var(--bg-surface), 0 0 0 3.5px var(--accent-primary)'
            : 'inset 0 1px 0 rgba(255,255,255,0.28)',
        }}
      >
        {!value && (
          <span
            aria-hidden="true"
            className="text-[10px] font-bold leading-none"
            style={{ color: 'var(--text-muted)' }}
          >
            +
          </span>
        )}
      </button>
    );
  };

  const popoverBody = (
    <div
      ref={popoverRef}
      role="dialog"
      aria-label={resolvedAriaLabel}
      data-color-picker-portal="true"
      dir={isHe ? 'rtl' : 'ltr'}
      className="lg-popover rounded-[22px] p-3.5 text-[var(--text-primary)] select-none"
      style={{ width: isMobile ? 'min(320px, calc(100vw - 24px))' : `${POPOVER_WIDTH}px` }}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-6 h-6 rounded-lg border border-white/35 shadow-sm shrink-0"
            style={{ backgroundColor: activeHex }}
          />
          <div className="min-w-0">
            <span className="block text-[12.5px] font-bold truncate leading-tight">
              {label || (isHe ? 'בחירת צבע' : 'Color Picker')}
            </span>
            <span
              dir="ltr"
              className="block text-[10.5px] font-mono leading-tight"
              style={{ color: 'var(--text-muted)' }}
            >
              {activeHex}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {eyeDropperAvailable && (
            <button
              type="button"
              onClick={handleEyeDropper}
              title={isHe ? 'דגימת צבע מהמסך' : 'Pick color from screen'}
              aria-label={isHe ? 'דגימת צבע מהמסך' : 'Pick color from screen'}
              className="w-7 h-7 rounded-full flex items-center justify-center cursor-pointer hover:bg-[var(--fill-hover)] transition-colors"
              style={{ color: 'var(--text-secondary)' }}
            >
              <Pipette className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={closePicker}
            aria-label={isHe ? 'סגירה' : 'Close'}
            className="w-7 h-7 rounded-full flex items-center justify-center cursor-pointer hover:bg-[var(--fill-hover)] transition-colors"
            style={{ color: 'var(--text-secondary)' }}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 2D Saturation / Brightness Spectrum Pad (always LTR mathematically) */}
      <div
        ref={spectrumRef}
        dir="ltr"
        role="slider"
        tabIndex={0}
        aria-label={isHe ? 'רוויה ובהירות' : 'Saturation and brightness'}
        aria-valuetext={`${Math.round(hsv.s)}% saturation, ${Math.round(hsv.v)}% brightness`}
        onPointerDown={handleSpectrumPointerDown}
        onPointerMove={handleSpectrumPointerMove}
        onKeyDown={handleSpectrumKeyDown}
        className="relative w-full h-[148px] rounded-[14px] overflow-hidden cursor-crosshair touch-none border border-white/25 shadow-inner focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]"
        style={{
          backgroundColor: pureHueHex,
          backgroundImage:
            'linear-gradient(to top, #000 0%, rgba(0,0,0,0) 100%), linear-gradient(to right, #fff 0%, rgba(255,255,255,0) 100%)',
        }}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute w-4.5 h-4.5 rounded-full -translate-x-1/2 -translate-y-1/2 border-2 border-white shadow-[0_1px_6px_rgba(0,0,0,0.55),inset_0_0_0_1px_rgba(0,0,0,0.22)]"
          style={{
            left: `${hsv.s}%`,
            top: `${100 - hsv.v}%`,
            backgroundColor: activeHex,
          }}
        />
      </div>

      {/* Hue Slider (always LTR mathematically) */}
      <div className="mt-3">
        <div
          ref={hueRef}
          dir="ltr"
          role="slider"
          tabIndex={0}
          aria-label={isHe ? 'גוון (Hue)' : 'Hue'}
          aria-valuemin={0}
          aria-valuemax={360}
          aria-valuenow={Math.round(hsv.h)}
          onPointerDown={handleHuePointerDown}
          onPointerMove={handleHuePointerMove}
          onKeyDown={handleHueKeyDown}
          className="relative w-full h-4 rounded-full cursor-pointer touch-none border border-white/30 shadow-inner focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]"
          style={{
            background:
              'linear-gradient(to right, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)',
          }}
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 w-5 h-5 rounded-full -translate-x-1/2 -translate-y-1/2 border-2 border-white shadow-[0_2px_8px_rgba(0,0,0,0.45)]"
            style={{
              left: `${(hsv.h / 360) * 100}%`,
              backgroundColor: pureHueHex,
            }}
          />
        </div>
      </div>

      {/* Hex / RGB Input Row */}
      <div className="mt-3 flex items-center gap-1.5" dir="ltr">
        <button
          type="button"
          onClick={() => setInputMode((m) => (m === 'hex' ? 'rgb' : 'hex'))}
          className="h-8 px-2 rounded-lg text-[10.5px] font-bold tracking-wider uppercase cursor-pointer bg-[var(--fill-tertiary)] hover:bg-[var(--fill-hover)] border border-[var(--separator)] transition-colors shrink-0"
          style={{ color: 'var(--text-secondary)' }}
          title={isHe ? 'החלף בין HEX ל-RGB' : 'Toggle HEX / RGB'}
        >
          {inputMode}
        </button>

        {inputMode === 'hex' ? (
          <div className="flex-1 flex items-center gap-1 min-w-0">
            <input
              type="text"
              value={hexDraft}
              onChange={(e) => {
                const raw = e.target.value;
                setHexDraft(raw);
                if (normalizeHex(raw)) {
                  commitHexString(raw);
                }
              }}
              onBlur={() => {
                const norm = normalizeHex(hexDraft);
                if (norm) commitHexString(norm);
                else setHexDraft(activeHex);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  const norm = normalizeHex(hexDraft);
                  if (norm) commitHexString(norm);
                  else setHexDraft(activeHex);
                }
              }}
              maxLength={7}
              spellCheck={false}
              aria-label={isHe ? 'קוד HEX' : 'HEX code'}
              className="glass-input h-8 flex-1 min-w-0 px-2.5 text-[12px] font-mono uppercase rounded-lg"
            />
            <button
              type="button"
              onClick={handleCopyHex}
              title={isHe ? 'העתקת קוד צבע' : 'Copy hex code'}
              aria-label={isHe ? 'העתקת קוד צבע' : 'Copy hex code'}
              className="h-8 w-8 rounded-lg flex items-center justify-center cursor-pointer bg-[var(--fill-tertiary)] hover:bg-[var(--fill-hover)] border border-[var(--separator)] transition-colors shrink-0"
              style={{ color: copied ? '#10B981' : 'var(--text-secondary)' }}
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>
        ) : (
          <div className="flex-1 grid grid-cols-3 gap-1 min-w-0">
            {(['r', 'g', 'b'] as const).map((channel) => (
              <label key={channel} className="relative block min-w-0">
                <input
                  type="number"
                  min={0}
                  max={255}
                  value={rgb[channel]}
                  aria-label={channel.toUpperCase()}
                  onChange={(e) => {
                    const num = Number(e.target.value);
                    if (!Number.isFinite(num)) return;
                    const clampedVal = Math.max(0, Math.min(255, Math.round(num)));
                    const nextRgb = { ...rgb, [channel]: clampedVal };
                    commitHexString(rgbToHex(nextRgb));
                  }}
                  className="glass-input h-8 w-full px-1.5 text-center text-[11.5px] font-mono rounded-lg"
                />
              </label>
            ))}
          </div>
        )}
      </div>

      {/* Presets Grid */}
      <div className="mt-3 pt-2.5 border-t border-[var(--separator)]">
        <div className="flex flex-wrap gap-1.5">
          {normalizedPresets.slice(0, 12).map((swatch) => {
            const swatchNorm = normalizeHex(swatch.hex) ?? swatch.hex;
            const isActive = swatchNorm.toLowerCase() === activeHex.toLowerCase();
            return (
              <button
                key={swatchNorm}
                type="button"
                title={swatch.label || swatchNorm}
                aria-label={swatch.label || swatchNorm}
                onClick={() => commitHexString(swatchNorm)}
                className="w-5.5 h-5.5 rounded-full cursor-pointer border border-black/15 dark:border-white/25 transition-transform hover:scale-112 active:scale-95 flex items-center justify-center"
                style={{
                  backgroundColor: swatchNorm,
                  boxShadow: isActive
                    ? '0 0 0 2px var(--bg-surface), 0 0 0 3.5px var(--accent-primary)'
                    : undefined,
                }}
              >
                {isActive && (
                  <Check
                    className="w-3 h-3"
                    style={{ color: getAccessibleTextColor(swatchNorm) }}
                    strokeWidth={3}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Recent Colors Strip */}
      {recentColors.length > 0 && (
        <div className="mt-2.5 pt-2 border-t border-[var(--separator)]">
          <span
            className="block text-[10px] font-semibold tracking-wide mb-1.5"
            style={{ color: 'var(--text-muted)' }}
          >
            {isHe ? 'צבעים אחרונים' : 'Recent'}
          </span>
          <div className="flex flex-wrap gap-1.5">
            {recentColors.map((hex) => {
              const isActive = hex.toLowerCase() === activeHex.toLowerCase();
              return (
                <button
                  key={hex}
                  type="button"
                  title={hex}
                  aria-label={hex}
                  onClick={() => commitHexString(hex)}
                  className="w-5 h-5 rounded-md cursor-pointer border border-black/15 dark:border-white/25 transition-transform hover:scale-112 active:scale-95"
                  style={{
                    backgroundColor: hex,
                    boxShadow: isActive
                      ? '0 0 0 1.5px var(--bg-surface), 0 0 0 3px var(--accent-primary)'
                      : undefined,
                  }}
                />
              );
            })}
          </div>
        </div>
      )}

      {/* Footer Actions */}
      <div className="mt-3 pt-2.5 border-t border-[var(--separator)] flex items-center justify-between gap-2">
        {allowClear && onClear ? (
          <button
            type="button"
            onClick={() => {
              onClear();
              changedDuringSessionRef.current = false;
              setOpen(false);
            }}
            className="h-8 px-2.5 rounded-full inline-flex items-center gap-1 text-[11.5px] font-medium cursor-pointer hover:bg-[var(--fill-hover)] transition-colors"
            style={{ color: 'var(--text-secondary)' }}
          >
            <RotateCcw className="w-3 h-3" />
            <span>{clearLabel || (isHe ? 'איפוס' : 'Reset')}</span>
          </button>
        ) : (
          <span />
        )}
        <button
          type="button"
          onClick={closePicker}
          className="glass-tile-primary h-8 px-4 rounded-full text-[12px] font-semibold cursor-pointer"
        >
          {isHe ? 'סיום' : 'Done'}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {renderTrigger()}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open &&
              (isMobile ? (
                <motion.div
                  key="color-picker-mobile-backdrop"
                  data-color-picker-portal="true"
                  initial={calm ? { opacity: 1 } : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.16 }}
                  className="fixed inset-0 z-[140] bg-black/45 backdrop-blur-[3px] flex items-center justify-center p-3"
                  onPointerDown={closePicker}
                >
                  <motion.div
                    initial={calm ? { opacity: 1 } : { opacity: 0, scale: 0.94, y: 12 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={calm ? { opacity: 0 } : { opacity: 0, scale: 0.95, y: 8 }}
                    transition={
                      calm ? { duration: 0.12 } : { type: 'spring', stiffness: 420, damping: 32 }
                    }
                  >
                    {popoverBody}
                  </motion.div>
                </motion.div>
              ) : (
                <motion.div
                  key="color-picker-desktop-popover"
                  data-color-picker-portal="true"
                  initial={
                    calm
                      ? { opacity: 1 }
                      : { opacity: 0, scale: 0.94, y: pos.placement === 'top' ? 8 : -8 }
                  }
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={calm ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
                  transition={
                    calm ? { duration: 0.12 } : { type: 'spring', stiffness: 460, damping: 34 }
                  }
                  className="fixed z-[140]"
                  style={{ top: pos.top, left: pos.left }}
                >
                  {popoverBody}
                </motion.div>
              ))}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
};
