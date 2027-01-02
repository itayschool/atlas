export type ContentType = 'pdf' | 'docx';

export type Language = 'he' | 'en';

export type ViewMode = 'grid' | 'list';

export type DensityMode = 'compact' | 'comfortable';

export type SortBy = 'recent' | 'added' | 'title' | 'progress';

export type SortDirection = 'asc' | 'desc';

export type LibraryFilter =
  | { kind: 'all' }
  | { kind: 'favorites' }
  | { kind: 'continue' }
  | { kind: 'trash' }
  | { kind: 'shelf'; shelf: string }
  | { kind: 'tag'; tag: string };

export interface TocSubItem {
  title: string;
  page: number;
  id?: string;
}

export interface TocItem {
  title: string;
  page: number;
  id?: string;
  children?: TocSubItem[];
}

export interface DocxHeading {
  id: string;
  title: string;
  level: number;
}

export interface BookMeta {
  id?: number;
  title: string;
  displayName: string;
  catalogId: string | null;
  contentHash: string;
  contentType: ContentType;
  pageCount: number;
  progressPage: number;
  byteSize: number;
  favorite: boolean;
  shelf: string;
  tags: string[];
  addedAtMs: number;
  lastOpenedAtMs: number;
  deletedAt: number | null;
  customToc: TocItem[];
  isBuiltinRef?: boolean;
  builtinUrl?: string;
  associatedReferenceIds?: number[];
  tiktekUrl?: string;
  coverUpdatedAt?: number;
  scratchpadHtml?: string;
}

export interface BookBinary {
  id: number;
  data: ArrayBuffer | null;
  html: string;
  headings: DocxHeading[];
}

export type HighlightColor = 'amber' | 'mint' | 'sky' | 'rose';

export interface NormalizedRect {
  xPct: number;
  yPct: number;
  wPct: number;
  hPct: number;
}

export interface StrokePoint {
  xPct: number;
  yPct: number;
  pressure?: number;
}

export type AnnotationType =
  | 'highlight'
  | 'area-highlight'
  | 'bookmark'
  | 'drawing'
  | 'free-highlight'
  | 'comment';

export interface AnnotationRecord {
  id?: number;
  bookId: number;
  type: AnnotationType;
  page: number;
  rects: NormalizedRect[];
  text: string;
  color: HighlightColor;
  note: string;
  resolved?: boolean;
  strokes?: StrokePoint[][];
  strokeColor?: string;
  strokeWidth?: number;
  createdAt: number;
  updatedAt: number;
}

export interface ShelfRecord {
  id?: number;
  name: string;
  createdAt: number;
}

export type AssetKind = 'thumb' | 'wallpaper' | 'cover';

export interface AssetRecord {
  id: string;
  kind: AssetKind;
  bookId?: number;
  blob: Blob;
  name?: string;
  createdAt: number;
}

export type ReaderPaperFilter =
  | 'original'
  | 'cream'
  | 'warm'
  | 'sepia'
  | 'parchment'
  | 'blush'
  | 'sage'
  | 'sky'
  | 'e-ink'
  | 'charcoal'
  | 'forest-dark'
  | 'amber-night'
  | 'plum-night'
  | 'dark-invert'
  | 'midnight'
  | 'oled';

export type ThemeCategory = 'glass' | 'light' | 'dark';

export interface ThemeTokens {
  bgCanvas: string;
  bgSurface: string;
  bgSubtle: string;
  borderHairline: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accentPrimary: string;
  accentText: string;
  accentSoft: string;
  isDark: boolean;
  meshA?: string;
  meshB?: string;
  meshC?: string;
}

export interface ThemePreset {
  id: string;
  nameHe: string;
  nameEn: string;
  category?: ThemeCategory;
  tokens: ThemeTokens;
  wallpaper?: string;
  wallpaperAssetId?: string;
  recommendedWallpaper?: string;
  isCustom?: boolean;
}

export type ButtonZone =
  | 'library_toolbar'
  | 'book_card_menu'
  | 'reader_toolbar'
  | 'reader_tools_menu';

export type ButtonSize = 'sm' | 'md' | 'lg';

export type ButtonShape = 'rounded' | 'square' | 'compact';

export type ButtonIconSpec =
  | { kind: 'lucide'; name: string }
  | { kind: 'svg'; markup: string }
  | { kind: 'glyph'; text: string };

export type PdfLayoutMode = 'continuous' | 'single' | 'spread';

export type PdfRotation = 0 | 90 | 180 | 270;

export type DocxFontStyle = 'sans' | 'serif';

export type DocxWidth = 'narrow' | 'medium' | 'wide';

export type DocxLineHeight = 'compact' | 'normal' | 'relaxed';

export type ReaderCommandId =
  | 'download-page'
  | 'toggle-bookmark'
  | 'toggle-inspector'
  | 'toggle-search'
  | 'toggle-toc'
  | 'toggle-thumbnails'
  | 'toggle-fullscreen'
  | 'toggle-focus-mode'
  | 'toggle-reading-ruler'
  | 'rotate-cw'
  | 'cycle-layout-mode'
  | 'fit-width'
  | 'fit-page'
  | 'zoom-in'
  | 'zoom-out'
  | 'cycle-paper-filter'
  | 'export-markdown'
  | 'toggle-area-highlight'
  | 'toggle-draw-mode'
  | 'toggle-free-highlight'
  | 'toggle-eraser-mode'
  | 'toggle-comment-mode'
  | 'toggle-docs'
  | 'toggle-references';

export type AppCommandId =
  | 'toggle-language'
  | 'cycle-theme'
  | 'command-palette'
  | 'shortcuts';

export type SafeButtonAction =
  | { type: 'navigate_view'; view: 'library' | 'settings'; tab?: 'appearance' | 'buttons' | 'storage' | 'backup' }
  | {
      type: 'open_calculator';
      mode?: 'COMP' | 'CMPLX' | 'STAT' | 'BASE-N' | 'EQN' | 'MATRIX' | 'TABLE' | 'VECTOR';
      expression?: string;
    }
  | { type: 'open_reference'; catalogId: string }
  | { type: 'open_tiktek'; url?: string }
  | { type: 'open_book'; bookId: number }
  | { type: 'open_url'; url: string; target: 'panel' | 'tab' }
  | { type: 'reader_command'; command: ReaderCommandId }
  | { type: 'app_command'; command: AppCommandId };

export interface CustomButtonDef {
  id: string;
  zone: ButtonZone;
  labelHe: string;
  labelEn: string;
  icon: ButtonIconSpec;
  bgColor?: string;
  textColor?: string;
  borderColor?: string;
  size: ButtonSize;
  shape: ButtonShape;
  order: number;
  hidden?: boolean;
  group?: string;
  shortcut?: string;
  action: SafeButtonAction;
}

export interface BuiltinButtonOverride {
  id: string;
  zone: ButtonZone;
  labelHe?: string;
  labelEn?: string;
  icon?: ButtonIconSpec;
  bgColor?: string;
  textColor?: string;
  borderColor?: string;
  size?: ButtonSize;
  shape?: ButtonShape;
  order?: number;
  hidden?: boolean;
  group?: string;
  shortcut?: string;
}

export interface FloatingCalculatorWindowState {
  open: boolean;
  minimized: boolean;
  maximized: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
}

export type GlassType = 'liquid' | 'frosted';

export type CornerStyle = 'sharp' | 'rounded' | 'squircle';

export type TileStyle = 'glass' | 'soft' | 'outlined';

export type TopBarStyle = 'floating' | 'compact' | 'docked';

export type ShadowDepth = 'none' | 'subtle' | 'deep';

export type BorderContrast = 'subtle' | 'standard' | 'crisp';

export type WallpaperResolution = '720p' | '1080p' | '1440p' | '4k';

export interface CalcHistoryRecord {
  id?: number;
  mode: string;
  expr: string;
  result: string;
  createdAt: number;
}

export type SplashStyleId =
  | 'columbia-shine'
  | 'prism-sweep'
  | 'logo-spotlight'
  | 'emblem-snap'
  | 'horizon-flare'
  | 'glass-fold'
  | 'aurora-rise'
  | 'orbit-ring'
  | 'pulse-halo'
  | 'kinetic-wordmark'
  | 'minimal-fade';

export type UiFontId =
  | 'default'
  | 'arial'
  | 'david'
  | 'frank-ruhl'
  | 'heebo'
  | 'assistant'
  | 'rubik'
  | 'varela'
  | 'miriam'
  | 'ibm-plex'
  | 'times'
  | 'georgia'
  | 'verdana'
  | 'dm-sans'
  | 'jakarta'
  | 'inter'
  | 'serif'
  | 'mono';

export type PerformanceMode = 'quality' | 'balanced' | 'battery';

export type PdfSharpness = 'auto' | 'sharp' | 'saver';

export type PdfPageGap = 'tight' | 'normal' | 'airy';

export type PdfPageShadow = 'none' | 'soft' | 'deep';

export type PdfPageRadius = 'sharp' | 'subtle' | 'rounded';

export interface WorkspacePreferences {
  language: Language;
  themeId: string;
  customThemes: ThemePreset[];
  glassType: GlassType;
  surfaceOpacity: number;
  popupOpacity: number;
  readerUiOpacity: number;
  readerUiDim: number;
  cornerStyle: CornerStyle;
  tileStyle: TileStyle;
  accentOverride: string;
  wallpaperId: string;
  wallpaperAssetId?: string;
  wallpaperResolution: WallpaperResolution;
  wallpaperBlur: number;
  wallpaperDim: number;
  buttonBlur: number;
  buttonDim: number;
  liquidGlassEnabled: boolean;
  simpleMode: boolean;
  performanceMode: PerformanceMode;
  ambientEffectsEnabled: boolean;
  tintGlassWithTheme: boolean;
  showWallpaperInReader: boolean;
  uiFont: UiFontId;
  calculatorColor: string;
  calcHistoryLimit: number;
  splashEnabled: boolean;
  splashDurationMs: number;
  splashStyle: SplashStyleId;
  fontScalePct: number;
  floatingChrome: boolean;
  topBarStyle: TopBarStyle;
  topBarOffsetPct: number;
  topBarShowLabels: boolean;
  topBarShowBrand: boolean;
  topBarAutoHide: boolean;
  topBarShowSearch: boolean;
  topBarShowCalc: boolean;
  topBarShowLanguage: boolean;
  shadowDepth: ShadowDepth;
  borderContrast: BorderContrast;
  hoverEffectsEnabled: boolean;
  defaultTimerMinutes: number;
  smoothPageScroll: boolean;
  mobileDockVisible: boolean;
  mobileDockShowLabels: boolean;
  mobileDockCompact: boolean;
  readerHeaderCompact: boolean;
  readerHeaderShowTitle: boolean;
  readerHeaderShowPagePill: boolean;
  readerExtraTopPadding: boolean;
  readerAutoHideHeader: boolean;
  paperFilter: ReaderPaperFilter;
  pdfSharpness: PdfSharpness;
  pdfPageGap: PdfPageGap;
  pdfPageShadow: PdfPageShadow;
  pdfPageRadius: PdfPageRadius;
  viewMode: ViewMode;
  density: DensityMode;
  sortBy: SortBy;
  sortDir?: SortDirection;
  reduceMotion: boolean;
  splitRatio: number;
  defaultZoom: number;
  showContinueStrip: boolean;
  pdfLayoutMode: PdfLayoutMode;
  spreadShowCover: boolean;
  readingRulerEnabled: boolean;
  readingRulerHeight: number;
  docxFontStyle: DocxFontStyle;
  docxFontSize: number;
  docxWidth: DocxWidth;
  docxLineHeight: DocxLineHeight;
  docxBionicReading: boolean;
  libraryCardSize: 'compact' | 'standard' | 'large';
  showHomeWallpaperStrip: boolean;
  showBookMetaBadges: boolean;
  autoOpenLastBook: boolean;
  buttonOverrides: Record<string, BuiltinButtonOverride>;
  customButtons: CustomButtonDef[];
}

export type SettingsTab = 'appearance' | 'buttons' | 'storage' | 'backup';

export type ActiveRoute =
  | { view: 'library' }
  | { view: 'settings'; tab?: SettingsTab }
  | { view: 'reader'; bookId: number };

export interface ToastMessage {
  id: string;
  message: string;
  tone: 'info' | 'success' | 'warning' | 'error';
}
