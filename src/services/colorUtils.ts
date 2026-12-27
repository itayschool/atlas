export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface HsvColor {
  h: number; // 0..360
  s: number; // 0..100
  v: number; // 0..100
}

export const RECENT_COLORS_KEY = 'atlas:recent-colors';
export const MAX_RECENT_COLORS = 8;

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));

export function isValidHex(input: string): boolean {
  const clean = input.trim().replace(/^#/, '');
  return /^[0-9a-fA-F]{3}$/.test(clean) || /^[0-9a-fA-F]{6}$/.test(clean);
}

/**
 * Normalizes a 3- or 6-digit hex string (with or without `#`) to uppercase `#RRGGBB`.
 * Returns `null` if invalid.
 */
export function normalizeHex(input: string): string | null {
  const clean = input.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    const expanded = clean
      .split('')
      .map((ch) => ch + ch)
      .join('');
    return `#${expanded.toUpperCase()}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return `#${clean.toUpperCase()}`;
  }
  return null;
}

export function hexToRgb(hex: string): RgbColor | null {
  const normalized = normalizeHex(hex);
  if (!normalized) return null;
  return {
    r: parseInt(normalized.slice(1, 3), 16),
    g: parseInt(normalized.slice(3, 5), 16),
    b: parseInt(normalized.slice(5, 7), 16),
  };
}

export function rgbToHex({ r, g, b }: RgbColor): string {
  const toHex = (n: number) =>
    Math.round(clamp(Number.isFinite(n) ? n : 0, 0, 255))
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function rgbToHsv({ r, g, b }: RgbColor): HsvColor {
  const rn = clamp(r, 0, 255) / 255;
  const gn = clamp(g, 0, 255) / 255;
  const bn = clamp(b, 0, 255) / 255;

  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;

  let h = 0;
  if (d !== 0) {
    if (max === rn) {
      h = ((gn - bn) / d) % 6;
    } else if (max === gn) {
      h = (bn - rn) / d + 2;
    } else {
      h = (rn - gn) / d + 4;
    }
    h *= 60;
    if (h < 0) h += 360;
  }

  const s = max === 0 ? 0 : (d / max) * 100;
  const v = max * 100;

  return {
    h: Math.round(h) % 360,
    s: Math.round(s * 10) / 10,
    v: Math.round(v * 10) / 10,
  };
}

export function hsvToRgb({ h, s, v }: HsvColor): RgbColor {
  const hue = ((h % 360) + 360) % 360;
  const sat = clamp(s, 0, 100) / 100;
  const val = clamp(v, 0, 100) / 100;

  const c = val * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = val - c;

  let rn = 0;
  let gn = 0;
  let bn = 0;

  if (hue < 60) {
    rn = c; gn = x; bn = 0;
  } else if (hue < 120) {
    rn = x; gn = c; bn = 0;
  } else if (hue < 180) {
    rn = 0; gn = c; bn = x;
  } else if (hue < 240) {
    rn = 0; gn = x; bn = c;
  } else if (hue < 300) {
    rn = x; gn = 0; bn = c;
  } else {
    rn = c; gn = 0; bn = x;
  }

  return {
    r: Math.round((rn + m) * 255),
    g: Math.round((gn + m) * 255),
    b: Math.round((bn + m) * 255),
  };
}

export function hexToHsv(hex: string, fallback: HsvColor = { h: 215, s: 80, v: 92 }): HsvColor {
  const rgb = hexToRgb(hex);
  return rgb ? rgbToHsv(rgb) : fallback;
}

export function hsvToHex(hsv: HsvColor): string {
  return rgbToHex(hsvToRgb(hsv));
}

export function getRelativeLuminance({ r, g, b }: RgbColor): number {
  const lin = (c: number) => {
    const s = clamp(c, 0, 255) / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function getAccessibleTextColor(hex: string): '#0F172A' | '#FFFFFF' {
  const rgb = hexToRgb(hex);
  if (!rgb) return '#FFFFFF';
  return getRelativeLuminance(rgb) > 0.45 ? '#0F172A' : '#FFFFFF';
}

export function computePickerPosition(
  anchor: { top: number; bottom: number; left: number; right: number },
  popover: { width: number; height: number },
  viewport: { width: number; height: number },
  options: { gap?: number; margin?: number; isRtl?: boolean } = {}
): { top: number; left: number; placement: 'bottom' | 'top' } {
  const gap = options.gap ?? 10;
  const margin = options.margin ?? 12;

  const spaceBelow = viewport.height - anchor.bottom - margin;
  const spaceAbove = anchor.top - margin;

  let placement: 'bottom' | 'top' = 'bottom';
  let top = anchor.bottom + gap;

  if (spaceBelow < popover.height + gap && spaceAbove >= spaceBelow) {
    placement = 'top';
    top = anchor.top - popover.height - gap;
  }

  top = clamp(top, margin, Math.max(margin, viewport.height - popover.height - margin));

  let left = options.isRtl ? anchor.right - popover.width : anchor.left;
  left = clamp(left, margin, Math.max(margin, viewport.width - popover.width - margin));

  return { top: Math.round(top), left: Math.round(left), placement };
}

export function loadRecentColors(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_COLORS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of parsed) {
      if (typeof item !== 'string') continue;
      const norm = normalizeHex(item);
      if (norm && !seen.has(norm)) {
        seen.add(norm);
        out.push(norm);
        if (out.length >= MAX_RECENT_COLORS) break;
      }
    }
    return out;
  } catch {
    return [];
  }
}

export function pushRecentColor(hex: string): string[] {
  const norm = normalizeHex(hex);
  if (!norm) return loadRecentColors();
  const next = [norm, ...loadRecentColors().filter((c) => c !== norm)].slice(0, MAX_RECENT_COLORS);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(RECENT_COLORS_KEY, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent('atlas:recent-colors-updated', { detail: next }));
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

export const DEFAULT_PICKER_SWATCHES: string[] = [
  '#2563EB',
  '#5B67F1',
  '#7C3AED',
  '#EC4899',
  '#EF4444',
  '#F97316',
  '#F59E0B',
  '#10B981',
  '#06B6D4',
  '#0F172A',
  '#64748B',
  '#FFFFFF',
];
