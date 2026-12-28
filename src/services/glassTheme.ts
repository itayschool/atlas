import type {
  CornerStyle,
  FontScale,
  GlassIntensity,
  ThemePreset,
  TileStyle,
  UiFontId,
  WorkspacePreferences,
} from '../types/library';

export const GLASS_BLUR_PX: Record<GlassIntensity, number> = {
  clear: 6,
  subtle: 14,
  balanced: 22,
  frosted: 34,
};

export const GLASS_SATURATE_PCT: Record<GlassIntensity, number> = {
  clear: 120,
  subtle: 155,
  balanced: 195,
  frosted: 240,
};

const GLASS_FROST_ALPHA_DELTA: Record<GlassIntensity, number> = {
  clear: -0.22,
  subtle: -0.09,
  balanced: 0,
  frosted: 0.16,
};

export const CORNER_RADII: Record<
  CornerStyle,
  { panel: string; tile: string; card: string; input: string; inner: string }
> = {
  sharp: {
    panel: '10px',
    tile: '8px',
    card: '12px',
    input: '8px',
    inner: '6px',
  },
  rounded: {
    panel: '20px',
    tile: '14px',
    card: '18px',
    input: '14px',
    inner: '10px',
  },
  squircle: {
    panel: '28px',
    tile: '18px',
    card: '24px',
    input: '16px',
    inner: '14px',
  },
};

export const FONT_SCALE_PX: Record<FontScale, string> = {
  compact: '15px',
  default: '16px',
  comfortable: '17.5px',
};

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
}

function shiftHex(hex: string, delta: number): string {
  const rgb = parseHexRgb(hex);
  if (!rgb) return hex;
  const clampByte = (n: number) => Math.max(0, Math.min(255, Math.round(n + delta)));
  const toHex = (n: number) => clampByte(n).toString(16).padStart(2, '0');
  return `#${toHex(rgb.r)}${toHex(rgb.g)}${toHex(rgb.b)}`;
}

export function computeCalculatorPalette(customHex?: string): CalculatorPalette {
  const baseHex = customHex && isValidHexColor(customHex) ? customHex.trim() : DEFAULT_CALCULATOR_COLOR;
  const rgb = parseHexRgb(baseHex) ?? { r: 30, g: 34, b: 42 };
  const lum = relativeLuminance(rgb);
  const isLight = lum > 0.42;

  return {
    baseHex,
    topHex: shiftHex(baseHex, isLight ? 14 : 18),
    bottomHex: shiftHex(baseHex, isLight ? -18 : -16),
    borderHex: isLight ? 'rgba(15, 23, 42, 0.22)' : 'rgba(255, 255, 255, 0.22)',
    isLight,
    textColor: isLight ? '#0F172A' : '#F8FAFC',
    mutedTextColor: isLight ? '#475569' : '#CBD5E1',
    bezelBg: isLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(0, 0, 0, 0.28)',
    accentBg: isLight ? 'rgba(15, 23, 42, 0.06)' : 'rgba(255, 255, 255, 0.07)',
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
  accentSoft: string;
  accentGlow: string;
  glassBlur: string;
  glassSaturate: string;
  btnDimBg: string;
  btnDimStrength: string;
  glassSurfaceBg: string;
  glassPopoverBg: string;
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
  fontScale: string;
  meshA: string;
  meshB: string;
  meshC: string;
  tileStyle: TileStyle;
}

export function computeGlassVars(
  theme: ThemePreset,
  prefs: Pick<
    WorkspacePreferences,
    'glassIntensity' | 'surfaceOpacity' | 'cornerStyle' | 'tileStyle' | 'accentOverride' | 'fontScale'
  > & { buttonBlur?: number; buttonDim?: number; tintGlassWithTheme?: boolean; simpleMode?: boolean }
): ComputedGlassVars {
  const t = theme.tokens;
  const hasValidOverride = Boolean(prefs.accentOverride && isValidHexColor(prefs.accentOverride));
  const accentPrimary = hasValidOverride ? prefs.accentOverride.trim() : t.accentPrimary;
  const accentText = hasValidOverride
    ? computeContrastText(accentPrimary, t.accentText)
    : t.accentText;
  const accentSoft = hasValidOverride
    ? hexToRgba(accentPrimary, t.isDark ? 0.22 : 0.13)
    : t.accentSoft;
  const accentGlow = hexToRgba(accentPrimary, t.isDark ? 0.34 : 0.22);

  const opacity = clampNumber(prefs.surfaceOpacity, 25, 100, t.isDark ? 68 : 74);
  const strongOpacity = Math.min(99, opacity + 14);
  const tileOpacity = prefs.tileStyle === 'outlined' ? Math.max(12, opacity - 36) : Math.max(24, opacity - 8);

  const radii = CORNER_RADII[prefs.cornerStyle] ?? CORNER_RADII.squircle;
  const fallbackBlur = GLASS_BLUR_PX[prefs.glassIntensity] ?? GLASS_BLUR_PX.balanced;
  const blur =
    typeof prefs.buttonBlur === 'number' && Number.isFinite(prefs.buttonBlur)
      ? clampNumber(prefs.buttonBlur, 0, 40, fallbackBlur)
      : fallbackBlur;
  const dim = clampNumber(prefs.buttonDim, 0, 85, t.isDark ? 24 : 18);
  const dimRatio = Math.max(0, Math.min(1, dim / 85));
  const opacityAlpha = Math.max(0.18, Math.min(0.98, opacity / 100));
  const frostDelta = GLASS_FROST_ALPHA_DELTA[prefs.glassIntensity] ?? 0;
  const effectivePanelAlpha = Math.max(0.14, Math.min(0.98, opacityAlpha + frostDelta));
  const popoverAlpha = Math.max(0.38, Math.min(0.97, 0.72 + frostDelta * 0.85));
  const tintOn = Boolean(prefs.tintGlassWithTheme);

  // True darkening scrim: dark mode deepens obsidian opacity; light mode smoothly darkens white glass toward smoky slate
  let baseGlassBg: string;
  if (t.isDark) {
    const darkAlpha = Math.max(0.10, Math.min(0.96, effectivePanelAlpha * 0.34 + dimRatio * 0.74));
    baseGlassBg = `rgba(4, 7, 16, ${darkAlpha.toFixed(2)})`;
  } else {
    const r = Math.round(255 - dimRatio * 222);
    const g = Math.round(255 - dimRatio * 214);
    const b = Math.round(255 - dimRatio * 195);
    const lightAlpha = Math.max(0.18, Math.min(0.92, effectivePanelAlpha * 0.62 + dimRatio * 0.34));
    baseGlassBg = `rgba(${r}, ${g}, ${b}, ${lightAlpha.toFixed(2)})`;
  }

  const btnDimBg = tintOn
    ? `color-mix(in srgb, ${accentPrimary} ${t.isDark ? '14%' : '9%'}, ${baseGlassBg})`
    : baseGlassBg;

  const panelSurfaceBase = t.isDark
    ? `rgba(12, 18, 32, ${effectivePanelAlpha.toFixed(2)})`
    : `rgba(255, 255, 255, ${effectivePanelAlpha.toFixed(2)})`;
  const glassSurfaceBg = tintOn
    ? `color-mix(in srgb, ${accentPrimary} ${t.isDark ? '11%' : '6%'}, ${panelSurfaceBase})`
    : panelSurfaceBase;

  const glassPopoverBase = t.isDark
    ? `rgba(10, 15, 28, ${popoverAlpha.toFixed(2)})`
    : `rgba(250, 252, 255, ${popoverAlpha.toFixed(2)})`;
  const glassPopoverBg = tintOn
    ? `color-mix(in srgb, ${accentPrimary} ${t.isDark ? '10%' : '5%'}, ${glassPopoverBase})`
    : glassPopoverBase;

  // Taskbars and toolbars always keep a minimum readable tint & respond clearly to buttonDim and buttonBlur
  let barBaseBg: string;
  if (t.isDark) {
    const barAlpha = Math.max(0.22, Math.min(0.95, effectivePanelAlpha * 0.48 + dimRatio * 0.52));
    barBaseBg = `rgba(5, 8, 18, ${barAlpha.toFixed(2)})`;
  } else {
    const br = Math.round(248 - dimRatio * 204);
    const bg = Math.round(251 - dimRatio * 198);
    const bb = Math.round(255 - dimRatio * 182);
    const barAlpha = Math.max(0.32, Math.min(0.94, effectivePanelAlpha * 0.70 + dimRatio * 0.28));
    barBaseBg = `rgba(${br}, ${bg}, ${bb}, ${barAlpha.toFixed(2)})`;
  }
  const barTintBg = tintOn
    ? `color-mix(in srgb, ${accentPrimary} ${t.isDark ? '16%' : '10%'}, ${barBaseBg})`
    : barBaseBg;
  const barBlur = `${blur}px`;

  const saturate = GLASS_SATURATE_PCT[prefs.glassIntensity] ?? GLASS_SATURATE_PCT.balanced;

  const borderAlpha = t.isDark
    ? prefs.tileStyle === 'outlined'
      ? '26%'
      : prefs.glassIntensity === 'clear'
        ? '26%'
        : '16%'
    : prefs.tileStyle === 'outlined'
    ? '18%'
    : '58%';

  const specularAlpha = t.isDark
    ? prefs.glassIntensity === 'clear'
      ? '34%'
      : '22%'
    : '82%';

  return {
    accentPrimary,
    accentText,
    accentSoft,
    accentGlow,
    glassBlur: `${blur}px`,
    glassSaturate: `${saturate}%`,
    btnDimBg,
    btnDimStrength: `${Math.round(dim)}%`,
    glassSurfaceBg,
    glassPopoverBg,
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
    fontScale: FONT_SCALE_PX[prefs.fontScale] ?? FONT_SCALE_PX.default,
    meshA: t.meshA ?? hexToRgba(accentPrimary, t.isDark ? 0.22 : 0.16),
    meshB: t.meshB ?? (t.isDark ? 'rgba(99, 102, 241, 0.14)' : 'rgba(147, 197, 253, 0.22)'),
    meshC: t.meshC ?? (t.isDark ? 'rgba(20, 184, 166, 0.10)' : 'rgba(251, 207, 232, 0.18)'),
    tileStyle: prefs.tileStyle,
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
