import React, { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowDown,
  ArrowUp,
  Calculator,
  Clock,
  Hash,
  Layers,
  Library,
  Plus,
  Search,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import {
  filterAndSortBooks,
  getDefaultSortDirection,
  getNextSortDirection,
  resolveSortDirection,
} from '../../services/bookSort';
import { computeReadingPercent } from '../../services/readerUtils';
import type { LibraryFilter, SortBy } from '../../types/library';
import { CINEMA_EASE, LIQUID_SPRING } from '../glass/LiquidGlass';
import { PWAInstallButton } from '../common/PWAInstallButton';
import { BookThumb } from '../library/BookThumb';

interface NavigationRailProps {
  isNarrow: boolean;
  drawerOpen: boolean;
  onCloseDrawer: () => void;
}

export const NavigationRail: React.FC<NavigationRailProps> = ({
  isNarrow,
  drawerOpen,
  onCloseDrawer,
}) => {
  const {
    books,
    filter,
    setFilter,
    route,
    setRoute,
    copy,
    preferences,
    updatePreferences,
    openBookReader,
    importFiles,
    isImporting,
    toggleCalculator,
    calculatorWindow,
  } = useWorkspace();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [drawerQuery, setDrawerQuery] = useState('');

  const isHe = preferences.language === 'he';
  useBodyScrollLock(drawerOpen);

  const activeBooks = useMemo(() => books.filter((b) => b.deletedAt === null), [books]);
  const trashedCount = books.length - activeBooks.length;

  const currentSortDir = resolveSortDirection(preferences.sortBy, preferences.sortDir);

  const sidebarBooks = useMemo(
    () =>
      filterAndSortBooks(activeBooks, {
        query: drawerQuery,
        sortBy: preferences.sortBy,
        sortDir: currentSortDir,
      }),
    [activeBooks, drawerQuery, preferences.sortBy, currentSortDir]
  );

  const allTags = useMemo(() => {
    const map = new Map<string, number>();
    for (const b of activeBooks) {
      for (const tag of b.tags) {
        map.set(tag, (map.get(tag) ?? 0) + 1);
      }
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [activeBooks]);

  const selectFilter = (next: LibraryFilter) => {
    setFilter(next);
    setRoute({ view: 'library' });
    onCloseDrawer();
  };

  const handleSortByChange = (nextSort: SortBy) => {
    updatePreferences({
      sortBy: nextSort,
      sortDir: getDefaultSortDirection(nextSort),
    });
  };

  const handleToggleSortDir = () => {
    updatePreferences({
      sortDir: getNextSortDirection(currentSortDir),
    });
  };

  const navChipClass = (active: boolean) =>
    `flex-1 min-w-0 flex items-center justify-center gap-1.5 px-3 min-h-[38px] rounded-full text-[12.5px] font-semibold cursor-pointer transition-all whitespace-nowrap ${
      active
        ? 'bg-white/95 text-[var(--accent-primary)] shadow-[0_4px_16px_-4px_rgba(255,255,255,0.38)]'
        : 'text-[var(--text-primary)] hover:bg-white/14'
    }`;

  const footerBtnClass = (active: boolean) =>
    `flex-1 min-w-0 flex items-center justify-center gap-2 px-3 py-2 text-[13px] min-h-[40px] rounded-full cursor-pointer transition-all whitespace-nowrap ${
      active
        ? 'bg-white/95 text-[var(--accent-primary)] font-bold shadow-[0_4px_16px_-4px_rgba(255,255,255,0.34)]'
        : 'font-medium text-[var(--text-primary)] hover:bg-white/14'
    }`;

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".pdf,application/pdf,.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) {
            void importFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />

      {/* Animated Floating Glass Slide-Out Drawer (Available on Desktop & Mobile) */}
      <AnimatePresence>
        {drawerOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="fixed inset-0 z-50 flex bg-black/55 backdrop-blur-xl p-2.5 sm:p-3 overscroll-contain pointer-events-auto"
            onClick={onCloseDrawer}
            onWheel={(e) => e.stopPropagation()}
          >
            <motion.aside
              initial={{ x: isHe ? 360 : -360, opacity: 0.85 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: isHe ? 360 : -360, opacity: 0.7 }}
              transition={{ duration: 0.3, ease: CINEMA_EASE }}
              onClick={(e) => e.stopPropagation()}
              aria-label={isHe ? 'ספרים וניווט' : 'Books and navigation'}
              className="flex flex-col h-full w-[min(368px,92vw)] rounded-[28px] sm:rounded-[32px] lg-popover overflow-hidden select-none"
            >
              {/* Drawer Brand Header */}
              <div className="flex items-center justify-between px-4 sm:px-5 h-16 shrink-0 border-b border-[var(--separator)]">
                <button
                  type="button"
                  onClick={() => selectFilter({ kind: 'all' })}
                  className="flex items-center gap-2.5 min-w-0 cursor-pointer text-start"
                >
                  <span className="w-8 h-8 rounded-full bg-white text-[#040814] flex items-center justify-center shrink-0 shadow-[0_0_20px_rgba(255,255,255,0.36)]">
                    <Layers className="w-4 h-4" strokeWidth={2.2} />
                  </span>
                  <span className="font-display text-[17px] font-bold tracking-tight truncate text-[var(--text-primary)]">
                    {copy.appName}
                  </span>
                </button>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={isImporting}
                    onClick={() => fileInputRef.current?.click()}
                    aria-label={copy.addDocument}
                    title={copy.addDocument}
                    className="lg-glass-orb w-9 h-9 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" strokeWidth={2.2} />
                  </button>
                  <button
                    type="button"
                    onClick={onCloseDrawer}
                    aria-label={copy.close}
                    className="lg-glass-orb w-9 h-9 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Compact Primary Navigation Row */}
              <div className="px-3.5 pt-3 pb-2 shrink-0">
                <div className="flex items-center gap-1 p-1 rounded-full glass-segmented">
                  <button
                    type="button"
                    onClick={() => selectFilter({ kind: 'all' })}
                    className={navChipClass(route.view === 'library' && filter.kind === 'all')}
                  >
                    <Library className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                    <span className="truncate">{copy.allBooks}</span>
                    <span className="text-[11px] font-mono-num tabular-nums opacity-70">
                      {activeBooks.length}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => selectFilter({ kind: 'continue' })}
                    className={navChipClass(route.view === 'library' && filter.kind === 'continue')}
                  >
                    <Clock className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                    <span className="truncate">{isHe ? 'אחרונים' : 'Recent'}</span>
                  </button>
                </div>
              </div>

              {/* Books Quick-Access Header + Sort Controls + Search */}
              <div className="px-3.5 pt-2 pb-2.5 shrink-0 space-y-2 border-b border-[var(--separator)]">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[12px] font-semibold text-[var(--text-secondary)] whitespace-nowrap">
                      {isHe ? 'כל הספרים' : 'Quick Access'}
                    </span>
                    <span className="text-[11px] font-mono-num tabular-nums text-[var(--text-muted)]">
                      ({sidebarBooks.length})
                    </span>
                  </div>

                  {/* Sort Field & Asc/Desc Toggle */}
                  <div className="flex items-center gap-1 shrink-0">
                    <div className="lg-optical-pill rounded-full inline-flex items-center px-2.5 h-8">
                      <select
                        value={preferences.sortBy}
                        onChange={(e) => handleSortByChange(e.target.value as SortBy)}
                        aria-label={isHe ? 'מיון ספרים בסרגל' : 'Sort books in sidebar'}
                        className="bg-transparent text-[11.5px] font-semibold py-0.5 focus:outline-none cursor-pointer text-[var(--text-primary)]"
                      >
                        <option value="recent" className="text-slate-900">{copy.sortByRecent}</option>
                        <option value="added" className="text-slate-900">{copy.sortByAdded}</option>
                        <option value="title" className="text-slate-900">
                          {preferences.sortBy === 'title' && currentSortDir === 'desc'
                            ? isHe
                              ? 'כותרת (ת–א)'
                              : 'Title (Z–A)'
                            : copy.sortByTitle}
                        </option>
                        <option value="progress" className="text-slate-900">{copy.sortByProgress}</option>
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={handleToggleSortDir}
                      aria-label={
                        currentSortDir === 'asc'
                          ? isHe
                            ? 'סדר עולה — החלף ליורד'
                            : 'Ascending order — switch to descending'
                          : isHe
                            ? 'סדר יורד — החלף לעולה'
                            : 'Descending order — switch to ascending'
                      }
                      title={
                        currentSortDir === 'asc'
                          ? isHe
                            ? 'סדר עולה'
                            : 'Ascending'
                          : isHe
                            ? 'סדר יורד'
                            : 'Descending'
                      }
                      className="lg-optical-pill w-8 h-8 rounded-full flex items-center justify-center cursor-pointer text-[var(--text-primary)] hover:bg-white/20 transition-colors"
                    >
                      {currentSortDir === 'asc' ? (
                        <ArrowUp className="w-3.5 h-3.5" />
                      ) : (
                        <ArrowDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {activeBooks.length > 0 && (
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none text-[var(--text-muted)]" />
                    <input
                      type="search"
                      value={drawerQuery}
                      onChange={(e) => setDrawerQuery(e.target.value)}
                      placeholder={isHe ? 'חיפוש מהיר בספרים…' : 'Filter books…'}
                      aria-label={isHe ? 'חיפוש מהיר בספרים' : 'Filter books in sidebar'}
                      className="glass-input rounded-full w-full ps-8.5 pe-3 py-1.5 text-[12.5px] h-9"
                    />
                  </div>
                )}
              </div>

              {/* Scrollable Quick Book List with Covers */}
              <div className="flex-1 min-h-0 overflow-y-auto px-2.5 py-2 space-y-1">
                {activeBooks.length === 0 ? (
                  <div className="flex flex-col items-center justify-center text-center px-4 py-10 space-y-3">
                    <p className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                      {copy.emptyLibraryTitle}
                    </p>
                    <p className="text-xs leading-relaxed text-[var(--text-secondary)] max-w-[26ch]">
                      {isHe
                        ? 'הוסף קובץ PDF או Word והוא יופיע כאן לגישה מהירה.'
                        : 'Add a PDF or Word document and it will appear here for one-tap access.'}
                    </p>
                    <button
                      type="button"
                      disabled={isImporting}
                      onClick={() => fileInputRef.current?.click()}
                      className="glass-tile-primary rounded-full inline-flex items-center gap-1.5 px-4 h-9 text-xs cursor-pointer mt-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{copy.addDocument}</span>
                    </button>
                  </div>
                ) : sidebarBooks.length === 0 ? (
                  <div className="text-center px-4 py-8 space-y-2">
                    <p className="text-xs text-[var(--text-secondary)]">
                      {isHe ? 'לא נמצאו ספרים תואמים' : 'No matching books'}
                    </p>
                    <button
                      type="button"
                      onClick={() => setDrawerQuery('')}
                      className="lg-optical-pill rounded-full px-3.5 h-8 text-[11.5px] font-semibold cursor-pointer text-[var(--text-primary)]"
                    >
                      {copy.clearFilter}
                    </button>
                  </div>
                ) : (
                  sidebarBooks.map((book) => {
                    const bookTitle = book.displayName || book.title;
                    const pct = computeReadingPercent(book.progressPage, book.pageCount);
                    const isCurrent = route.view === 'reader' && route.bookId === book.id;
                    const meta = [
                      book.contentType === 'docx' ? copy.docxBadge : copy.pdfBadge,
                      book.pageCount > 0
                        ? `${book.progressPage}/${book.pageCount}`
                        : copy.pageShort(book.progressPage),
                      `${pct}%`,
                    ].join(' · ');

                    return (
                      <button
                        key={book.id ?? book.contentHash}
                        type="button"
                        onClick={() => {
                          if (typeof book.id === 'number') {
                            openBookReader(book.id);
                            onCloseDrawer();
                          }
                        }}
                        className={`group w-full flex items-center gap-3 p-2 rounded-[16px] text-start cursor-pointer transition-colors min-h-[60px] ${
                          isCurrent
                            ? 'bg-white/95 text-[var(--accent-primary)] shadow-[0_4px_18px_-4px_rgba(255,255,255,0.34)]'
                            : 'hover:bg-white/12 text-[var(--text-primary)]'
                        }`}
                      >
                        <div className="w-10 h-13 rounded-[10px] overflow-hidden border border-white/25 shrink-0 bg-black/20 shadow-sm">
                          <BookThumb
                            bookId={book.id}
                            contentType={book.contentType}
                            title={bookTitle}
                            compact
                          />
                        </div>
                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="font-display text-[13.5px] font-semibold leading-snug truncate">
                            {bookTitle}
                          </div>
                          <div
                            className={`text-[11px] font-mono-num tabular-nums truncate ${
                              isCurrent ? 'opacity-80' : 'text-[var(--text-muted)]'
                            }`}
                          >
                            {meta}
                          </div>
                          <div className="h-1 rounded-full overflow-hidden bg-white/15">
                            <div
                              className="h-full rounded-full transition-all"
                              style={{
                                width: `${pct}%`,
                                backgroundColor: isCurrent
                                  ? 'var(--accent-primary)'
                                  : 'var(--accent-primary)',
                              }}
                            />
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}

                {/* Compact Tags Filter Section (only shown when tags exist) */}
                {allTags.length > 0 && (
                  <div className="pt-3 mt-2 border-t border-[var(--separator)] px-1 space-y-2">
                    <div className="text-[11px] font-semibold text-[var(--text-muted)] px-1">
                      {copy.tags}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {allTags.map(([tag, count]) => {
                        const active =
                          route.view === 'library' && filter.kind === 'tag' && filter.tag === tag;
                        return (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => selectFilter({ kind: 'tag', tag })}
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 h-7 text-[11.5px] font-medium cursor-pointer transition-colors ${
                              active
                                ? 'bg-white text-[var(--accent-primary)] font-bold'
                                : 'lg-optical-pill text-[var(--text-primary)] hover:bg-white/20'
                            }`}
                          >
                            <Hash className="w-3 h-3 shrink-0" strokeWidth={2} />
                            <span className="truncate max-w-[120px]">{tag}</span>
                            <span className="font-mono-num tabular-nums opacity-70">{count}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Drawer Footer */}
              <div className="p-3 border-t border-[var(--separator)] space-y-2 shrink-0 safe-pb">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => selectFilter({ kind: 'trash' })}
                    className={footerBtnClass(route.view === 'library' && filter.kind === 'trash')}
                  >
                    <Trash2 className="w-4 h-4 shrink-0" strokeWidth={1.9} />
                    <span className="truncate">{copy.trash}</span>
                    {trashedCount > 0 && (
                      <span className="text-[11px] font-mono-num tabular-nums opacity-75">
                        {trashedCount}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setRoute({ view: 'settings', tab: 'appearance' });
                      onCloseDrawer();
                    }}
                    className={footerBtnClass(route.view === 'settings')}
                  >
                    <Settings className="w-4 h-4 shrink-0" strokeWidth={1.9} />
                    <span className="truncate">{copy.settings}</span>
                  </button>
                </div>

                <PWAInstallButton compact />
              </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mobile Floating Apple Liquid Glass Orb Dock */}
      {isNarrow && route.view !== 'reader' && (
        <div className="fixed bottom-3 inset-x-3 z-30 pointer-events-none safe-pb">
          <nav
            aria-label="Mobile navigation"
            className="pointer-events-auto lg-optical-pill lg-bar-tint rounded-full grid grid-cols-4 h-[62px] px-2 items-center gap-1 max-w-md mx-auto"
          >
            {(
              [
                {
                  id: 'library',
                  label: isHe ? 'ספרייה' : 'Library',
                  ariaLabel: copy.allBooks,
                  active: route.view === 'library' && filter.kind === 'all',
                  Icon: Library,
                  onClick: () => selectFilter({ kind: 'all' }),
                },
                {
                  id: 'recent',
                  label: isHe ? 'אחרונים' : 'Recent',
                  ariaLabel: copy.continueReading,
                  active: route.view === 'library' && filter.kind === 'continue',
                  Icon: Clock,
                  onClick: () => selectFilter({ kind: 'continue' }),
                },
                {
                  id: 'calc',
                  label: isHe ? 'מחשבון' : 'Calc',
                  ariaLabel: copy.calculator,
                  active: calculatorWindow.open && !calculatorWindow.minimized,
                  Icon: Calculator,
                  onClick: toggleCalculator,
                },
                {
                  id: 'settings',
                  label: copy.settings,
                  ariaLabel: copy.settings,
                  active: route.view === 'settings',
                  Icon: Settings,
                  onClick: () => setRoute({ view: 'settings', tab: 'appearance' }),
                },
              ] as const
            ).map(({ id, label, ariaLabel, active, Icon, onClick }) => (
              <button
                key={id}
                type="button"
                onClick={onClick}
                aria-label={ariaLabel}
                className={`relative flex flex-col items-center justify-center gap-0.5 h-12 rounded-full text-[10.5px] cursor-pointer transition-colors ${
                  active
                    ? 'text-[var(--accent-primary)] font-bold'
                    : 'text-[var(--text-primary)] font-medium opacity-85'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="mobileDockActiveOrb"
                    transition={LIQUID_SPRING}
                    className="absolute inset-0 rounded-full bg-white/95 shadow-[0_0_20px_rgba(255,255,255,0.4)]"
                  />
                )}
                <Icon className="relative z-10 w-[18px] h-[18px]" strokeWidth={active ? 2.2 : 1.85} />
                <span className="relative z-10 truncate max-w-full px-0.5">{label}</span>
              </button>
            ))}
          </nav>
        </div>
      )}
    </>
  );
};
