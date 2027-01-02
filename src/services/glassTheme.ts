import type {
  CornerStyle,
  GlassType,
  ThemePreset,
  TileStyle,
  UiFontId,
  WorkspacePreferences,
} from '../types/library';
import {
  computeEffectiveBlurPx,
  resolveEffectivePerformanceMode,
} from './performanceConfig';

export const GLASS_TYPE_BLUR_PX: Record<GlassType, number> = {
  liquid: 2,
  frosted: 20,
};

export const GLASS_TYPE_SATURATE_PCT: Record<GlassType, number> = {
  liquid: 188,
  frosted: 155,
};

const GLASS_TYPE_ALPHA_DELTA: Record<GlassType, number> = {
  liquid: -0.2,
  frosted: 0.0,
};

export function blurPxToPct(px: number): number {
  return Math.round((clampNumber(px, 0, 40, 20) / 40) * 100);
}

export function pctToBlurPx(pct: number): number {
  return Math.round((clampNumber(pct, 0, 100, 50) / 100) * 40);
}

export function resolveGlassType(value: unknown): GlassType {
  if (value === 'liquid' || value === 'aurora' || value === 'crystal' || value === 'clear') {
    return 'liquid';
  }
  return 'frosted';
}

export const CORNER_RADII: Record<
  CornerStyle,
  { panel: string; tile: string; card: string; input: string; inner: string; pill: string }
> = {
  sharp: {
    panel: '2px',
    tile: '3px',
    card: '4px',
    input: '3px',
    inner: '2px',
    pill: '4px',
  },
  rounded: {
    panel: '18px',
    tile: '12px',
    card: '16px',
    input: '12px',
    inner: '8px',
    pill: '14px',
  },
  squircle: {
    panel: '36px',
    tile: '22px',
    card: '30px',
    input: '20px',
    inner: '16px',
    pill: '9999px',
  },
};

export const FONT_SCALE_MIN_PCT = 80;
export const FONT_SCALE_MAX_PCT = 130;
export const FONT_SCALE_DEFAULT_PCT = 100;

export const INTERFACE_SCALE_PRESETS: Array<{
  id: 'compact' | 'standard' | 'comfortable' | 'large';
  pct: number;
  labelEn: string;
  labelHe: string;
}> = [
  { id: 'compact', pct: 90, labelEn: 'Compact', labelHe: 'צפוף' },
  { id: 'standard', pct: 100, labelEn: 'Standard', labelHe: 'רגיל' },
  { id: 'comfortable', pct: 110, labelEn: 'Comfortable', labelHe: 'נוח' },
  { id: 'large', pct: 120, labelEn: 'Large', labelHe: 'גדול' },
];

export function resolveFontScalePct(value: unknown, legacy?: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.max(FONT_SCALE_MIN_PCT, Math.min(FONT_SCALE_MAX_PCT, Math.round(value)));
  }
  if (legacy === 'compact') return 90;
  if (legacy === 'comfortable') return 110;
  return FONT_SCALE_DEFAULT_PCT;
}

export function fontScalePctToPx(pct: number): string {
  const clamped = Math.max(FONT_SCALE_MIN_PCT, Math.min(FONT_SCALE_MAX_PCT, pct));
  const px = Math.round(((16 * clamped) / 100) * 10) / 10;
  return `${px}px`;
}

export const CURATED_ACCENTS: Array<{ id: string; hex: string; labelEn: string; labelHe: string }> = [
  { id: 'theme', hex: '', labelEn: 'Theme Default', labelHe: 'ברירת מחדל' },
  { id: 'sapphire', hex: '#2563EB', labelEn: 'Sapphire', labelHe: 'ספיר' },
  { id: 'indigo', hex: '#5B67F1', labelEn: 'Iris', labelHe: 'איריס' },
  { id: 'teal', hex: '#0D9488', labelEn: 'Lagoon', labelHe: 'לגונה' },
  { id: 'emerald', hex: '#059669', labelEn: 'Jade', labelHe: 'ירקן' },
  { id: 'amber', hex: '#D97706', labelEn: 'Amber', labelHe: 'ענבר' },
  { id: 'coral', hex: '#E11D48', labelEn: 'Rose', labelHe: 'ורד' },
  { id: 'violet', hex: '#7C3AED', labelEn: 'Amethyst', labelHe: 'אחלמה' },
  { id: 'graphite', hex: '#334155', labelEn: 'Slate', labelHe: 'צפחה' },
];

export const DEFAULT_CALCULATOR_COLOR = '#1E222A';

export const CALCULATOR_COLOR_PRESETS: Array<{ id: string; hex: string; labelEn: string; labelHe: string }> = [
  { id: 'graphite', hex: '#1E222A', labelEn: 'Obsidian', labelHe: 'אובסידיאן' },
  { id: 'midnight', hex: '#14213D', labelEn: 'Midnight', labelHe: 'חצות' },
  { id: 'forest', hex: '#163029', labelEn: 'Forest', labelHe: 'יער' },
  { id: 'plum', hex: '#2B193D', labelEn: 'Plum', labelHe: 'שזיף' },
  { id: 'crimson', hex: '#4A1822', labelEn: 'Burgundy', labelHe: 'בורדו' },
  { id: 'steel', hex: '#334155', labelEn: 'Slate', labelHe: 'צפחה' },
  { id: 'silver', hex: '#CBD5E1', labelEn: 'Silver', labelHe: 'כסף' },
  { id: 'cream', hex: '#EFECE6', labelEn: 'Ivory', labelHe: 'שנהב' },
];

export interface UiFontOption {
  id: UiFontId;
  labelEn: string;
  labelHe: string;
  sans: string;
  display: string;
  langScope: 'both' | 'he' | 'en';
}

export const UI_FONTS: UiFontOption[] = [
  {
    id: 'default',
    labelEn: 'Atlas Default',
    labelHe: 'ברירת מחדל (Atlas)',
    sans: "'Heebo', 'Plus Jakarta Sans', 'Noto Sans Hebrew', -apple-system, BlinkMacSystemFont, 'SF Pro Text', system-ui, sans-serif",
    display: "'Plus Jakarta Sans', 'Heebo', 'Noto Sans Hebrew', -apple-system, BlinkMacSystemFont, sans-serif",
    langScope: 'both',
  },
  // ── Hebrew-Popular Fonts ──
  {
    id: 'david',
    labelEn: 'David',
    labelHe: 'דוד (David)',
    sans: "'David Libre', 'David', 'Frank Ruhl Libre', Georgia, serif",
    display: "'David Libre', 'David', 'Frank Ruhl Libre', Georgia, serif",
    langScope: 'he',
  },
  {
    id: 'frank-ruhl',
    labelEn: 'Frank Ruhl Libre',
    labelHe: 'פרנק ריהל (Frank Ruhl)',
    sans: "'Frank Ruhl Libre', 'David Libre', Georgia, serif",
    display: "'Frank Ruhl Libre', 'David Libre', Georgia, serif",
    langScope: 'he',
  },
  {
    id: 'heebo',
    labelEn: 'Heebo',
    labelHe: 'היבו (Heebo)',
    sans: "'Heebo', 'DM Sans', 'Noto Sans Hebrew', system-ui, sans-serif",
    display: "'Heebo', 'Plus Jakarta Sans', 'Noto Sans Hebrew', system-ui, sans-serif",
    langScope: 'he',
  },
  {
    id: 'assistant',
    labelEn: 'Assistant',
    labelHe: 'אסיסטנט (Assistant)',
    sans: "'Assistant', 'DM Sans', 'Noto Sans Hebrew', system-ui, sans-serif",
    display: "'Assistant', 'Plus Jakarta Sans', 'Noto Sans Hebrew', system-ui, sans-serif",
    langScope: 'he',
  },
  {
    id: 'rubik',
    labelEn: 'Rubik',
    labelHe: 'רוביק (Rubik)',
    sans: "'Rubik', 'DM Sans', 'Noto Sans Hebrew', system-ui, sans-serif",
    display: "'Rubik', 'Plus Jakarta Sans', 'Noto Sans Hebrew', system-ui, sans-serif",
    langScope: 'he',
  },
  {
    id: 'varela',
    labelEn: 'Varela Round',
    labelHe: 'וארלה מעוגל (Varela Round)',
    sans: "'Varela Round', 'Rubik', 'Noto Sans Hebrew', system-ui, sans-serif",
    display: "'Varela Round', 'Rubik', 'Noto Sans Hebrew', system-ui, sans-serif",
    langScope: 'he',
  },
  {
    id: 'miriam',
    labelEn: 'Miriam Libre',
    labelHe: 'מרים (Miriam)',
    sans: "'Miriam Libre', 'Noto Sans Hebrew', Arial, sans-serif",
    display: "'Miriam Libre', 'Noto Sans Hebrew', Arial, sans-serif",
    langScope: 'he',
  },
  {
    id: 'ibm-plex',
    labelEn: 'IBM Plex Hebrew',
    labelHe: 'IBM Plex עברית',
    sans: "'IBM Plex Sans Hebrew', 'DM Sans', system-ui, sans-serif",
    display: "'IBM Plex Sans Hebrew', 'Plus Jakarta Sans', system-ui, sans-serif",
    langScope: 'he',
  },
  // ── Classic / Cross-Language Fonts ──
  {
    id: 'arial',
    labelEn: 'Arial',
    labelHe: 'אריאל (Arial)',
    sans: "Arial, 'Noto Sans Hebrew', Helvetica, sans-serif",
    display: "Arial, 'Noto Sans Hebrew', Helvetica, sans-serif",
    langScope: 'both',
  },
  {
    id: 'times',
    labelEn: 'Times New Roman',
    labelHe: 'Times New Roman',
    sans: "'Times New Roman', 'David Libre', 'David', Times, serif",
    display: "'Times New Roman', 'David Libre', 'David', Times, serif",
    langScope: 'both',
  },
  {
    id: 'georgia',
    labelEn: 'Georgia',
    labelHe: 'Georgia',
    sans: "Georgia, 'Frank Ruhl Libre', 'Times New Roman', serif",
    display: "Georgia, 'Frank Ruhl Libre', 'Times New Roman', serif",
    langScope: 'both',
  },
  {
    id: 'verdana',
    labelEn: 'Verdana',
    labelHe: 'Verdana',
    sans: "Verdana, 'Noto Sans Hebrew', Geneva, sans-serif",
    display: "Verdana, 'Noto Sans Hebrew', Geneva, sans-serif",
    langScope: 'both',
  },
  // ── English / Latin Modern Fonts ──
  {
    id: 'jakarta',
    labelEn: 'Plus Jakarta Sans',
    labelHe: 'Plus Jakarta Sans',
    sans: "'Plus Jakarta Sans', 'Heebo', 'Noto Sans Hebrew', system-ui, sans-serif",
    display: "'Plus Jakarta Sans', 'Heebo', 'Noto Sans Hebrew', system-ui, sans-serif",
    langScope: 'en',
  },
  {
    id: 'dm-sans',
    labelEn: 'DM Sans',
    labelHe: 'DM Sans',
    sans: "'DM Sans', 'Assistant', 'Noto Sans Hebrew', system-ui, sans-serif",
    display: "'DM Sans', 'Assistant', 'Noto Sans Hebrew', system-ui, sans-serif",
    langScope: 'en',
  },
  {
    id: 'inter',
    labelEn: 'Inter',
    labelHe: 'Inter',
    sans: "'Inter', 'Noto Sans Hebrew', -apple-system, BlinkMacSystemFont, sans-serif",
    display: "'Inter', 'Noto Sans Hebrew', -apple-system, BlinkMacSystemFont, sans-serif",
    langScope: 'en',
  },
  {
    id: 'serif',
    labelEn: 'Editorial Serif',
    labelHe: 'סריף עיתונאי',
    sans: "Georgia, 'Frank Ruhl Libre', 'Times New Roman', serif",
    display: "Georgia, 'Frank Ruhl Libre', 'Times New Roman', serif",
    langScope: 'both',
  },
  {
    id: 'mono',
    labelEn: 'JetBrains Mono',
    labelHe: 'מונו (JetBrains Mono)',
    sans: "'JetBrains Mono', ui-monospace, 'SF Mono', Menlo, monospace",
    display: "'JetBrains Mono', ui-monospace, 'SF Mono', Menlo, monospace",
    langScope: 'both',
  },
];

export function resolveUiFontId(value: unknown): UiFontId {
  if (typeof value === 'string' && UI_FONTS.some((f) => f.id === value)) {
    return value as UiFontId;
  }
  return 'default';
}

export function getFontsForLanguage(language: 'he' | 'en'): {
  recommended: UiFontOption[];
  other: UiFontOption[];
} {
  const recommended = UI_FONTS.filter(
    (f) => f.langScope === 'both' || f.langScope === language
  );
  const other = UI_FONTS.filter(
    (f) => f.langScope !== 'both' && f.langScope !== language
  );
  return { recommended, other };
}

export function getUiFontStacks(
  fontId: UiFontId,
  language?: 'he' | 'en'
): { sans: string; display: string } {
  const found = UI_FONTS.find((f) => f.id === fontId) ?? UI_FONTS[0];
  if (found.id === 'default' && language === 'en') {
    return {
      sans: "'DM Sans', 'Plus Jakarta Sans', 'Noto Sans Hebrew', -apple-system, BlinkMacSystemFont, system-ui, sans-serif",
      display: "'Plus Jakarta Sans', 'DM Sans', 'Noto Sans Hebrew', -apple-system, BlinkMacSystemFont, sans-serif",
    };
  }
  return { sans: found.sans, display: found.display };
}

export interface CalculatorPalette {
  baseHex: string;
  topHex: string;
  bottomHex: string;
  borderHex: string;
  isLight: boolean;
  textColor: string;
  mutedTextColor: string;
  bezelBg: string;
  accentBg: string;
  // Harmonic keycap & hardware colors
  numKeyTop: string;
  numKeyBottom: string;
  numKeyBorder: string;
  numKeyText: string;
  fnKeyTop: string;
  fnKeyBottom: string;
  fnKeyBorder: string;
  fnKeyText: string;
  specialKeyTop: string;
  specialKeyBottom: string;
  specialKeyBorder: string;
  specialKeyText: string;
  hwKeyTop: string;
  hwKeyBottom: string;
  hwKeyBorder: string;
  hwKeyText: string;
  dpadTop: string;
  dpadBottom: string;
  dpadBorder: string;
  dpadArrow: string;
  shiftLabel: string;
  alphaLabel: string;
  baseLabel: string;
  lcdTop: string;
  lcdBottom: string;
  lcdBorder: string;
  lcdFrameBg: string;
  lcdText: string;
  lcdMutedText: string;
}

function rgbToHsl({ r, g, b }: { r: number; g: number; b: number }): { h: number; s: number; l: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (delta !== 0) {
    s = delta / (1 - Math.abs(2 * l - 1));
    if (max === rn) {
      h = ((gn - bn) / delta) % 6;
    } else if (max === gn) {
      h = (bn - rn) / delta + 2;
    } else {
      h = (rn - gn) / delta + 4;
    }
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: s * 100, l: l * 100 };
}

function hslToHex(h: number, s: number, l: number): string {
  const hn = ((h % 360) + 360) % 360;
  const sn = Math.max(0, Math.min(100, s)) / 100;
  const ln = Math.max(0, Math.min(100, l)) / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
  const m = ln - c / 2;
  let rn = 0;
  let gn = 0;
  let bn = 0;
  if (hn < 60) {
    rn = c; gn = x; bn = 0;
  } else if (hn < 120) {
    rn = x; gn = c; bn = 0;
  } else if (hn < 180) {
    rn = 0; gn = c; bn = x;
  } else if (hn < 240) {
    rn = 0; gn = x; bn = c;
  } else if (hn < 300) {
    rn = x; gn = 0; bn = c;
  } else {
    rn = c; gn = 0; bn = x;
  }
  const toHex = (v: number) => Math.max(0, Math.min(255, Math.round((v + m) * 255))).toString(16).padStart(2, '0');
  return `#${toHex(rn)}${toHex(gn)}${toHex(bn)}`;
}

export function computeCalculatorPalette(customHex?: string): CalculatorPalette {
  const baseHex = customHex && isValidHexColor(customHex) ? customHex.trim() : DEFAULT_CALCULATOR_COLOR;
  const rgb = parseHexRgb(baseHex) ?? { r: 30, g: 34, b: 42 };
  const lum = relativeLuminance(rgb);
  const isLight = lum > 0.42;
  const { h, s, l } = rgbToHsl(rgb);
  const isNeutral = s < 10;
  const keySat = isNeutral ? Math.min(s, 8) : Math.min(82, Math.max(22, s));

  // Classic body gradient stays true to the user's chosen color
  const topHex = hslToHex(h, s, Math.min(96, l + (isLight ? 5 : 7)));
  const bottomHex = hslToHex(h, s, Math.max(6, l - (isLight ? 8 : 7)));

  // Number keys strongly contrast the body while staying in the same color family
  const numTopL = isLight ? Math.max(18, l - 56) : Math.min(95, Math.max(82, 92 - (l > 30 ? 4 : 0)));
  const numBotL = Math.max(8, numTopL - 10);
  const numSat = isNeutral ? 8 : Math.min(58, Math.max(16, s * 0.78));
  const numKeyTop = isNeutral
    ? hslToHex(215, isLight ? 18 : 10, numTopL)
    : hslToHex(h, numSat, numTopL);
  const numKeyBottom = isNeutral
    ? hslToHex(215, isLight ? 18 : 12, numBotL)
    : hslToHex(h, numSat, numBotL);
  const numKeyBorder = hslToHex(h, numSat, Math.max(6, numBotL - 16));
  const numKeyText = isLight ? '#F8FAFC' : hslToHex(h, Math.min(60, keySat), 12);

  // Scientific function keys sit distinctly between the body and number keys
  const fnTopL = isLight
    ? Math.max(30, Math.min(72, l - 24))
    : Math.max(26, Math.min(52, l + 19));
  const fnBotL = Math.max(12, fnTopL - 10);
  const fnSat = isNeutral ? Math.min(12, s + 4) : Math.min(70, Math.max(18, s * 0.88));
  const fnKeyTop = hslToHex(h, fnSat, fnTopL);
  const fnKeyBottom = hslToHex(h, fnSat, fnBotL);
  const fnKeyBorder = hslToHex(h, fnSat, Math.max(6, fnBotL - 12));
  const fnKeyText = computeContrastText(fnKeyTop, isLight ? '#0F172A' : '#F8FAFC') === '#0B0F17'
    ? hslToHex(h, Math.min(52, fnSat), 11)
    : '#F8FAFC';

  // Special DEL / AC keys: distinct middle/shifted tone in the SAME palette (never jarring default green on pink)
  const specHue = isNeutral ? 148 : (h + 22) % 360;
  const specSat = isNeutral ? 48 : Math.min(78, Math.max(38, s * 0.92 + 10));
  const specTopL = isLight
    ? Math.max(28, Math.min(48, l - 44))
    : Math.max(44, Math.min(62, (fnTopL + numTopL) / 2 - 6));
  const specBotL = Math.max(18, specTopL - 11);
  const specialKeyTop = hslToHex(specHue, specSat, specTopL);
  const specialKeyBottom = hslToHex(specHue, specSat, specBotL);
  const specialKeyBorder = hslToHex(specHue, specSat, Math.max(8, specBotL - 14));
  const specialKeyText = computeContrastText(specialKeyTop, '#FFFFFF');

  // Hardware top row buttons (SHIFT, ALPHA, MODE, ON)
  const hwTopL = isLight ? Math.max(58, l - 14) : Math.max(34, l + 24);
  const hwBotL = Math.max(18, hwTopL - 12);
  const hwSat = isNeutral ? 10 : Math.min(45, s * 0.55);
  const hwKeyTop = hslToHex(h, hwSat, hwTopL);
  const hwKeyBottom = hslToHex(h, hwSat, hwBotL);
  const hwKeyBorder = hslToHex(h, hwSat, Math.max(10, hwBotL - 15));
  const hwKeyText = computeContrastText(hwKeyTop, isLight ? '#0F172A' : '#FFFFFF');

  // D-pad / REPLAY ring
  const dpadTop = hslToHex(h, hwSat, isLight ? Math.max(52, l - 18) : Math.min(78, Math.max(46, l + 30)));
  const dpadBottom = hslToHex(h, hwSat, isLight ? Math.max(36, l - 34) : Math.max(24, l + 10));
  const dpadBorder = hslToHex(h, hwSat, isLight ? Math.max(24, l - 42) : Math.max(12, l - 2));
  const dpadArrow = computeContrastText(dpadTop, '#0F172A');

  // Sub-labels above keys stay readable and harmonize with the casing
  const shiftLabel = isLight
    ? isNeutral ? '#8B6200' : hslToHex((h + 32) % 360, 72, 34)
    : isNeutral ? '#FACC15' : hslToHex((h + 38) % 360, 92, 80);
  const alphaLabel = isLight
    ? isNeutral ? '#BE123C' : hslToHex((h + 335) % 360, 68, 40)
    : isNeutral ? '#FDA4AF' : hslToHex((h + 320) % 360, 88, 82);
  const baseLabel = isLight
    ? isNeutral ? '#0F766E' : hslToHex((h + 18) % 360, 58, 30)
    : isNeutral ? '#5EEAD4' : hslToHex((h + 180) % 360, 62, 76);

  // Classic crisp framed LCD with subtle cohesive tint
  const lcdHue = isNeutral ? 74 : h;
  const lcdSat = isNeutral ? 20 : Math.min(24, Math.max(10, s * 0.25));
  const lcdTop = hslToHex(lcdHue, lcdSat, 84);
  const lcdBottom = hslToHex(lcdHue, lcdSat, 79);
  const lcdBorder = hslToHex(h, Math.min(30, s * 0.45), isLight ? 40 : 12);
  const lcdFrameBg = hslToHex(h, Math.min(34, s * 0.55), isLight ? Math.max(28, l - 48) : Math.max(7, l - 9));
  const lcdText = hslToHex(h, Math.min(48, s * 0.55), 11);
  const lcdMutedText = hslToHex(h, Math.min(40, s * 0.42), 26);

  return {
    baseHex,
    topHex,
    bottomHex,
    borderHex: isLight ? hslToHex(h, Math.min(42, s), Math.max(26, l - 22)) : hslToHex(h, Math.min(48, s), Math.min(48, l + 16)),
    isLight,
    textColor: isLight ? hslToHex(h, Math.min(45, s * 0.6), 12) : '#F8FAFC',
    mutedTextColor: isLight ? hslToHex(h, Math.min(35, s * 0.45), 32) : hslToHex(h, Math.min(40, s * 0.45), 82),
    bezelBg: isLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(0, 0, 0, 0.24)',
    accentBg: isLight ? 'rgba(15, 23, 42, 0.07)' : 'rgba(255, 255, 255, 0.08)',
    numKeyTop,
    numKeyBottom,
    numKeyBorder,
    numKeyText,
    fnKeyTop,
    fnKeyBottom,
    fnKeyBorder,
    fnKeyText,
    specialKeyTop,
    specialKeyBottom,
    specialKeyBorder,
    specialKeyText,
    hwKeyTop,
    hwKeyBottom,
    hwKeyBorder,
    hwKeyText,
    dpadTop,
    dpadBottom,
    dpadBorder,
    dpadArrow,
    shiftLabel,
    alphaLabel,
    baseLabel,
    lcdTop,
    lcdBottom,
    lcdBorder,
    lcdFrameBg,
    lcdText,
    lcdMutedText,
  };
}

function parseHexRgb(hex: string): { r: number; g: number; b: number } | null {
  const clean = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    return {
      r: parseInt(clean[0] + clean[0], 16),
      g: parseInt(clean[1] + clean[1], 16),
      b: parseInt(clean[2] + clean[2], 16),
    };
  }
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return {
      r: parseInt(clean.slice(0, 2), 16),
      g: parseInt(clean.slice(2, 4), 16),
      b: parseInt(clean.slice(4, 6), 16),
    };
  }
  return null;
}

function relativeLuminance({ r, g, b }: { r: number; g: number; b: number }): number {
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/**
 * Picks high-contrast foreground text (#FFFFFF or #0B0F17) for any custom hex accent.
 */
export function computeContrastText(hex: string, fallback = '#FFFFFF'): string {
  const rgb = parseHexRgb(hex);
  if (!rgb) return fallback;
  const lum = relativeLuminance(rgb);
  const whiteContrast = 1.05 / (lum + 0.05);
  const darkContrast = (lum + 0.05) / (0.004 + 0.05);
  return darkContrast > whiteContrast ? '#0B0F17' : '#FFFFFF';
}

/**
 * Returns a hue-matched shade of `hex` guaranteed to meet >= 5.2:1 contrast
 * against a pure white (#FFFFFF) pill or button surface.
 */
export function computeAccentOnWhite(hex: string, fallback = '#1D4ED8'): string {
  const rgb = parseHexRgb(hex);
  if (!rgb) return fallback;
  const contrastVsWhite = (c: { r: number; g: number; b: number }) =>
    1.05 / (relativeLuminance(c) + 0.05);
  if (contrastVsWhite(rgb) >= 5.2) return hex;
  // Iteratively darken while preserving hue so yellow/mint/cyan stay rich & legible on white
  for (let step = 1; step <= 18; step++) {
    const scale = 1 - step * 0.052;
    const candidate = {
      r: Math.max(0, Math.round(rgb.r * scale)),
      g: Math.max(0, Math.round(rgb.g * scale)),
      b: Math.max(0, Math.round(rgb.b * scale)),
    };
    if (contrastVsWhite(candidate) >= 5.2) {
      const toHex = (n: number) => n.toString(16).padStart(2, '0');
      return `#${toHex(candidate.r)}${toHex(candidate.g)}${toHex(candidate.b)}`;
    }
  }
  return '#0B0F17';
}

export function hexToRgba(hex: string, alpha: number): string {
  const rgb = parseHexRgb(hex);
  const clamped = Math.max(0, Math.min(1, alpha));
  if (!rgb) return `rgba(59, 130, 246, ${clamped})`;
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${clamped})`;
}

export function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

export function isValidHexColor(hex: string): boolean {
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(hex.trim());
}

export interface ComputedGlassVars {
  accentPrimary: string;
  accentText: string;
  accentOnWhite: string;
  accentSoft: string;
  accentGlow: string;
  glassBlur: string;
  glassSaturate: string;
  btnDimBg: string;
  btnDimStrength: string;
  glassSurfaceBg: string;
  glassPopoverBg: string;
  readerBarBg: string;
  readerTileBg: string;
  readerPopoverBg: string;
  readerChromeBlur: string;
  barTintBg: string;
  barBlur: string;
  surfaceAlpha: string;
  surfaceStrongAlpha: string;
  tileAlpha: string;
  borderAlpha: string;
  specularAlpha: string;
  radiusPanel: string;
  radiusTile: string;
  radiusCard: string;
  radiusInput: string;
  radiusInner: string;
  radiusPill: string;
  fontScale: string;
  meshA: string;
  meshB: string;
  meshC: string;
  tileStyle: TileStyle;
  glassType: GlassType;
}

export function computeGlassVars(
  theme: ThemePreset,
  prefs: Pick<
    WorkspacePreferences,
    'glassType' | 'surfaceOpacity' | 'cornerStyle' | 'tileStyle' | 'accentOverride' | 'fontScalePct'
  > & {
    popupOpacity?: number;
    readerUiOpacity?: number;
    readerUiDim?: number;
    buttonBlur?: number;
    buttonDim?: number;
    tintGlassWithTheme?: boolean;
    simpleMode?: boolean;
    performanceMode?: 'quality' | 'balanced' | 'battery';
    isTouchDevice?: boolean;
  }
): ComputedGlassVars {
  const t = theme.tokens;
  const glassType = resolveGlassType(prefs.glassType);
  const hasValidOverride = Boolean(prefs.accentOverride && isValidHexColor(prefs.accentOverride));
  const accentPrimary = hasValidOverride ? prefs.accentOverride.trim() : t.accentPrimary;
  const accentTextCandidate = hasValidOverride
    ? computeContrastText(accentPrimary, t.accentText)
    : t.accentText;
  const accentText = (() => {
    const bgRgb = parseHexRgb(accentPrimary);
    const fgRgb = parseHexRgb(accentTextCandidate);
    if (!bgRgb || !fgRgb) return accentTextCandidate;
    const l1 = relativeLuminance(bgRgb);
    const l2 = relativeLuminance(fgRgb);
    const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    return ratio >= 4.5 ? accentTextCandidate : computeContrastText(accentPrimary, accentTextCandidate);
  })();
  const accentOnWhite = computeAccentOnWhite(accentPrimary);
  const accentSoft = hasValidOverride
    ? hexToRgba(accentPrimary, t.isDark ? 0.22 : 0.13)
    : t.accentSoft;
  const accentGlow = hexToRgba(accentPrimary, t.isDark ? 0.34 : 0.22);

  const opacity = clampNumber(prefs.surfaceOpacity, 1, 100, 50);
  const popupOpacity = clampNumber(prefs.popupOpacity, 1, 100, 82);
  const readerUiDim = clampNumber(prefs.readerUiDim, 0, 100, 0);
  const strongOpacity = Math.min(100, opacity + 14);
  const tileOpacity = prefs.tileStyle === 'outlined' ? Math.max(4, opacity - 36) : Math.max(4, opacity - 8);

  const radii = CORNER_RADII[prefs.cornerStyle] ?? CORNER_RADII.squircle;
  const isTouch = Boolean(prefs.isTouchDevice);
  const effectivePerfMode = resolveEffectivePerformanceMode(prefs.performanceMode, isTouch);
  const fallbackBlur = GLASS_TYPE_BLUR_PX[glassType];
  const rawBlur =
    typeof prefs.buttonBlur === 'number' && Number.isFinite(prefs.buttonBlur)
      ? clampNumber(prefs.buttonBlur, 0, 40, fallbackBlur)
      : fallbackBlur;
  const blur = computeEffectiveBlurPx(rawBlur, effectivePerfMode, isTouch);
  const dim = clampNumber(prefs.buttonDim, 0, 100, 0);
  const dimRatio = Math.max(0, Math.min(1, dim / 100));
  const readerDimRatio = Math.max(0, Math.min(1, readerUiDim / 100));
  const opacityAlpha = Math.max(0.01, Math.min(1, opacity / 100));
  const frostDelta = GLASS_TYPE_ALPHA_DELTA[glassType];
  const effectivePanelAlpha = Math.max(0.02, Math.min(0.98, opacityAlpha + frostDelta * (0.35 + opacityAlpha * 0.65)));
  const popoverAlpha = Math.max(0.08, Math.min(0.99, popupOpacity / 100 + frostDelta * 0.25));
  const tintOn = Boolean(prefs.tintGlassWithTheme);

  // Blend glass directly with active theme surface so themes (Forest, Rose, Sepia, etc.) color glass & sidemenu
  const themeSurfaceRgb = parseHexRgb(t.bgSurface) ?? (t.isDark ? { r: 12, g: 18, b: 32 } : { r: 255, g: 255, b: 255 });
  const dimDarkenedR = Math.round(themeSurfaceRgb.r * (1 - dimRatio * 0.68));
  const dimDarkenedG = Math.round(themeSurfaceRgb.g * (1 - dimRatio * 0.68));
  const dimDarkenedB = Math.round(themeSurfaceRgb.b * (1 - dimRatio * 0.68));

  let baseGlassBg: string;
  if (t.isDark) {
    const darkAlpha = Math.max(0.02, Math.min(0.96, effectivePanelAlpha * 0.68 + dimRatio * 0.58));
    baseGlassBg = `rgba(${dimDarkenedR}, ${dimDarkenedG}, ${dimDarkenedB}, ${darkAlpha.toFixed(2)})`;
  } else {
    const r = Math.round(themeSurfaceRgb.r * (1 - dimRatio * 0.78));
    const g = Math.round(themeSurfaceRgb.g * (1 - dimRatio * 0.76));
    const b = Math.round(themeSurfaceRgb.b * (1 - dimRatio * 0.72));
    const lightAlpha = Math.max(0.02, Math.min(0.95, effectivePanelAlpha * 0.78 + dimRatio * 0.36));
    baseGlassBg = `rgba(${r}, ${g}, ${b}, ${lightAlpha.toFixed(2)})`;
  }

  const btnDimBg = tintOn
    ? `color-mix(in srgb, ${accentPrimary} ${t.isDark ? '14%' : '8%'}, ${baseGlassBg})`
    : baseGlassBg;

  const panelSurfaceBase = `rgba(${dimDarkenedR}, ${dimDarkenedG}, ${dimDarkenedB}, ${Math.max(0.02, Math.min(0.98, effectivePanelAlpha + dimRatio * 0.25)).toFixed(2)})`;
  const glassSurfaceBg = tintOn
    ? `color-mix(in srgb, ${accentPrimary} ${t.isDark ? '11%' : '6%'}, ${panelSurfaceBase})`
    : panelSurfaceBase;

  const glassPopoverBase = `rgba(${dimDarkenedR}, ${dimDarkenedG}, ${dimDarkenedB}, ${Math.max(0.08, Math.min(0.99, popoverAlpha + dimRatio * 0.14)).toFixed(2)})`;
  const glassPopoverBg = tintOn
    ? `color-mix(in srgb, ${accentPrimary} ${t.isDark ? '8%' : '4%'}, ${glassPopoverBase})`
    : glassPopoverBase;

  // Dedicated reader chrome opacity & dimming — dramatic, unmistakable range in both light & dark themes
  const rdrOpacity = clampNumber(prefs.readerUiOpacity, 1, 100, 84);
  const rdrOpacityFrac = Math.max(0.01, Math.min(1, rdrOpacity / 100));
  const rdrDarkMix = Math.pow(readerDimRatio, 0.85);
  // Push RGB aggressively toward pure obsidian/black even on dark themes so dimming is clearly visible 0 -> 100%
  const targetR = t.isDark ? 0 : 8;
  const targetG = t.isDark ? 0 : 10;
  const targetB = t.isDark ? 0 : 18;
  const rdrR = Math.round(themeSurfaceRgb.r * (1 - rdrDarkMix) + targetR * rdrDarkMix);
  const rdrG = Math.round(themeSurfaceRgb.g * (1 - rdrDarkMix) + targetG * rdrDarkMix);
  const rdrB = Math.round(themeSurfaceRgb.b * (1 - rdrDarkMix) + targetB * rdrDarkMix);
  // On dark themes also give a clear dark-veil lift when dimming is high, while keeping opacity slider dominant
  const rdrDimAlphaBoost = t.isDark ? readerDimRatio * 0.48 : readerDimRatio * 0.42;
  const rdrBarAlpha = Math.max(0.02, Math.min(0.99, rdrOpacityFrac + rdrDimAlphaBoost * (1 - rdrOpacityFrac * 0.45)));
  const rdrTileAlpha = Math.max(
    0.02,
    Math.min(0.98, rdrOpacityFrac * (t.isDark ? 0.82 : 0.88) + rdrDimAlphaBoost * (1 - rdrOpacityFrac * 0.35))
  );
  const rdrPopAlpha = Math.max(
    0.04,
    Math.min(1.0, rdrOpacityFrac * 1.06 + rdrDimAlphaBoost * 0.35)
  );
  // Scale blur smoothly with opacity so low opacity looks genuinely crystal-clear transparent
  const rdrBlurPx = computeEffectiveBlurPx(
    Math.round(Math.max(0, Math.min(32, blur * (0.12 + rdrOpacityFrac * 0.88)))),
    effectivePerfMode,
    isTouch
  );
  const readerChromeBlur = `${rdrBlurPx}px`;

  // In dark mode at low dimming, lift the base slightly into luminous frosted slate so 0% vs 100% dimming has vivid contrast
  const rdrLightBaseR = t.isDark ? Math.round((themeSurfaceRgb.r + (96 - themeSurfaceRgb.r) * 0.42) * (1 - rdrDarkMix)) : rdrR;
  const rdrLightBaseG = t.isDark ? Math.round((themeSurfaceRgb.g + (116 - themeSurfaceRgb.g) * 0.42) * (1 - rdrDarkMix)) : rdrG;
  const rdrLightBaseB = t.isDark ? Math.round((themeSurfaceRgb.b + (156 - themeSurfaceRgb.b) * 0.42) * (1 - rdrDarkMix)) : rdrB;
  const finalR = t.isDark ? Math.max(0, rdrLightBaseR) : rdrR;
  const finalG = t.isDark ? Math.max(0, rdrLightBaseG) : rdrG;
  const finalB = t.isDark ? Math.max(0, rdrLightBaseB) : rdrB;

  const readerBarBase = `rgba(${finalR}, ${finalG}, ${finalB}, ${rdrBarAlpha.toFixed(2)})`;
  const readerTileBase = `rgba(${finalR}, ${finalG}, ${finalB}, ${rdrTileAlpha.toFixed(2)})`;
  const readerPopoverBase = `rgba(${finalR}, ${finalG}, ${finalB}, ${rdrPopAlpha.toFixed(2)})`;
  const readerTintPct = Math.round((t.isDark ? 10 : 6) * (1 - rdrDarkMix * 0.85));
  const readerBarBg = tintOn && readerTintPct > 0
    ? `color-mix(in srgb, ${accentPrimary} ${readerTintPct}%, ${readerBarBase})`
    : readerBarBase;
  const readerTileBg = tintOn && readerTintPct > 0
    ? `color-mix(in srgb, ${accentPrimary} ${Math.min(14, readerTintPct + 3)}%, ${readerTileBase})`
    : readerTileBase;
  const readerPopoverBg = tintOn && readerTintPct > 0
    ? `color-mix(in srgb, ${accentPrimary} ${Math.max(2, readerTintPct - 2)}%, ${readerPopoverBase})`
    : readerPopoverBase;

  // Taskbars and toolbars keep readable contrast & respond clearly to buttonDim, buttonBlur & theme palette
  let barBaseBg: string;
  if (t.isDark) {
    const barAlpha = Math.max(0.28, Math.min(0.94, effectivePanelAlpha * 0.52 + dimRatio * 0.44));
    barBaseBg = `rgba(${dimDarkenedR}, ${dimDarkenedG}, ${dimDarkenedB}, ${barAlpha.toFixed(2)})`;
  } else {
    const br = Math.round(themeSurfaceRgb.r * (1 - dimRatio * 0.70));
    const bg = Math.round(themeSurfaceRgb.g * (1 - dimRatio * 0.68));
    const bb = Math.round(themeSurfaceRgb.b * (1 - dimRatio * 0.64));
    const barAlpha = Math.max(0.36, Math.min(0.94, effectivePanelAlpha * 0.68 + dimRatio * 0.26));
    barBaseBg = `rgba(${br}, ${bg}, ${bb}, ${barAlpha.toFixed(2)})`;
  }
  const barTintBg = tintOn
    ? `color-mix(in srgb, ${accentPrimary} ${t.isDark ? '15%' : '9%'}, ${barBaseBg})`
    : barBaseBg;
  const barBlur = `${blur}px`;

  const saturate = GLASS_TYPE_SATURATE_PCT[glassType];

  const borderAlpha = t.isDark
    ? prefs.tileStyle === 'outlined'
      ? '34%'
      : glassType === 'liquid'
        ? '24%'
        : '14%'
    : prefs.tileStyle === 'outlined'
      ? '24%'
      : glassType === 'liquid'
        ? '72%'
        : '52%';

  const specularAlpha = t.isDark
    ? glassType === 'liquid'
      ? '30%'
      : '16%'
    : '80%';

  return {
    accentPrimary,
    accentText,
    accentOnWhite,
    accentSoft,
    accentGlow,
    glassBlur: `${blur}px`,
    glassSaturate: `${saturate}%`,
    btnDimBg,
    btnDimStrength: `${Math.round(dim)}%`,
    glassSurfaceBg,
    glassPopoverBg,
    readerBarBg,
    readerTileBg,
    readerPopoverBg,
    readerChromeBlur,
    barTintBg,
    barBlur,
    surfaceAlpha: `${Math.round(opacity)}%`,
    surfaceStrongAlpha: `${Math.round(strongOpacity)}%`,
    tileAlpha: `${Math.round(tileOpacity)}%`,
    borderAlpha,
    specularAlpha,
    radiusPanel: radii.panel,
    radiusTile: radii.tile,
    radiusCard: radii.card,
    radiusInput: radii.input,
    radiusInner: radii.inner,
    radiusPill: radii.pill,
    fontScale: fontScalePctToPx(resolveFontScalePct(prefs.fontScalePct)),
    meshA: t.meshA ?? hexToRgba(accentPrimary, t.isDark ? 0.22 : 0.16),
    meshB: t.meshB ?? (t.isDark ? 'rgba(99, 102, 241, 0.14)' : 'rgba(147, 197, 253, 0.22)'),
    meshC: t.meshC ?? (t.isDark ? 'rgba(20, 184, 166, 0.10)' : 'rgba(251, 207, 232, 0.18)'),
    tileStyle: prefs.tileStyle,
    glassType,
  };
}

export function computeWallpaperVeilGradient(dimPct: number, isDark: boolean): string {
  const clamped = clampNumber(dimPct, 0, 85, isDark ? 55 : 42);
  const topPct = Math.max(0, Math.round(clamped * 0.85));
  const bottomPct = Math.min(92, Math.round(clamped * 1.12));
  return `linear-gradient(160deg, color-mix(in srgb, var(--bg-canvas) ${topPct}%, transparent), color-mix(in srgb, var(--bg-canvas) ${bottomPct}%, transparent))`;
}

export function matchesThemeCategory(
  theme: ThemePreset,
  category: 'all' | 'glass' | 'light' | 'dark'
): boolean {
  if (category === 'all') return true;
  if (category === 'glass') return theme.category === 'glass';
  if (category === 'dark') return theme.tokens.isDark;
  return !theme.tokens.isDark;
}
