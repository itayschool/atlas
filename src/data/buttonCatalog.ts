import type {
  BuiltinButtonOverride,
  ButtonIconSpec,
  ButtonShape,
  ButtonSize,
  ButtonZone,
  CustomButtonDef,
} from '../types/library';

export interface BuiltinButtonSpec {
  id: string;
  zone: ButtonZone;
  defaultLabelHe: string;
  defaultLabelEn: string;
  defaultIcon: ButtonIconSpec;
  defaultSize: ButtonSize;
  defaultShape: ButtonShape;
  defaultOrder: number;
  defaultShortcut?: string;
}

export const BUTTON_ZONE_LABELS: Record<ButtonZone, { he: string; en: string }> = {
  library_toolbar: { he: 'סרגל הספרייה', en: 'Library Toolbar' },
  book_card_menu: { he: 'תפריט כרטיס ספר', en: 'Book Card Menu' },
  reader_toolbar: { he: 'סרגל הקורא', en: 'Reader Toolbar' },
  reader_tools_menu: { he: 'תפריט כלים בקורא', en: 'Reader Tools Menu' },
};

export const LUCIDE_ICON_NAMES = [
  'BookOpen',
  'Calculator',
  'Download',
  'ExternalLink',
  'FileText',
  'FolderPlus',
  'Bookmark',
  'Highlighter',
  'PenTool',
  'Eraser',
  'Search',
  'ListTree',
  'Maximize2',
  'Minimize2',
  'Sparkles',
  'Compass',
  'Globe',
  'Sigma',
  'FunctionSquare',
  'Ruler',
  'Layers',
  'SunMoon',
  'RotateCw',
  'MessageSquare',
  'Timer',
  'EyeOff',
  'BarChart3',
  'Printer',
  'ImagePlus',
  'Languages',
  'Keyboard',
  'Star',
  'Pencil',
  'FolderInput',
  'Tag',
  'Trash2',
  'Upload',
  'ZoomIn',
  'ZoomOut',
  'Undo2',
  'Redo2',
  'Settings',
  'Palette',
  'Link2',
] as const;

export const BUILTIN_BUTTON_CATALOG: BuiltinButtonSpec[] = [
  // Library Toolbar
  {
    id: 'lib_search',
    zone: 'library_toolbar',
    defaultLabelHe: 'חיפוש מהיר',
    defaultLabelEn: 'Quick Search',
    defaultIcon: { kind: 'lucide', name: 'Search' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 10,
    defaultShortcut: 'Ctrl+K',
  },
  {
    id: 'lib_calc',
    zone: 'library_toolbar',
    defaultLabelHe: 'מחשבון מדעי',
    defaultLabelEn: 'Scientific Calculator',
    defaultIcon: { kind: 'lucide', name: 'Calculator' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 20,
    defaultShortcut: 'Alt+C',
  },
  {
    id: 'lib_language',
    zone: 'library_toolbar',
    defaultLabelHe: 'החלפת שפה',
    defaultLabelEn: 'Language',
    defaultIcon: { kind: 'lucide', name: 'Languages' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 25,
  },
  {
    id: 'lib_import',
    zone: 'library_toolbar',
    defaultLabelHe: 'הוספת מסמך',
    defaultLabelEn: 'Add Document',
    defaultIcon: { kind: 'lucide', name: 'Upload' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 30,
  },

  // Book Card Menu
  {
    id: 'card_cover',
    zone: 'book_card_menu',
    defaultLabelHe: 'תמונת כריכה',
    defaultLabelEn: 'Set Cover Image',
    defaultIcon: { kind: 'lucide', name: 'ImagePlus' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 5,
  },
  {
    id: 'card_rename',
    zone: 'book_card_menu',
    defaultLabelHe: 'שינוי שם',
    defaultLabelEn: 'Rename',
    defaultIcon: { kind: 'lucide', name: 'Pencil' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 10,
  },
  {
    id: 'card_tags',
    zone: 'book_card_menu',
    defaultLabelHe: 'עריכת תגיות',
    defaultLabelEn: 'Edit Tags',
    defaultIcon: { kind: 'lucide', name: 'Tag' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 30,
  },
  {
    id: 'card_trash',
    zone: 'book_card_menu',
    defaultLabelHe: 'העברה לאשפה',
    defaultLabelEn: 'Move to Trash',
    defaultIcon: { kind: 'lucide', name: 'Trash2' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 40,
  },

  // Reader Toolbar — Navigation & Tools
  {
    id: 'rdr_toc',
    zone: 'reader_toolbar',
    defaultLabelHe: 'תוכן עניינים',
    defaultLabelEn: 'Contents',
    defaultIcon: { kind: 'lucide', name: 'ListTree' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 10,
  },
  {
    id: 'rdr_search',
    zone: 'reader_toolbar',
    defaultLabelHe: 'חיפוש במסמך',
    defaultLabelEn: 'Search PDF',
    defaultIcon: { kind: 'lucide', name: 'Search' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 20,
  },
  {
    id: 'rdr_draw',
    zone: 'reader_toolbar',
    defaultLabelHe: 'עט ציור חופשי',
    defaultLabelEn: 'Freehand Pen',
    defaultIcon: { kind: 'lucide', name: 'PenTool' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 24,
  },
  {
    id: 'rdr_free_highlight',
    zone: 'reader_toolbar',
    defaultLabelHe: 'מרקר חופשי',
    defaultLabelEn: 'Freehand Highlighter',
    defaultIcon: { kind: 'lucide', name: 'Highlighter' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 26,
  },
  {
    id: 'rdr_eraser',
    zone: 'reader_toolbar',
    defaultLabelHe: 'מחק',
    defaultLabelEn: 'Eraser',
    defaultIcon: { kind: 'lucide', name: 'Eraser' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 28,
  },
  {
    id: 'rdr_area_highlight',
    zone: 'reader_toolbar',
    defaultLabelHe: 'הדגשת אזור',
    defaultLabelEn: 'Area Highlight',
    defaultIcon: { kind: 'lucide', name: 'Layers' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 30,
  },
  {
    id: 'rdr_rotate',
    zone: 'reader_toolbar',
    defaultLabelHe: 'סיבוב עמוד 90°',
    defaultLabelEn: 'Rotate 90°',
    defaultIcon: { kind: 'lucide', name: 'RotateCw' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 34,
  },
  {
    id: 'rdr_paper_filter',
    zone: 'reader_toolbar',
    defaultLabelHe: 'מצב דף',
    defaultLabelEn: 'Page Mode',
    defaultIcon: { kind: 'lucide', name: 'SunMoon' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 36,
  },
  {
    id: 'rdr_bookmark',
    zone: 'reader_toolbar',
    defaultLabelHe: 'סימניה',
    defaultLabelEn: 'Bookmark',
    defaultIcon: { kind: 'lucide', name: 'Bookmark' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 40,
  },
  {
    id: 'rdr_comments',
    zone: 'reader_toolbar',
    defaultLabelHe: 'תגובות בספר',
    defaultLabelEn: 'Book Comments',
    defaultIcon: { kind: 'lucide', name: 'MessageSquare' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 45,
  },
  {
    id: 'rdr_docs',
    zone: 'reader_toolbar',
    defaultLabelHe: 'עורך מסמכים (Docs)',
    defaultLabelEn: 'Docs Studio',
    defaultIcon: { kind: 'lucide', name: 'FileText' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 50,
  },
  {
    id: 'rdr_timer',
    zone: 'reader_toolbar',
    defaultLabelHe: 'טיימר וסטופר',
    defaultLabelEn: 'Study Timer',
    defaultIcon: { kind: 'lucide', name: 'Timer' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 55,
  },
  {
    id: 'rdr_calculator',
    zone: 'reader_toolbar',
    defaultLabelHe: 'מחשבון',
    defaultLabelEn: 'Calculator',
    defaultIcon: { kind: 'lucide', name: 'Calculator' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 60,
    defaultShortcut: 'Alt+C',
  },
  {
    id: 'rdr_tiktek',
    zone: 'reader_toolbar',
    defaultLabelHe: 'טיק-טק (Tiktek)',
    defaultLabelEn: 'Tiktek',
    defaultIcon: { kind: 'glyph', text: 'T' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 70,
    defaultShortcut: 'Alt+T',
  },
  {
    id: 'rdr_download_page',
    zone: 'reader_toolbar',
    defaultLabelHe: 'הורדת עמוד כתמונה',
    defaultLabelEn: 'Download Page PNG',
    defaultIcon: { kind: 'lucide', name: 'Download' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 80,
  },
  {
    id: 'rdr_references',
    zone: 'reader_toolbar',
    defaultLabelHe: 'מסמכי עזר',
    defaultLabelEn: 'References',
    defaultIcon: { kind: 'lucide', name: 'BookOpen' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 90,
  },
  {
    id: 'rdr_fullscreen',
    zone: 'reader_toolbar',
    defaultLabelHe: 'מסך מלא',
    defaultLabelEn: 'Fullscreen',
    defaultIcon: { kind: 'lucide', name: 'Maximize2' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 100,
  },

  // Reader Tools Overflow Menu
  {
    id: 'menu_focus_mode',
    zone: 'reader_tools_menu',
    defaultLabelHe: 'מצב מיקוד',
    defaultLabelEn: 'Focus Mode',
    defaultIcon: { kind: 'lucide', name: 'EyeOff' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 5,
    defaultShortcut: 'F',
  },
  {
    id: 'menu_reading_ruler',
    zone: 'reader_tools_menu',
    defaultLabelHe: 'סרגל קריאה',
    defaultLabelEn: 'Reading Ruler',
    defaultIcon: { kind: 'lucide', name: 'Ruler' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 10,
  },
  {
    id: 'menu_stats',
    zone: 'reader_tools_menu',
    defaultLabelHe: 'סטטיסטיקות וספירת מילים',
    defaultLabelEn: 'Document Stats & Word Count',
    defaultIcon: { kind: 'lucide', name: 'BarChart3' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 15,
  },
  {
    id: 'menu_print',
    zone: 'reader_tools_menu',
    defaultLabelHe: 'הדפסת עמודים / טווח',
    defaultLabelEn: 'Print / Page Range',
    defaultIcon: { kind: 'lucide', name: 'Printer' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 18,
  },
  {
    id: 'menu_fit_width',
    zone: 'reader_tools_menu',
    defaultLabelHe: 'התאמה לרוחב',
    defaultLabelEn: 'Fit Width',
    defaultIcon: { kind: 'lucide', name: 'Maximize2' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 20,
  },
  {
    id: 'menu_fit_page',
    zone: 'reader_tools_menu',
    defaultLabelHe: 'עמוד מלא',
    defaultLabelEn: 'Fit Page',
    defaultIcon: { kind: 'lucide', name: 'Minimize2' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 30,
  },
  {
    id: 'menu_download_page',
    zone: 'reader_tools_menu',
    defaultLabelHe: 'הורדת עמוד נוכחי',
    defaultLabelEn: 'Download Current Page',
    defaultIcon: { kind: 'lucide', name: 'Download' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 40,
  },
  {
    id: 'menu_tiktek',
    zone: 'reader_tools_menu',
    defaultLabelHe: 'פתיחת Tiktek',
    defaultLabelEn: 'Open Tiktek',
    defaultIcon: { kind: 'glyph', text: 'T' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 50,
  },
  {
    id: 'menu_shortcuts',
    zone: 'reader_tools_menu',
    defaultLabelHe: 'קיצורי מקלדת',
    defaultLabelEn: 'Keyboard Shortcuts',
    defaultIcon: { kind: 'lucide', name: 'Keyboard' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 60,
  },
];

export interface ResolvedBuiltinButton {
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
  hidden: boolean;
  group?: string;
  shortcut?: string;
}

export function resolveBuiltinButton(
  spec: BuiltinButtonSpec,
  overrides: Record<string, BuiltinButtonOverride> | undefined
): ResolvedBuiltinButton {
  const ov = overrides?.[spec.id];
  return {
    id: spec.id,
    zone: ov?.zone ?? spec.zone,
    labelHe: ov?.labelHe?.trim() || spec.defaultLabelHe,
    labelEn: ov?.labelEn?.trim() || spec.defaultLabelEn,
    icon: ov?.icon ?? spec.defaultIcon,
    bgColor: ov?.bgColor || undefined,
    textColor: ov?.textColor || undefined,
    borderColor: ov?.borderColor || undefined,
    size: ov?.size ?? spec.defaultSize,
    shape: ov?.shape ?? spec.defaultShape,
    order: typeof ov?.order === 'number' ? ov.order : spec.defaultOrder,
    hidden: Boolean(ov?.hidden),
    group: ov?.group,
    shortcut: ov?.shortcut !== undefined ? ov.shortcut : spec.defaultShortcut,
  };
}

export function getCustomButtonsForZone(
  customButtons: CustomButtonDef[] | undefined,
  zone: ButtonZone
): CustomButtonDef[] {
  return (customButtons ?? [])
    .filter((b) => b.zone === zone && !b.hidden)
    .sort((a, b) => a.order - b.order);
}
