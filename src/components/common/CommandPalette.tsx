import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Archive,
  BookOpen,
  Calculator,
  Columns2,
  ExternalLink,
  EyeOff,
  Languages,
  Palette,
  Printer,
  RotateCw,
  Ruler,
  ScrollText,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { exportLibraryZipBackup } from '../../services/backupService';
import { TIKTEK_BASE_URL } from '../../services/referenceIsolation';
import { CINEMA_EASE } from '../glass/LiquidGlass';

interface CommandItem {
  id: string;
  label: string;
  sublabel?: string;
  icon: React.ReactNode;
  run: () => void;
}

export const CommandPalette: React.FC = () => {
  const {
    commandPaletteOpen,
    setCommandPaletteOpen,
    books,
    allThemes,
    preferences,
    updatePreferences,
    toggleLanguage,
    openBookReader,
    route,
    setRoute,
    openCalculator,
    setBuiltinRefModal,
    executeSafeAction,
    pushToast,
    copy,
  } = useWorkspace();

  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  useBodyScrollLock(commandPaletteOpen);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setCommandPaletteOpen]);

  useEffect(() => {
    if (commandPaletteOpen) {
      setQuery('');
      setSelectedIndex(0);
    }
  }, [commandPaletteOpen]);

  const items = useMemo<CommandItem[]>(() => {
    const activeBooks = books.filter((b) => b.deletedAt === null);
    const bookItems: CommandItem[] = activeBooks.map((b) => ({
      id: `book-${b.id}`,
      label: b.displayName || b.title,
      sublabel: b.shelf || b.contentType.toUpperCase(),
      icon: <BookOpen className="w-4 h-4 shrink-0" />,
      run: () => {
        if (typeof b.id === 'number') openBookReader(b.id);
      },
    }));

    const themeItems: CommandItem[] = allThemes.map((t) => ({
      id: `theme-${t.id}`,
      label: preferences.language === 'he' ? t.nameHe : t.nameEn,
      sublabel: copy.themesTitle,
      icon: <Palette className="w-4 h-4 shrink-0" />,
      run: () => updatePreferences({ themeId: t.id }),
    }));

    const actionItems: CommandItem[] = [
      {
        id: 'action-calc',
        label: copy.calculatorModel,
        sublabel: copy.calculator,
        icon: <Calculator className="w-4 h-4 shrink-0" />,
        run: () => openCalculator(),
      },
      {
        id: 'action-tiktek',
        label: copy.tiktek,
        sublabel: 'tiktek.com',
        icon: <ExternalLink className="w-4 h-4 shrink-0" />,
        run: () =>
          setBuiltinRefModal({
            url: TIKTEK_BASE_URL,
            title: copy.tiktek,
            isExternalWeb: true,
          }),
      },
      {
        id: 'action-buttons',
        label: copy.buttonsTab,
        sublabel: copy.settings,
        icon: <SlidersHorizontal className="w-4 h-4 shrink-0" />,
        run: () => setRoute({ view: 'settings', tab: 'buttons' }),
      },
      {
        id: 'action-lang',
        label: preferences.language === 'he' ? copy.english : copy.hebrew,
        sublabel: copy.languageLabel,
        icon: <Languages className="w-4 h-4 shrink-0" />,
        run: toggleLanguage,
      },
      {
        id: 'action-ruler',
        label: copy.readingRuler,
        sublabel: 'R',
        icon: <Ruler className="w-4 h-4 shrink-0" />,
        run: () => updatePreferences({ readingRulerEnabled: !preferences.readingRulerEnabled }),
      },
      {
        id: 'action-layout-spread',
        label: copy.layoutSpread,
        sublabel: copy.layoutModeLabel,
        icon: <Columns2 className="w-4 h-4 shrink-0" />,
        run: () => updatePreferences({ pdfLayoutMode: 'spread' }),
      },
      {
        id: 'action-layout-scroll',
        label: copy.layoutContinuous,
        sublabel: copy.layoutModeLabel,
        icon: <ScrollText className="w-4 h-4 shrink-0" />,
        run: () => updatePreferences({ pdfLayoutMode: 'continuous' }),
      },
      ...(route.view === 'reader'
        ? [
            {
              id: 'action-focus',
              label: copy.focusMode,
              sublabel: 'F',
              icon: <EyeOff className="w-4 h-4 shrink-0" />,
              run: () => executeSafeAction({ type: 'reader_command', command: 'toggle-focus-mode' }),
            },
            {
              id: 'action-rotate',
              label: copy.rotatePage,
              sublabel: 'Shift + R',
              icon: <RotateCw className="w-4 h-4 shrink-0" />,
              run: () => executeSafeAction({ type: 'reader_command', command: 'rotate-cw' }),
            },
          ]
        : []),
      {
        id: 'action-simple-mode',
        label:
          preferences.language === 'he'
            ? preferences.simpleMode
              ? 'כבה מצב פשוט'
              : 'הפעל מצב פשוט'
            : preferences.simpleMode
              ? 'Disable Simple Mode'
              : 'Enable Simple Mode',
        sublabel: preferences.language === 'he' ? 'ממשק נקי ופשוט' : 'Clean minimal UI',
        icon: <Sparkles className="w-4 h-4 shrink-0" />,
        run: () => updatePreferences({ simpleMode: !preferences.simpleMode }),
      },
      {
        id: 'action-export-zip',
        label:
          preferences.language === 'he'
            ? 'ייצוא גיבוי מלא (.zip)'
            : 'Export Library Backup (.zip)',
        sublabel: copy.backupTab,
        icon: <Archive className="w-4 h-4 shrink-0" />,
        run: () => {
          void exportLibraryZipBackup(preferences)
            .then(({ blob, filename, counts }) => {
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = filename;
              document.body.appendChild(a);
              a.click();
              a.remove();
              setTimeout(() => URL.revokeObjectURL(url), 1500);
              pushToast(`${filename} (${counts.books})`, 'success');
            })
            .catch(() => pushToast(copy.importError, 'error'));
        },
      },
      {
        id: 'action-print',
        label: preferences.language === 'he' ? 'הדפסת עמוד / מסמך' : 'Print Document',
        sublabel: 'Ctrl+P',
        icon: <Printer className="w-4 h-4 shrink-0" />,
        run: () => {
          const ev = new CustomEvent('atlas:open-print-modal', { cancelable: true });
          const notHandled = window.dispatchEvent(ev);
          if (notHandled) window.print();
        },
      },
      {
        id: 'action-settings',
        label: copy.settings,
        icon: <Settings className="w-4 h-4 shrink-0" />,
        run: () => setRoute({ view: 'settings', tab: 'appearance' }),
      },
    ];

    const all = [...actionItems, ...bookItems, ...themeItems];
    const q = query.trim().toLowerCase();
    if (!q) return all.slice(0, 12);
    return all
      .filter(
        (it) =>
          it.label.toLowerCase().includes(q) ||
          (it.sublabel && it.sublabel.toLowerCase().includes(q))
      )
      .slice(0, 14);
  }, [
    books,
    allThemes,
    preferences,
    route.view,
    query,
    copy,
    openBookReader,
    updatePreferences,
    toggleLanguage,
    setRoute,
    openCalculator,
    setBuiltinRefModal,
    executeSafeAction,
    pushToast,
  ]);

  const isHe = preferences.language === 'he';

  return (
    <AnimatePresence>
      {commandPaletteOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 backdrop-blur-xl pt-[9vh] sm:pt-[11vh] p-3 sm:p-4 overscroll-contain pointer-events-auto"
          role="dialog"
          aria-modal="true"
          aria-label={copy.commandPaletteTitle}
          onClick={() => setCommandPaletteOpen(false)}
          onWheel={(e) => e.stopPropagation()}
        >
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.96 }}
            transition={{ duration: 0.22, ease: CINEMA_EASE }}
            className="lg-popover rounded-[30px] w-full max-w-lg overflow-hidden"
            style={{ color: 'var(--text-primary)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 px-5 py-3.5 border-b border-[var(--separator)]">
              <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSelectedIndex(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setCommandPaletteOpen(false);
                  } else if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setSelectedIndex((i) => Math.min(items.length - 1, i + 1));
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setSelectedIndex((i) => Math.max(0, i - 1));
                  } else if (e.key === 'Enter' && items[selectedIndex]) {
                    e.preventDefault();
                    items[selectedIndex].run();
                    setCommandPaletteOpen(false);
                  }
                }}
                placeholder={copy.commandPalettePlaceholder}
                autoFocus
                className="flex-1 bg-transparent text-sm py-1.5 focus:outline-none focus-visible:outline-none font-medium placeholder:text-[var(--text-muted)]"
              />
              <kbd
                className="hidden sm:inline-flex text-[10px] font-mono-num px-2 py-0.5 rounded-full border border-[var(--separator)] text-[var(--text-muted)]"
              >
                ESC
              </kbd>
            </div>

            <div className="max-h-80 overflow-y-auto p-2 space-y-0.5">
              {items.length === 0 ? (
                <p className="text-sm text-center py-8" style={{ color: 'var(--text-muted)' }}>
                  {copy.noCommandsFound}
                </p>
              ) : (
                items.map((item, idx) => {
                  const active = idx === selectedIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setSelectedIndex(idx)}
                      onClick={() => {
                        item.run();
                        setCommandPaletteOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-3 rounded-full px-4 py-2.5 text-sm text-start cursor-pointer min-h-[44px] transition-all border ${
                        active
                          ? 'glass-tile-active lg-active-pill-host'
                          : 'border-transparent hover:bg-white/10'
                      }`}
                      style={!active ? { color: 'var(--text-primary)' } : undefined}
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        {item.icon}
                        <span className="truncate font-semibold">{item.label}</span>
                      </span>
                      {item.sublabel && (
                        <span
                          className="text-xs truncate shrink-0 opacity-75"
                          style={!active ? { color: 'var(--text-muted)' } : undefined}
                        >
                          {item.sublabel}
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>

            <div className="flex items-center justify-between px-5 py-2.5 border-t border-[var(--separator)] text-[11px] text-[var(--text-muted)]">
              <span className="flex items-center gap-3">
                <span>↑↓ {isHe ? 'ניווט' : 'Navigate'}</span>
                <span>↵ {isHe ? 'פתיחה' : 'Open'}</span>
              </span>
              <span className="font-mono-num" dir="ltr">⌘K</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
