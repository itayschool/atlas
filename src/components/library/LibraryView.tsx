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
import { computeReadingPercent } from '../../services/readerUtils';
import { getWallpaperThumbPath, stripWallpaperExtension } from '../../services/wallpaperUtils';
import type { BookMeta, SortBy } from '../../types/library';
import {
  CINEMA_EASE,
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

// Scales generously across mobile, tablet, 4:3, 16:9, and ultrawide displays
const FLUID_BOOK_GRID_CLASS =
  'grid grid-cols-[repeat(auto-fill,minmax(clamp(165px,16.5vw,256px),1fr))] gap-4 sm:gap-5 lg:gap-6';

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
  const calm = preferences.reduceMotion || preferences.simpleMode;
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

    if (filter.kind === 'tag') {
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
      case 'trash':
        return copy.trash;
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
  const showEmptyFilterState = filteredBooks.length === 0 && isFilteredView;

  const quickTools = [
    ...BUILTIN_REFERENCES.map((refItem, idx) => {
      const fullLabel = isHe ? refItem.titleHe : refItem.titleEn;
      const shortLabel =
        refItem.catalogId === 'BUILTIN_FORMULAS'
          ? isHe
            ? 'דף נוסחאות'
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
        meta: isHe ? 'מסמך עזר · PDF' : 'Reference · PDF',
        Icon,
        onClick: () => onOpenBuiltinReference(refItem.catalogId, refItem.url, fullLabel),
      };
    }),
    {
      id: 'tiktek',
      label: isHe ? 'טיק-טק' : 'Tiktek',
      fullLabel: copy.tiktek,
      meta: isHe ? 'פתרונות · tiktek.com' : 'Solutions · tiktek.com',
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
      label: isHe ? 'מחשבון מדעי' : 'Calculator',
      fullLabel: copy.calculator,
      meta: 'Casio fx-991ES',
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
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xl p-6 pointer-events-none"
            aria-live="polite"
          >
            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              transition={LIQUID_SPRING}
              className="lg-optical-panel rounded-[36px] max-w-md w-full border-2 border-dashed border-white/75 p-12 text-center"
            >
              <div className="w-18 h-18 mx-auto mb-5 rounded-full bg-white text-[var(--accent-primary)] flex items-center justify-center shadow-[0_0_32px_rgba(255,255,255,0.45)]">
                <Upload className="w-8 h-8" />
              </div>
              <p className="font-display text-2xl font-bold text-white">{copy.dropFilesOverlay}</p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Fluid Workspace Container — Generous proportions across every screen aspect ratio */}
      <div className="mx-auto w-full max-w-[1840px] flex-1 flex flex-col px-4 sm:px-8 lg:px-10 xl:px-12 pt-24 sm:pt-28 lg:pt-30 pb-28 lg:pb-12 space-y-6 sm:space-y-9 lg:space-y-10">
        {/* ══════════════════════════════════════════════════════════════
            1. GRAND ADAPTIVE HERO STAGE + 2x2 QUICK STUDY TOOLS
           ══════════════════════════════════════════════════════════════ */}
        {!isFilteredView && (
          <motion.section
            aria-label={isHe ? 'פתיחה מהירה' : 'Quick launch'}
            initial={calm ? { opacity: 1 } : { opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: CINEMA_EASE }}
            className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.45fr)_minmax(340px,1fr)] gap-3.5 sm:gap-5 lg:gap-6 items-stretch"
          >
            {continueBook ? (() => {
              const pct = computeReadingPercent(continueBook.progressPage, continueBook.pageCount);
              const bookTitle = continueBook.displayName || continueBook.title;

              return (
                <LiquidSurface
                  variant="panel"
                  className="rounded-[26px] sm:rounded-[34px] p-4 sm:p-7 lg:p-8 flex flex-col justify-center gap-4 sm:gap-5 min-w-0 sm:min-h-[248px] lg:min-h-[272px]"
                >
                  <div className="flex items-center gap-4 sm:gap-7 min-w-0">
                    <motion.button
                      type="button"
                      whileHover={calm ? undefined : { scale: 1.04, y: -3, rotate: isHe ? 1 : -1 }}
                      whileTap={calm ? undefined : { scale: 0.97 }}
                      transition={LIQUID_SPRING}
                      onClick={() => typeof continueBook.id === 'number' && openBookReader(continueBook.id)}
                      aria-label={`${copy.openBook}: ${bookTitle}`}
                      className="w-24 sm:w-32 lg:w-36 aspect-[3/4] rounded-[16px] sm:rounded-[20px] overflow-hidden border border-white/30 shrink-0 shadow-[0_22px_44px_-14px_rgba(0,0,0,0.55)] cursor-pointer"
                    >
                      <BookThumb
                        bookId={continueBook.id}
                        contentType={continueBook.contentType}
                        title={bookTitle}
                        coverUpdatedAt={continueBook.coverUpdatedAt}
                      />
                    </motion.button>

                    <div className="min-w-0 flex-1 space-y-3 sm:space-y-4">
                      <div className="space-y-1.5">
                        <span className="inline-block text-[11px] sm:text-xs font-semibold tracking-wider uppercase text-[var(--accent-primary)]">
                          {isHe ? 'המשך קריאה' : 'Continue Reading'}
                        </span>
                        <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold leading-tight line-clamp-2 text-[var(--text-primary)]">
                          {bookTitle}
                        </h1>
                      </div>

                      <div className="space-y-2 max-w-md">
                        <div className="flex items-center justify-between text-xs sm:text-[13px] font-mono-num tabular-nums text-[var(--text-secondary)]">
                          <span>{copy.resumePage(continueBook.progressPage, continueBook.pageCount)}</span>
                          <span className="font-semibold text-[var(--text-primary)]">{pct}%</span>
                        </div>
                        <div className="w-full lg-slider-track h-2.5">
                          <motion.div
                            initial={calm ? { width: `${pct}%` } : { width: 0 }}
                            animate={{ width: `${pct}%` }}
                            transition={{ duration: 0.75, delay: 0.15, ease: CINEMA_EASE }}
                            className="lg-slider-fill"
                          />
                        </div>
                      </div>

                      <div className="hidden sm:flex flex-wrap items-center gap-2.5 pt-1">
                        <motion.button
                          whileHover={calm ? undefined : { scale: 1.03 }}
                          whileTap={calm ? undefined : { scale: 0.96 }}
                          transition={LIQUID_SPRING}
                          type="button"
                          onClick={() => typeof continueBook.id === 'number' && openBookReader(continueBook.id)}
                          className="glass-tile-primary h-11 sm:h-12 rounded-full px-6 sm:px-7 inline-flex items-center justify-center gap-2 text-sm sm:text-[15px] font-semibold cursor-pointer whitespace-nowrap"
                        >
                          <BookOpen className="w-4 h-4 shrink-0" />
                          <span>{copy.openBook}</span>
                        </motion.button>
                        <motion.button
                          whileHover={calm ? undefined : { scale: 1.03 }}
                          whileTap={calm ? undefined : { scale: 0.96 }}
                          transition={LIQUID_SPRING}
                          type="button"
                          disabled={isImporting}
                          onClick={() => fileInputRef.current?.click()}
                          aria-label={copy.addDocument}
                          className="lg-optical-pill h-11 sm:h-12 px-5 rounded-full inline-flex items-center justify-center gap-2 text-sm font-semibold text-[var(--text-primary)] cursor-pointer hover:bg-white/20 transition-colors whitespace-nowrap"
                        >
                          <Plus className="w-4 h-4 shrink-0" />
                          <span>{copy.addDocument}</span>
                        </motion.button>
                      </div>
                    </div>
                  </div>
                  <div className="flex sm:hidden items-center gap-2 pt-0.5">
                    <motion.button
                      whileTap={calm ? undefined : { scale: 0.96 }}
                      type="button"
                      onClick={() => typeof continueBook.id === 'number' && openBookReader(continueBook.id)}
                      className="glass-tile-primary flex-1 h-10.5 rounded-full px-4 inline-flex items-center justify-center gap-2 text-sm font-semibold cursor-pointer whitespace-nowrap"
                    >
                      <BookOpen className="w-4 h-4 shrink-0" />
                      <span>{copy.openBook}</span>
                    </motion.button>
                    <motion.button
                      whileTap={calm ? undefined : { scale: 0.96 }}
                      type="button"
                      disabled={isImporting}
                      onClick={() => fileInputRef.current?.click()}
                      aria-label={copy.addDocument}
                      className="lg-optical-pill h-10.5 px-4 rounded-full inline-flex items-center justify-center gap-1.5 text-sm font-semibold text-[var(--text-primary)] cursor-pointer hover:bg-white/20 transition-colors whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-4 h-4 shrink-0" />
                      <span>{copy.addDocument}</span>
                    </motion.button>
                  </div>
                </LiquidSurface>
              );
            })() : (
              <LiquidSurface
                variant="panel"
                className="rounded-[28px] sm:rounded-[34px] p-7 sm:p-10 lg:p-12 flex flex-col justify-center gap-5 sm:gap-6 min-w-0 min-h-[260px] sm:min-h-[300px] lg:min-h-[330px]"
              >
                <div className="flex items-center gap-4">
                  <motion.img
                    src="./icons/app-icon.svg"
                    alt="Atlas"
                    draggable={false}
                    animate={
                      calm
                        ? undefined
                        : {
                            y: [0, -5, 0],
                          }
                    }
                    transition={
                      calm
                        ? undefined
                        : {
                            duration: 4.5,
                            repeat: Infinity,
                            ease: 'easeInOut',
                          }
                    }
                    className="w-15 h-15 sm:w-18 sm:h-18 rounded-[18px] sm:rounded-[22px] shadow-[0_18px_40px_-10px_rgba(59,130,246,0.5)] shrink-0"
                  />
                  <div className="min-w-0">
                    <span className="text-xs font-semibold tracking-[0.14em] uppercase text-[var(--accent-primary)] block">
                      {isHe ? 'ספריית לימוד מזכוכית' : 'Your Study Library'}
                    </span>
                    <h1 className="font-display text-2xl sm:text-4xl lg:text-[44px] font-bold tracking-tight leading-[1.1] text-[var(--text-primary)]">
                      {isHe ? 'כל הספרים שלך במקום אחד' : 'Every book, ready to read'}
                    </h1>
                  </div>
                </div>

                <p className="text-sm sm:text-base max-w-xl leading-relaxed text-[var(--text-secondary)]">
                  {copy.emptyLibraryDesc}
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <motion.button
                    whileHover={calm ? undefined : { scale: 1.03 }}
                    whileTap={calm ? undefined : { scale: 0.96 }}
                    transition={LIQUID_SPRING}
                    type="button"
                    disabled={isImporting}
                    onClick={() => fileInputRef.current?.click()}
                    className="glass-tile-primary h-12 sm:h-13 rounded-full px-7 sm:px-8 inline-flex items-center justify-center gap-2.5 text-sm sm:text-base font-semibold cursor-pointer whitespace-nowrap"
                  >
                    <Upload className="w-4.5 h-4.5" />
                    <span>{copy.addDocument}</span>
                  </motion.button>
                  <button
                    type="button"
                    onClick={() => setRoute({ view: 'settings', tab: 'appearance' })}
                    className="lg-optical-pill h-12 sm:h-13 rounded-full px-6 inline-flex items-center justify-center gap-2 text-sm font-semibold text-[var(--text-primary)] cursor-pointer hover:bg-white/20 transition-colors whitespace-nowrap"
                  >
                    <Palette className="w-4 h-4" />
                    <span>{isHe ? 'התאמה אישית' : 'Customize'}</span>
                  </button>
                </div>
              </LiquidSurface>
            )}

            {/* Spacious 2×2 Quick Study Tools Grid */}
            <div className="grid grid-cols-2 gap-3 sm:gap-4 h-full">
              {quickTools.map((tool, idx) => {
                const ToolIcon = tool.Icon;
                return (
                  <motion.button
                    key={tool.id}
                    type="button"
                    title={tool.fullLabel}
                    aria-label={tool.fullLabel}
                    onClick={tool.onClick}
                    initial={calm ? { opacity: 1 } : { opacity: 0, y: 16, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    whileHover={calm ? undefined : { y: -4, scale: 1.02 }}
                    whileTap={calm ? undefined : { scale: 0.97 }}
                    transition={
                      calm
                        ? { duration: 0.1 }
                        : { ...LIQUID_SPRING, delay: 0.06 + idx * 0.045 }
                    }
                    className="group glass-card lg-glare-host rounded-[20px] sm:rounded-[28px] p-3.5 sm:p-5 lg:p-6 flex flex-col justify-between gap-2.5 sm:gap-4 text-start cursor-pointer min-h-[96px] sm:min-h-[132px] min-w-0"
                  >
                    <div className="flex items-start justify-between gap-2 w-full">
                      <span className="w-9.5 h-9.5 sm:w-13 sm:h-13 rounded-xl sm:rounded-2xl bg-white text-[var(--accent-primary)] flex items-center justify-center shrink-0 shadow-[0_8px_22px_-6px_rgba(255,255,255,0.45)] transition-transform duration-300 group-hover:scale-108">
                        <ToolIcon className="w-4.5 h-4.5 sm:w-6 sm:h-6" strokeWidth={2.1} />
                      </span>
                      <ForwardArrow className="w-4 h-4 text-[var(--text-muted)] opacity-60 transition-all duration-300 group-hover:opacity-100 group-hover:text-[var(--text-primary)] group-hover:-translate-x-0.5 ltr:group-hover:translate-x-0.5" />
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <span className="block font-display text-sm sm:text-base lg:text-[17px] font-bold leading-snug truncate text-[var(--text-primary)]">
                        {tool.label}
                      </span>
                      <span className="block text-[11px] sm:text-xs truncate text-[var(--text-muted)]">
                        {tool.meta}
                      </span>
                    </div>
                    <span aria-hidden="true" className="lg-specular-glare" />
                  </motion.button>
                );
              })}
            </div>
          </motion.section>
        )}

        {/* ══════════════════════════════════════════════════════════════
            2. LIBRARY SHELF (Large Fluid Grid + Search/Filter/Sort Bar)
           ══════════════════════════════════════════════════════════════ */}
        {(activeBooks.length > 0 || isFilteredView || isLoadingLibrary) && (
          <section className="relative z-20 space-y-4 sm:space-y-5 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-baseline gap-2.5 min-w-0">
                <h2 className="font-display text-xl sm:text-2xl lg:text-[28px] font-bold tracking-tight text-[var(--text-primary)] truncate">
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
                    className="glass-tile rounded-full inline-flex items-center gap-1.5 px-4 h-10 text-xs font-semibold text-red-400 cursor-pointer"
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
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[220px]">
                  <div className="relative flex-1 min-w-[180px] max-w-sm">
                    <Search className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-4 pointer-events-none text-[var(--text-muted)]" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={copy.searchPlaceholder}
                      aria-label={copy.searchPlaceholder}
                      className="glass-input rounded-full w-full ps-11 pe-4 py-2 text-sm h-11"
                    />
                  </div>

                  {activeBooks.length > 0 && filter.kind !== 'trash' && (
                    <div className="glass-segmented rounded-[20px] sm:rounded-full inline-flex flex-wrap items-center gap-0.5 text-xs sm:text-[13px] max-w-full p-1">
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
                            className={`relative px-3.5 h-8.5 rounded-full font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                              active
                                ? 'lg-active-pill-host text-[var(--accent-primary)]'
                                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            {active && (
                              <motion.span
                                layoutId="libraryTypeFilterActive"
                                transition={LIQUID_SPRING}
                                className="lg-active-pill-bg absolute inset-0 rounded-full bg-white shadow-sm"
                              />
                            )}
                            <span className="relative z-10">{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <div className="lg-optical-pill rounded-full inline-flex items-center gap-1.5 px-3.5 h-11">
                    <ArrowUpDown className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
                    <select
                      value={preferences.sortBy}
                      onChange={(e) => handleSortByChange(e.target.value as SortBy)}
                      aria-label={isHe ? 'מיון' : 'Sort'}
                      className="bg-transparent text-xs sm:text-[13px] font-semibold py-1 focus:outline-none cursor-pointer text-[var(--text-primary)]"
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

                  <motion.button
                    whileTap={calm ? undefined : { scale: 0.9 }}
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
                    className="lg-optical-pill w-11 h-11 rounded-full flex items-center justify-center cursor-pointer text-[var(--text-primary)] hover:bg-white/20 transition-colors"
                  >
                    {currentSortDir === 'asc' ? (
                      <ArrowUp className="w-4 h-4" />
                    ) : (
                      <ArrowDown className="w-4 h-4" />
                    )}
                  </motion.button>

                  <div className="glass-segmented rounded-full inline-flex items-center gap-0.5 p-1">
                    <button
                      type="button"
                      onClick={() => updatePreferences({ viewMode: 'grid' })}
                      aria-label={copy.gridView}
                      aria-pressed={preferences.viewMode === 'grid'}
                      className={`w-9.5 h-8.5 flex items-center justify-center rounded-full transition-all cursor-pointer ${
                        preferences.viewMode === 'grid' ? 'lg-seg-active' : 'text-[var(--text-muted)]'
                      }`}
                    >
                      <LayoutGrid className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => updatePreferences({ viewMode: 'list' })}
                      aria-label={copy.listView}
                      aria-pressed={preferences.viewMode === 'list'}
                      className={`w-9.5 h-8.5 flex items-center justify-center rounded-full transition-all cursor-pointer ${
                        preferences.viewMode === 'list' ? 'lg-seg-active' : 'text-[var(--text-muted)]'
                      }`}
                    >
                      <List className="w-4 h-4" />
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
            ) : showEmptyFilterState ? (
              <div className="py-6">
                <div className="lg-empty-state text-center flex flex-col items-center">
                  <div className="w-14 h-14 rounded-full mb-4 bg-white text-[var(--accent-primary)] flex items-center justify-center shadow-[0_0_24px_rgba(255,255,255,0.35)]">
                    <FilePlus2 className="w-6.5 h-6.5" strokeWidth={2} />
                  </div>
                  <h3 className="font-display text-xl font-bold text-[var(--text-primary)]">
                    {filter.kind === 'trash' ? copy.emptyTrashTitle : copy.emptyFilterTitle}
                  </h3>
                  <p className="text-sm mt-1.5 max-w-sm leading-relaxed text-[var(--text-secondary)]">
                    {filter.kind === 'trash' ? copy.emptyTrashDesc : copy.emptyFilterDesc}
                  </p>
                  {filter.kind !== 'trash' && (
                    <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setFilter({ kind: 'all' });
                          setTypeFilter('all');
                          setSearchQuery('');
                        }}
                        className="lg-optical-pill rounded-full inline-flex items-center px-6 h-11 text-sm font-semibold cursor-pointer text-[var(--text-primary)]"
                      >
                        {copy.clearFilter}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ) : preferences.viewMode === 'list' ? (
              <motion.div
                layout={!calm}
                className="lg-grouped-list lg-allow-overflow rounded-[24px]"
              >
                {filteredBooks.map((book, idx) => (
                  <BookCard
                    key={book.id ?? book.contentHash}
                    book={book}
                    index={idx}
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
              </motion.div>
            ) : (
              <motion.div
                layout={!calm}
                className={FLUID_BOOK_GRID_CLASS}
                data-testid="library-book-grid"
              >
                {filteredBooks.map((book, idx) => (
                  <BookCard
                    key={book.id ?? book.contentHash}
                    book={book}
                    index={idx}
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
              </motion.div>
            )}
          </section>
        )}

        {/* ══════════════════════════════════════════════════════════════
            3. SPACIOUS ATMOSPHERE & DISPLAY CONTROL DECK
           ══════════════════════════════════════════════════════════════ */}
        {!isFilteredView && !preferences.simpleMode && (
          <CinemaReveal className="pt-6 border-t border-[var(--separator)]">
            <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.4fr)_minmax(380px,1fr)] gap-6 lg:gap-7 items-stretch">
              {/* Live Backdrops Showcase */}
              <LiquidSurface
                variant="panel"
                className="rounded-[28px] sm:rounded-[32px] p-5 sm:p-6 space-y-4 min-w-0 flex flex-col justify-between"
              >
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                      {isHe ? 'אווירה ורקעים' : 'Atmosphere'}
                    </h2>
                    <p className="text-xs sm:text-sm text-[var(--text-muted)]">
                      {isHe ? 'החלף רקע וערכת נושא בלחיצה אחת' : 'Switch wallpaper & theme in one click'}
                    </p>
                  </div>
                  <motion.button
                    whileHover={calm ? undefined : { scale: 1.03 }}
                    whileTap={calm ? undefined : { scale: 0.96 }}
                    type="button"
                    onClick={() => setRoute({ view: 'settings', tab: 'appearance' })}
                    className="lg-optical-pill h-9.5 px-4.5 rounded-full text-xs sm:text-[13px] font-semibold text-[var(--text-primary)] cursor-pointer hover:bg-white/20 shrink-0 whitespace-nowrap"
                  >
                    {copy.viewAll}
                  </motion.button>
                </div>

                <div
                  className="overflow-hidden rounded-[22px]"
                  style={{
                    WebkitMaskImage: isHe
                      ? 'linear-gradient(to right, transparent 0px, black 44px, black 100%)'
                      : 'linear-gradient(to left, transparent 0px, black 44px, black 100%)',
                    maskImage: isHe
                      ? 'linear-gradient(to right, transparent 0px, black 44px, black 100%)'
                      : 'linear-gradient(to left, transparent 0px, black 44px, black 100%)',
                  }}
                >
                  <div className="flex gap-3.5 overflow-x-auto no-scrollbar pb-1">
                    {BUNDLED_WALLPAPERS.slice(0, 10).map((fileName) => {
                      const path = `./wallpapers/${fileName}`;
                      const active = preferences.wallpaperId === path;
                      const isLightWp = fileName.includes('Light') || fileName.includes('Monochrome');
                      return (
                        <motion.button
                          key={fileName}
                          type="button"
                          whileHover={calm ? undefined : { scale: 1.035, y: -2 }}
                          whileTap={calm ? undefined : { scale: 0.97 }}
                          transition={LIQUID_SPRING}
                          onClick={() =>
                            updatePreferences({
                              wallpaperId: path,
                              wallpaperAssetId: undefined,
                              themeId: isLightWp ? 'liquid-frost' : 'obsidian-glass',
                              wallpaperDim: isLightWp ? 10 : 18,
                            })
                          }
                          className={`group relative w-48 sm:w-56 lg:w-60 h-28 sm:h-34 rounded-[22px] overflow-hidden shrink-0 cursor-pointer border-2 transition-colors ${
                            active
                              ? 'border-white shadow-[0_0_24px_rgba(255,255,255,0.42)]'
                              : 'border-white/25 hover:border-white/75'
                          }`}
                        >
                          <img
                            src={encodeURI(getWallpaperThumbPath(path))}
                            alt={stripWallpaperExtension(fileName)}
                            loading="lazy"
                            decoding="async"
                            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/72 via-transparent to-transparent" />
                          <span className="absolute bottom-2.5 start-3 end-3 text-start text-xs font-semibold text-white truncate">
                            {stripWallpaperExtension(fileName)}
                          </span>
                        </motion.button>
                      );
                    })}
                  </div>
                </div>
              </LiquidSurface>

              {/* Spacious Quick Display & Utility Deck */}
              <LiquidSurface
                variant="panel"
                className="rounded-[28px] sm:rounded-[32px] p-5 sm:p-6 space-y-4 flex flex-col justify-between"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <LiquidFocusPill
                    active
                    icon={<Palette className="w-4.5 h-4.5" strokeWidth={2.2} />}
                    title={isHe ? activeTheme.nameHe : activeTheme.nameEn}
                    subtitle={isHe ? 'ערכת זכוכית' : 'Theme'}
                    onClick={cycleTheme}
                  />
                  <LiquidFocusPill
                    active={preferences.glassIntensity === 'clear'}
                    icon={<Sparkles className="w-4.5 h-4.5" strokeWidth={2.1} />}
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
                    onClick={() => {
                      const next = preferences.glassIntensity === 'clear' ? 'frosted' : 'clear';
                      updatePreferences({
                        glassIntensity: next,
                        buttonBlur: next === 'clear' ? 6 : 34,
                      });
                    }}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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

                <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                  <div className="flex items-center gap-2">
                    <LiquidOrb
                      size="sm"
                      active={!activeTheme.tokens.isDark}
                      label={isHe ? 'בהיר / כהה' : 'Light / Dark'}
                      onClick={toggleLightDark}
                      className="h-10 w-10"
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
                      className="h-10 w-10"
                    >
                      <Languages className="w-4 h-4" />
                    </LiquidOrb>
                    <LiquidOrb
                      size="sm"
                      active={calcActive}
                      label={copy.calculator}
                      onClick={toggleCalculator}
                      className="h-10 w-10"
                    >
                      <Calculator className="w-4 h-4" />
                    </LiquidOrb>
                    <LiquidOrb
                      size="sm"
                      label={copy.shortcutsTitle}
                      onClick={() => setShortcutsModalOpen(true)}
                      className="h-10 w-10"
                    >
                      <Keyboard className="w-4 h-4" />
                    </LiquidOrb>
                  </div>

                  <motion.button
                    whileHover={calm ? undefined : { scale: 1.03 }}
                    whileTap={calm ? undefined : { scale: 0.96 }}
                    type="button"
                    onClick={() => setRoute({ view: 'settings', tab: 'buttons' })}
                    className="lg-optical-pill h-10 px-4.5 rounded-full text-xs sm:text-[13px] font-semibold text-[var(--text-primary)] cursor-pointer hover:bg-white/20 inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <span>{isHe ? 'עריכת כפתורים' : 'Edit Controls'}</span>
                    <ForwardArrow className="w-3.5 h-3.5" />
                  </motion.button>
                </div>
              </LiquidSurface>
            </div>
          </CinemaReveal>
        )}

        {/* ══════════════════════════════════════════════════════════════
            4. CLEAN MINIMAL FOOTER
           ══════════════════════════════════════════════════════════════ */}
        <footer className="mt-auto border-t border-[var(--separator)] pt-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs sm:text-[13px] text-[var(--text-muted)]">
          <div className="flex items-center gap-2.5 font-display font-bold tracking-[0.04em] text-[var(--text-primary)]">
            <img
              src="./icons/app-icon.svg"
              alt="Atlas"
              draggable={false}
              className="w-6 h-6 rounded-[7px]"
            />
            <span>{copy.appName}</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={() => setRoute({ view: 'settings', tab: 'appearance' })}
              className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              {copy.settings}
            </button>
            {!preferences.simpleMode && (
              <button
                type="button"
                onClick={() => setRoute({ view: 'settings', tab: 'buttons' })}
                className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                {isHe ? 'עורך כפתורים' : 'Button Editor'}
              </button>
            )}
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
