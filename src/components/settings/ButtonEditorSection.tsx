import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { BUILTIN_REFERENCES } from '../../db/libraryDb';
import {
  BUILTIN_BUTTON_CATALOG,
  BUTTON_ZONE_LABELS,
  LUCIDE_ICON_NAMES,
  resolveBuiltinButton,
} from '../../data/buttonCatalog';
import { useWorkspace } from '../../context/WorkspaceContext';
import {
  normalizeShortcutString,
  sanitizeSvgMarkup,
  validateSafeButtonAction,
} from '../../services/buttonActions';
import type {
  AppCommandId,
  BuiltinButtonOverride,
  ButtonIconSpec,
  ButtonShape,
  ButtonSize,
  ButtonZone,
  CustomButtonDef,
  ReaderCommandId,
  SafeButtonAction,
  SettingsTab,
} from '../../types/library';
import { ButtonIconGlyph, CustomButtonView } from '../common/CustomButtonRenderer';
import { ModalDialog } from '../common/ModalDialog';
import { ColorPicker } from '../common/ColorPicker';
import { LIQUID_SPRING } from '../glass/LiquidGlass';

const ALL_ZONES: ButtonZone[] = [
  'library_toolbar',
  'book_card_menu',
  'reader_toolbar',
  'reader_tools_menu',
];

const READER_COMMANDS: Array<{ id: ReaderCommandId; he: string; en: string }> = [
  { id: 'download-page', he: 'הורדת עמוד נוכחי (PNG)', en: 'Download Current Page (PNG)' },
  { id: 'toggle-bookmark', he: 'סימון/הסרת סימניה', en: 'Toggle Bookmark' },
  { id: 'toggle-inspector', he: 'חלונית הערות וסימניות', en: 'Toggle Inspector' },
  { id: 'toggle-search', he: 'חיפוש במסמך', en: 'Toggle PDF Search' },
  { id: 'toggle-toc', he: 'תוכן עניינים', en: 'Toggle Contents' },
  { id: 'toggle-thumbnails', he: 'תצוגת עמודים ממוזערת', en: 'Toggle Thumbnails' },
  { id: 'toggle-fullscreen', he: 'מסך מלא', en: 'Toggle Fullscreen' },
  { id: 'toggle-focus-mode', he: 'מצב מיקוד (הסתרת סרגלים)', en: 'Toggle Focus Mode' },
  { id: 'toggle-reading-ruler', he: 'סרגל קריאה ממוקד', en: 'Toggle Reading Ruler' },
  { id: 'fit-width', he: 'התאמה לרוחב', en: 'Fit Width' },
  { id: 'fit-page', he: 'התאמה לעמוד מלא', en: 'Fit Page' },
  { id: 'zoom-in', he: 'הגדלה', en: 'Zoom In' },
  { id: 'zoom-out', he: 'הקטנה', en: 'Zoom Out' },
  { id: 'rotate-cw', he: 'סיבוב 90° עם כיוון השעון', en: 'Rotate 90° CW' },
  { id: 'cycle-layout-mode', he: 'החלפת מצב תצוגת עמודים', en: 'Cycle Layout Mode' },
  { id: 'cycle-paper-filter', he: 'החלפת מצב דף', en: 'Cycle Paper Filter' },
  { id: 'export-markdown', he: 'ייצוא הערות ל-Markdown', en: 'Export Notes Markdown' },
  { id: 'toggle-area-highlight', he: 'מצב הדגשת אזור', en: 'Toggle Area Highlight' },
  { id: 'toggle-draw-mode', he: 'ציור חופשי (עט)', en: 'Toggle Freehand Draw' },
  { id: 'toggle-free-highlight', he: 'מרקר חופשי', en: 'Toggle Freehand Highlight' },
  { id: 'toggle-eraser-mode', he: 'מחק לציורים והדגשות', en: 'Toggle Ink & Area Eraser' },
  { id: 'toggle-comment-mode', he: 'מצב הוספת תגובה בדף', en: 'Toggle Comment Mode' },
  { id: 'toggle-docs', he: 'פתיחת עורך מסמכים', en: 'Toggle Docs Studio' },
  { id: 'toggle-references', he: 'פתיחת חלונית עזר', en: 'Toggle References Pane' },
];

const APP_COMMANDS: Array<{ id: AppCommandId; he: string; en: string }> = [
  { id: 'toggle-language', he: 'החלפת שפה (עב/EN)', en: 'Toggle Language' },
  { id: 'cycle-theme', he: 'החלפת ערכת נושא', en: 'Cycle Theme' },
  { id: 'command-palette', he: 'לוח פקודות (⌘K)', en: 'Command Palette' },
  { id: 'shortcuts', he: 'קיצורי מקלדת', en: 'Keyboard Shortcuts' },
];

const COLOR_SWATCHES = [
  '',
  '#2563EB',
  '#059669',
  '#D97706',
  '#DC2626',
  '#7C3AED',
  '#0F172A',
  '#FFFFFF',
];

type EditorDraft =
  | {
      kind: 'builtin';
      id: string;
      zone: ButtonZone;
      labelHe: string;
      labelEn: string;
      icon: ButtonIconSpec;
      bgColor: string;
      textColor: string;
      borderColor: string;
      size: ButtonSize;
      shape: ButtonShape;
      order: number;
      hidden: boolean;
      shortcut: string;
    }
  | {
      kind: 'custom';
      isNew: boolean;
      id: string;
      zone: ButtonZone;
      labelHe: string;
      labelEn: string;
      icon: ButtonIconSpec;
      bgColor: string;
      textColor: string;
      borderColor: string;
      size: ButtonSize;
      shape: ButtonShape;
      order: number;
      hidden: boolean;
      shortcut: string;
      action: SafeButtonAction;
    };

export const ButtonEditorSection: React.FC = () => {
  const { preferences, updatePreferences, books, copy, pushToast } = useWorkspace();
  const [zoneFilter, setZoneFilter] = useState<'all' | ButtonZone>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [iconQuery, setIconQuery] = useState('');
  const [draft, setDraft] = useState<EditorDraft | null>(null);
  const [svgError, setSvgError] = useState('');
  const [actionError, setActionError] = useState('');

  const lang = preferences.language;
  const isHe = lang === 'he';
  const activeBooks = useMemo(() => books.filter((b) => b.deletedAt === null), [books]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const allResolvedBuiltins = useMemo(() => {
    return BUILTIN_BUTTON_CATALOG.map((spec) => ({
      spec,
      resolved: resolveBuiltinButton(spec, preferences.buttonOverrides),
      hasOverride: Boolean(preferences.buttonOverrides[spec.id]),
    }));
  }, [preferences.buttonOverrides]);

  const stats = useMemo(() => {
    const modifiedCount = allResolvedBuiltins.filter((b) => b.hasOverride).length;
    const hiddenBuiltinCount = allResolvedBuiltins.filter((b) => b.resolved.hidden).length;
    const hiddenCustomCount = preferences.customButtons.filter((b) => b.hidden).length;
    return {
      totalBuiltin: allResolvedBuiltins.length,
      modifiedCount,
      hiddenCount: hiddenBuiltinCount + hiddenCustomCount,
      customCount: preferences.customButtons.length,
    };
  }, [allResolvedBuiltins, preferences.customButtons]);

  const zoneCounts = useMemo(() => {
    const counts: Record<'all' | ButtonZone, number> = {
      all: BUILTIN_BUTTON_CATALOG.length + preferences.customButtons.length,
      library_toolbar: 0,
      book_card_menu: 0,
      reader_toolbar: 0,
      reader_tools_menu: 0,
    };
    for (const b of BUILTIN_BUTTON_CATALOG) counts[b.zone] += 1;
    for (const c of preferences.customButtons) counts[c.zone] += 1;
    return counts;
  }, [preferences.customButtons]);

  const builtinButtons = useMemo(() => {
    return allResolvedBuiltins
      .filter(({ resolved }) => zoneFilter === 'all' || resolved.zone === zoneFilter)
      .filter(({ resolved, spec }) => {
        if (!normalizedQuery) return true;
        const zoneLabel = BUTTON_ZONE_LABELS[resolved.zone];
        return (
          resolved.labelHe.toLowerCase().includes(normalizedQuery) ||
          resolved.labelEn.toLowerCase().includes(normalizedQuery) ||
          spec.id.toLowerCase().includes(normalizedQuery) ||
          (resolved.shortcut || '').toLowerCase().includes(normalizedQuery) ||
          zoneLabel.he.toLowerCase().includes(normalizedQuery) ||
          zoneLabel.en.toLowerCase().includes(normalizedQuery)
        );
      })
      .sort((a, b) => a.resolved.order - b.resolved.order || a.spec.id.localeCompare(b.spec.id));
  }, [allResolvedBuiltins, zoneFilter, normalizedQuery]);

  const customButtons = useMemo(() => {
    return preferences.customButtons
      .filter((b) => zoneFilter === 'all' || b.zone === zoneFilter)
      .filter((b) => {
        if (!normalizedQuery) return true;
        const zoneLabel = BUTTON_ZONE_LABELS[b.zone];
        return (
          b.labelHe.toLowerCase().includes(normalizedQuery) ||
          b.labelEn.toLowerCase().includes(normalizedQuery) ||
          (b.shortcut || '').toLowerCase().includes(normalizedQuery) ||
          zoneLabel.he.toLowerCase().includes(normalizedQuery) ||
          zoneLabel.en.toLowerCase().includes(normalizedQuery)
        );
      })
      .sort((a, b) => a.order - b.order);
  }, [preferences.customButtons, zoneFilter, normalizedQuery]);

  const filteredIcons = useMemo(() => {
    const q = iconQuery.trim().toLowerCase();
    if (!q) return LUCIDE_ICON_NAMES;
    return LUCIDE_ICON_NAMES.filter((name) => name.toLowerCase().includes(q));
  }, [iconQuery]);

  const hasAnyCustomization =
    Object.keys(preferences.buttonOverrides).length > 0 || preferences.customButtons.length > 0;

  const openEditBuiltin = (specId: string) => {
    const spec = BUILTIN_BUTTON_CATALOG.find((b) => b.id === specId);
    if (!spec) return;
    const res = resolveBuiltinButton(spec, preferences.buttonOverrides);
    setSvgError('');
    setActionError('');
    setIconQuery('');
    setDraft({
      kind: 'builtin',
      id: spec.id,
      zone: res.zone,
      labelHe: res.labelHe,
      labelEn: res.labelEn,
      icon: res.icon,
      bgColor: res.bgColor || '',
      textColor: res.textColor || '',
      borderColor: res.borderColor || '',
      size: res.size,
      shape: res.shape,
      order: res.order,
      hidden: res.hidden,
      shortcut: res.shortcut || '',
    });
  };

  const openCreateCustom = () => {
    const defaultZone: ButtonZone = zoneFilter === 'all' ? 'reader_toolbar' : zoneFilter;
    const existingOrders = preferences.customButtons
      .filter((b) => b.zone === defaultZone)
      .map((b) => b.order);
    const nextOrder = existingOrders.length > 0 ? Math.max(...existingOrders) + 10 : 110;
    setSvgError('');
    setActionError('');
    setIconQuery('');
    setDraft({
      kind: 'custom',
      isNew: true,
      id: `custom-btn-${Date.now()}`,
      zone: defaultZone,
      labelHe: 'כפתור מהיר',
      labelEn: 'Quick Action',
      icon: { kind: 'lucide', name: 'Sparkles' },
      bgColor: '',
      textColor: '',
      borderColor: '',
      size: 'md',
      shape: 'rounded',
      order: nextOrder,
      hidden: false,
      shortcut: '',
      action: { type: 'open_calculator', mode: 'COMP' },
    });
  };

  const openEditCustom = (btn: CustomButtonDef) => {
    setSvgError('');
    setActionError('');
    setIconQuery('');
    setDraft({
      kind: 'custom',
      isNew: false,
      id: btn.id,
      zone: btn.zone,
      labelHe: btn.labelHe,
      labelEn: btn.labelEn,
      icon: btn.icon,
      bgColor: btn.bgColor || '',
      textColor: btn.textColor || '',
      borderColor: btn.borderColor || '',
      size: btn.size,
      shape: btn.shape,
      order: btn.order,
      hidden: Boolean(btn.hidden),
      shortcut: btn.shortcut || '',
      action: btn.action,
    });
  };

  const handleToggleBuiltinHidden = (specId: string) => {
    const spec = BUILTIN_BUTTON_CATALOG.find((b) => b.id === specId);
    if (!spec) return;
    const resolved = resolveBuiltinButton(spec, preferences.buttonOverrides);
    const existing = preferences.buttonOverrides[specId];
    const nextHidden = !resolved.hidden;
    const nextOverride: BuiltinButtonOverride = {
      ...existing,
      id: specId,
      zone: resolved.zone,
      hidden: nextHidden,
    };
    updatePreferences({
      buttonOverrides: {
        ...preferences.buttonOverrides,
        [specId]: nextOverride,
      },
    });
  };

  const handleToggleCustomHidden = (id: string) => {
    updatePreferences({
      customButtons: preferences.customButtons.map((b) =>
        b.id === id ? { ...b, hidden: !b.hidden } : b
      ),
    });
  };

  const handleMoveBuiltin = (specId: string, dir: -1 | 1) => {
    const targetSpec = BUILTIN_BUTTON_CATALOG.find((b) => b.id === specId);
    if (!targetSpec) return;
    const zoneList = BUILTIN_BUTTON_CATALOG.filter((b) => b.zone === targetSpec.zone)
      .map((spec) => resolveBuiltinButton(spec, preferences.buttonOverrides))
      .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
    const idx = zoneList.findIndex((b) => b.id === specId);
    const swapIdx = idx + dir;
    if (idx < 0 || swapIdx < 0 || swapIdx >= zoneList.length) return;

    const current = zoneList[idx];
    const neighbor = zoneList[swapIdx];
    const currentOrder = current.order === neighbor.order ? (idx + 1) * 10 : current.order;
    const neighborOrder = current.order === neighbor.order ? (swapIdx + 1) * 10 : neighbor.order;

    updatePreferences({
      buttonOverrides: {
        ...preferences.buttonOverrides,
        [current.id]: {
          ...preferences.buttonOverrides[current.id],
          id: current.id,
          zone: current.zone,
          order: neighborOrder,
        },
        [neighbor.id]: {
          ...preferences.buttonOverrides[neighbor.id],
          id: neighbor.id,
          zone: neighbor.zone,
          order: currentOrder,
        },
      },
    });
  };

  const handleMoveCustom = (id: string, dir: -1 | 1) => {
    const target = preferences.customButtons.find((b) => b.id === id);
    if (!target) return;
    const zoneList = preferences.customButtons
      .filter((b) => b.zone === target.zone)
      .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
    const idx = zoneList.findIndex((b) => b.id === id);
    const swapIdx = idx + dir;
    if (idx < 0 || swapIdx < 0 || swapIdx >= zoneList.length) return;

    const current = zoneList[idx];
    const neighbor = zoneList[swapIdx];
    const currentOrder = current.order === neighbor.order ? (idx + 1) * 10 : current.order;
    const neighborOrder = current.order === neighbor.order ? (swapIdx + 1) * 10 : neighbor.order;

    updatePreferences({
      customButtons: preferences.customButtons.map((b) => {
        if (b.id === current.id) return { ...b, order: neighborOrder };
        if (b.id === neighbor.id) return { ...b, order: currentOrder };
        return b;
      }),
    });
  };

  const handleDuplicateCustom = (btn: CustomButtonDef) => {
    const clone: CustomButtonDef = {
      ...btn,
      id: `custom-btn-${Date.now()}`,
      labelHe: `${btn.labelHe} (עותק)`,
      labelEn: `${btn.labelEn} (Copy)`,
      order: btn.order + 5,
    };
    updatePreferences({ customButtons: [...preferences.customButtons, clone] });
    pushToast(isHe ? clone.labelHe : clone.labelEn, 'success');
  };

  const handleDeleteCustom = (id: string) => {
    updatePreferences({
      customButtons: preferences.customButtons.filter((b) => b.id !== id),
    });
  };

  const handleResetBuiltin = (id: string) => {
    const next = { ...preferences.buttonOverrides };
    delete next[id];
    updatePreferences({ buttonOverrides: next });
  };

  const handleResetAll = () => {
    updatePreferences({ buttonOverrides: {}, customButtons: [] });
    pushToast(copy.resetAllButtons, 'info');
  };

  const handleSaveDraft = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;

    let finalIcon = draft.icon;
    if (draft.icon.kind === 'svg') {
      const cleaned = sanitizeSvgMarkup(draft.icon.markup);
      if (!cleaned) {
        setSvgError(
          isHe
            ? 'קוד ה-SVG אינו תקין או מכיל תגים לא בטוחים.'
            : 'Invalid or unsafe SVG markup.'
        );
        return;
      }
      finalIcon = { kind: 'svg', markup: cleaned };
    }

    const normalizedShortcut = draft.shortcut ? normalizeShortcutString(draft.shortcut) : '';

    if (draft.kind === 'builtin') {
      const nextOverride: BuiltinButtonOverride = {
        id: draft.id,
        zone: draft.zone,
        labelHe: draft.labelHe.trim(),
        labelEn: draft.labelEn.trim(),
        icon: finalIcon,
        bgColor: draft.bgColor || undefined,
        textColor: draft.textColor || undefined,
        borderColor: draft.borderColor || undefined,
        size: draft.size,
        shape: draft.shape,
        order: Number(draft.order) || 10,
        hidden: draft.hidden,
        shortcut: normalizedShortcut,
      };
      updatePreferences({
        buttonOverrides: {
          ...preferences.buttonOverrides,
          [draft.id]: nextOverride,
        },
      });
      setDraft(null);
      pushToast(copy.save, 'success');
      return;
    }

    const check = validateSafeButtonAction(draft.action);
    if (!check.valid) {
      setActionError(check.error || 'Invalid action');
      return;
    }

    const nextCustom: CustomButtonDef = {
      id: draft.id,
      zone: draft.zone,
      labelHe: draft.labelHe.trim() || draft.labelEn.trim() || 'כפתור',
      labelEn: draft.labelEn.trim() || draft.labelHe.trim() || 'Button',
      icon: finalIcon,
      bgColor: draft.bgColor || undefined,
      textColor: draft.textColor || undefined,
      borderColor: draft.borderColor || undefined,
      size: draft.size,
      shape: draft.shape,
      order: Number(draft.order) || 100,
      hidden: draft.hidden,
      shortcut: normalizedShortcut || undefined,
      action: draft.action,
    };

    const nextList = draft.isNew
      ? [...preferences.customButtons, nextCustom]
      : preferences.customButtons.map((b) => (b.id === nextCustom.id ? nextCustom : b));

    updatePreferences({ customButtons: nextList });
    setDraft(null);
    pushToast(copy.save, 'success');
  };

  const describeAction = (act: SafeButtonAction): string => {
    switch (act.type) {
      case 'open_calculator':
        return `${copy.calculator}${act.mode ? ` (${act.mode})` : ''}`;
      case 'open_tiktek':
        return copy.tiktek;
      case 'open_reference': {
        const ref = BUILTIN_REFERENCES.find((r) => r.catalogId === act.catalogId);
        return ref ? (isHe ? ref.titleHe : ref.titleEn) : `${copy.references}: ${act.catalogId}`;
      }
      case 'open_url':
        return `${isHe ? 'קישור' : 'Link'} (${act.target === 'tab' ? (isHe ? 'כרטיסייה' : 'Tab') : (isHe ? 'חלונית' : 'Panel')}): ${act.url}`;
      case 'open_book': {
        const bk = books.find((b) => b.id === act.bookId);
        return bk ? bk.displayName || bk.title : `#${act.bookId}`;
      }
      case 'navigate_view':
        return act.view === 'settings'
          ? `${copy.settings}`
          : copy.allBooks;
      case 'reader_command': {
        const cmd = READER_COMMANDS.find((c) => c.id === act.command);
        return cmd ? (isHe ? cmd.he : cmd.en) : act.command;
      }
      case 'app_command': {
        const cmd = APP_COMMANDS.find((c) => c.id === act.command);
        return cmd ? (isHe ? cmd.he : cmd.en) : act.command;
      }
    }
  };

  return (
    <div className="space-y-5">
      {/* Studio Header, Stats, Search & Zone Filter */}
      <section className="lg-optical-panel rounded-[28px] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-[12px] bg-[var(--accent-soft)] text-[var(--accent-primary)] flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <h2 className="font-display text-lg font-bold tracking-tight text-[var(--text-primary)]">
                {copy.buttonEditorTitle}
              </h2>
            </div>
            <p className="text-[13px] max-w-2xl leading-relaxed text-[var(--text-secondary)]">
              {copy.buttonEditorSubtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!hasAnyCustomization}
              onClick={handleResetAll}
              className="glass-tile rounded-full inline-flex items-center gap-1.5 px-3.5 h-9.5 text-xs font-semibold cursor-pointer text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{copy.resetAllButtons}</span>
            </button>
            <button
              type="button"
              onClick={openCreateCustom}
              className="glass-tile-primary rounded-full inline-flex items-center gap-1.5 px-4.5 h-9.5 text-[13px] font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{copy.createCustomButton}</span>
            </button>
          </div>
        </div>

        {/* Summary Stats Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {[
            {
              label: isHe ? 'כפתורים מובנים' : 'Built-in',
              value: stats.totalBuiltin,
              tone: 'text-[var(--text-primary)]',
            },
            {
              label: isHe ? 'מותאמים אישית' : 'Customized',
              value: stats.modifiedCount,
              tone: 'text-[var(--accent-primary)]',
            },
            {
              label: isHe ? 'מוסתרים' : 'Hidden',
              value: stats.hiddenCount,
              tone: stats.hiddenCount > 0 ? 'text-amber-500' : 'text-[var(--text-muted)]',
            },
            {
              label: isHe ? 'כפתורים שיצרת' : 'Custom Added',
              value: stats.customCount,
              tone: stats.customCount > 0 ? 'text-emerald-500' : 'text-[var(--text-muted)]',
            },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-[18px] border border-[var(--separator)] bg-[var(--fill-quaternary)] px-3.5 py-2.5 flex items-center justify-between gap-2"
            >
              <span className="text-[11.5px] font-medium text-[var(--text-secondary)] truncate">
                {item.label}
              </span>
              <span className={`font-mono-num text-[15px] font-bold ${item.tone}`}>
                {item.value}
              </span>
            </div>
          ))}
        </div>

        {/* Search + Zone Filter Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="glass-segmented rounded-[var(--radius-tile)] flex overflow-x-auto no-scrollbar sm:inline-flex gap-1 p-1 max-w-full">
            {(['all', ...ALL_ZONES] as const).map((z) => {
              const active = zoneFilter === z;
              const label =
                z === 'all'
                  ? copy.viewAll
                  : isHe
                    ? BUTTON_ZONE_LABELS[z].he
                    : BUTTON_ZONE_LABELS[z].en;
              return (
                <button
                  key={z}
                  type="button"
                  onClick={() => setZoneFilter(z)}
                  className={`relative rounded-full px-3 h-8 text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors inline-flex items-center gap-1.5 ${
                    active
                      ? 'lg-active-pill-host text-[var(--accent-on-white)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="buttonZoneFilterActive"
                      transition={LIQUID_SPRING}
                      className="lg-active-pill-bg absolute inset-0 rounded-full bg-white shadow-sm"
                    />
                  )}
                  <span className="relative z-10">{label}</span>
                  <span className="relative z-10 font-mono-num text-[10.5px] opacity-70">
                    {zoneCounts[z]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-64 shrink-0">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isHe ? 'חפש כפתור, אזור או קיצור...' : 'Search button, zone, or key...'}
              className="glass-input w-full ps-9 pe-8 h-9 text-xs rounded-full"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label={isHe ? 'נקה חיפוש' : 'Clear search'}
                className="absolute top-1/2 -translate-y-1/2 end-2.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Custom Buttons Section */}
      <section className="lg-grouped-list p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-[15px] font-bold text-[var(--text-primary)]">
              {copy.customButtonsSection}{' '}
              <span className="font-mono-num text-xs font-medium text-[var(--text-muted)]">
                ({customButtons.length})
              </span>
            </h3>
            <p className="text-[11.5px] text-[var(--text-muted)] mt-0.5">
              {isHe
                ? 'צור קיצורי דרך מותאמים לפעולות, קישורים, נוסחאות ומצבי קריאה.'
                : 'Create custom shortcuts for actions, links, references, and reader modes.'}
            </p>
          </div>
          {customButtons.length > 0 && (
            <button
              type="button"
              onClick={openCreateCustom}
              className="glass-tile rounded-full inline-flex items-center gap-1 px-3 h-8 text-xs font-semibold cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{copy.createCustomButton}</span>
            </button>
          )}
        </div>

        {customButtons.length === 0 ? (
          <div className="rounded-[20px] border border-dashed border-[var(--separator)] py-7 px-4 text-center space-y-3">
            <p className="text-[13px] text-[var(--text-muted)] max-w-md mx-auto">
              {normalizedQuery
                ? isHe
                  ? 'לא נמצאו כפתורים מותאמים התואמים לחיפוש.'
                  : 'No custom buttons match your search.'
                : isHe
                  ? 'עדיין אין כפתורים מותאמים באזור זה. צור כפתור חדש לפעולות מהירות, מחשבון במצב מוגדר, נוסחאות או קישור חיצוני.'
                  : 'No custom buttons in this zone yet. Create one for quick actions, calculator modes, references, or external links.'}
            </p>
            {!normalizedQuery && (
              <button
                type="button"
                onClick={openCreateCustom}
                className="glass-tile rounded-full inline-flex items-center gap-1.5 px-4 h-9 text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{copy.createCustomButton}</span>
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {customButtons.map((btn, idx) => (
              <div
                key={btn.id}
                className={`rounded-[20px] border transition-colors p-3.5 flex items-center justify-between gap-2.5 ${
                  btn.hidden
                    ? 'border-dashed border-[var(--separator)] bg-[var(--fill-quaternary)] opacity-65'
                    : 'border-[var(--separator)] bg-[var(--fill-quaternary)] hover:bg-[var(--fill-tertiary)]'
                }`}
              >
                <div className="min-w-0 space-y-1.5 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <CustomButtonView
                      label={isHe ? btn.labelHe : btn.labelEn}
                      icon={btn.icon}
                      bgColor={btn.bgColor}
                      textColor={btn.textColor}
                      borderColor={btn.borderColor}
                      size="sm"
                      shape={btn.shape}
                      shortcut={btn.shortcut}
                    />
                    {btn.hidden && (
                      <span className="rounded-md bg-amber-500/15 text-amber-600 dark:text-amber-300 px-1.5 py-0.5 text-[10px] font-bold">
                        {isHe ? 'מוסתר' : 'Hidden'}
                      </span>
                    )}
                  </div>
                  <div className="text-[11.5px] truncate text-[var(--text-muted)]">
                    {isHe
                      ? BUTTON_ZONE_LABELS[btn.zone].he
                      : BUTTON_ZONE_LABELS[btn.zone].en}{' '}
                    · {describeAction(btn.action)}
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {zoneFilter !== 'all' && !normalizedQuery && (
                    <div className="flex flex-col gap-0.5 me-0.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMoveCustom(btn.id, -1)}
                        aria-label={isHe ? 'הזז למעלה' : 'Move up'}
                        className="glass-tile w-6 h-4 rounded-md flex items-center justify-center cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                      >
                        <ChevronUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === customButtons.length - 1}
                        onClick={() => handleMoveCustom(btn.id, 1)}
                        aria-label={isHe ? 'הזז למטה' : 'Move down'}
                        className="glass-tile w-6 h-4 rounded-md flex items-center justify-center cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                      >
                        <ChevronDown className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => handleToggleCustomHidden(btn.id)}
                    title={btn.hidden ? (isHe ? 'הצג כפתור' : 'Show button') : (isHe ? 'הסתר כפתור' : 'Hide button')}
                    aria-label={btn.hidden ? (isHe ? 'הצג כפתור' : 'Show button') : (isHe ? 'הסתר כפתור' : 'Hide button')}
                    className={`glass-tile w-8 h-8 rounded-full flex items-center justify-center cursor-pointer ${
                      btn.hidden ? 'text-amber-500' : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    {btn.hidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditCustom(btn)}
                    aria-label={copy.editButtonTitle}
                    title={copy.editButtonTitle}
                    className="glass-tile w-8 h-8 rounded-full flex items-center justify-center cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDuplicateCustom(btn)}
                    aria-label={copy.duplicateButton}
                    title={copy.duplicateButton}
                    className="glass-tile w-8 h-8 rounded-full flex items-center justify-center cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteCustom(btn.id)}
                    aria-label={copy.deleteAnnotation}
                    title={copy.deleteAnnotation}
                    className="glass-tile w-8 h-8 rounded-full flex items-center justify-center text-red-500 cursor-pointer hover:bg-red-500/15"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Built-in Buttons Catalog */}
      <section className="lg-grouped-list p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h3 className="font-display text-[15px] font-bold text-[var(--text-primary)]">
              {copy.builtinButtonsSection}{' '}
              <span className="font-mono-num text-xs font-medium text-[var(--text-muted)]">
                ({builtinButtons.length})
              </span>
            </h3>
            <p className="text-[11.5px] text-[var(--text-muted)] mt-0.5">
              {zoneFilter === 'all'
                ? isHe
                  ? 'בחר אזור למעלה כדי לשנות את סדר הכפתורים בעזרת החצים.'
                  : 'Select a specific zone above to reorder buttons with arrows.'
                : isHe
                  ? 'לחץ על עין להצגה/הסתרה מיידית או על חצים לשינוי סדר התצוגה.'
                  : 'Toggle visibility instantly with the eye icon or reorder with arrows.'}
            </p>
          </div>
        </div>

        {builtinButtons.length === 0 ? (
          <div className="rounded-[20px] border border-dashed border-[var(--separator)] py-8 text-center text-[13px] text-[var(--text-muted)]">
            {isHe ? 'לא נמצאו כפתורים התואמים לחיפוש.' : 'No built-in buttons match your search.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {builtinButtons.map(({ spec, resolved, hasOverride }, idx) => (
              <div
                key={spec.id}
                className={`rounded-[20px] border p-3.5 flex items-center justify-between gap-2.5 transition-colors ${
                  resolved.hidden
                    ? 'border-dashed border-[var(--separator)] bg-[var(--fill-quaternary)] opacity-65'
                    : hasOverride
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                      : 'border-[var(--separator)] bg-[var(--fill-quaternary)] hover:bg-[var(--fill-tertiary)]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div
                    className="w-9.5 h-9.5 rounded-[13px] border border-[var(--separator)] flex items-center justify-center shrink-0 shadow-xs"
                    style={{
                      backgroundColor: resolved.bgColor || 'var(--fill-tertiary)',
                      color: resolved.textColor || 'var(--text-primary)',
                      borderColor: resolved.borderColor || undefined,
                    }}
                  >
                    <ButtonIconGlyph icon={resolved.icon} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[13px] font-semibold truncate text-[var(--text-primary)]">
                        {isHe ? resolved.labelHe : resolved.labelEn}
                      </span>
                      {hasOverride && !resolved.hidden && (
                        <span className="rounded-md bg-[var(--accent-primary)]/15 text-[var(--accent-primary)] px-1.5 py-0.5 text-[9.5px] font-bold">
                          {isHe ? 'מותאם' : 'Modified'}
                        </span>
                      )}
                      {resolved.hidden && (
                        <span className="rounded-md bg-amber-500/15 text-amber-600 dark:text-amber-300 px-1.5 py-0.5 text-[9.5px] font-bold">
                          {isHe ? 'מוסתר' : 'Hidden'}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] truncate text-[var(--text-muted)] mt-0.5">
                      <span className="truncate">
                        {isHe
                          ? BUTTON_ZONE_LABELS[resolved.zone].he
                          : BUTTON_ZONE_LABELS[resolved.zone].en}
                      </span>
                      {resolved.shortcut && (
                        <kbd
                          dir="ltr"
                          className="rounded border border-[var(--separator)] bg-[var(--fill-tertiary)] px-1.5 py-0.2 font-mono-num text-[9.5px] text-[var(--text-secondary)] shrink-0"
                        >
                          {resolved.shortcut}
                        </kbd>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {zoneFilter !== 'all' && !normalizedQuery && (
                    <div className="flex flex-col gap-0.5 me-0.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMoveBuiltin(spec.id, -1)}
                        aria-label={isHe ? 'הזז למעלה' : 'Move up'}
                        className="glass-tile w-6 h-4 rounded-md flex items-center justify-center cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                      >
                        <ChevronUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === builtinButtons.length - 1}
                        onClick={() => handleMoveBuiltin(spec.id, 1)}
                        aria-label={isHe ? 'הזז למטה' : 'Move down'}
                        className="glass-tile w-6 h-4 rounded-md flex items-center justify-center cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                      >
                        <ChevronDown className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => handleToggleBuiltinHidden(spec.id)}
                    title={resolved.hidden ? (isHe ? 'הצג כפתור' : 'Show button') : (isHe ? 'הסתר כפתור' : 'Hide button')}
                    aria-label={resolved.hidden ? (isHe ? 'הצג כפתור' : 'Show button') : (isHe ? 'הסתר כפתור' : 'Hide button')}
                    className={`glass-tile w-8 h-8 rounded-full flex items-center justify-center cursor-pointer ${
                      resolved.hidden ? 'text-amber-500' : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    {resolved.hidden ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                  </button>
                  {hasOverride && (
                    <button
                      type="button"
                      onClick={() => handleResetBuiltin(spec.id)}
                      title={copy.resetButton}
                      aria-label={copy.resetButton}
                      className="glass-tile w-8 h-8 rounded-full flex items-center justify-center cursor-pointer text-[var(--text-secondary)]"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openEditBuiltin(spec.id)}
                    title={copy.editButtonTitle}
                    aria-label={copy.editButtonTitle}
                    className="glass-tile w-8 h-8 rounded-full flex items-center justify-center cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Button Studio Editor Modal */}
      <ModalDialog
        open={Boolean(draft)}
        title={
          draft?.kind === 'custom' && draft.isNew
            ? copy.createCustomButton
            : copy.editButtonTitle
        }
        onClose={() => setDraft(null)}
        maxWidthClass="max-w-2xl"
      >
        {draft && (
          <form onSubmit={handleSaveDraft} className="space-y-4">
            {/* Live Preview Strip */}
            <div className="rounded-[22px] border border-[var(--separator)] bg-[var(--fill-quaternary)] p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-[var(--text-primary)]">
                  {copy.buttonLivePreview}
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  {isHe
                    ? BUTTON_ZONE_LABELS[draft.zone].he
                    : BUTTON_ZONE_LABELS[draft.zone].en}
                  {draft.hidden ? ` · ${isHe ? 'מוסתר' : 'Hidden'}` : ''}
                </div>
              </div>
              <div className={draft.hidden ? 'opacity-45' : ''}>
                <CustomButtonView
                  label={isHe ? draft.labelHe : draft.labelEn}
                  icon={draft.icon}
                  bgColor={draft.bgColor || undefined}
                  textColor={draft.textColor || undefined}
                  borderColor={draft.borderColor || undefined}
                  size={draft.size}
                  shape={draft.shape}
                  shortcut={draft.shortcut || undefined}
                />
              </div>
            </div>

            {/* Identity & Placement Card */}
            <div className="rounded-[20px] border border-[var(--separator)] bg-[var(--fill-quaternary)] p-4 space-y-3.5">
              <h4 className="text-[12px] font-bold text-[var(--text-primary)]">
                {isHe ? 'שם, מיקום וקיצור מקלדת' : 'Name, Placement & Shortcut'}
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11.5px] font-medium mb-1 text-[var(--text-secondary)]">
                    {copy.buttonLabelHe}
                  </label>
                  <input
                    type="text"
                    dir="rtl"
                    value={draft.labelHe}
                    onChange={(e) => setDraft({ ...draft, labelHe: e.target.value })}
                    required
                    className="glass-input w-full px-3.5 py-2 text-sm min-h-[40px]"
                  />
                </div>
                <div>
                  <label className="block text-[11.5px] font-medium mb-1 text-[var(--text-secondary)]">
                    {copy.buttonLabelEn}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={draft.labelEn}
                    onChange={(e) => setDraft({ ...draft, labelEn: e.target.value })}
                    required
                    className="glass-input w-full px-3.5 py-2 text-sm min-h-[40px]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11.5px] font-medium mb-1 text-[var(--text-secondary)]">
                    {copy.buttonZoneLabel}
                  </label>
                  <select
                    value={draft.zone}
                    disabled={draft.kind === 'builtin'}
                    onChange={(e) => setDraft({ ...draft, zone: e.target.value as ButtonZone })}
                    className="glass-input w-full px-3 py-2 text-xs min-h-[40px] disabled:opacity-55"
                  >
                    {ALL_ZONES.map((z) => (
                      <option key={z} value={z}>
                        {isHe ? BUTTON_ZONE_LABELS[z].he : BUTTON_ZONE_LABELS[z].en}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11.5px] font-medium mb-1 text-[var(--text-secondary)]">
                    {copy.buttonOrderLabel}
                  </label>
                  <input
                    type="number"
                    value={draft.order}
                    onChange={(e) => setDraft({ ...draft, order: Number(e.target.value) })}
                    className="glass-input w-full px-3 py-2 text-sm font-mono-num min-h-[40px]"
                  />
                </div>
                <div>
                  <label className="block text-[11.5px] font-medium mb-1 text-[var(--text-secondary)]">
                    {copy.buttonShortcutLabel}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    placeholder="Alt+M"
                    value={draft.shortcut}
                    onChange={(e) => setDraft({ ...draft, shortcut: e.target.value })}
                    onBlur={() =>
                      setDraft((d) =>
                        d ? { ...d, shortcut: normalizeShortcutString(d.shortcut) } : d
                      )
                    }
                    className="glass-input w-full px-3 py-2 text-sm font-mono-num min-h-[40px]"
                  />
                </div>
              </div>
            </div>

            {/* Style & Visibility Card */}
            <div className="rounded-[20px] border border-[var(--separator)] bg-[var(--fill-quaternary)] p-4 space-y-3.5">
              <h4 className="text-[12px] font-bold text-[var(--text-primary)]">
                {isHe ? 'גודל, צורה ונראות' : 'Size, Shape & Visibility'}
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <div>
                  <label className="block text-[11.5px] font-medium mb-1 text-[var(--text-secondary)]">
                    {copy.buttonSizeLabel}
                  </label>
                  <select
                    value={draft.size}
                    onChange={(e) => setDraft({ ...draft, size: e.target.value as ButtonSize })}
                    className="glass-input w-full px-3 py-2 text-xs min-h-[40px]"
                  >
                    <option value="sm">{isHe ? 'קטן (SM)' : 'Small (SM)'}</option>
                    <option value="md">{isHe ? 'בינוני (MD)' : 'Medium (MD)'}</option>
                    <option value="lg">{isHe ? 'גדול (LG)' : 'Large (LG)'}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11.5px] font-medium mb-1 text-[var(--text-secondary)]">
                    {copy.buttonShapeLabel}
                  </label>
                  <select
                    value={draft.shape}
                    onChange={(e) => setDraft({ ...draft, shape: e.target.value as ButtonShape })}
                    className="glass-input w-full px-3 py-2 text-xs min-h-[40px]"
                  >
                    <option value="rounded">{isHe ? 'עגול (Rounded)' : 'Rounded'}</option>
                    <option value="square">{isHe ? 'ריבועי (Square)' : 'Square'}</option>
                    <option value="compact">{isHe ? 'קומפקטי (Compact)' : 'Compact'}</option>
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => setDraft({ ...draft, hidden: !draft.hidden })}
                  aria-pressed={draft.hidden}
                  className={`rounded-[16px] border px-3.5 min-h-[40px] flex items-center justify-center gap-2 text-xs font-semibold cursor-pointer transition-colors ${
                    draft.hidden
                      ? 'border-amber-500/40 bg-amber-500/15 text-amber-600 dark:text-amber-300'
                      : 'border-[var(--separator)] bg-[var(--fill-tertiary)] text-[var(--text-primary)]'
                  }`}
                >
                  {draft.hidden ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  <span>
                    {draft.hidden
                      ? isHe ? 'מוסתר מהסרגל' : 'Hidden'
                      : isHe ? 'מוצג בסרגל' : 'Visible'}
                  </span>
                </button>
              </div>
            </div>

            {/* Icon Chooser (Lucide / Glyph / Custom SVG) */}
            <div className="rounded-[20px] border border-[var(--separator)] bg-[var(--fill-quaternary)] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-[12px] font-bold text-[var(--text-primary)]">
                  {copy.buttonIconLabel}
                </h4>
                <div className="glass-segmented rounded-full inline-flex gap-0.5 p-0.5">
                  {(
                    [
                      { id: 'lucide', he: 'סמל', en: 'Icon' },
                      { id: 'glyph', he: 'תו', en: 'Glyph' },
                      { id: 'svg', he: 'SVG', en: 'SVG' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSvgError('');
                        if (item.id === 'lucide') {
                          setDraft({ ...draft, icon: { kind: 'lucide', name: 'Sparkles' } });
                        } else if (item.id === 'glyph') {
                          setDraft({ ...draft, icon: { kind: 'glyph', text: '★' } });
                        } else {
                          setDraft({
                            ...draft,
                            icon: {
                              kind: 'svg',
                              markup:
                                '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/></svg>',
                            },
                          });
                        }
                      }}
                      className={`rounded-full px-3 h-7 text-[11px] font-semibold cursor-pointer transition-all ${
                        draft.icon.kind === item.id
                          ? 'lg-seg-active'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {isHe ? item.he : item.en}
                    </button>
                  ))}
                </div>
              </div>

              {draft.icon.kind === 'lucide' && (
                <div className="space-y-2.5">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
                    <input
                      type="text"
                      value={iconQuery}
                      onChange={(e) => setIconQuery(e.target.value)}
                      placeholder={isHe ? 'חפש סמל (לדוגמה: pen, timer)...' : 'Filter icons (e.g. pen, timer)...'}
                      className="glass-input w-full ps-9 pe-3 h-8.5 text-xs rounded-full"
                    />
                  </div>
                  <div className="grid grid-cols-7 sm:grid-cols-10 gap-1.5 max-h-40 overflow-y-auto p-1">
                    {filteredIcons.map((name) => {
                      const active = draft.icon.kind === 'lucide' && draft.icon.name === name;
                      return (
                        <button
                          key={name}
                          type="button"
                          title={name}
                          onClick={() => setDraft({ ...draft, icon: { kind: 'lucide', name } })}
                          className={`h-9 rounded-[12px] flex items-center justify-center cursor-pointer transition-all ${
                            active
                              ? 'glass-tile-active'
                              : 'glass-tile hover:bg-[var(--fill-hover)]'
                          }`}
                        >
                          <ButtonIconGlyph icon={{ kind: 'lucide', name }} />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {draft.icon.kind === 'glyph' && (
                <input
                  type="text"
                  maxLength={6}
                  value={draft.icon.text}
                  onChange={(e) =>
                    setDraft({ ...draft, icon: { kind: 'glyph', text: e.target.value } })
                  }
                  placeholder={copy.buttonGlyphLabel}
                  className="glass-input w-full px-3.5 py-2 text-sm min-h-[40px]"
                />
              )}

              {draft.icon.kind === 'svg' && (
                <div className="space-y-2">
                  <textarea
                    rows={3}
                    dir="ltr"
                    value={draft.icon.markup}
                    onChange={(e) => {
                      setSvgError('');
                      setDraft({ ...draft, icon: { kind: 'svg', markup: e.target.value } });
                    }}
                    placeholder={copy.buttonCustomSvgLabel}
                    className="glass-input w-full px-3 py-2 text-xs font-mono-num"
                  />
                  <input
                    type="file"
                    accept=".svg,image/svg+xml"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      void f.text().then((txt) => {
                        setSvgError('');
                        setDraft((d) =>
                          d ? { ...d, icon: { kind: 'svg', markup: txt } } : d
                        );
                      });
                    }}
                    className="text-xs text-[var(--text-secondary)]"
                  />
                  {svgError && <p className="text-xs text-red-500">{svgError}</p>}
                </div>
              )}
            </div>

            {/* Custom Colors */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { key: 'bgColor' as const, label: copy.bgColor, val: draft.bgColor },
                { key: 'textColor' as const, label: copy.textColor, val: draft.textColor },
                {
                  key: 'borderColor' as const,
                  label: isHe ? 'מסגרת' : 'Border',
                  val: draft.borderColor,
                },
              ].map((cf) => (
                <div
                  key={cf.key}
                  className="rounded-[18px] border border-[var(--separator)] bg-[var(--fill-quaternary)] p-3 space-y-2"
                >
                  <div className="flex items-center justify-between text-xs font-medium">
                    <span>{cf.label}</span>
                    <div className="flex items-center gap-1.5">
                      <ColorPicker
                        value={cf.val}
                        fallbackHex="#2563EB"
                        onChange={(hex) => setDraft({ ...draft, [cf.key]: hex })}
                        variant="swatch"
                        size="sm"
                        label={cf.label}
                        title={cf.label}
                        presets={COLOR_SWATCHES.filter(Boolean)}
                        allowClear={Boolean(cf.val)}
                        onClear={() => setDraft({ ...draft, [cf.key]: '' })}
                        clearLabel={isHe ? 'אוטומטי' : 'Auto'}
                      />
                      {cf.val && (
                        <button
                          type="button"
                          onClick={() => setDraft({ ...draft, [cf.key]: '' })}
                          className="text-[11px] opacity-75 hover:opacity-100 cursor-pointer"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {COLOR_SWATCHES.map((sw) => (
                      <button
                        key={sw || 'auto'}
                        type="button"
                        onClick={() => setDraft({ ...draft, [cf.key]: sw })}
                        className="w-5.5 h-5.5 rounded-full border cursor-pointer text-[9px] flex items-center justify-center transition-transform hover:scale-110"
                        style={{
                          backgroundColor: sw || 'var(--fill-tertiary)',
                          borderColor:
                            cf.val === sw ? 'var(--accent-primary)' : 'var(--separator)',
                          boxShadow: cf.val === sw ? '0 0 0 1.5px var(--accent-primary)' : undefined,
                        }}
                      >
                        {!sw ? '∅' : ''}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {/* Safe Declarative Action Builder for Custom Buttons */}
            {draft.kind === 'custom' && (
              <div className="rounded-[20px] border border-[var(--separator)] bg-[var(--fill-quaternary)] p-4 space-y-3">
                <div>
                  <label className="block text-[12px] font-bold mb-1.5 text-[var(--text-primary)]">
                    {copy.buttonActionType}
                  </label>
                  <select
                    value={draft.action.type}
                    onChange={(e) => {
                      setActionError('');
                      const t = e.target.value as SafeButtonAction['type'];
                      if (t === 'open_calculator') {
                        setDraft({ ...draft, action: { type: 'open_calculator', mode: 'COMP' } });
                      } else if (t === 'open_tiktek') {
                        setDraft({ ...draft, action: { type: 'open_tiktek' } });
                      } else if (t === 'open_reference') {
                        setDraft({
                          ...draft,
                          action: {
                            type: 'open_reference',
                            catalogId: BUILTIN_REFERENCES[0].catalogId,
                          },
                        });
                      } else if (t === 'open_url') {
                        setDraft({
                          ...draft,
                          action: { type: 'open_url', url: 'https://', target: 'panel' },
                        });
                      } else if (t === 'open_book') {
                        const firstId = activeBooks[0]?.id ?? 1;
                        setDraft({ ...draft, action: { type: 'open_book', bookId: firstId } });
                      } else if (t === 'navigate_view') {
                        setDraft({
                          ...draft,
                          action: { type: 'navigate_view', view: 'settings', tab: 'appearance' },
                        });
                      } else if (t === 'reader_command') {
                        setDraft({
                          ...draft,
                          action: { type: 'reader_command', command: 'toggle-focus-mode' },
                        });
                      } else {
                        setDraft({
                          ...draft,
                          action: { type: 'app_command', command: 'cycle-theme' },
                        });
                      }
                    }}
                    className="glass-input w-full px-3 py-2 text-xs min-h-[38px]"
                  >
                    <option value="open_calculator">{copy.calculator}</option>
                    <option value="open_tiktek">{copy.tiktek}</option>
                    <option value="open_reference">{copy.references}</option>
                    <option value="open_url">{isHe ? 'קישור חיצוני (URL)' : 'External URL / Link'}</option>
                    <option value="open_book">{copy.openBook}</option>
                    <option value="navigate_view">{isHe ? 'מעבר למסך' : 'Navigate View'}</option>
                    <option value="reader_command">{isHe ? 'פקודת קורא' : 'Reader Command'}</option>
                    <option value="app_command">{isHe ? 'פקודת מערכת' : 'App Command'}</option>
                  </select>
                </div>

                {draft.action.type === 'open_calculator' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <select
                      value={draft.action.mode || 'COMP'}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          action: {
                            type: 'open_calculator',
                            mode: e.target.value as NonNullable<
                              Extract<SafeButtonAction, { type: 'open_calculator' }>['mode']
                            >,
                            expression:
                              draft.action.type === 'open_calculator'
                                ? draft.action.expression
                                : '',
                          },
                        })
                      }
                      className="glass-input px-3 py-2 text-xs min-h-[38px]"
                    >
                      {['COMP', 'CMPLX', 'STAT', 'BASE-N', 'EQN', 'MATRIX', 'TABLE', 'VECTOR'].map(
                        (m) => (
                          <option key={m} value={m}>
                            {isHe ? `מצב: ${m}` : `Mode: ${m}`}
                          </option>
                        )
                      )}
                    </select>
                    <input
                      type="text"
                      dir="ltr"
                      placeholder={isHe ? 'נוסחה (לדוגמה sin(30))' : 'Optional formula (e.g. sin(30))'}
                      value={draft.action.expression || ''}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          action: {
                            type: 'open_calculator',
                            mode:
                              draft.action.type === 'open_calculator'
                                ? draft.action.mode
                                : 'COMP',
                            expression: e.target.value,
                          },
                        })
                      }
                      className="glass-input px-3 py-2 text-xs font-mono-num min-h-[38px]"
                    />
                  </div>
                )}

                {draft.action.type === 'open_tiktek' && (
                  <input
                    type="url"
                    dir="ltr"
                    placeholder={copy.tiktekUrlPlaceholder}
                    value={draft.action.url || ''}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        action: { type: 'open_tiktek', url: e.target.value || undefined },
                      })
                    }
                    className="glass-input w-full px-3 py-2 text-xs min-h-[38px]"
                  />
                )}

                {draft.action.type === 'open_reference' && (
                  <select
                    value={draft.action.catalogId}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        action: { type: 'open_reference', catalogId: e.target.value },
                      })
                    }
                    className="glass-input w-full px-3 py-2 text-xs min-h-[38px]"
                  >
                    {BUILTIN_REFERENCES.map((r) => (
                      <option key={r.catalogId} value={r.catalogId}>
                        {isHe ? r.titleHe : r.titleEn}
                      </option>
                    ))}
                  </select>
                )}

                {draft.action.type === 'open_url' && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="url"
                      dir="ltr"
                      required
                      placeholder="https://example.com"
                      value={draft.action.url}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          action: {
                            type: 'open_url',
                            url: e.target.value,
                            target:
                              draft.action.type === 'open_url' ? draft.action.target : 'panel',
                          },
                        })
                      }
                      className="glass-input sm:col-span-2 px-3 py-2 text-xs min-h-[38px]"
                    />
                    <select
                      value={draft.action.target}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          action: {
                            type: 'open_url',
                            url: draft.action.type === 'open_url' ? draft.action.url : 'https://',
                            target: e.target.value as 'panel' | 'tab',
                          },
                        })
                      }
                      className="glass-input px-3 py-2 text-xs min-h-[38px]"
                    >
                      <option value="panel">{isHe ? 'חלונית / חלון' : 'Panel / Modal'}</option>
                      <option value="tab">{isHe ? 'כרטיסייה חדשה' : 'New Tab'}</option>
                    </select>
                  </div>
                )}

                {draft.action.type === 'open_book' && (
                  <select
                    value={draft.action.bookId}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        action: { type: 'open_book', bookId: Number(e.target.value) },
                      })
                    }
                    className="glass-input w-full px-3 py-2 text-xs min-h-[38px]"
                  >
                    {activeBooks.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.displayName || b.title}
                      </option>
                    ))}
                  </select>
                )}

                {draft.action.type === 'navigate_view' && (
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={draft.action.view}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          action: {
                            type: 'navigate_view',
                            view: e.target.value as 'library' | 'settings',
                            tab: 'appearance',
                          },
                        })
                      }
                      className="glass-input px-3 py-2 text-xs min-h-[38px]"
                    >
                      <option value="library">{copy.allBooks}</option>
                      <option value="settings">{copy.settings}</option>
                    </select>
                    {draft.action.view === 'settings' && (
                      <select
                        value={draft.action.tab || 'appearance'}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            action: {
                              type: 'navigate_view',
                              view: 'settings',
                              tab: e.target.value as SettingsTab,
                            },
                          })
                        }
                        className="glass-input px-3 py-2 text-xs min-h-[38px]"
                      >
                        <option value="appearance">{copy.appearanceTab}</option>
                        <option value="buttons">{copy.buttonsTab}</option>
                        <option value="storage">{copy.storageTab}</option>
                        <option value="backup">{copy.backupTab}</option>
                      </select>
                    )}
                  </div>
                )}

                {draft.action.type === 'reader_command' && (
                  <select
                    value={draft.action.command}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        action: {
                          type: 'reader_command',
                          command: e.target.value as ReaderCommandId,
                        },
                      })
                    }
                    className="glass-input w-full px-3 py-2 text-xs min-h-[38px]"
                  >
                    {READER_COMMANDS.map((cmd) => (
                      <option key={cmd.id} value={cmd.id}>
                        {isHe ? cmd.he : cmd.en}
                      </option>
                    ))}
                  </select>
                )}

                {draft.action.type === 'app_command' && (
                  <select
                    value={draft.action.command}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        action: {
                          type: 'app_command',
                          command: e.target.value as AppCommandId,
                        },
                      })
                    }
                    className="glass-input w-full px-3 py-2 text-xs min-h-[38px]"
                  >
                    {APP_COMMANDS.map((cmd) => (
                      <option key={cmd.id} value={cmd.id}>
                        {isHe ? cmd.he : cmd.en}
                      </option>
                    ))}
                  </select>
                )}

                {actionError && <p className="text-xs text-red-500">{actionError}</p>}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <div>
                {draft.kind === 'builtin' && preferences.buttonOverrides[draft.id] && (
                  <button
                    type="button"
                    onClick={() => {
                      handleResetBuiltin(draft.id);
                      setDraft(null);
                    }}
                    className="glass-tile rounded-full inline-flex items-center gap-1.5 px-4 h-10 text-xs font-semibold text-[var(--text-secondary)] cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{copy.resetButton}</span>
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDraft(null)}
                  className="glass-tile rounded-full px-5 h-10 text-sm font-medium cursor-pointer"
                >
                  {copy.cancel}
                </button>
                <button
                  type="submit"
                  className="glass-tile-primary rounded-full px-6 h-10 text-sm font-semibold cursor-pointer"
                >
                  {copy.save}
                </button>
              </div>
            </div>
          </form>
        )}
      </ModalDialog>
    </div>
  );
};
