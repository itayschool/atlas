import type { ReaderPaperFilter } from '../types/library';

export interface ReaderPaperThemeSpec {
  id: ReaderPaperFilter;
  labelHe: string;
  labelEn: string;
  /** Preview swatch background representing the page surface */
  swatchHex: string;
  /** Preview swatch foreground line color */
  swatchFg: string;
  /** CSS class applied to PdfVirtualCanvas scroll container */
  pdfClass: string;
  /** Surface styling for DocxReaderView article sheet */
  docxBg: string;
  docxFg: string;
  docxBorder: string;
  /** Whether the page mode is dark */
  isDark: boolean;
}

export const READER_PAPER_THEMES: ReaderPaperThemeSpec[] = [
  {
    id: 'original',
    labelHe: 'לבן מקורי',
    labelEn: 'Original',
    swatchHex: '#FFFFFF',
    swatchFg: '#1E293B',
    pdfClass: '',
    docxBg: '#FFFFFF',
    docxFg: '#0F172A',
    docxBorder: 'rgba(15, 23, 42, 0.12)',
    isDark: false,
  },
  {
    id: 'warm',
    labelHe: 'נייר חם',
    labelEn: 'Warm Paper',
    swatchHex: '#FBF4E4',
    swatchFg: '#3B2F23',
    pdfClass: 'paper-filter-warm',
    docxBg: '#FBF4E4',
    docxFg: '#3B2F23',
    docxBorder: 'rgba(92, 69, 44, 0.18)',
    isDark: false,
  },
  {
    id: 'sepia',
    labelHe: 'ספיה עתיקה',
    labelEn: 'Sepia',
    swatchHex: '#EFE0C2',
    swatchFg: '#3E2B19',
    pdfClass: 'paper-filter-sepia',
    docxBg: '#EFE0C2',
    docxFg: '#3E2B19',
    docxBorder: 'rgba(94, 65, 34, 0.22)',
    isDark: false,
  },
  {
    id: 'sage',
    labelHe: 'מרווה עדין',
    labelEn: 'Soft Sage',
    swatchHex: '#E9F2E8',
    swatchFg: '#1E3323',
    pdfClass: 'paper-filter-sage',
    docxBg: '#E9F2E8',
    docxFg: '#1E3323',
    docxBorder: 'rgba(30, 51, 35, 0.16)',
    isDark: false,
  },
  {
    id: 'sky',
    labelHe: 'תכלת קריר',
    labelEn: 'Cool Mist',
    swatchHex: '#E7F0FA',
    swatchFg: '#18293D',
    pdfClass: 'paper-filter-sky',
    docxBg: '#E7F0FA',
    docxFg: '#18293D',
    docxBorder: 'rgba(24, 41, 61, 0.16)',
    isDark: false,
  },
  {
    id: 'charcoal',
    labelHe: 'פחם לילה',
    labelEn: 'Charcoal',
    swatchHex: '#262930',
    swatchFg: '#E6E9EF',
    pdfClass: 'paper-filter-charcoal',
    docxBg: '#262930',
    docxFg: '#E6E9EF',
    docxBorder: 'rgba(255, 255, 255, 0.12)',
    isDark: true,
  },
  {
    id: 'dark-invert',
    labelHe: 'כהה הפוך',
    labelEn: 'Dark Invert',
    swatchHex: '#10141C',
    swatchFg: '#E8EDF5',
    pdfClass: 'paper-filter-dark-invert',
    docxBg: '#10141C',
    docxFg: '#E8EDF5',
    docxBorder: 'rgba(255, 255, 255, 0.12)',
    isDark: true,
  },
  {
    id: 'midnight',
    labelHe: 'כחול חצות',
    labelEn: 'Midnight',
    swatchHex: '#0F1B33',
    swatchFg: '#DCE7FA',
    pdfClass: 'paper-filter-midnight',
    docxBg: '#0F1B33',
    docxFg: '#DCE7FA',
    docxBorder: 'rgba(147, 197, 253, 0.18)',
    isDark: true,
  },
];

const VALID_IDS = new Set<ReaderPaperFilter>(READER_PAPER_THEMES.map((t) => t.id));

export function isValidPaperFilter(value: unknown): value is ReaderPaperFilter {
  return typeof value === 'string' && VALID_IDS.has(value as ReaderPaperFilter);
}

export function getPaperTheme(id: ReaderPaperFilter | string | undefined): ReaderPaperThemeSpec {
  return READER_PAPER_THEMES.find((t) => t.id === id) ?? READER_PAPER_THEMES[0];
}

export function getNextPaperFilter(current: ReaderPaperFilter): ReaderPaperFilter {
  const idx = READER_PAPER_THEMES.findIndex((t) => t.id === current);
  if (idx < 0) return READER_PAPER_THEMES[0].id;
  return READER_PAPER_THEMES[(idx + 1) % READER_PAPER_THEMES.length].id;
}
