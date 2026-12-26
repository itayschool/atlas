import React, { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  BookOpen,
  Calculator,
  Compass,
  Contrast,
  ExternalLink,
  FilePlus2,
  FunctionSquare,
  Keyboard,
  Languages,
  LayoutGrid,
  List,
  Moon,
  Palette,
  Plus,
  Search,
  Sparkles,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { getCustomButtonsForZone } from '../../data/buttonCatalog';
import { BUNDLED_WALLPAPERS } from '../../data/themes';
import { BUILTIN_REFERENCES } from '../../db/libraryDb';
import { useWorkspace } from '../../context/WorkspaceContext';
import {
  filterAndSortBooks,
  getDefaultSortDirection,
  getNextSortDirection,
  resolveSortDirection,
  type BookTypeFilter,
} from '../../services/bookSort';
import { TIKTEK_BASE_URL } from '../../services/referenceIsolation';
import { computeReadingPercent, estimateReadingMinutes } from '../../services/readerUtils';
import { getWallpaperThumbPath, stripWallpaperExtension } from '../../services/wallpaperUtils';
import type { BookMeta, SortBy } from '../../types/library';
import {
  CinemaReveal,
  LIQUID_SPRING,
  LiquidFocusPill,
  LiquidOrb,
  LiquidSlider,
  LiquidSurface,
} from '../glass/LiquidGlass';
import { CustomButtonView } from '../common/CustomButtonRenderer';
import { ModalDialog } from '../common/ModalDialog';
import { BookCard } from './BookCard';
import { BookThumb } from './BookThumb';

interface LibraryViewProps {
  onOpenBuiltinReference: (catalogId: string, url: string, title: string) => void;
}

const REF_ICONS: Array<React.ComponentType<{ className?: string; strokeWidth?: number }>> = [
  FunctionSquare,
  Compass,
];

const FLUID_BOOK_GRID_CLASS =
  'grid grid-cols-[repeat(auto-fill,minmax(clamp(148px,14.5vw,212px),1fr))] gap-3.5 sm:gap-4 lg:gap-5';

export const LibraryView: React.FC<LibraryViewProps> = ({ onOpenBuiltinReference }) => {
  const {
    books,
    filter,
    setFilter,
    searchQuery,
    setSearchQuery,
    preferences,
    updatePreferences,
    toggleLanguage,
    allThemes,
    activeTheme,
    copy,
    openBookReader,
    importFiles,
    isImporting,
    isLoadingLibrary,
    renameBook,
    updateTags,
    emptyTrash,
    executeSafeAction,
    setBuiltinRefModal,
    setRoute,
    setShortcutsModalOpen,
    calculatorWindow,
    toggleCalculator,
    openCalculator,
  } = useWorkspace();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Modals state
  const [renameTarget, setRenameTarget] = useState<BookMeta | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [tagsTarget, setTagsTarget] = useState<BookMeta | null>(null);
  const [tagsDraft, setTagsDraft] = useState('');
  const [confirmEmptyTrashOpen, setConfirmEmptyTrashOpen] = useState(false);
  const [typeFilter, setTypeFilter] = useState<BookTypeFilter>('all');

  const isHe = preferences.language === 'he';
  const ForwardArrow = isHe ? ArrowLeft : ArrowRight;
  const currentSortDir = resolveSortDirection(preferences.sortBy, preferences.sortDir);

  const activeBooks = useMemo(() => books.filter((b) => b.deletedAt === null), [books]);
  const trashedBooks = useMemo(() => books.filter((b) => b.deletedAt !== null), [books]);

  const customToolbarButtons = useMemo(
    () => getCustomButtonsForZone(preferences.customButtons, 'library_toolbar'),
    [preferences.customButtons]
  );

  const continueBook = useMemo(() => {
    return (
      [...activeBooks].sort(
        (a, b) => (b.lastOpenedAtMs || b.addedAtMs) - (a.lastOpenedAtMs || a.addedAtMs)
      )[0] ?? null
    );
  }, [activeBooks]);

  const filteredBooks = useMemo(() => {
    let baseList = filter.kind === 'trash' ? [...trashedBooks] : [...activeBooks];

    if (filter.kind === 'continue') {
      baseList = baseList.filter((b) => b.progressPage > 1);
    } else if (filter.kind === 'tag') {
      baseList = baseList.filter((b) => b.tags.includes(filter.tag));
    }

    return filterAndSortBooks(baseList, {
      query: searchQuery,
      typeFilter: filter.kind === 'trash' ? 'all' : typeFilter,
      sortBy: preferences.sortBy,
      sortDir: currentSortDir,
    });
  }, [activeBooks, trashedBooks, filter, typeFilter, searchQuery, preferences.sortBy, currentSortDir]);

  const sectionHeading = useMemo(() => {
    switch (filter.kind) {
      case 'favorites':
        return copy.favorites;
      case 'continue':
        return copy.continueReading;
      case 'trash':
        return copy.trash;
      case 'shelf':
        return filter.shelf;
      case 'tag':
        return `#${filter.tag}`;
      case 'all':
      default:
        return isHe ? 'הספרייה שלך' : 'Your Library';
    }
  }, [filter, copy, isHe]);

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

  const cycleTheme = () => {
    const idx = allThemes.findIndex((t) => t.id === activeTheme.id);
    const next = allThemes[(idx + 1) % allThemes.length];
    if (next) {
      updatePreferences({
        themeId: next.id,
        wallpaperId: next.recommendedWallpaper || preferences.wallpaperId,
      });
    }
  };

  const toggleLightDark = () => {
    const targetId = activeTheme.tokens.isDark ? 'liquid-frost' : 'obsidian-glass';
    const target = allThemes.find((t) => t.id === targetId);
    if (target) {
      updatePreferences({
        themeId: target.id,
        wallpaperId: target.recommendedWallpaper || preferences.wallpaperId,
        wallpaperDim: target.tokens.isDark ? 18 : 10,
      });
    }
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files?.length) {
      await importFiles(e.dataTransfer.files);
    }
  };

  const calcActive = calculatorWindow.open && !calculatorWindow.minimized;
  const isFilteredView = filter.kind !== 'all' || Boolean(searchQuery.trim());

  const quickTools = [
    ...BUILTIN_REFERENCES.map((refItem, idx) => {
      const fullLabel = isHe ? refItem.titleHe : refItem.titleEn;
      const shortLabel =
        refItem.catalogId === 'BUILTIN_FORMULAS'
          ? isHe
            ? 'נוסחאות'
            : 'Formulas'
          : refItem.catalogId === 'BUILTIN_GEOMETRY'
            ? isHe
              ? 'גיאומטריה'
              : 'Geometry'
            : fullLabel;
      const Icon = REF_ICONS[idx % REF_ICONS.length];
      return {
        id: refItem.catalogId,
        label: shortLabel,
        fullLabel,
        meta: copy.pdfBadge,
        Icon,
        onClick: () => onOpenBuiltinReference(refItem.catalogId, refItem.url, fullLabel),
      };
    }),
    {
      id: 'tiktek',
      label: copy.tiktek,
      fullLabel: copy.tiktek,
      meta: 'tiktek.com',
      Icon: ExternalLink,
      onClick: () =>
        setBuiltinRefModal({
          url: TIKTEK_BASE_URL,
          title: copy.tiktek,
          isExternalWeb: true,
        }),
    },
    {
      id: 'calculator',
      label: isHe ? 'מחשבון' : 'Calculator',
      fullLabel: copy.calculator,
      meta: 'fx-991ES',
      Icon: Calculator,
      onClick: () => openCalculator(),
    },
  ];

  return (
    <div
      className="relative flex-1 flex flex-col"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setIsDragging(false);
        }
      }}
      onDrop={handleDrop}
    >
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

      {/* Full-Screen Refractive Drag & Drop Overlay */}
      <AnimatePresence>
        {isDragging && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xl p-6 pointer-events-none"
            aria-live="polite"
          >
            <div className="lg-optical-panel rounded-[36px] max-w-md w-full border-2 border-dashed border-white/75 p-12 text-center">
              <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-white text-[var(--accent-primary)] flex items-center justify-center shadow-[0_0_28px_rgba(255,255,255,0.45)]">
                <Upload className="w-7 h-7" />
              </div>
              <p className="font-display text-xl font-bold text-white">{copy.dropFilesOverlay}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Fluid Workspace Container (Adapts cleanly across mobile, 4:3, 16:9, and ultrawide) */}
      <div className="mx-auto w-full max-w-[2160px] flex-1 flex flex-col px-3 sm:px-6 lg:px-8 xl:px-10 pt-20 sm:pt-24 pb-28 lg:pb-14 space-y-4 sm:space-y-8">
        {/* ══════════════════════════════════════════════════════════════
            1. COMPACT LAUNCH STRIP (Resume / Add Document + Quick Study Tools)
               Keeps books front-and-center right above the fold on every aspect ratio.
           ══════════════════════════════════════════════════════════════ */}
        {!isFilteredView && (
          <section
            aria-label={isHe ? 'גישה מהירה' : 'Quick launch'}
            className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.55fr)_minmax(310px,1fr)] gap-2.5 sm:gap-4 items-stretch"
          >
            {continueBook ? (() => {
              const pct = computeReadingPercent(continueBook.progressPage, continueBook.pageCount);
              const minsLeft = estimateReadingMinutes(continueBook.progressPage, continueBook.pageCount);
              const bookTitle = continueBook.displayName || continueBook.title;
              const metaLine = [
                continueBook.contentType === 'docx' ? copy.docxBadge : copy.pdfBadge,
                copy.resumePage(continueBook.progressPage, continueBook.pageCount),
                continueBook.pageCount > 0 ? copy.minutesLeft(minsLeft) : '',
              ]
                .filter(Boolean)
                .join(' · ');

              return (
                <LiquidSurface
                  variant="panel"
                  className="rounded-[24px] sm:rounded-[30px] p-3.5 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 min-w-0"
                >
                  <div className="flex items-center gap-3.5 sm:gap-4 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => typeof continueBook.id === 'number' && openBookReader(continueBook.id)}
                      aria-label={`${copy.openBook}: ${bookTitle}`}
                      className="w-14 h-[74px] sm:w-16 sm:h-[86px] rounded-[14px] overflow-hidden border border-white/25 shrink-0 shadow-md cursor-pointer transition-transform hover:scale-[1.03]"
                    >
                      <BookThumb
                        bookId={continueBook.id}
                        contentType={continueBook.contentType}
                        title={bookTitle}
                        compact
                      />
                    </button>
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <p className="text-[11.5px] font-semibold text-[var(--text-muted)]">
                        {copy.continueReading}
                      </p>
                      <h1 className="font-display text-lg sm:text-xl xl:text-2xl font-bold leading-tight truncate text-[var(--text-primary)]">
                        {bookTitle}
                      </h1>
                      <p className="text-xs tabular-nums truncate text-[var(--text-secondary)]">
                        {metaLine}
                      </p>
                      <div className="flex items-center gap-2.5 max-w-sm pt-0.5">
                        <div className="flex-1 lg-slider-track h-2">
                          <div className="lg-slider-fill" style={{ width: `${pct}%` }} />
                        </div>
                        <span className="font-mono-num text-[11px] font-semibold tabular-nums text-[var(--text-primary)]">
                          {pct}%
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <motion.button
                      whileHover={{ scale: 1.03 }}
                      whileTap={{ scale: 0.96 }}
                      transition={LIQUID_SPRING}
                      type="button"
                      onClick={() => typeof continueBook.id === 'number' && openBookReader(continueBook.id)}
                      className="glass-tile-primary flex-1 sm:flex-initial h-10.5 rounded-full px-5 inline-flex items-center justify-center gap-2 text-sm cursor-pointer whitespace-nowrap"
                    >
                      <BookOpen className="w-4 h-4 shrink-0" />
                      <span>{copy.openBook}</span>
                    </motion.button>
                    <button
                      type="button"
                      disabled={isImporting}
                      onClick={() => fileInputRef.current?.click()}
                      aria-label={copy.addDocument}
                      title={copy.addDocument}
                      className="lg-optical-pill h-10 sm:h-10.5 rounded-full px-3.5 sm:px-4 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[var(--text-primary)] cursor-pointer hover:bg-white/20 transition-colors whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4 shrink-0" />
                      <span className="hidden xl:inline">{copy.addDocument}</span>
                    </button>
                  </div>
                </LiquidSurface>
              );
            })() : (
              <LiquidSurface
                variant="panel"
                className="rounded-[26px] sm:rounded-[30px] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-w-0"
              >
                <div className="min-w-0 space-y-1.5 max-w-xl">
                  <p className="text-[11.5px] font-semibold text-[var(--text-muted)]">
                    {isHe ? 'ספריית לימוד · PDF ו-Word' : 'Personal PDF & Word Library'}
                  </p>
                  <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)] text-balance">
                    {isHe ? 'כל הספרים שלך, בלחיצה אחת.' : 'Your books, ready to open.'}
                  </h1>
                  <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                    {isHe
                      ? 'הוסף מסמכים או גרור אותם לכאן כדי לקרוא, לשרטט ולחשב זה לצד זה.'
                      : 'Add or drop documents here to read, annotate, and calculate side by side.'}
                  </p>
                </div>
                <motion.button
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.96 }}
                  transition={LIQUID_SPRING}
                  type="button"
                  disabled={isImporting}
                  onClick={() => fileInputRef.current?.click()}
                  className="glass-tile-primary h-11 rounded-full px-6 inline-flex items-center justify-center gap-2 text-sm cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <Upload className="w-4 h-4 shrink-0" />
                  <span>{copy.addDocument}</span>
                </motion.button>
              </LiquidSurface>
            )}

            {/* Compact 2×2 Quick Study Tools Panel */}
            <LiquidSurface
              variant="panel"
              className="rounded-[24px] sm:rounded-[30px] p-2.5 sm:p-3.5 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-1.5 sm:gap-2"
            >
              {quickTools.map((tool) => {
                const ToolIcon = tool.Icon;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    title={tool.fullLabel}
                    aria-label={tool.fullLabel}
                    onClick={tool.onClick}
                    className="group flex items-center gap-2 sm:gap-2.5 px-2.5 sm:px-3 py-2 sm:py-2.5 rounded-[16px] sm:rounded-[18px] text-start cursor-pointer hover:bg-white/15 transition-colors min-h-[42px] sm:min-h-[48px] min-w-0"
                  >
                    <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-white text-[var(--accent-primary)] flex items-center justify-center shrink-0 shadow-sm transition-transform group-hover:scale-105">
                      <ToolIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" strokeWidth={2} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-[12.5px] font-semibold leading-tight line-clamp-1 text-[var(--text-primary)]">
                        {tool.label}
                      </div>
                      <div className="hidden sm:block text-[10.5px] font-mono-num truncate text-[var(--text-muted)]">
                        {tool.meta}
                      </div>
                    </div>
                  </button>
                );
              })}
            </LiquidSurface>
          </section>
        )}

        {/* ══════════════════════════════════════════════════════════════
            2. PRIMARY LIBRARY CATALOG (Front & Center, Fluid Grid)
           ══════════════════════════════════════════════════════════════ */}
        <section className="relative z-20 space-y-4 sm:space-y-5 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-baseline gap-2.5 min-w-0">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)] truncate">
                {sectionHeading}
              </h2>
              <span className="text-xs sm:text-sm font-mono-num tabular-nums text-[var(--text-muted)] whitespace-nowrap">
                {copy.booksCount(filteredBooks.length)}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {filter.kind === 'trash' && trashedBooks.length > 0 && (
                <button
                  type="button"
                  onClick={() => setConfirmEmptyTrashOpen(true)}
                  className="glass-tile rounded-full inline-flex items-center gap-1.5 px-4 h-9.5 text-xs font-semibold text-red-400 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{copy.emptyTrashBtn}</span>
                </button>
              )}

              {customToolbarButtons.map((btn) => (
                <CustomButtonView
                  key={btn.id}
                  label={isHe ? btn.labelHe : btn.labelEn}
                  icon={btn.icon}
                  bgColor={btn.bgColor}
                  textColor={btn.textColor}
                  borderColor={btn.borderColor}
                  size={btn.size}
                  shape={btn.shape}
                  shortcut={btn.shortcut}
                  onClick={() => executeSafeAction(btn.action)}
                />
              ))}
            </div>
          </div>

          {/* Search, Type Filter, Sort Field + Direction & View Mode Toolbar */}
          {(activeBooks.length > 0 || searchQuery.trim() || filter.kind === 'trash') && (
            <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
              <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[200px]">
                <div className="relative flex-1 min-w-[160px] max-w-xs">
                  <Search className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none text-[var(--text-muted)]" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={copy.searchPlaceholder}
                    aria-label={copy.searchPlaceholder}
                    className="glass-input rounded-full w-full ps-10 pe-4 py-2 text-[13.5px] h-10"
                  />
                </div>

                {activeBooks.length > 0 && filter.kind !== 'trash' && (
                  <div className="glass-segmented rounded-[20px] sm:rounded-full inline-flex flex-wrap items-center gap-0.5 text-xs max-w-full">
                    {(
                      [
                        { id: 'all', label: copy.filterAll },
                        { id: 'reading', label: copy.filterReading },
                        { id: 'pdf', label: copy.filterPdf },
                        { id: 'docx', label: copy.filterDocx },
                      ] as const
                    ).map((item) => {
                      const active = typeFilter === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setTypeFilter(item.id)}
                          aria-pressed={active}
                          className={`relative px-3.5 h-8 rounded-full font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                            active
                              ? 'text-[var(--accent-primary)]'
                              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="libraryTypeFilterActive"
                              transition={LIQUID_SPRING}
                              className="absolute inset-0 rounded-full bg-white shadow-sm"
                            />
                          )}
                          <span className="relative z-10">{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2">
                <div className="lg-optical-pill rounded-full inline-flex items-center gap-1.5 px-3 h-10">
                  <ArrowUpDown className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
                  <select
                    value={preferences.sortBy}
                    onChange={(e) => handleSortByChange(e.target.value as SortBy)}
                    aria-label={isHe ? 'מיון' : 'Sort'}
                    className="bg-transparent text-xs font-semibold py-1 focus:outline-none cursor-pointer text-[var(--text-primary)]"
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
                  className="lg-optical-pill w-10 h-10 rounded-full flex items-center justify-center cursor-pointer text-[var(--text-primary)] hover:bg-white/20 transition-colors"
                >
                  {currentSortDir === 'asc' ? (
                    <ArrowUp className="w-4 h-4" />
                  ) : (
                    <ArrowDown className="w-4 h-4" />
                  )}
                </button>

                <div className="glass-segmented rounded-full inline-flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => updatePreferences({ viewMode: 'grid' })}
                    aria-label={copy.gridView}
                    aria-pressed={preferences.viewMode === 'grid'}
                    className={`w-9 h-8 flex items-center justify-center rounded-full transition-all cursor-pointer ${
                      preferences.viewMode === 'grid' ? 'lg-seg-active' : 'text-[var(--text-muted)]'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => updatePreferences({ viewMode: 'list' })}
                    aria-label={copy.listView}
                    aria-pressed={preferences.viewMode === 'list'}
                    className={`w-9 h-8 flex items-center justify-center rounded-full transition-all cursor-pointer ${
                      preferences.viewMode === 'list' ? 'lg-seg-active' : 'text-[var(--text-muted)]'
                    }`}
                  >
                    <List className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Library Content Grid / List */}
          {isLoadingLibrary ? (
            <div className={FLUID_BOOK_GRID_CLASS}>
              {[1, 2, 3, 4, 5, 6].map((idx) => (
                <div key={idx} className="glass-card aspect-[3/4] animate-pulse opacity-60" />
              ))}
            </div>
          ) : filteredBooks.length === 0 ? (
            <div className="py-4">
              <div className="lg-empty-state text-center flex flex-col items-center">
                <div className="w-13 h-13 rounded-full mb-4 bg-white text-[var(--accent-primary)] flex items-center justify-center shadow-[0_0_24px_rgba(255,255,255,0.35)]">
                  <FilePlus2 className="w-6 h-6" strokeWidth={2} />
                </div>
                <h3 className="font-display text-lg sm:text-xl font-bold text-[var(--text-primary)]">
                  {filter.kind === 'trash'
                    ? copy.emptyTrashTitle
                    : activeBooks.length === 0
                      ? copy.emptyLibraryTitle
                      : copy.emptyFilterTitle}
                </h3>
                <p className="text-[13.5px] mt-1.5 max-w-sm leading-relaxed text-[var(--text-secondary)]">
                  {filter.kind === 'trash'
                    ? copy.emptyTrashDesc
                    : activeBooks.length === 0
                      ? copy.emptyLibraryDesc
                      : copy.emptyFilterDesc}
                </p>
                {filter.kind !== 'trash' && (
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      disabled={isImporting}
                      onClick={() => fileInputRef.current?.click()}
                      className="glass-tile-primary rounded-full inline-flex items-center gap-2 px-6 h-10.5 text-sm cursor-pointer"
                    >
                      <Upload className="w-4 h-4" />
                      <span>{copy.addDocument}</span>
                    </button>
                    {(filter.kind !== 'all' || searchQuery || typeFilter !== 'all') && (
                      <button
                        type="button"
                        onClick={() => {
                          setFilter({ kind: 'all' });
                          setTypeFilter('all');
                          setSearchQuery('');
                        }}
                        className="lg-optical-pill rounded-full inline-flex items-center px-5 h-10.5 text-sm font-semibold cursor-pointer text-[var(--text-primary)]"
                      >
                        {copy.clearFilter}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          ) : preferences.viewMode === 'list' ? (
            <div className="lg-grouped-list overflow-visible">
              {filteredBooks.map((book) => (
                <BookCard
                  key={book.id ?? book.contentHash}
                  book={book}
                  viewMode="list"
                  isTrashView={filter.kind === 'trash'}
                  onOpen={(b) => typeof b.id === 'number' && openBookReader(b.id)}
                  onRequestRename={(b) => {
                    setRenameTarget(b);
                    setRenameDraft(b.displayName || b.title);
                  }}
                  onRequestTags={(b) => {
                    setTagsTarget(b);
                    setTagsDraft(b.tags.join(', '));
                  }}
                />
              ))}
            </div>
          ) : (
            <div className={FLUID_BOOK_GRID_CLASS} data-testid="library-book-grid">
              {filteredBooks.map((book) => (
                <BookCard
                  key={book.id ?? book.contentHash}
                  book={book}
                  viewMode="grid"
                  isTrashView={filter.kind === 'trash'}
                  onOpen={(b) => typeof b.id === 'number' && openBookReader(b.id)}
                  onRequestRename={(b) => {
                    setRenameTarget(b);
                    setRenameDraft(b.displayName || b.title);
                  }}
                  onRequestTags={(b) => {
                    setTagsTarget(b);
                    setTagsDraft(b.tags.join(', '));
                  }}
                />
              ))}
            </div>
          )}
        </section>

        {/* ══════════════════════════════════════════════════════════════
            3. COMPACT ATMOSPHERE & QUICK DISPLAY CONTROLS (Below Books!)
           ══════════════════════════════════════════════════════════════ */}
        {!isFilteredView && (
          <CinemaReveal className="pt-4 border-t border-[var(--separator)]">
            <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.45fr)_minmax(340px,1fr)] gap-5 items-stretch">
              {/* Live Backdrops Strip */}
              <div className="space-y-3 min-w-0 flex flex-col justify-between">
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight text-[var(--text-primary)]">
                      {isHe ? 'אווירה ורקעים' : 'Atmosphere'}
                    </h2>
                    <p className="text-xs text-[var(--text-muted)]">
                      {isHe ? 'החלף רקע בלחיצה אחת' : 'Switch backdrop instantly'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRoute({ view: 'settings', tab: 'appearance' })}
                    className="lg-optical-pill h-8.5 px-4 rounded-full text-xs font-semibold text-[var(--text-primary)] cursor-pointer hover:bg-white/20 shrink-0 whitespace-nowrap"
                  >
                    {copy.viewAll}
                  </button>
                </div>

                <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1 -mx-3 px-3 sm:mx-0 sm:px-0">
                  {BUNDLED_WALLPAPERS.slice(0, 10).map((fileName) => {
                    const path = `./wallpapers/${fileName}`;
                    const active = preferences.wallpaperId === path;
                    const isLightWp = fileName.includes('Light') || fileName.includes('Monochrome');
                    return (
                      <button
                        key={fileName}
                        type="button"
                        onClick={() =>
                          updatePreferences({
                            wallpaperId: path,
                            wallpaperAssetId: undefined,
                            themeId: isLightWp ? 'liquid-frost' : 'obsidian-glass',
                            wallpaperDim: isLightWp ? 10 : 18,
                          })
                        }
                        className={`group relative w-40 sm:w-44 h-24 sm:h-26 rounded-[20px] overflow-hidden shrink-0 cursor-pointer border-2 transition-all ${
                          active
                            ? 'border-white shadow-[0_0_20px_rgba(255,255,255,0.4)] scale-[1.02]'
                            : 'border-white/25 hover:border-white/70'
                        }`}
                      >
                        <img
                          src={encodeURI(getWallpaperThumbPath(path))}
                          alt={stripWallpaperExtension(fileName)}
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                        <span className="absolute bottom-2 start-2.5 end-2.5 text-start text-[11px] font-semibold text-white truncate">
                          {stripWallpaperExtension(fileName)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Compact Quick Display & Utility Deck */}
              <LiquidSurface
                variant="panel"
                className="rounded-[26px] p-4 space-y-3 flex flex-col justify-between"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <LiquidFocusPill
                    active
                    icon={<Palette className="w-4 h-4" strokeWidth={2.2} />}
                    title={isHe ? activeTheme.nameHe : activeTheme.nameEn}
                    subtitle={isHe ? 'ערכת זכוכית' : 'Theme'}
                    onClick={cycleTheme}
                  />
                  <LiquidFocusPill
                    active={preferences.glassIntensity === 'clear'}
                    icon={<Sparkles className="w-4 h-4" strokeWidth={2.1} />}
                    title={
                      preferences.glassIntensity === 'clear'
                        ? isHe
                          ? 'זכוכית שקופה'
                          : 'Clear Glass'
                        : isHe
                          ? 'זכוכית חלבית'
                          : 'Frosted Glass'
                    }
                    subtitle={isHe ? 'סגנון משטח' : 'Surface Style'}
                    onClick={() =>
                      updatePreferences({
                        glassIntensity:
                          preferences.glassIntensity === 'clear' ? 'frosted' : 'clear',
                      })
                    }
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <LiquidSlider
                    label={isHe ? 'טשטוש כפתורים' : 'Button Blur'}
                    valueLabel={`${preferences.buttonBlur}px`}
                    value={preferences.buttonBlur}
                    min={0}
                    max={40}
                    startIcon={<Sparkles className="w-3.5 h-3.5" />}
                    endIcon={<Sun className="w-3.5 h-3.5" />}
                    onChange={(v) => updatePreferences({ buttonBlur: v })}
                  />
                  <LiquidSlider
                    label={isHe ? 'החשכת כפתורים' : 'Button Dim'}
                    valueLabel={`${preferences.buttonDim}%`}
                    value={preferences.buttonDim}
                    min={0}
                    max={85}
                    startIcon={<Contrast className="w-3.5 h-3.5" />}
                    endIcon={<Moon className="w-3.5 h-3.5" />}
                    onChange={(v) => updatePreferences({ buttonDim: v })}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <div className="flex items-center gap-1.5">
                    <LiquidOrb
                      size="sm"
                      active={!activeTheme.tokens.isDark}
                      label={isHe ? 'בהיר / כהה' : 'Light / Dark'}
                      onClick={toggleLightDark}
                      className="h-9.5 w-9.5"
                    >
                      {activeTheme.tokens.isDark ? (
                        <Moon className="w-4 h-4" />
                      ) : (
                        <Sun className="w-4 h-4" />
                      )}
                    </LiquidOrb>
                    <LiquidOrb
                      size="sm"
                      label={copy.languageLabel}
                      onClick={toggleLanguage}
                      className="h-9.5 w-9.5"
                    >
                      <Languages className="w-4 h-4" />
                    </LiquidOrb>
                    <LiquidOrb
                      size="sm"
                      active={calcActive}
                      label={copy.calculator}
                      onClick={toggleCalculator}
                      className="h-9.5 w-9.5"
                    >
                      <Calculator className="w-4 h-4" />
                    </LiquidOrb>
                    <LiquidOrb
                      size="sm"
                      label={copy.shortcutsTitle}
                      onClick={() => setShortcutsModalOpen(true)}
                      className="h-9.5 w-9.5"
                    >
                      <Keyboard className="w-4 h-4" />
                    </LiquidOrb>
                  </div>

                  <button
                    type="button"
                    onClick={() => setRoute({ view: 'settings', tab: 'buttons' })}
                    className="lg-optical-pill h-9 px-4 rounded-full text-xs font-semibold text-[var(--text-primary)] cursor-pointer hover:bg-white/20 inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <span>{isHe ? 'עריכת כפתורים' : 'Edit Controls'}</span>
                    <ForwardArrow className="w-3.5 h-3.5" />
                  </button>
                </div>
              </LiquidSurface>
            </div>
          </CinemaReveal>
        )}

        {/* ══════════════════════════════════════════════════════════════
            4. CLEAN MINIMAL FOOTER
           ══════════════════════════════════════════════════════════════ */}
        <footer className="border-t border-[var(--separator)] pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[var(--text-muted)]">
          <div className="font-display font-bold tracking-[0.08em] uppercase text-[var(--text-primary)]">
            {copy.appName}
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => setRoute({ view: 'settings', tab: 'appearance' })}
              className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              {copy.settings}
            </button>
            <button
              type="button"
              onClick={() => setRoute({ view: 'settings', tab: 'buttons' })}
              className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              {isHe ? 'עורך כפתורים' : 'Button Editor'}
            </button>
            <button
              type="button"
              onClick={() => openCalculator()}
              className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              {copy.calculator}
            </button>
            <button
              type="button"
              onClick={() => setRoute({ view: 'settings', tab: 'storage' })}
              className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              {isHe ? 'אחסון' : 'Storage'}
            </button>
            <button
              type="button"
              onClick={() => setRoute({ view: 'settings', tab: 'backup' })}
              className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              {isHe ? 'גיבוי' : 'Backup'}
            </button>
            <button
              type="button"
              onClick={() => setShortcutsModalOpen(true)}
              className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              {copy.shortcutsTitle}
            </button>
          </div>
        </footer>
      </div>

      {/* Confirm Empty Trash Modal */}
      <ModalDialog
        open={confirmEmptyTrashOpen}
        title={copy.emptyTrashBtn}
        onClose={() => setConfirmEmptyTrashOpen(false)}
      >
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
            {copy.emptyTrashConfirm}
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmEmptyTrashOpen(false)}
              className="glass-tile rounded-full px-4 h-10 text-sm font-medium cursor-pointer"
            >
              {copy.cancel}
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmEmptyTrashOpen(false);
                void emptyTrash();
              }}
              className="rounded-full px-5 h-10 text-sm font-semibold bg-red-600 text-white cursor-pointer hover:brightness-110 transition"
            >
              {copy.confirm}
            </button>
          </div>
        </div>
      </ModalDialog>

      {/* Rename Modal */}
      <ModalDialog
        open={Boolean(renameTarget)}
        title={copy.rename}
        onClose={() => setRenameTarget(null)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (renameTarget && typeof renameTarget.id === 'number') {
              void renameBook(renameTarget.id, renameDraft);
            }
            setRenameTarget(null);
          }}
          className="space-y-4"
        >
          <input
            type="text"
            value={renameDraft}
            onChange={(e) => setRenameDraft(e.target.value)}
            maxLength={160}
            required
            autoFocus
            className="glass-input w-full px-4 py-2.5 text-sm min-h-[44px]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRenameTarget(null)}
              className="glass-tile rounded-full px-4 h-10 text-sm font-medium cursor-pointer"
            >
              {copy.cancel}
            </button>
            <button
              type="submit"
              className="glass-tile-primary rounded-full px-5 h-10 text-sm cursor-pointer"
            >
              {copy.save}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Edit Tags Modal */}
      <ModalDialog
        open={Boolean(tagsTarget)}
        title={copy.editTags}
        onClose={() => setTagsTarget(null)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (tagsTarget && typeof tagsTarget.id === 'number') {
              const parsed = tagsDraft
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean);
              void updateTags(tagsTarget.id, parsed);
            }
            setTagsTarget(null);
          }}
          className="space-y-4"
        >
          <p className="text-xs text-[var(--text-secondary)]">{copy.tagsCommaHint}</p>
          <input
            type="text"
            value={tagsDraft}
            onChange={(e) => setTagsDraft(e.target.value)}
            maxLength={160}
            autoFocus
            className="glass-input w-full px-4 py-2.5 text-sm min-h-[44px]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setTagsTarget(null)}
              className="glass-tile rounded-full px-4 h-10 text-sm font-medium cursor-pointer"
            >
              {copy.cancel}
            </button>
            <button
              type="submit"
              className="glass-tile-primary rounded-full px-5 h-10 text-sm cursor-pointer"
            >
              {copy.save}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
};
