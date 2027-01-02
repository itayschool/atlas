import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  Calculator,
  Check,
  ChevronDown,
  Columns2,
  Download,
  Eraser,
  EyeOff,
  FileText,
  Hand,
  Highlighter,
  Keyboard,
  MessageSquare,
  MessageSquarePlus,
  Minimize2,
  MoreHorizontal,
  MousePointer2,
  PenTool,
  Redo2,
  RotateCw,
  Ruler,
  Scan,
  ScrollText,
  Search,
  SunMoon,
  Trash2,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { BUILTIN_BUTTON_CATALOG, getCustomButtonsForZone, resolveBuiltinButton } from '../../data/buttonCatalog';
import {
  BUILTIN_REFERENCES,
  deleteAnnotation,
  getPresetToc,
  libraryDb,
  restoreAnnotation,
  saveAnnotation,
  updateAnnotation,
  updateBookMeta,
} from '../../db/libraryDb';
import { useWorkspace } from '../../context/WorkspaceContext';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { useContainerLayout } from '../../hooks/useContainerLayout';
import { buildAnnotationsMarkdown, triggerTextDownload } from '../../services/markdownExport';
import type { EraserBehavior } from '../../services/inkEraser';
import { ColorPicker } from '../common/ColorPicker';
import {
  READER_PAPER_THEMES,
  getNextPaperFilter,
  getPaperTheme,
} from '../../services/paperThemes';
import {
  disposePdfDocument,
  extractPdfOutline,
  loadPdfFromBuffer,
  renderPdfPageToPngBlob,
  type PdfSearchMatch,
} from '../../services/pdfService';
import {
  computeReadingPercent,
  estimateReadingMinutes,
  stepPdfScale,
  stepRotation,
} from '../../services/readerUtils';
import {
  getExplicitlyAssociatedReferenceBooks,
  resolveTiktekUrl,
} from '../../services/referenceIsolation';
import type {
  AnnotationRecord,
  BookBinary,
  BookMeta,
  ButtonShape,
  ButtonSize,
  HighlightColor,
  NormalizedRect,
  PdfLayoutMode,
  PdfRotation,
  StrokePoint,
  TocItem,
} from '../../types/library';
import { ButtonIconGlyph, CustomButtonView } from '../common/CustomButtonRenderer';
import { ModalDialog } from '../common/ModalDialog';
import { DocxReaderView } from './DocxReaderView';
import type { PdfAnnotationMode } from './PdfPageView';
import { PdfVirtualCanvas, type ZoomMode } from './PdfVirtualCanvas';
import { ReaderLeftDrawer, type LeftDrawerTab } from './ReaderLeftDrawer';
import { ReadingRulerOverlay } from './ReadingRulerOverlay';
import { SplitReferencePane, type ReferenceSource } from './SplitReferencePane';
import { CommentsPanel } from './CommentsPanel';
import { PrintBookModal } from './PrintBookModal';
import { StudyTimerPopover } from './StudyTimerPopover';

const DocsEditorPanel = lazy(() =>
  import('./DocsEditorPanel').then((m) => ({ default: m.DocsEditorPanel }))
);

interface ReaderWorkspaceProps {
  bookId: number;
  initialBuiltinRef?: ReferenceSource | null;
}

const HIGHLIGHT_OPTIONS: Array<{ color: HighlightColor; hex: string }> = [
  { color: 'amber', hex: '#FACC15' },
  { color: 'mint', hex: '#34D399' },
  { color: 'sky', hex: '#38BDF8' },
  { color: 'rose', hex: '#FB7185' },
];

const DRAW_COLOR_PRESETS = [
  '#2563EB',
  '#EF4444',
  '#10B981',
  '#F59E0B',
  '#A855F7',
  '#0F172A',
  '#FFFFFF',
];

const FREE_HIGHLIGHT_PRESETS = [
  '#FACC15',
  '#34D399',
  '#38BDF8',
  '#FB7185',
  '#C084FC',
  '#FB923C',
];

const BTN_SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-[32px] min-w-[32px] px-2 text-[11px]',
  md: 'min-h-[36px] min-w-[36px] px-2 text-xs',
  lg: 'min-h-[42px] min-w-[42px] px-3 text-sm',
};

const BTN_SHAPE_CLASSES: Record<ButtonShape, string> = {
  rounded: 'rounded-xl',
  square: 'rounded-md',
  compact: 'rounded-lg px-1.5',
};

export const ReaderWorkspace: React.FC<ReaderWorkspaceProps> = ({
  bookId,
  initialBuiltinRef = null,
}) => {
  const {
    books,
    preferences,
    updatePreferences,
    copy,
    setRoute,
    refreshLibrary,
    pushToast,
    calculatorWindow,
    toggleCalculator,
    setShortcutsModalOpen,
    executeSafeAction,
    registerReaderActionHandler,
    resolvedWallpaperUrl,
    activeTheme,
    allThemes,
    updateBookScratchpad,
  } = useWorkspace();

  const workspaceRef = useRef<HTMLDivElement>(null);
  const canvasStageRef = useRef<HTMLDivElement>(null);
  const overflowRef = useRef<HTMLDivElement>(null);
  const hydratedBookIdRef = useRef<number | null>(null);
  const layout = useContainerLayout(workspaceRef);

  const bookMeta: BookMeta | undefined = useMemo(
    () => books.find((b) => b.id === bookId),
    [books, bookId]
  );

  const [binary, setBinary] = useState<BookBinary | null>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [extractedOutline, setExtractedOutline] = useState<TocItem[]>([]);
  const [loadingDoc, setLoadingDoc] = useState(true);
  const [docError, setDocError] = useState('');

  const [currentPage, setCurrentPage] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [zoomMode, setZoomMode] = useState<ZoomMode>('fit-width');
  const [customScale, setCustomScale] = useState(preferences.defaultZoom || 1);
  const [effectiveScale, setEffectiveScale] = useState(1);
  const [rotationOffset, setRotationOffset] = useState<PdfRotation>(0);
  const [focusMode, setFocusMode] = useState(false);
  const [jumpRequest, setJumpRequest] = useState<{ page: number; nonce: number } | null>(null);
  const [docxHeadingJump, setDocxHeadingJump] = useState<{ id: string; nonce: number } | null>(
    null
  );
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Left drawer & Right tool pane
  const [leftDrawerOpen, setLeftDrawerOpen] = useState(false);
  const [leftTab, setLeftTab] = useState<LeftDrawerTab>('toc');
  const [rightTool, setRightTool] = useState<'none' | 'reference' | 'docs' | 'comments'>(
    initialBuiltinRef ? 'reference' : 'none'
  );
  const [printModalOpen, setPrintModalOpen] = useState(false);
  const [pendingCommentPin, setPendingCommentPin] = useState<{
    page: number;
    xPct: number;
    yPct: number;
    anchorClientX: number;
    anchorClientY: number;
  } | null>(null);
  const [commentPinDraft, setCommentPinDraft] = useState('');
  const [activeCommentPin, setActiveCommentPin] = useState<{
    annotation: AnnotationRecord;
    anchorClientX: number;
    anchorClientY: number;
  } | null>(null);
  const [editingCommentPinDraft, setEditingCommentPinDraft] = useState('');
  const [referenceSource, setReferenceSource] = useState<ReferenceSource>(
    initialBuiltinRef ?? {
      kind: 'builtin',
      catalogId: BUILTIN_REFERENCES[0].catalogId,
      url: BUILTIN_REFERENCES[0].url,
      title:
        preferences.language === 'he'
          ? BUILTIN_REFERENCES[0].titleHe
          : BUILTIN_REFERENCES[0].titleEn,
    }
  );
  const [overflowOpen, setOverflowOpen] = useState(false);
  const [headerAutoHidden, setHeaderAutoHidden] = useState(false);
  const handleScrollDirectionChange = useCallback((hidden: boolean) => {
    setHeaderAutoHidden(hidden);
  }, []);

  // Annotations, Area Highlight & Freehand Drawing / Stylus modes
  const [annotations, setAnnotations] = useState<AnnotationRecord[]>([]);
  const [annotationMode, setAnnotationMode] = useState<PdfAnnotationMode>('select');
  const [stylusButtonEraseActive, setStylusButtonEraseActive] = useState(false);
  const lastToolBeforeStylusEraseRef = useRef<PdfAnnotationMode>('draw');
  const stylusTempEraseRef = useRef(false);
  const [activeAreaColor, setActiveAreaColor] = useState<HighlightColor>('amber');
  const [drawColor, setDrawColor] = useState('#2563EB');

  const handleStylusButtonEraseChange = useCallback((held: boolean) => {
    setStylusButtonEraseActive(held);
    if (held) {
      if (!stylusTempEraseRef.current) {
        stylusTempEraseRef.current = true;
        setAnnotationMode((current) => {
          if (current !== 'eraser') {
            lastToolBeforeStylusEraseRef.current = current;
          }
          return 'eraser';
        });
      }
    } else if (stylusTempEraseRef.current) {
      stylusTempEraseRef.current = false;
      setAnnotationMode(lastToolBeforeStylusEraseRef.current || 'draw');
    }
  }, []);

  const [freeHighlightColor, setFreeHighlightColor] = useState('#FACC15');
  const [drawWidth, setDrawWidth] = useState(3);
  const [freeHighlightWidth, setFreeHighlightWidth] = useState(14);
  const [eraserSize, setEraserSize] = useState(24);
  const [eraserBehavior, setEraserBehavior] = useState<EraserBehavior>('partial');
  type ReaderUndoEntry =
    | { kind: 'create'; page: number; record: AnnotationRecord }
    | { kind: 'erase'; page: number; previousRecords: AnnotationRecord[]; updatedIds?: number[]; deletedIds?: number[]; nextRecords?: AnnotationRecord[] }
    | { kind: 'update'; page: number; previousRecord: AnnotationRecord; nextRecord: AnnotationRecord };

  const [undoStack, setUndoStack] = useState<ReaderUndoEntry[]>([]);
  const [redoStack, setRedoStack] = useState<ReaderUndoEntry[]>([]);
  const [statsModalOpen, setStatsModalOpen] = useState(false);
  const [selectedAreaHighlight, setSelectedAreaHighlight] = useState<AnnotationRecord | null>(null);
  const handleUndoRef = useRef<() => Promise<void>>(async () => undefined);
  const handleRedoRef = useRef<() => Promise<void>>(async () => undefined);
  const handleToggleBookmarkRef = useRef<() => Promise<void>>(async () => undefined);
  const [allowFingerDraw, setAllowFingerDraw] = useState(false);

  const [pendingSelection, setPendingSelection] = useState<{
    page: number;
    text: string;
    rects: NormalizedRect[];
    anchorClientX: number;
    anchorClientY: number;
  } | null>(null);
  const [pendingNoteMode, setPendingNoteMode] = useState(false);
  const [pendingNoteDraft, setPendingNoteDraft] = useState('');

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [activeSearchTarget, setActiveSearchTarget] = useState<{
    page: number;
    matchIndexInPage: number;
  } | null>(null);

  // Resizable split handle state
  const [isResizingSplit, setIsResizingSplit] = useState(false);

  // Sync fullscreen document state
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Close overflow menu on outside pointerdown
  useEffect(() => {
    if (!overflowOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (overflowRef.current && !overflowRef.current.contains(e.target as Node)) {
        setOverflowOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [overflowOpen]);

  // Reset book-scoped reference source when switching books
  useEffect(() => {
    if (referenceSource.kind === 'book') {
      const associated = getExplicitlyAssociatedReferenceBooks(bookMeta, books);
      if (!associated.some((b) => b.id === referenceSource.bookId)) {
        setReferenceSource({
          kind: 'builtin',
          catalogId: BUILTIN_REFERENCES[0].catalogId,
          url: BUILTIN_REFERENCES[0].url,
          title:
            preferences.language === 'he'
              ? BUILTIN_REFERENCES[0].titleHe
              : BUILTIN_REFERENCES[0].titleEn,
        });
      }
    } else if (referenceSource.kind === 'tiktek') {
      setReferenceSource({
        kind: 'tiktek',
        url: resolveTiktekUrl(bookMeta),
        title: copy.tiktek,
      });
    }
  }, [bookId, bookMeta]); // eslint-disable-line react-hooks/exhaustive-deps

  // Load binary, PDF proxy, outline, and annotations for bookId
  useEffect(() => {
    let cancelled = false;
    let activePdf: PDFDocumentProxy | null = null;
    hydratedBookIdRef.current = null;
    setLoadingDoc(true);
    setDocError('');
    setPdf(null);
    setBinary(null);
    setExtractedOutline([]);
    setRotationOffset(0);
    setUndoStack([]);
    setRedoStack([]);
    setSelectedAreaHighlight(null);

    (async () => {
      try {
        const [bin, annRows, meta] = await Promise.all([
          libraryDb.books.get(bookId),
          libraryDb.annotations.where('bookId').equals(bookId).toArray(),
          libraryDb.bookMeta.get(bookId),
        ]);
        if (cancelled) return;
        if (!bin || !meta) {
          setDocError(copy.importError);
          setLoadingDoc(false);
          return;
        }
        setBinary(bin);
        setAnnotations(annRows);
        const startPage = Math.max(1, meta.progressPage || 1);
        setCurrentPage(startPage);
        setPageInput(String(startPage));
        hydratedBookIdRef.current = bookId;

        if (meta.contentType === 'pdf' && bin.data) {
          const loadedPdf = await loadPdfFromBuffer(bin.data);
          if (cancelled) {
            await disposePdfDocument(loadedPdf);
            return;
          }
          activePdf = loadedPdf;
          setPdf(loadedPdf);
          if (meta.pageCount !== loadedPdf.numPages) {
            void updateBookMeta(bookId, { pageCount: loadedPdf.numPages });
          }
          const outline = await extractPdfOutline(loadedPdf);
          if (!cancelled) {
            setExtractedOutline(outline);
          }
        }
      } catch {
        if (!cancelled) setDocError(copy.importError);
      } finally {
        if (!cancelled) setLoadingDoc(false);
      }
    })();

    return () => {
      cancelled = true;
      if (activePdf) {
        void disposePdfDocument(activePdf);
      }
    };
  }, [bookId, copy.importError]);

  // Debounced reading progress persistence (guarded against pre-hydration initial page=1 overwrite!)
  useEffect(() => {
    if (loadingDoc || hydratedBookIdRef.current !== bookId) return;
    setPageInput(String(currentPage));
    const timer = setTimeout(() => {
      void updateBookMeta(bookId, { progressPage: currentPage });
    }, 450);
    return () => clearTimeout(timer);
  }, [bookId, currentPage, loadingDoc]);

  // Sync split-pane drag resizing
  useEffect(() => {
    if (!isResizingSplit) return;
    const onMove = (e: PointerEvent) => {
      const container = workspaceRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0) return;
      const isRtl = preferences.language === 'he';
      const rel = isRtl
        ? (rect.right - e.clientX) / rect.width
        : (e.clientX - rect.left) / rect.width;
      const clamped = Math.min(0.72, Math.max(0.36, rel));
      updatePreferences({ splitRatio: Number(clamped.toFixed(3)) });
    };
    const onUp = () => setIsResizingSplit(false);

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [isResizingSplit, preferences.language, updatePreferences]);

  const jumpToPage = useCallback(
    (page: number) => {
      const maxP = pdf?.numPages ?? bookMeta?.pageCount ?? 1;
      const clamped = Math.min(Math.max(1, page), Math.max(1, maxP));
      setCurrentPage(clamped);
      setPageInput(String(clamped));
      setJumpRequest({ page: clamped, nonce: Date.now() });
    },
    [pdf, bookMeta]
  );

  // Route Command Palette print action to the multi-page PDF modal when a PDF is open
  useEffect(() => {
    const onOpenPrintModal = (e: Event) => {
      if (bookMeta?.contentType === 'pdf' && pdf) {
        e.preventDefault();
        setPrintModalOpen(true);
      }
    };
    window.addEventListener('atlas:open-print-modal', onOpenPrintModal);
    return () => window.removeEventListener('atlas:open-print-modal', onOpenPrintModal);
  }, [bookMeta?.contentType, pdf]);

  // Context-aware reader shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) return;
      if (target instanceof Element && target.closest('[data-casio-capture="true"]')) return;

      const mod = e.metaKey || e.ctrlKey;
      const lower = e.key.toLowerCase();

      if (mod && !e.altKey) {
        if (lower === 'z') {
          e.preventDefault();
          if (e.shiftKey) {
            void handleRedoRef.current();
          } else {
            void handleUndoRef.current();
          }
          return;
        }
        if (lower === 'y' && e.ctrlKey && !e.metaKey) {
          e.preventDefault();
          void handleRedoRef.current();
          return;
        }
        if (lower === 'f') {
          e.preventDefault();
          setLeftTab('search');
          setLeftDrawerOpen(true);
          return;
        }
        if (lower === 'b') {
          e.preventDefault();
          void handleToggleBookmarkRef.current();
          return;
        }
        if (lower === 'p') {
          e.preventDefault();
          if (bookMeta?.contentType === 'pdf' && pdf) {
            setPrintModalOpen(true);
          } else {
            window.print();
          }
          return;
        }
        if (e.key === '=' || e.key === '+') {
          e.preventDefault();
          setZoomMode('custom');
          setCustomScale((s) => stepPdfScale(s, 1));
          return;
        }
        if (e.key === '-') {
          e.preventDefault();
          setZoomMode('custom');
          setCustomScale((s) => stepPdfScale(s, -1));
          return;
        }
        if (e.key === '0' && pdf) {
          e.preventDefault();
          setZoomMode('fit-width');
          return;
        }
        return;
      }

      if (e.key === 'Escape') {
        if (statsModalOpen) {
          setStatsModalOpen(false);
          return;
        }
        if (focusMode) {
          setFocusMode(false);
          return;
        }
        if (pendingSelection) {
          setPendingSelection(null);
          return;
        }
        if (overflowOpen) {
          setOverflowOpen(false);
          return;
        }
      }

      if (e.altKey) return;

      if (lower === 'f' && !e.shiftKey) {
        e.preventDefault();
        setFocusMode((v) => !v);
        return;
      }
      if (lower === 'r' && e.shiftKey && pdf) {
        e.preventDefault();
        setRotationOffset((cur) => stepRotation(cur, 90));
        return;
      }
      if (lower === 'r' && !e.shiftKey) {
        e.preventDefault();
        updatePreferences({ readingRulerEnabled: !preferences.readingRulerEnabled });
        return;
      }
      if (e.key === '0' && pdf) {
        e.preventDefault();
        setZoomMode('fit-width');
        return;
      }
      if (e.key === '[') {
        if (pdf) {
          e.preventDefault();
          jumpToPage(currentPage - 1);
        }
        return;
      }
      if (e.key === ']') {
        if (pdf) {
          e.preventDefault();
          jumpToPage(currentPage + 1);
        }
        return;
      }

      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        if (pdf) {
          e.preventDefault();
          const delta = e.key === 'ArrowRight' && preferences.language === 'he' ? -1 : 1;
          jumpToPage(currentPage + delta);
        }
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        if (pdf) {
          e.preventDefault();
          const delta = e.key === 'ArrowLeft' && preferences.language === 'he' ? 1 : -1;
          jumpToPage(currentPage + delta);
        }
      } else if (e.key === '=' || e.key === '+') {
        setZoomMode('custom');
        setCustomScale((s) => stepPdfScale(s, 1));
      } else if (e.key === '-') {
        setZoomMode('custom');
        setCustomScale((s) => stepPdfScale(s, -1));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    pdf,
    currentPage,
    focusMode,
    statsModalOpen,
    preferences.language,
    preferences.readingRulerEnabled,
    updatePreferences,
    jumpToPage,
    pendingSelection,
    overflowOpen,
  ]);

  const mergedToc = useMemo(() => {
    const custom = (bookMeta?.customToc ?? []).map((item, customIdx) => ({
      ...item,
      isCustom: true,
      customIdx,
    }));
    const preset = getPresetToc(bookMeta?.catalogId ?? null);
    return [...custom, ...extractedOutline, ...preset];
  }, [bookMeta, extractedOutline]);

  const currentPageBookmark = useMemo(
    () => annotations.find((a) => a.type === 'bookmark' && a.page === currentPage),
    [annotations, currentPage]
  );

  const cloneAnn = (r: AnnotationRecord): AnnotationRecord => ({
    ...r,
    rects: r.rects.map((rect) => ({ ...rect })),
    strokes: r.strokes ? r.strokes.map((seg) => seg.map((p) => ({ ...p }))) : undefined,
  });

  const pushUndo = useCallback((entry: ReaderUndoEntry) => {
    setUndoStack((prev) => [...prev.slice(-49), entry]);
    setRedoStack([]);
  }, []);

  const handleToggleBookmark = useCallback(async () => {
    if (currentPageBookmark && typeof currentPageBookmark.id === 'number') {
      const snap = cloneAnn(currentPageBookmark);
      await deleteAnnotation(currentPageBookmark.id);
      setAnnotations((prev) => prev.filter((a) => a.id !== currentPageBookmark.id));
      pushUndo({ kind: 'erase', page: snap.page, previousRecords: [snap], deletedIds: [currentPageBookmark.id] });
    } else {
      const now = Date.now();
      const record: Omit<AnnotationRecord, 'id'> = {
        bookId,
        type: 'bookmark',
        page: currentPage,
        rects: [],
        text: '',
        color: 'sky',
        note: '',
        createdAt: now,
        updatedAt: now,
      };
      const id = await saveAnnotation(record);
      const saved = { ...record, id };
      setAnnotations((prev) => [...prev, saved]);
      pushUndo({ kind: 'create', page: currentPage, record: saved });
    }
  }, [bookId, currentPage, currentPageBookmark, pushUndo]);

  handleToggleBookmarkRef.current = handleToggleBookmark;

  const handleCommitHighlight = async (color: HighlightColor, note = '') => {
    if (!pendingSelection) return;
    const now = Date.now();
    const record: Omit<AnnotationRecord, 'id'> = {
      bookId,
      type: 'highlight',
      page: pendingSelection.page,
      rects: pendingSelection.rects,
      text: pendingSelection.text,
      color,
      note: note.trim(),
      createdAt: now,
      updatedAt: now,
    };
    const id = await saveAnnotation(record);
    const saved = { ...record, id };
    setAnnotations((prev) => [...prev, saved]);
    pushUndo({ kind: 'create', page: pendingSelection.page, record: saved });
    setPendingSelection(null);
    setPendingNoteMode(false);
    setPendingNoteDraft('');
    window.getSelection()?.removeAllRanges();
  };

  const handleCreateAreaHighlight = async (
    page: number,
    rect: NormalizedRect,
    color: HighlightColor
  ) => {
    const now = Date.now();
    const record: Omit<AnnotationRecord, 'id'> = {
      bookId,
      type: 'area-highlight',
      page,
      rects: [rect],
      text: '',
      color,
      note: '',
      createdAt: now,
      updatedAt: now,
    };
    const id = await saveAnnotation(record);
    const saved = { ...record, id };
    setAnnotations((prev) => [...prev, saved]);
    pushUndo({ kind: 'create', page, record: saved });
  };

  const handleAddComment = useCallback(
    async (page: number, note: string, rects: NormalizedRect[] = []) => {
      const now = Date.now();
      const record: Omit<AnnotationRecord, 'id'> = {
        bookId,
        type: 'comment',
        page,
        rects,
        text: '',
        color: 'sky',
        note,
        resolved: false,
        createdAt: now,
        updatedAt: now,
      };
      const id = await saveAnnotation(record);
      const saved = { ...record, id };
      setAnnotations((prev) => [...prev, saved]);
      pushUndo({ kind: 'create', page, record: saved });
    },
    [bookId, pushUndo]
  );

  const handleUpdateAnnotationRecord = useCallback(
    async (id: number, patch: Partial<AnnotationRecord>) => {
      const existing = annotations.find((a) => a.id === id);
      await updateAnnotation(id, patch);
      const next = existing ? { ...cloneAnn(existing), ...patch, updatedAt: Date.now() } : null;
      setAnnotations((prev) =>
        prev.map((a) => (a.id === id ? { ...a, ...patch, updatedAt: Date.now() } : a))
      );
      if (existing && next) {
        pushUndo({ kind: 'update', page: existing.page, previousRecord: cloneAnn(existing), nextRecord: next });
      }
    },
    [annotations, pushUndo]
  );

  const handleDeleteAnnotationRecord = useCallback(
    async (id: number) => {
      const existing = annotations.find((a) => a.id === id);
      await deleteAnnotation(id);
      setAnnotations((prev) => prev.filter((a) => a.id !== id));
      if (existing) {
        pushUndo({ kind: 'erase', page: existing.page, previousRecords: [cloneAnn(existing)], deletedIds: [id] });
      }
    },
    [annotations, pushUndo]
  );

  const handleStrokeCreate = useCallback(
    async (payload: {
      page: number;
      kind: 'drawing' | 'free-highlight';
      points: StrokePoint[];
      color: string;
      strokeWidth: number;
    }) => {
      if (payload.points.length === 0) return;
      const now = Date.now();
      const record: Omit<AnnotationRecord, 'id'> = {
        bookId,
        type: payload.kind,
        page: payload.page,
        rects: [],
        text: '',
        color: 'amber',
        note: '',
        strokes: [payload.points],
        strokeColor: payload.color,
        strokeWidth: payload.strokeWidth,
        createdAt: now,
        updatedAt: now,
      };
      const id = await saveAnnotation(record);
      const saved = { ...record, id };
      setAnnotations((prev) => [...prev, saved]);
      pushUndo({ kind: 'create', page: payload.page, record: saved });
    },
    [bookId, pushUndo]
  );

  const handleCommitErase = useCallback(
    async (payload: {
      page: number;
      updates: Array<{ id: number; strokes: StrokePoint[][] }>;
      deletedIds: number[];
      previousRecords: AnnotationRecord[];
    }) => {
      if (payload.previousRecords.length === 0) return;
      const now = Date.now();
      const deletedSet = new Set(payload.deletedIds);
      const updateMap = new Map(payload.updates.map((u) => [u.id, u.strokes]));

      const prevSnaps = payload.previousRecords.map(cloneAnn);
      const nextSnaps = payload.previousRecords
        .filter((r) => !(typeof r.id === 'number' && deletedSet.has(r.id)))
        .map((r) =>
          typeof r.id === 'number' && updateMap.has(r.id)
            ? { ...cloneAnn(r), strokes: updateMap.get(r.id)!.map((s) => s.map((p) => ({ ...p }))), updatedAt: now }
            : cloneAnn(r)
        );

      setAnnotations((prev) =>
        prev
          .filter((a) => !(typeof a.id === 'number' && deletedSet.has(a.id)))
          .map((a) => {
            if (typeof a.id === 'number' && updateMap.has(a.id)) {
              return { ...a, strokes: updateMap.get(a.id)!, updatedAt: now };
            }
            return a;
          })
      );
      setSelectedAreaHighlight((prev) =>
        prev && typeof prev.id === 'number' && deletedSet.has(prev.id) ? null : prev
      );

      pushUndo({
        kind: 'erase',
        page: payload.page,
        previousRecords: prevSnaps,
        nextRecords: nextSnaps,
        deletedIds: payload.deletedIds,
        updatedIds: payload.updates.map((u) => u.id),
      });

      await Promise.all([
        ...payload.deletedIds.map((id) => deleteAnnotation(id)),
        ...payload.updates.map((u) => updateAnnotation(u.id, { strokes: u.strokes })),
      ]);
    },
    [pushUndo]
  );

  const currentPageStrokes = useMemo(
    () =>
      annotations.filter(
        (a) =>
          a.page === currentPage &&
          (a.type === 'drawing' || a.type === 'free-highlight')
      ),
    [annotations, currentPage]
  );

  const hasCurrentPageUndo = undoStack.length > 0 || currentPageStrokes.length > 0;
  const hasRedo = redoStack.length > 0;

  const mergeRestoredRecords = useCallback((records: AnnotationRecord[]) => {
    const restoredMap = new Map(
      records
        .filter((r): r is AnnotationRecord & { id: number } => typeof r.id === 'number')
        .map((r) => [r.id, r])
    );
    setAnnotations((prev) => {
      const updated = prev.map((a) =>
        typeof a.id === 'number' && restoredMap.has(a.id) ? restoredMap.get(a.id)! : a
      );
      const existingIds = new Set(
        updated.map((a) => a.id).filter((id): id is number => typeof id === 'number')
      );
      const missing = records.filter(
        (r) => typeof r.id === 'number' && !existingIds.has(r.id)
      );
      return [...updated, ...missing].sort((a, b) => a.createdAt - b.createdAt);
    });
  }, []);

  const handleUndoLastStroke = useCallback(async () => {
    if (undoStack.length > 0) {
      const entry = undoStack[undoStack.length - 1];
      setUndoStack((prev) => prev.slice(0, -1));
      setRedoStack((prev) => [...prev.slice(-49), entry]);

      if (entry.kind === 'create' && typeof entry.record.id === 'number') {
        await deleteAnnotation(entry.record.id);
        setAnnotations((prev) => prev.filter((a) => a.id !== entry.record.id));
        pushToast(preferences.language === 'he' ? 'הפעולה בוטלה' : 'Undone', 'info');
        return;
      }

      if (entry.kind === 'erase') {
        await Promise.all(entry.previousRecords.map((rec) => restoreAnnotation(rec)));
        mergeRestoredRecords(entry.previousRecords);
        pushToast(preferences.language === 'he' ? 'הפריט שוחזר' : 'Restored', 'info');
        return;
      }

      if (entry.kind === 'update' && typeof entry.previousRecord.id === 'number') {
        await restoreAnnotation(entry.previousRecord);
        mergeRestoredRecords([entry.previousRecord]);
        pushToast(preferences.language === 'he' ? 'השינוי בוטל' : 'Undone', 'info');
        return;
      }
    }

    const latest = [...currentPageStrokes].sort((a, b) => b.createdAt - a.createdAt)[0];
    if (!latest || typeof latest.id !== 'number') return;
    const snap = cloneAnn(latest);
    await deleteAnnotation(latest.id);
    setAnnotations((prev) => prev.filter((a) => a.id !== latest.id));
    setRedoStack((prev) => [...prev.slice(-49), { kind: 'create', page: snap.page, record: snap }]);
    pushToast(preferences.language === 'he' ? 'הפעולה בוטלה' : 'Undone', 'info');
  }, [undoStack, currentPageStrokes, mergeRestoredRecords, preferences.language, pushToast]);

  const handleRedo = useCallback(async () => {
    if (redoStack.length === 0) return;
    const entry = redoStack[redoStack.length - 1];
    setRedoStack((prev) => prev.slice(0, -1));
    setUndoStack((prev) => [...prev.slice(-49), entry]);

    if (entry.kind === 'create') {
      await restoreAnnotation(entry.record);
      mergeRestoredRecords([entry.record]);
      pushToast(preferences.language === 'he' ? 'בוצע מחדש' : 'Redone', 'info');
      return;
    }

    if (entry.kind === 'erase') {
      const idsToDelete =
        entry.deletedIds ??
        entry.previousRecords
          .map((r) => r.id)
          .filter((id): id is number => typeof id === 'number');
      await Promise.all([
        ...idsToDelete.map((id) => deleteAnnotation(id)),
        ...(entry.nextRecords ?? []).map((r) => restoreAnnotation(r)),
      ]);
      const delSet = new Set(idsToDelete);
      setAnnotations((prev) => {
        const kept = prev.filter((a) => !(typeof a.id === 'number' && delSet.has(a.id)));
        if (!entry.nextRecords?.length) return kept;
        const nextMap = new Map(
          entry.nextRecords
            .filter((r): r is AnnotationRecord & { id: number } => typeof r.id === 'number')
            .map((r) => [r.id, r])
        );
        return kept.map((a) => (typeof a.id === 'number' && nextMap.has(a.id) ? nextMap.get(a.id)! : a));
      });
      pushToast(preferences.language === 'he' ? 'בוצע מחדש' : 'Redone', 'info');
      return;
    }

    if (entry.kind === 'update') {
      await restoreAnnotation(entry.nextRecord);
      mergeRestoredRecords([entry.nextRecord]);
      pushToast(preferences.language === 'he' ? 'בוצע מחדש' : 'Redone', 'info');
    }
  }, [redoStack, mergeRestoredRecords, preferences.language, pushToast]);

  handleUndoRef.current = handleUndoLastStroke;
  handleRedoRef.current = handleRedo;

  const handleClearPageStrokes = useCallback(async () => {
    if (currentPageStrokes.length === 0) return;
    const snapshot = currentPageStrokes.map(cloneAnn);
    const ids = currentPageStrokes
      .map((a) => a.id)
      .filter((id): id is number => typeof id === 'number');
    await Promise.all(ids.map((id) => deleteAnnotation(id)));
    const idSet = new Set(ids);
    setAnnotations((prev) => prev.filter((a) => !(typeof a.id === 'number' && idSet.has(a.id))));
    pushUndo({ kind: 'erase', page: currentPage, previousRecords: snapshot, deletedIds: ids });
    pushToast(
      preferences.language === 'he' ? 'הציורים בעמוד נוקו' : 'Page drawings cleared',
      'info'
    );
  }, [currentPage, currentPageStrokes, pushUndo, preferences.language, pushToast]);

  const cyclePaperFilter = useCallback(() => {
    const next = getNextPaperFilter(preferences.paperFilter);
    updatePreferences({ paperFilter: next });
  }, [preferences.paperFilter, updatePreferences]);

  const handleDownloadCurrentPage = useCallback(async () => {
    if (!pdf) return;
    try {
      const blob = await renderPdfPageToPngBlob(pdf, currentPage, 2, rotationOffset);
      if (!blob) throw new Error('PNG export failed');
      const safeTitle = (bookMeta?.displayName || bookMeta?.title || 'document').replace(
        /[^\w\u0590-\u05FF-]+/g,
        '_'
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${safeTitle}-page-${currentPage}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      pushToast(copy.downloadPageSuccess(currentPage), 'success');
    } catch {
      pushToast(copy.importError, 'error');
    }
  }, [pdf, currentPage, rotationOffset, bookMeta, pushToast, copy]);

  const handleOpenTiktek = useCallback(
    (explicitUrl?: string) => {
      const targetUrl = explicitUrl?.trim() || resolveTiktekUrl(bookMeta);
      setReferenceSource({
        kind: 'tiktek',
        url: targetUrl,
        title: copy.tiktek,
      });
      setRightTool('reference');
    },
    [bookMeta, copy.tiktek]
  );

  const handleToggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Ignore fullscreen denial in restricted iframes
    }
  }, []);

  // Register reader action handler for custom buttons & global shortcuts
  useEffect(() => {
    registerReaderActionHandler((act) => {
      if (act.type === 'open_tiktek') {
        handleOpenTiktek(act.url);
        return;
      }
      if (act.type === 'open_reference') {
        const ref = BUILTIN_REFERENCES.find((r) => r.catalogId === act.catalogId);
        if (ref) {
          setReferenceSource({
            kind: 'builtin',
            catalogId: ref.catalogId,
            url: ref.url,
            title: preferences.language === 'he' ? ref.titleHe : ref.titleEn,
          });
          setRightTool('reference');
        }
        return;
      }
      if (act.type === 'open_url') {
        setReferenceSource({ kind: 'web', url: act.url, title: act.url });
        setRightTool('reference');
        return;
      }
      switch (act.command) {
        case 'download-page':
          void handleDownloadCurrentPage();
          break;
        case 'toggle-bookmark':
          void handleToggleBookmark();
          break;
        case 'toggle-inspector':
          setAnnotationMode((m) => (m === 'comment' ? 'select' : 'comment'));
          break;
        case 'toggle-search':
          setLeftTab('search');
          setLeftDrawerOpen((v) => !v);
          break;
        case 'toggle-toc':
          setLeftTab('toc');
          setLeftDrawerOpen((v) => !v);
          break;
        case 'toggle-thumbnails':
          setLeftTab('thumbnails');
          setLeftDrawerOpen(true);
          break;
        case 'toggle-fullscreen':
          void handleToggleFullscreen();
          break;
        case 'toggle-focus-mode':
          setFocusMode((v) => !v);
          break;
        case 'toggle-reading-ruler':
          updatePreferences({ readingRulerEnabled: !preferences.readingRulerEnabled });
          break;
        case 'rotate-cw':
          setRotationOffset((cur) => stepRotation(cur, 90));
          break;
        case 'cycle-layout-mode': {
          const order: PdfLayoutMode[] = ['continuous', 'single', 'spread'];
          const next = order[(order.indexOf(preferences.pdfLayoutMode) + 1) % order.length];
          updatePreferences({ pdfLayoutMode: next });
          break;
        }
        case 'fit-width':
          setZoomMode('fit-width');
          break;
        case 'fit-page':
          setZoomMode('fit-page');
          break;
        case 'zoom-in':
          setZoomMode('custom');
          setCustomScale((s) => stepPdfScale(s, 1));
          break;
        case 'zoom-out':
          setZoomMode('custom');
          setCustomScale((s) => stepPdfScale(s, -1));
          break;
        case 'cycle-paper-filter':
          cyclePaperFilter();
          break;
        case 'export-markdown':
          if (bookMeta) {
            const md = buildAnnotationsMarkdown(bookMeta, annotations);
            const safeName = (bookMeta.displayName || bookMeta.title).replace(
              /[^\w\u0590-\u05FF-]+/g,
              '_'
            );
            triggerTextDownload(`${safeName}-notes.md`, md);
          }
          break;
        case 'toggle-area-highlight':
          setAnnotationMode((m) => (m === 'area' ? 'select' : 'area'));
          break;
        case 'toggle-draw-mode':
          setAnnotationMode((m) => (m === 'draw' ? 'select' : 'draw'));
          break;
        case 'toggle-free-highlight':
          setAnnotationMode((m) => (m === 'free-highlight' ? 'select' : 'free-highlight'));
          break;
        case 'toggle-eraser-mode':
          setAnnotationMode((m) => (m === 'eraser' ? 'select' : 'eraser'));
          break;
        case 'toggle-comment-mode':
          setAnnotationMode((m) => (m === 'comment' ? 'select' : 'comment'));
          break;
        case 'toggle-docs':
          setRightTool((t) => (t === 'docs' ? 'none' : 'docs'));
          break;
        case 'toggle-references':
          setRightTool((t) => (t === 'reference' ? 'none' : 'reference'));
          break;
      }
    });
    return () => registerReaderActionHandler(null);
  }, [
    annotations,
    bookMeta,
    cyclePaperFilter,
    handleDownloadCurrentPage,
    handleOpenTiktek,
    handleToggleBookmark,
    handleToggleFullscreen,
    preferences.language,
    preferences.pdfLayoutMode,
    preferences.readingRulerEnabled,
    registerReaderActionHandler,
    updatePreferences,
  ]);

  const handleBackToLibrary = () => {
    void refreshLibrary();
    setRoute({ view: 'library' });
  };

  const totalPages = pdf?.numPages ?? bookMeta?.pageCount ?? 1;
  const isPdf = bookMeta?.contentType === 'pdf';
  const isHe = preferences.language === 'he';
  const showSplitPane = rightTool !== 'none' && layout.canSplitView;
  const showSheetPane = rightTool !== 'none' && !layout.canSplitView;
  const showReaderWallpaper = Boolean(
    preferences.showWallpaperInReader && resolvedWallpaperUrl && !preferences.simpleMode
  );
  const bookCommentsCount = useMemo(
    () =>
      annotations.filter(
        (a) => a.type === 'comment' || (a.note && a.note.trim().length > 0)
      ).length,
    [annotations]
  );
  useBodyScrollLock((overflowOpen && layout.isNarrowViewport) || showSheetPane);

  const customToolbarButtons = useMemo(
    () => getCustomButtonsForZone(preferences.customButtons, 'reader_toolbar'),
    [preferences.customButtons]
  );
  const customMenuButtons = useMemo(
    () => getCustomButtonsForZone(preferences.customButtons, 'reader_tools_menu'),
    [preferences.customButtons]
  );

  // Resolve customizable built-in buttons cleanly
  const resolvedToolbarButtons = useMemo(() => {
    const specs = BUILTIN_BUTTON_CATALOG.filter((b) => b.zone === 'reader_toolbar');
    return specs
      .map((s) => resolveBuiltinButton(s, preferences.buttonOverrides))
      .sort((a, b) => a.order - b.order);
  }, [preferences.buttonOverrides]);

  const resolvedMenuButtons = useMemo(() => {
    const specs = BUILTIN_BUTTON_CATALOG.filter((b) => b.zone === 'reader_tools_menu');
    return specs
      .map((s) => resolveBuiltinButton(s, preferences.buttonOverrides))
      .sort((a, b) => a.order - b.order);
  }, [preferences.buttonOverrides]);

  const builtinToolbarMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof resolveBuiltinButton>>();
    for (const btn of resolvedToolbarButtons) map.set(btn.id, btn);
    return map;
  }, [resolvedToolbarButtons]);

  const renderBuiltinToolbarButton = (btn: ReturnType<typeof resolveBuiltinButton>) => {
    if (btn.hidden) return null;
    if (
      (btn.id === 'rdr_search' ||
        btn.id === 'rdr_area_highlight' ||
        btn.id === 'rdr_download_page') &&
      !isPdf
    ) {
      return null;
    }

    const label = preferences.language === 'he' ? btn.labelHe : btn.labelEn;
    const isCalcActive =
      btn.id === 'rdr_calculator' && calculatorWindow.open && !calculatorWindow.minimized;
    const isTiktekActive =
      btn.id === 'rdr_tiktek' && rightTool === 'reference' && referenceSource.kind === 'tiktek';
    const isActive =
      (btn.id === 'rdr_toc' && leftDrawerOpen) ||
      (btn.id === 'rdr_area_highlight' && annotationMode === 'area') ||
      (btn.id === 'rdr_bookmark' && Boolean(currentPageBookmark)) ||
      (btn.id === 'rdr_references' && rightTool === 'reference' && !isTiktekActive) ||
      (btn.id === 'rdr_fullscreen' && isFullscreen) ||
      isCalcActive ||
      isTiktekActive;

    const handleClick = () => {
      switch (btn.id) {
        case 'rdr_toc':
          setLeftDrawerOpen((v) => !v);
          break;
        case 'rdr_search':
          setLeftTab('search');
          setLeftDrawerOpen(true);
          break;
        case 'rdr_area_highlight':
          setAnnotationMode((m) => (m === 'select' ? 'area' : 'select'));
          break;
        case 'rdr_bookmark':
          void handleToggleBookmark();
          break;
        case 'rdr_calculator':
          toggleCalculator();
          break;
        case 'rdr_tiktek':
          if (isTiktekActive) setRightTool('none');
          else handleOpenTiktek();
          break;
        case 'rdr_download_page':
          void handleDownloadCurrentPage();
          break;
        case 'rdr_references':
          if (rightTool === 'reference' && referenceSource.kind !== 'tiktek') {
            setRightTool('none');
          } else {
            if (referenceSource.kind === 'tiktek') {
              setReferenceSource({
                kind: 'builtin',
                catalogId: BUILTIN_REFERENCES[0].catalogId,
                url: BUILTIN_REFERENCES[0].url,
                title:
                  preferences.language === 'he'
                    ? BUILTIN_REFERENCES[0].titleHe
                    : BUILTIN_REFERENCES[0].titleEn,
              });
            }
            setRightTool('reference');
          }
          break;
        case 'rdr_fullscreen':
          void handleToggleFullscreen();
          break;
      }
    };

    const showTextPill = btn.id === 'rdr_references' || btn.id === 'rdr_tiktek';
    const hiddenResponsiveClass =
      btn.id === 'rdr_download_page' ||
      btn.id === 'rdr_area_highlight' ||
      btn.id === 'rdr_tiktek'
        ? 'hidden xl:inline-flex reader-landscape-compact-hide'
        : btn.id === 'rdr_references' || btn.id === 'rdr_fullscreen'
        ? 'hidden md:inline-flex reader-landscape-compact-hide'
        : btn.id === 'rdr_calculator'
        ? 'hidden sm:inline-flex reader-landscape-compact-hide'
        : btn.id === 'rdr_bookmark'
        ? 'hidden sm:inline-flex'
        : 'inline-flex';

    return (
      <button
        key={btn.id}
        type="button"
        onClick={handleClick}
        title={btn.shortcut ? `${label} (${btn.shortcut})` : label}
        aria-label={label}
        aria-pressed={isActive}
        className={`${hiddenResponsiveClass} items-center justify-center gap-1.5 font-medium cursor-pointer transition-all hover:opacity-85 shrink-0 ${
          BTN_SIZE_CLASSES[btn.size]
        } ${BTN_SHAPE_CLASSES[btn.shape]} ${
          btn.id === 'rdr_references' || btn.borderColor
            ? 'border px-2.5'
            : showTextPill
            ? 'border px-2 2xl:px-2.5'
            : ''
        }`}
        style={{
          backgroundColor: isActive
            ? 'var(--accent-soft)'
            : btn.bgColor || (btn.id === 'rdr_references' ? 'var(--bg-canvas)' : 'transparent'),
          borderColor: isActive
            ? 'var(--accent-primary)'
            : btn.borderColor || 'var(--border-hairline)',
          color: isActive
            ? 'var(--accent-primary)'
            : btn.textColor || (showTextPill ? 'var(--text-primary)' : 'var(--text-secondary)'),
        }}
      >
        {btn.id === 'rdr_bookmark' && currentPageBookmark ? (
          <Bookmark className="w-4 h-4 shrink-0" fill="currentColor" />
        ) : btn.id === 'rdr_fullscreen' && isFullscreen ? (
          <Minimize2 className="w-4 h-4 shrink-0" />
        ) : (
          <ButtonIconGlyph icon={btn.icon} />
        )}
        {showTextPill && (
          <span className="hidden 2xl:inline whitespace-nowrap">{label}</span>
        )}
        {btn.id === 'rdr_references' && <ChevronDown className="w-3 h-3 opacity-75 shrink-0" />}
      </button>
    );
  };

  const readingPercent = computeReadingPercent(currentPage, totalPages);

  return (
    <div
      ref={workspaceRef}
      className="reader-shell relative flex flex-col h-full min-h-0 overflow-hidden"
      style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
    >
      {/* Floating Focus-Mode Exit Button */}
      {focusMode && (
        <button
          type="button"
          onClick={() => setFocusMode(false)}
          className="glass-sheet glass-tile fixed top-3 end-4 z-50 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold cursor-pointer daf-anim-pop"
          style={{ color: 'var(--text-primary)' }}
        >
          <EyeOff className="w-3.5 h-3.5" />
          <span>{copy.exitFocusMode}</span>
        </button>
      )}

      {/* Frosted Liquid Glass Reader Top Toolbar — Balanced 3-Cluster Layout */}
      {!focusMode && (() => {
        const collapseHeader =
          preferences.readerAutoHideHeader &&
          headerAutoHidden &&
          !overflowOpen &&
          !leftDrawerOpen &&
          rightTool === 'none';
        return (
      <header
        className={`relative z-40 glass-bar lg-bar-tint shrink-0 border-x-0 border-t-0 safe-pt safe-px flex items-center justify-between gap-1.5 sm:gap-2.5 reader-header-bar reader-header-autohide ${
          preferences.readerExtraTopPadding ? 'reader-extra-top-pad' : ''
        } ${
          collapseHeader
            ? 'h-0 min-h-0 !py-0 !border-b-0 opacity-0 pointer-events-none overflow-hidden -translate-y-full'
            : preferences.readerHeaderCompact
            ? 'min-h-[44px] sm:min-h-[48px] py-1'
            : 'min-h-[52px] sm:min-h-[58px] py-1.5 sm:py-2'
        }`}
      >
        {/* START CLUSTER: Navigation, Contents, Search & Flexible Truncating Title */}
        <div className="relative z-10 flex items-center gap-1 sm:gap-2 min-w-0 flex-1 lg:max-w-[26%] xl:max-w-[28%] overflow-hidden">
          <button
            type="button"
            onClick={handleBackToLibrary}
            aria-label={copy.backToLibrary}
            className={`glass-tile rounded-full inline-flex items-center justify-center gap-1.5 text-xs font-semibold cursor-pointer shrink-0 whitespace-nowrap ${
              preferences.readerHeaderCompact
                ? 'px-2 py-1 min-h-[34px] min-w-[34px]'
                : 'px-2.5 sm:px-3 py-1.5 min-h-[36px] min-w-[36px] sm:min-h-[38px] sm:min-w-[38px]'
            }`}
          >
            {preferences.language === 'he' ? (
              <ArrowRight className="w-4 h-4 shrink-0" />
            ) : (
              <ArrowLeft className="w-4 h-4 shrink-0" />
            )}
            <span className="hidden sm:inline reader-landscape-compact-hide">{copy.backToLibrary}</span>
          </button>

          {resolvedToolbarButtons
            .filter((b) => b.id === 'rdr_toc' || b.id === 'rdr_search')
            .map(renderBuiltinToolbarButton)}

          {preferences.readerHeaderShowTitle && (
            <h1 className="hidden sm:block text-[13px] sm:text-sm font-semibold truncate min-w-0 flex-1 ps-0.5 sm:ps-1">
              {bookMeta ? bookMeta.displayName || bookMeta.title : '...'}
            </h1>
          )}
        </div>

        {/* CENTER CLUSTER: Page Navigator, Zoom & Annotation Tools Capsule */}
        <div className="hidden lg:flex items-center justify-center gap-2 min-w-0 flex-1 px-1 overflow-hidden">
          {isPdf && pdf && (
            <div className="lg-optical-pill rounded-full px-2 py-1 flex items-center gap-1.5 max-w-full overflow-x-auto no-scrollbar">
              <form
                dir="ltr"
                onSubmit={(e) => {
                  e.preventDefault();
                  jumpToPage(Number(pageInput) || currentPage);
                }}
                className="flex items-center gap-1 text-xs font-mono-num shrink-0 px-1"
              >
                <input
                  type="text"
                  inputMode="numeric"
                  value={pageInput}
                  onChange={(e) => setPageInput(e.target.value)}
                  onBlur={() => jumpToPage(Number(pageInput) || currentPage)}
                  aria-label="Page number"
                  className="glass-input w-11 text-center py-0.5 text-xs font-semibold min-h-[30px] rounded-full"
                />
                <span className="pe-1" style={{ color: 'var(--text-muted)' }}>
                  / {totalPages}
                </span>
              </form>

              <div className="w-px h-5 opacity-40" style={{ backgroundColor: 'var(--border-hairline)' }} />

              <div className="hidden lg:flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setZoomMode('custom');
                    setCustomScale(stepPdfScale(effectiveScale, -1));
                  }}
                  aria-label={copy.zoomOut}
                  className="min-w-[30px] min-h-[30px] flex items-center justify-center rounded-full cursor-pointer hover:bg-[var(--fill-hover)]"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoomMode((m) => (m === 'fit-width' ? 'fit-page' : 'fit-width'))}
                  title={zoomMode === 'fit-width' ? copy.fitPage : copy.fitWidth}
                  aria-label={zoomMode === 'fit-width' ? copy.fitPage : copy.fitWidth}
                  className="min-w-[44px] min-h-[30px] flex items-center justify-center rounded-full cursor-pointer text-[11px] font-mono-num font-semibold px-1.5"
                  style={{
                    backgroundColor: zoomMode !== 'custom' ? 'var(--accent-soft)' : 'transparent',
                    color: zoomMode !== 'custom' ? 'var(--accent-primary)' : 'var(--text-secondary)',
                  }}
                >
                  {Math.round(effectiveScale * 100)}%
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setZoomMode('custom');
                    setCustomScale(stepPdfScale(effectiveScale, 1));
                  }}
                  aria-label={copy.zoomIn}
                  className="min-w-[30px] min-h-[30px] flex items-center justify-center rounded-full cursor-pointer hover:bg-[var(--fill-hover)]"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="w-px h-5 opacity-40" style={{ backgroundColor: 'var(--border-hairline)' }} />

              {/* Direct Drawing & Highlighting Tools (respects Button Editor overrides) */}
              <div className="flex items-center gap-0.5">
                {(() => {
                  const drawBtn = builtinToolbarMap.get('rdr_draw');
                  if (drawBtn?.hidden) return null;
                  const lbl = drawBtn
                    ? preferences.language === 'he' ? drawBtn.labelHe : drawBtn.labelEn
                    : preferences.language === 'he' ? 'ציור חופשי (עט)' : 'Freehand Draw (Pen)';
                  return (
                    <button
                      type="button"
                      onClick={() => setAnnotationMode((m) => (m === 'draw' ? 'select' : 'draw'))}
                      title={drawBtn?.shortcut ? `${lbl} (${drawBtn.shortcut})` : lbl}
                      aria-label={lbl}
                      aria-pressed={annotationMode === 'draw'}
                      className={`min-w-[32px] min-h-[32px] flex items-center justify-center rounded-full cursor-pointer transition-all ${
                        annotationMode === 'draw' ? 'glass-tile-active' : 'hover:bg-[var(--fill-hover)]'
                      }`}
                      style={{
                        ...(annotationMode !== 'draw' && drawBtn?.bgColor ? { backgroundColor: drawBtn.bgColor } : {}),
                        color:
                          annotationMode === 'draw'
                            ? 'var(--accent-primary)'
                            : drawBtn?.textColor || 'var(--text-secondary)',
                      }}
                    >
                      {drawBtn ? <ButtonIconGlyph icon={drawBtn.icon} className="w-3.5 h-3.5" /> : <PenTool className="w-3.5 h-3.5" />}
                    </button>
                  );
                })()}

                {(() => {
                  const hlBtn = builtinToolbarMap.get('rdr_free_highlight');
                  if (hlBtn?.hidden) return null;
                  const lbl = hlBtn
                    ? preferences.language === 'he' ? hlBtn.labelHe : hlBtn.labelEn
                    : preferences.language === 'he' ? 'מרקר חופשי' : 'Freehand Highlighter';
                  return (
                    <button
                      type="button"
                      onClick={() =>
                        setAnnotationMode((m) => (m === 'free-highlight' ? 'select' : 'free-highlight'))
                      }
                      title={hlBtn?.shortcut ? `${lbl} (${hlBtn.shortcut})` : lbl}
                      aria-label={lbl}
                      aria-pressed={annotationMode === 'free-highlight'}
                      className={`min-w-[32px] min-h-[32px] flex items-center justify-center rounded-full cursor-pointer transition-all ${
                        annotationMode === 'free-highlight'
                          ? 'glass-tile-active'
                          : 'hover:bg-[var(--fill-hover)]'
                      }`}
                      style={{
                        ...(annotationMode !== 'free-highlight' && hlBtn?.bgColor ? { backgroundColor: hlBtn.bgColor } : {}),
                        color:
                          annotationMode === 'free-highlight'
                            ? 'var(--accent-primary)'
                            : hlBtn?.textColor || 'var(--text-secondary)',
                      }}
                    >
                      {hlBtn ? <ButtonIconGlyph icon={hlBtn.icon} className="w-3.5 h-3.5" /> : <Highlighter className="w-3.5 h-3.5" />}
                    </button>
                  );
                })()}

                {(() => {
                  const erBtn = builtinToolbarMap.get('rdr_eraser');
                  if (erBtn?.hidden) return null;
                  const lbl = erBtn
                    ? preferences.language === 'he' ? erBtn.labelHe : erBtn.labelEn
                    : preferences.language === 'he' ? 'מחק לציורים' : 'Ink Eraser';
                  return (
                    <button
                      type="button"
                      onClick={() => setAnnotationMode((m) => (m === 'eraser' ? 'select' : 'eraser'))}
                      title={erBtn?.shortcut ? `${lbl} (${erBtn.shortcut})` : lbl}
                      aria-label={lbl}
                      aria-pressed={annotationMode === 'eraser'}
                      className={`min-w-[32px] min-h-[32px] flex items-center justify-center rounded-full cursor-pointer transition-all ${
                        annotationMode === 'eraser' ? 'glass-tile-active' : 'hover:bg-[var(--fill-hover)]'
                      }`}
                      style={{
                        ...(annotationMode !== 'eraser' && erBtn?.bgColor ? { backgroundColor: erBtn.bgColor } : {}),
                        color:
                          annotationMode === 'eraser'
                            ? 'var(--accent-primary)'
                            : erBtn?.textColor || 'var(--text-secondary)',
                      }}
                    >
                      {erBtn ? <ButtonIconGlyph icon={erBtn.icon} className="w-3.5 h-3.5" /> : <Eraser className="w-3.5 h-3.5" />}
                    </button>
                  );
                })()}

                {(() => {
                  const rotBtn = builtinToolbarMap.get('rdr_rotate');
                  if (rotBtn?.hidden) return null;
                  const lbl = rotBtn
                    ? preferences.language === 'he' ? rotBtn.labelHe : rotBtn.labelEn
                    : preferences.language === 'he' ? 'סיבוב עמוד 90°' : 'Rotate 90°';
                  return (
                    <button
                      type="button"
                      onClick={() => setRotationOffset((cur) => stepRotation(cur, 90))}
                      title={rotBtn?.shortcut ? `${lbl} (${rotBtn.shortcut})` : lbl}
                      aria-label={lbl}
                      className="hidden 2xl:flex min-w-[32px] min-h-[32px] items-center justify-center rounded-full cursor-pointer hover:bg-[var(--fill-hover)]"
                      style={{
                        ...(rotBtn?.bgColor ? { backgroundColor: rotBtn.bgColor } : {}),
                        color:
                          rotationOffset !== 0
                            ? 'var(--accent-primary)'
                            : rotBtn?.textColor || 'var(--text-secondary)',
                      }}
                    >
                      {rotBtn ? <ButtonIconGlyph icon={rotBtn.icon} className="w-3.5 h-3.5" /> : <RotateCw className="w-3.5 h-3.5" />}
                    </button>
                  );
                })()}

                {(() => {
                  const pfBtn = builtinToolbarMap.get('rdr_paper_filter');
                  if (pfBtn?.hidden) return null;
                  const lbl = pfBtn
                    ? preferences.language === 'he' ? pfBtn.labelHe : pfBtn.labelEn
                    : preferences.language === 'he' ? 'מצב דף (מקורי/חם/כהה)' : 'Cycle paper filter';
                  return (
                    <button
                      type="button"
                      onClick={cyclePaperFilter}
                      title={pfBtn?.shortcut ? `${lbl} (${pfBtn.shortcut})` : lbl}
                      aria-label={lbl}
                      className="hidden 2xl:flex min-w-[32px] min-h-[32px] items-center justify-center rounded-full cursor-pointer hover:bg-[var(--fill-hover)]"
                      style={{
                        ...(pfBtn?.bgColor ? { backgroundColor: pfBtn.bgColor } : {}),
                        color:
                          preferences.paperFilter !== 'original'
                            ? 'var(--accent-primary)'
                            : pfBtn?.textColor || 'var(--text-secondary)',
                      }}
                    >
                      {pfBtn ? <ButtonIconGlyph icon={pfBtn.icon} className="w-3.5 h-3.5" /> : <SunMoon className="w-3.5 h-3.5" />}
                    </button>
                  );
                })()}

                <button
                  type="button"
                  onClick={() => void handleDownloadCurrentPage()}
                  title={preferences.language === 'he' ? 'הורדת עמוד כתמונה' : 'Download page PNG'}
                  aria-label={preferences.language === 'he' ? 'הורדת עמוד' : 'Download page'}
                  className="hidden 2xl:flex min-w-[32px] min-h-[32px] items-center justify-center rounded-full cursor-pointer hover:bg-[var(--fill-hover)]"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <Download className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  disabled={!hasCurrentPageUndo}
                  onClick={() => void handleUndoLastStroke()}
                  title={preferences.language === 'he' ? 'בטל (Ctrl+Z)' : 'Undo (Ctrl+Z)'}
                  aria-label={preferences.language === 'he' ? 'בטל פעולה אחרונה' : 'Undo'}
                  className="hidden md:flex min-w-[30px] min-h-[30px] items-center justify-center rounded-full cursor-pointer hover:bg-[var(--fill-hover)] disabled:opacity-30"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <Undo2 className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  disabled={!hasRedo}
                  onClick={() => void handleRedo()}
                  title={preferences.language === 'he' ? 'בצע מחדש (Ctrl+Shift+Z)' : 'Redo (Ctrl+Shift+Z)'}
                  aria-label={preferences.language === 'he' ? 'בצע מחדש' : 'Redo'}
                  className="hidden md:flex min-w-[30px] min-h-[30px] items-center justify-center rounded-full cursor-pointer hover:bg-[var(--fill-hover)] disabled:opacity-30"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <Redo2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* END CLUSTER: Page pill, Bookmark, Tools, Calc, Docs, References & Overflow */}
        <div className="flex items-center justify-end gap-1 sm:gap-1.5 shrink-0">
          {isPdf && pdf && preferences.readerHeaderShowPagePill && (
            <form
              dir="ltr"
              data-testid="reader-mobile-page-pill"
              onSubmit={(e) => {
                e.preventDefault();
                jumpToPage(Number(pageInput) || currentPage);
              }}
              className="flex lg:hidden items-center gap-0.5 text-[11px] font-mono-num shrink-0 bg-[var(--fill-tertiary)] border border-[var(--separator)] rounded-full px-1.5 py-0.5"
            >
              <input
                type="text"
                inputMode="numeric"
                value={pageInput}
                onChange={(e) => setPageInput(e.target.value)}
                onBlur={() => jumpToPage(Number(pageInput) || currentPage)}
                aria-label="Page number"
                className="w-7 bg-transparent text-center py-0.5 text-[11px] font-bold focus:outline-none"
              />
              <span className="pe-0.5 opacity-70" style={{ color: 'var(--text-muted)' }}>
                /{totalPages}
              </span>
            </form>
          )}

          {resolvedToolbarButtons
            .filter(
              (b) =>
                b.id === 'rdr_bookmark' ||
                b.id === 'rdr_area_highlight' ||
                b.id === 'rdr_calculator' ||
                b.id === 'rdr_tiktek' ||
                b.id === 'rdr_references' ||
                b.id === 'rdr_fullscreen'
            )
            .map(renderBuiltinToolbarButton)}

          {/* Dedicated Book Comments Toggle (visible on mobile too!) */}
          {(() => {
            const cmtBtn = builtinToolbarMap.get('rdr_comments');
            if (cmtBtn?.hidden) return null;
            const lbl = cmtBtn
              ? preferences.language === 'he' ? cmtBtn.labelHe : cmtBtn.labelEn
              : isHe ? 'תגובות בספר' : 'Book Comments';
            return (
              <button
                type="button"
                onClick={() => setRightTool((t) => (t === 'comments' ? 'none' : 'comments'))}
                aria-label={lbl}
                title={cmtBtn?.shortcut ? `${lbl} (${cmtBtn.shortcut})` : lbl}
                aria-pressed={rightTool === 'comments'}
                data-testid="reader-comments-toggle"
                className={`relative glass-tile rounded-full min-w-[34px] min-h-[34px] sm:min-w-[36px] sm:min-h-[36px] inline-flex items-center justify-center gap-1 px-1.5 sm:px-2 cursor-pointer ${
                  rightTool === 'comments' ? 'glass-tile-active' : ''
                }`}
                style={{
                  ...(rightTool !== 'comments' && cmtBtn?.bgColor ? { backgroundColor: cmtBtn.bgColor } : {}),
                  color:
                    rightTool === 'comments'
                      ? 'var(--accent-primary)'
                      : cmtBtn?.textColor || 'var(--text-secondary)',
                }}
              >
                {cmtBtn ? <ButtonIconGlyph icon={cmtBtn.icon} className="w-4 h-4" /> : <MessageSquare className="w-4 h-4" />}
                {bookCommentsCount > 0 && (
                  <span className="font-mono-num text-[10.5px] font-bold">
                    {bookCommentsCount}
                  </span>
                )}
              </button>
            );
          })()}

          {/* Dedicated Docs Studio Toggle */}
          {(() => {
            const docsBtn = builtinToolbarMap.get('rdr_docs');
            if (docsBtn?.hidden) return null;
            const lbl = docsBtn
              ? preferences.language === 'he' ? docsBtn.labelHe : docsBtn.labelEn
              : isHe ? 'עורך מסמכים' : 'Docs Studio';
            return (
              <button
                type="button"
                onClick={() => setRightTool((t) => (t === 'docs' ? 'none' : 'docs'))}
                aria-label={lbl}
                title={docsBtn?.shortcut ? `${lbl} (${docsBtn.shortcut})` : lbl}
                aria-pressed={rightTool === 'docs'}
                data-testid="reader-docs-toggle"
                className={`glass-tile rounded-full min-w-[36px] min-h-[36px] hidden sm:inline-flex reader-landscape-compact-hide items-center justify-center cursor-pointer ${
                  rightTool === 'docs' ? 'glass-tile-active' : ''
                }`}
                style={{
                  ...(rightTool !== 'docs' && docsBtn?.bgColor ? { backgroundColor: docsBtn.bgColor } : {}),
                  color:
                    rightTool === 'docs'
                      ? 'var(--accent-primary)'
                      : docsBtn?.textColor || 'var(--text-secondary)',
                }}
              >
                {docsBtn ? <ButtonIconGlyph icon={docsBtn.icon} className="w-4 h-4" /> : <FileText className="w-4 h-4" />}
              </button>
            );
          })()}

          {!builtinToolbarMap.get('rdr_timer')?.hidden && (
            <div className="hidden sm:inline-flex reader-landscape-compact-hide">
              <StudyTimerPopover />
            </div>
          )}

          {customToolbarButtons.map((btn) => (
            <div key={btn.id} className="hidden xl:inline-flex reader-landscape-compact-hide">
              <CustomButtonView
                label={preferences.language === 'he' ? btn.labelHe : btn.labelEn}
                icon={btn.icon}
                bgColor={btn.bgColor}
                textColor={btn.textColor}
                borderColor={btn.borderColor}
                size={btn.size}
                shape={btn.shape}
                shortcut={btn.shortcut}
                showLabel={btn.icon.kind === 'glyph' || btn.labelEn.length <= 14}
                onClick={() => executeSafeAction(btn.action, bookMeta)}
              />
            </div>
          ))}

          {/* Overflow Menu */}
          <div className="relative shrink-0" ref={overflowRef}>
            <button
              type="button"
              onClick={() => setOverflowOpen((v) => !v)}
              aria-label={copy.moreActions}
              aria-expanded={overflowOpen}
              className={`glass-tile rounded-full min-w-[36px] min-h-[36px] flex items-center justify-center cursor-pointer ${
                overflowOpen ? 'glass-tile-active' : ''
              }`}
              style={!overflowOpen ? { color: 'var(--text-secondary)' } : undefined}
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>

            {overflowOpen && (
              <>
                <div
                  className="fixed inset-0 z-30 bg-black/55 backdrop-blur-xl sm:hidden overscroll-contain pointer-events-auto"
                  onClick={() => setOverflowOpen(false)}
                  aria-hidden="true"
                />
                <div
                  className="lg-popover folio-radius-tile fixed sm:absolute inset-x-3 sm:inset-x-auto sm:end-0 top-[64px] sm:top-full mt-0 sm:mt-2 z-50 sm:w-[320px] max-h-[78dvh] overflow-y-auto p-2.5 text-sm daf-anim-pop space-y-1"
                  style={{ color: 'var(--text-primary)' }}
                >
                {/* Modern Reader View Controls (PDF Layout + Rotation + Ruler + Focus) */}
                {isPdf && (
                  <div className="px-2 py-1.5 space-y-2 border-b mb-1" style={{ borderColor: 'var(--border-hairline)' }}>
                    <div className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                      {copy.layoutModeLabel}
                    </div>
                    <div className="grid grid-cols-3 gap-1 text-[11px]">
                      {(
                        [
                          { id: 'continuous', icon: ScrollText, label: copy.layoutContinuous },
                          { id: 'single', icon: FileText, label: copy.layoutSingle },
                          { id: 'spread', icon: Columns2, label: copy.layoutSpread },
                        ] as const
                      ).map((item) => {
                        const Icon = item.icon;
                        const active = preferences.pdfLayoutMode === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => updatePreferences({ pdfLayoutMode: item.id })}
                            title={item.label}
                            aria-pressed={active}
                            className="flex flex-col items-center gap-1 rounded-lg border py-1.5 px-1 cursor-pointer"
                            style={{
                              backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                              borderColor: active ? 'var(--accent-primary)' : 'var(--border-hairline)',
                              color: active ? 'var(--accent-primary)' : 'var(--text-secondary)',
                            }}
                          >
                            <Icon className="w-3.5 h-3.5" />
                            <span className="truncate max-w-full">
                              {item.id === 'continuous'
                                ? preferences.language === 'he' ? 'רציף' : 'Scroll'
                                : item.id === 'single'
                                ? preferences.language === 'he' ? 'בודד' : 'Single'
                                : preferences.language === 'he' ? 'כפול' : 'Spread'}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {preferences.pdfLayoutMode === 'spread' && (
                      <label className="flex items-center justify-between gap-2 text-xs cursor-pointer pt-0.5">
                        <span style={{ color: 'var(--text-secondary)' }}>{copy.spreadCoverSeparate}</span>
                        <input
                          type="checkbox"
                          checked={preferences.spreadShowCover}
                          onChange={(e) => updatePreferences({ spreadShowCover: e.target.checked })}
                          className="accent-[var(--accent-primary)] w-3.5 h-3.5"
                        />
                      </label>
                    )}

                    <div className="flex items-center gap-1 pt-0.5">
                      <button
                        type="button"
                        onClick={() => setRotationOffset((cur) => stepRotation(cur, 90))}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border py-1.5 text-xs cursor-pointer hover:opacity-80"
                        style={{
                          borderColor: 'var(--border-hairline)',
                          color: rotationOffset !== 0 ? 'var(--accent-primary)' : 'var(--text-primary)',
                        }}
                      >
                        <RotateCw className="w-3.5 h-3.5" />
                        <span>{rotationOffset === 0 ? '90°' : `${rotationOffset}°`}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updatePreferences({ readingRulerEnabled: !preferences.readingRulerEnabled })
                        }
                        aria-pressed={preferences.readingRulerEnabled}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border py-1.5 text-xs cursor-pointer hover:opacity-80"
                        style={{
                          backgroundColor: preferences.readingRulerEnabled ? 'var(--accent-soft)' : 'transparent',
                          borderColor: preferences.readingRulerEnabled
                            ? 'var(--accent-primary)'
                            : 'var(--border-hairline)',
                          color: preferences.readingRulerEnabled
                            ? 'var(--accent-primary)'
                            : 'var(--text-primary)',
                        }}
                      >
                        <Ruler className="w-3.5 h-3.5" />
                        <span>{copy.readingRuler}</span>
                      </button>
                    </div>

                    {preferences.readingRulerEnabled && (
                      <label className="flex items-center gap-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        <span className="shrink-0">{copy.rulerHeight}</span>
                        <input
                          type="range"
                          min={36}
                          max={160}
                          value={preferences.readingRulerHeight}
                          onChange={(e) =>
                            updatePreferences({ readingRulerHeight: Number(e.target.value) })
                          }
                          className="flex-1 accent-[var(--accent-primary)]"
                        />
                      </label>
                    )}
                  </div>
                )}

                {resolvedMenuButtons.map((btn) => {
                  if (btn.hidden) return null;
                  if (
                    (btn.id === 'menu_fit_width' ||
                      btn.id === 'menu_fit_page' ||
                      btn.id === 'menu_download_page') &&
                    !isPdf
                  ) {
                    return null;
                  }
                  const label = preferences.language === 'he' ? btn.labelHe : btn.labelEn;
                  return (
                    <button
                      key={btn.id}
                      type="button"
                      data-testid={btn.id === 'menu_print' ? 'reader-print-btn' : undefined}
                      onClick={() => {
                        setOverflowOpen(false);
                        if (btn.id === 'menu_focus_mode') setFocusMode((v) => !v);
                        else if (btn.id === 'menu_reading_ruler') {
                          updatePreferences({ readingRulerEnabled: !preferences.readingRulerEnabled });
                        } else if (btn.id === 'menu_stats') setStatsModalOpen(true);
                        else if (btn.id === 'menu_print') {
                          if (isPdf && pdf) setPrintModalOpen(true);
                          else window.print();
                        } else if (btn.id === 'menu_fit_width') setZoomMode('fit-width');
                        else if (btn.id === 'menu_fit_page') setZoomMode('fit-page');
                        else if (btn.id === 'menu_download_page') void handleDownloadCurrentPage();
                        else if (btn.id === 'menu_tiktek') handleOpenTiktek();
                        else if (btn.id === 'menu_shortcuts') setShortcutsModalOpen(true);
                      }}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2 text-start min-h-[36px] rounded-xl hover:opacity-80 cursor-pointer text-[13px]"
                      style={{
                        backgroundColor: btn.bgColor || 'transparent',
                        color: btn.textColor || 'var(--text-primary)',
                      }}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <ButtonIconGlyph icon={btn.icon} />
                        <span className="truncate">{label}</span>
                      </span>
                      {btn.shortcut && (
                        <span className="text-[11px] font-mono-num shrink-0" style={{ color: 'var(--text-muted)' }}>
                          {btn.shortcut}
                        </span>
                      )}
                    </button>
                  );
                })}

                {/* Compact 4x2 Page Mode Swatch Grid */}
                <div
                  className="px-2 py-2 border-t space-y-1.5"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                      {isHe ? 'מצב דף (ערכת עמוד)' : 'Page Mode'}
                    </span>
                    <span className="text-[11px] font-medium" style={{ color: 'var(--accent-primary)' }}>
                      {isHe
                        ? getPaperTheme(preferences.paperFilter).labelHe
                        : getPaperTheme(preferences.paperFilter).labelEn}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {READER_PAPER_THEMES.map((mode) => {
                      const active = preferences.paperFilter === mode.id;
                      const label = isHe ? mode.labelHe : mode.labelEn;
                      return (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => updatePreferences({ paperFilter: mode.id })}
                          aria-pressed={active}
                          title={label}
                          className={`flex flex-col items-center gap-1 rounded-lg px-1 py-1.5 border text-[10px] font-medium cursor-pointer transition-all ${
                            active
                              ? 'border-[var(--accent-primary)] ring-1 ring-[var(--accent-primary)] bg-[var(--accent-soft)]'
                              : 'border-[var(--border-hairline)] hover:bg-[var(--fill-hover)]'
                          }`}
                        >
                          <span
                            className="w-7 h-3.5 rounded border flex items-center justify-center shrink-0"
                            style={{
                              backgroundColor: mode.swatchHex,
                              borderColor: 'rgba(128,128,128,0.35)',
                            }}
                          >
                            <span
                              className="block w-3 h-[2px] rounded-full"
                              style={{ backgroundColor: mode.swatchFg }}
                            />
                          </span>
                          <span className="truncate w-full text-center leading-tight">{label.split(' ')[0]}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Website Theme Switcher inside Reader Popup Menu */}
                <div
                  className="px-2 py-2 border-t space-y-1.5"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                      {isHe ? 'ערכת נושא לאתר' : 'Website Theme'}
                    </span>
                    <span className="text-[11px] font-medium truncate max-w-[140px]" style={{ color: 'var(--accent-primary)' }}>
                      {isHe ? activeTheme.nameHe : activeTheme.nameEn}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1 max-h-[120px] overflow-y-auto no-scrollbar">
                    {allThemes.map((th) => {
                      const active = th.id === activeTheme.id;
                      return (
                        <button
                          key={th.id}
                          type="button"
                          onClick={() =>
                            updatePreferences({
                              themeId: th.id,
                              wallpaperId: th.recommendedWallpaper || preferences.wallpaperId,
                            })
                          }
                          aria-pressed={active}
                          className={`flex items-center gap-1.5 rounded-lg px-2 py-1 border text-[10.5px] font-medium cursor-pointer transition-all min-h-[30px] text-start ${
                            active
                              ? 'border-[var(--accent-primary)] ring-1 ring-[var(--accent-primary)] bg-[var(--accent-soft)]'
                              : 'border-[var(--border-hairline)] hover:bg-[var(--fill-hover)]'
                          }`}
                        >
                          <span
                            className="w-3.5 h-3.5 rounded-full border shrink-0"
                            style={{
                              background: `linear-gradient(135deg, ${th.tokens.bgCanvas} 40%, ${th.tokens.accentPrimary} 100%)`,
                              borderColor: 'rgba(128,128,128,0.35)',
                            }}
                          />
                          <span className="truncate">{isHe ? th.nameHe : th.nameEn}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Show Wallpaper in PDF Reader Toggle */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={preferences.showWallpaperInReader}
                  onClick={() =>
                    updatePreferences({ showWallpaperInReader: !preferences.showWallpaperInReader })
                  }
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 text-start min-h-[38px] rounded-xl hover:bg-[var(--fill-hover)] cursor-pointer"
                >
                  <span className="text-xs font-medium truncate">
                    {isHe ? 'הצגת רקע בקורא PDF' : 'Show wallpaper in PDF reader'}
                  </span>
                  <span
                    className="w-[38px] h-[22px] rounded-full p-[2px] transition-colors shrink-0 flex items-center"
                    style={{
                      backgroundColor: preferences.showWallpaperInReader
                        ? '#34C759'
                        : 'var(--fill-tertiary)',
                    }}
                  >
                    <span
                      className={`w-[18px] h-[18px] rounded-full bg-white shadow-sm transition-transform ${
                        preferences.showWallpaperInReader
                          ? 'ltr:translate-x-[16px] rtl:-translate-x-[16px]'
                          : 'translate-x-0'
                      }`}
                    />
                  </span>
                </button>

                {/* Reader Display & Performance Customizations */}
                <div
                  className="px-2 py-2 border-t space-y-2.5"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <div className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                    {isHe ? 'התאמות תצוגה וביצועים' : 'Display & Performance'}
                  </div>

                  {isPdf && (
                    <div className="space-y-2">
                      {/* Page Gap */}
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span style={{ color: 'var(--text-secondary)' }}>
                          {isHe ? 'רווח בין עמודים' : 'Page Gap'}
                        </span>
                        <div className="inline-flex rounded-lg border p-0.5 gap-0.5" style={{ borderColor: 'var(--border-hairline)' }}>
                          {(
                            [
                              { id: 'tight' as const, label: isHe ? 'צמוד' : 'Tight' },
                              { id: 'normal' as const, label: isHe ? 'רגיל' : 'Normal' },
                              { id: 'airy' as const, label: isHe ? 'מרווח' : 'Airy' },
                            ]
                          ).map((opt) => {
                            const active = preferences.pdfPageGap === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => updatePreferences({ pdfPageGap: opt.id })}
                                aria-pressed={active}
                                className="px-2 py-0.5 rounded-md cursor-pointer font-medium"
                                style={{
                                  backgroundColor: active ? 'var(--accent-primary)' : 'transparent',
                                  color: active ? 'var(--accent-text)' : 'var(--text-secondary)',
                                }}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Page Shadow */}
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span style={{ color: 'var(--text-secondary)' }}>
                          {isHe ? 'צל עמוד' : 'Page Shadow'}
                        </span>
                        <div className="inline-flex rounded-lg border p-0.5 gap-0.5" style={{ borderColor: 'var(--border-hairline)' }}>
                          {(
                            [
                              { id: 'none' as const, label: isHe ? 'ללא' : 'None' },
                              { id: 'soft' as const, label: isHe ? 'רך' : 'Soft' },
                              { id: 'deep' as const, label: isHe ? 'עמוק' : 'Deep' },
                            ]
                          ).map((opt) => {
                            const active = preferences.pdfPageShadow === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => updatePreferences({ pdfPageShadow: opt.id })}
                                aria-pressed={active}
                                className="px-2 py-0.5 rounded-md cursor-pointer font-medium"
                                style={{
                                  backgroundColor: active ? 'var(--accent-primary)' : 'transparent',
                                  color: active ? 'var(--accent-text)' : 'var(--text-secondary)',
                                }}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Page Corners */}
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span style={{ color: 'var(--text-secondary)' }}>
                          {isHe ? 'פינות עמוד' : 'Page Corners'}
                        </span>
                        <div className="inline-flex rounded-lg border p-0.5 gap-0.5" style={{ borderColor: 'var(--border-hairline)' }}>
                          {(
                            [
                              { id: 'sharp' as const, label: isHe ? 'חד' : 'Sharp' },
                              { id: 'subtle' as const, label: isHe ? 'עדין' : 'Subtle' },
                              { id: 'rounded' as const, label: isHe ? 'עגול' : 'Round' },
                            ]
                          ).map((opt) => {
                            const active = preferences.pdfPageRadius === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => updatePreferences({ pdfPageRadius: opt.id })}
                                aria-pressed={active}
                                className="px-2 py-0.5 rounded-md cursor-pointer font-medium"
                                style={{
                                  backgroundColor: active ? 'var(--accent-primary)' : 'transparent',
                                  color: active ? 'var(--accent-text)' : 'var(--text-secondary)',
                                }}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* PDF Sharpness */}
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span style={{ color: 'var(--text-secondary)' }}>
                          {isHe ? 'חדות רינדור' : 'Sharpness'}
                        </span>
                        <div className="inline-flex rounded-lg border p-0.5 gap-0.5" style={{ borderColor: 'var(--border-hairline)' }}>
                          {(
                            [
                              { id: 'saver' as const, label: isHe ? 'חיסכון' : 'Saver' },
                              { id: 'auto' as const, label: isHe ? 'אוטו' : 'Auto' },
                              { id: 'sharp' as const, label: isHe ? 'חד' : 'Sharp' },
                            ]
                          ).map((opt) => {
                            const active = preferences.pdfSharpness === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => updatePreferences({ pdfSharpness: opt.id })}
                                aria-pressed={active}
                                className="px-2 py-0.5 rounded-md cursor-pointer font-medium"
                                style={{
                                  backgroundColor: active ? 'var(--accent-primary)' : 'transparent',
                                  color: active ? 'var(--accent-text)' : 'var(--text-secondary)',
                                }}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Performance Mode */}
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span style={{ color: 'var(--text-secondary)' }}>
                      {isHe ? 'מצב ביצועים' : 'Performance'}
                    </span>
                    <div className="inline-flex rounded-lg border p-0.5 gap-0.5" style={{ borderColor: 'var(--border-hairline)' }}>
                      {(
                        [
                          { id: 'quality' as const, label: isHe ? 'איכות' : 'Quality' },
                          { id: 'balanced' as const, label: isHe ? 'מאוזן' : 'Balanced' },
                          { id: 'battery' as const, label: isHe ? 'סוללה' : 'Battery' },
                        ]
                      ).map((opt) => {
                        const active = preferences.performanceMode === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => updatePreferences({ performanceMode: opt.id })}
                            aria-pressed={active}
                            className="px-2 py-0.5 rounded-md cursor-pointer font-medium"
                            style={{
                              backgroundColor: active ? 'var(--accent-primary)' : 'transparent',
                              color: active ? 'var(--accent-text)' : 'var(--text-secondary)',
                            }}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Quick Reader Opacity & Dimming Sliders */}
                  <div className="space-y-1.5 pt-0.5">
                    <label className="flex items-center gap-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      <span className="shrink-0 w-16">{isHe ? 'אטימות UI' : 'UI Opacity'}</span>
                      <input
                        type="range"
                        min={1}
                        max={100}
                        value={preferences.readerUiOpacity}
                        onChange={(e) => updatePreferences({ readerUiOpacity: Number(e.target.value) })}
                        className="flex-1 accent-[var(--accent-primary)]"
                      />
                      <span className="w-7 text-end font-mono-num">{preferences.readerUiOpacity}%</span>
                    </label>
                    <label className="flex items-center gap-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      <span className="shrink-0 w-16">{isHe ? 'החשכת UI' : 'UI Dim'}</span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={preferences.readerUiDim}
                        onChange={(e) => updatePreferences({ readerUiDim: Number(e.target.value) })}
                        className="flex-1 accent-[var(--accent-primary)]"
                      />
                      <span className="w-7 text-end font-mono-num">{preferences.readerUiDim}%</span>
                    </label>
                  </div>

                  {/* Header Layout Toggles */}
                  <div className="grid grid-cols-2 gap-1 text-[11px] pt-0.5">
                    {(
                      [
                        {
                          key: 'readerHeaderShowTitle' as const,
                          label: isHe ? 'שם הספר בסרגל' : 'Header Title',
                        },
                        {
                          key: 'readerHeaderShowPagePill' as const,
                          label: isHe ? 'מספר עמוד בנייד' : 'Page Pill',
                        },
                        {
                          key: 'readerExtraTopPadding' as const,
                          label: isHe ? 'מרווח למצלמה' : 'Cutout Margin',
                        },
                        {
                          key: 'readerAutoHideHeader' as const,
                          label: isHe ? 'הסתרה בגלילה' : 'Auto-hide Bar',
                        },
                      ]
                    ).map((toggle) => {
                      const active = preferences[toggle.key];
                      return (
                        <button
                          key={toggle.key}
                          type="button"
                          aria-pressed={active}
                          onClick={() => updatePreferences({ [toggle.key]: !active })}
                          className="rounded-lg border px-2 py-1.5 text-center font-medium cursor-pointer truncate"
                          style={{
                            backgroundColor: active ? 'var(--accent-primary)' : 'transparent',
                            borderColor: active ? 'var(--accent-primary)' : 'var(--border-hairline)',
                            color: active ? 'var(--accent-text)' : 'var(--text-secondary)',
                          }}
                        >
                          {toggle.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div
                  className="my-1 border-t"
                  style={{ borderColor: 'var(--border-hairline)' }}
                />

                {/* Always-reachable quick actions (especially when hidden on compact mobile/landscape header) */}
                <button
                  type="button"
                  data-testid="reader-overflow-bookmark-btn"
                  onClick={() => {
                    void handleToggleBookmark();
                    setOverflowOpen(false);
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 text-start min-h-[38px] rounded-xl hover:opacity-80 cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Bookmark
                      className="w-4 h-4"
                      fill={currentPageBookmark ? 'currentColor' : 'none'}
                    />
                    <span>
                      {currentPageBookmark
                        ? isHe ? 'הסרת סימנייה' : 'Remove Bookmark'
                        : isHe ? 'שמירת סימנייה' : 'Bookmark Page'}
                    </span>
                  </span>
                </button>
                {isPdf && (
                  <button
                    type="button"
                    onClick={() => {
                      setAnnotationMode((m) => (m === 'area' ? 'select' : 'area'));
                      setOverflowOpen(false);
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-start min-h-[38px] rounded-xl hover:opacity-80 cursor-pointer"
                  >
                    <Scan className="w-4 h-4" />
                    <span>{isHe ? 'סימון אזור' : 'Area Highlight'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setRightTool((t) => (t === 'docs' ? 'none' : 'docs'));
                    setOverflowOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-start min-h-[38px] rounded-xl hover:opacity-80 cursor-pointer"
                >
                  <FileText className="w-4 h-4" />
                  <span>{isHe ? 'עורך מסמכים' : 'Docs Studio'}</span>
                </button>
                <button
                  type="button"
                  data-testid="reader-overflow-comments-btn"
                  onClick={() => {
                    setRightTool((t) => (t === 'comments' ? 'none' : 'comments'));
                    setOverflowOpen(false);
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 text-start min-h-[38px] rounded-xl hover:opacity-80 cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <MessageSquare className="w-4 h-4" />
                    <span>{isHe ? 'תגובות בספר' : 'Book Comments'}</span>
                  </span>
                  {bookCommentsCount > 0 && (
                    <span
                      className="text-[10.5px] font-bold px-1.5 py-0.5 rounded-full tabular-nums"
                      style={{
                        backgroundColor: 'var(--accent-soft)',
                        color: 'var(--accent-primary)',
                      }}
                    >
                      {bookCommentsCount}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRightTool('reference');
                    setOverflowOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-start min-h-[38px] rounded-xl hover:opacity-80 cursor-pointer"
                >
                  <BookOpen className="w-4 h-4" />
                  <span>{copy.references}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    toggleCalculator();
                    setOverflowOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-start min-h-[38px] rounded-xl hover:opacity-80 cursor-pointer"
                >
                  <Calculator className="w-4 h-4" />
                  <span>{copy.calculator}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void handleToggleFullscreen();
                    setOverflowOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-start min-h-[38px] rounded-xl hover:opacity-80 cursor-pointer"
                >
                  <Minimize2 className="w-4 h-4" />
                  <span>{isFullscreen ? (isHe ? 'יציאה ממסך מלא' : 'Exit Fullscreen') : (isHe ? 'מסך מלא' : 'Fullscreen')}</span>
                </button>

                {customMenuButtons.length > 0 && (
                  <>
                    <div
                      className="my-1 border-t"
                      style={{ borderColor: 'var(--border-hairline)' }}
                    />
                    <div className="space-y-1 p-0.5">
                      {customMenuButtons.map((btn) => (
                        <CustomButtonView
                          key={btn.id}
                          fullWidth
                          label={preferences.language === 'he' ? btn.labelHe : btn.labelEn}
                          icon={btn.icon}
                          bgColor={btn.bgColor}
                          textColor={btn.textColor}
                          borderColor={btn.borderColor}
                          size={btn.size}
                          shape={btn.shape}
                          shortcut={btn.shortcut}
                          onClick={() => {
                            setOverflowOpen(false);
                            executeSafeAction(btn.action, bookMeta);
                          }}
                        />
                      ))}
                    </div>
                  </>
                )}

                {!isPdf && !resolvedMenuButtons.some((b) => b.id === 'menu_shortcuts' && !b.hidden) && (
                  <button
                    type="button"
                    onClick={() => {
                      setOverflowOpen(false);
                      setShortcutsModalOpen(true);
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-start min-h-[38px] rounded-xl hover:opacity-80 cursor-pointer"
                  >
                    <Keyboard className="w-4 h-4" />
                    <span>{copy.shortcutsTitle}</span>
                  </button>
                )}
                </div>
              </>
            )}
          </div>
        </div>
      </header>
        );
      })()}

      {/* Tap-to-reveal slim top edge zone when Reader Header is auto-hidden */}
      {!focusMode && preferences.readerAutoHideHeader && headerAutoHidden && (
        <button
          type="button"
          onClick={() => setHeaderAutoHidden(false)}
          aria-label={isHe ? 'הצגת סרגל הקורא' : 'Show reader header'}
          className="fixed inset-x-0 top-0 h-5 z-40 cursor-pointer bg-transparent"
        />
      )}

      {/* Slim Readwise-style Reading Progress Hairline */}
      {totalPages > 0 && (
        <div
          aria-hidden="true"
          className="h-[2px] w-full shrink-0 overflow-hidden"
          style={{ backgroundColor: 'var(--border-hairline)' }}
        >
          <div
            className="h-full transition-[width] duration-300 ease-out"
            style={{
              width: `${readingPercent}%`,
              backgroundColor: 'var(--accent-primary)',
            }}
          />
        </div>
      )}

      {/* Manual Area Highlight & Freehand Drawing / Highlighter Controls Bar */}
      {/* Subtle S Pen Side-Button Active Indicator */}
      {stylusButtonEraseActive && (
        <div className="fixed bottom-18 sm:bottom-5 left-1/2 -translate-x-1/2 z-50 pointer-events-none daf-anim-pop">
          <div className="lg-popover rounded-full px-3.5 py-1.5 flex items-center gap-2 text-xs font-semibold shadow-lg">
            <Eraser className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
            <span>{isHe ? 'מחק S Pen פעיל (שחרר לחזרה לעט)' : 'S Pen Eraser active (release to return)'}</span>
          </div>
        </div>
      )}

      {isPdf &&
        annotationMode !== 'select' &&
        !(stylusButtonEraseActive && lastToolBeforeStylusEraseRef.current === 'select') && (
        <div
          className="glass-bar rounded-none shrink-0 border-x-0 border-t-0 safe-px py-1.5 sm:py-2 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center justify-between gap-2 sm:gap-3 text-xs daf-anim-fade"
        >
          {/* Mode Switcher — fits cleanly on 390px mobile without clipped edges */}
          <div className="flex items-center justify-between sm:justify-start gap-1 sm:gap-1.5 overflow-x-auto no-scrollbar flex-nowrap shrink-0">
            <div className="flex items-center gap-1 sm:gap-1.5 flex-nowrap">
            {(
              [
                { id: 'select' as const, icon: MousePointer2, label: preferences.language === 'he' ? 'בחירה' : 'Select' },
                { id: 'area' as const, icon: Scan, label: preferences.language === 'he' ? 'אזור' : 'Area' },
                { id: 'comment' as const, icon: MessageSquarePlus, label: preferences.language === 'he' ? 'תגובה' : 'Comment' },
                { id: 'draw' as const, icon: PenTool, label: preferences.language === 'he' ? 'עט' : 'Pen' },
                { id: 'free-highlight' as const, icon: Highlighter, label: preferences.language === 'he' ? 'מרקר' : 'Mark' },
                { id: 'eraser' as const, icon: Eraser, label: preferences.language === 'he' ? 'מחק' : 'Erase' },
              ]
            ).map((m) => {
              const Icon = m.icon;
              const active = annotationMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setAnnotationMode(m.id)}
                  aria-pressed={active}
                  className={`inline-flex items-center gap-1 sm:gap-1.5 rounded-full px-2 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold cursor-pointer transition-all whitespace-nowrap shrink-0 ${
                    active ? 'glass-tile-active' : 'glass-tile'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{m.label}</span>
                </button>
              );
            })}
            </div>
            <button
              type="button"
              onClick={() => setAnnotationMode('select')}
              aria-label={copy.close}
              className="sm:hidden glass-tile rounded-full w-7.5 h-7.5 flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Active Tool Controls */}
          {annotationMode === 'comment' ? (
            <div className="flex items-center gap-2 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
              <MessageSquarePlus className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
              <span>
                {isHe
                  ? 'לחצו במקום כלשהו בעמוד להצמדת תגובה'
                  : 'Click anywhere on the page to pin a comment'}
              </span>
            </div>
          ) : annotationMode === 'area' ? (
            <div className="flex items-center gap-2">
              <span className="hidden sm:inline opacity-75">{copy.areaHighlightHint}</span>
              {HIGHLIGHT_OPTIONS.map((opt) => (
                <button
                  key={opt.color}
                  type="button"
                  onClick={() => setActiveAreaColor(opt.color)}
                  aria-label={opt.color}
                  className="w-5.5 h-5.5 rounded-full border-2 cursor-pointer transition-transform hover:scale-110"
                  style={{
                    backgroundColor: opt.hex,
                    borderColor:
                      activeAreaColor === opt.color ? 'var(--text-primary)' : 'rgba(255,255,255,0.2)',
                  }}
                />
              ))}
            </div>
          ) : annotationMode === 'eraser' ? (
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
              {/* Partial vs Whole-Stroke Eraser Mode */}
              <div className="inline-flex items-center rounded-full p-0.5 glass-tile" role="group" aria-label={isHe ? 'סוג מחיקה' : 'Eraser mode'}>
                {(
                  [
                    { id: 'partial' as const, label: isHe ? 'מחיקה חלקית' : 'Partial' },
                    { id: 'stroke' as const, label: isHe ? 'מחיקת קו' : 'Whole stroke' },
                  ]
                ).map((mode) => {
                  const active = eraserBehavior === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setEraserBehavior(mode.id)}
                      aria-pressed={active}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold cursor-pointer transition-all ${
                        active ? 'glass-tile-active' : 'opacity-75 hover:opacity-100'
                      }`}
                    >
                      {mode.label}
                    </button>
                  );
                })}
              </div>

              {/* Eraser Diameter (px) Slider */}
              <label className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="inline-block rounded-full shrink-0 border-2"
                  style={{
                    width: `${Math.min(24, Math.max(8, eraserSize * 0.45))}px`,
                    height: `${Math.min(24, Math.max(8, eraserSize * 0.45))}px`,
                    borderColor: 'var(--text-primary)',
                    backgroundColor: 'rgba(255,255,255,0.18)',
                  }}
                />
                <input
                  type="range"
                  min={8}
                  max={64}
                  step={2}
                  value={eraserSize}
                  onChange={(e) => setEraserSize(Number(e.target.value))}
                  aria-label={isHe ? 'גודל מחק' : 'Eraser size'}
                  className="w-20 accent-[var(--accent-primary)]"
                />
                <span className="font-mono-num text-[11px] w-8 opacity-80">
                  {eraserSize}px
                </span>
              </label>

              {/* Stylus vs Finger Toggle */}
              <button
                type="button"
                onClick={() => setAllowFingerDraw((v) => !v)}
                aria-pressed={allowFingerDraw}
                title={
                  isHe
                    ? 'עט/סטיילוס מוחק תמיד אוטומטית. הפעל כדי למחוק גם עם אצבע.'
                    : 'Stylus/pen erases automatically. Toggle to also erase with finger.'
                }
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                  allowFingerDraw ? 'glass-tile-active' : 'glass-tile'
                }`}
              >
                <Hand className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">
                  {allowFingerDraw
                    ? isHe
                      ? 'מחיקה באצבע: פעיל'
                      : 'Finger erase: ON'
                    : isHe
                      ? 'עט בלבד (אצבע גוללת)'
                      : 'Pen only (finger scrolls)'}
                </span>
                <span className="sm:hidden">
                  {allowFingerDraw ? (isHe ? 'אצבע' : 'Touch') : isHe ? 'עט' : 'Pen'}
                </span>
              </button>

              {/* Undo / Clear Page Strokes */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={!hasCurrentPageUndo}
                  onClick={() => void handleUndoLastStroke()}
                  title={isHe ? 'בטל פעולה אחרונה' : 'Undo last ink action'}
                  aria-label={isHe ? 'בטל פעולה אחרונה' : 'Undo last ink action'}
                  className="glass-tile rounded-full w-7.5 h-7.5 flex items-center justify-center cursor-pointer disabled:opacity-35"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={currentPageStrokes.length === 0}
                  onClick={() => void handleClearPageStrokes()}
                  title={isHe ? 'נקה ציורים בעמוד' : 'Clear page drawings'}
                  aria-label={isHe ? 'נקה ציורים בעמוד' : 'Clear page drawings'}
                  className="glass-tile rounded-full w-7.5 h-7.5 flex items-center justify-center text-red-400 cursor-pointer disabled:opacity-35"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              {/* Preset Swatches + Custom Color Wheel */}
              <div className="flex items-center gap-1.5">
                {(annotationMode === 'free-highlight'
                  ? FREE_HIGHLIGHT_PRESETS
                  : DRAW_COLOR_PRESETS
                ).map((hex) => {
                  const activeHex =
                    annotationMode === 'free-highlight' ? freeHighlightColor : drawColor;
                  return (
                    <button
                      key={hex}
                      type="button"
                      onClick={() =>
                        annotationMode === 'free-highlight'
                          ? setFreeHighlightColor(hex)
                          : setDrawColor(hex)
                      }
                      aria-label={hex}
                      className="w-5.5 h-5.5 rounded-full border-2 cursor-pointer transition-transform hover:scale-110"
                      style={{
                        backgroundColor: hex,
                        borderColor:
                          activeHex.toLowerCase() === hex.toLowerCase()
                            ? 'var(--text-primary)'
                            : 'rgba(255,255,255,0.25)',
                      }}
                    />
                  );
                })}
                <ColorPicker
                  value={annotationMode === 'free-highlight' ? freeHighlightColor : drawColor}
                  onChange={(hex) =>
                    annotationMode === 'free-highlight'
                      ? setFreeHighlightColor(hex)
                      : setDrawColor(hex)
                  }
                  variant="wheel"
                  size="sm"
                  label={
                    annotationMode === 'free-highlight'
                      ? preferences.language === 'he'
                        ? 'צבע מרקר'
                        : 'Highlighter color'
                      : preferences.language === 'he'
                      ? 'צבע עט'
                      : 'Pen color'
                  }
                  title={preferences.language === 'he' ? 'צבע מותאם אישית' : 'Custom color'}
                  presets={
                    annotationMode === 'free-highlight'
                      ? FREE_HIGHLIGHT_PRESETS
                      : DRAW_COLOR_PRESETS
                  }
                />
              </div>

              {/* Stroke Width (px) Slider */}
              <label className="flex items-center gap-2">
                <span
                  className="inline-block rounded-full shrink-0 border border-white/25"
                  style={{
                    width: `${Math.min(20, Math.max(5, annotationMode === 'free-highlight' ? freeHighlightWidth * 0.7 : drawWidth * 1.4))}px`,
                    height: `${Math.min(20, Math.max(5, annotationMode === 'free-highlight' ? freeHighlightWidth * 0.7 : drawWidth * 1.4))}px`,
                    backgroundColor:
                      annotationMode === 'free-highlight' ? freeHighlightColor : drawColor,
                    opacity: annotationMode === 'free-highlight' ? 0.55 : 1,
                  }}
                />
                <input
                  type="range"
                  min={annotationMode === 'free-highlight' ? 6 : 1}
                  max={annotationMode === 'free-highlight' ? 36 : 24}
                  step={1}
                  value={annotationMode === 'free-highlight' ? freeHighlightWidth : drawWidth}
                  onChange={(e) =>
                    annotationMode === 'free-highlight'
                      ? setFreeHighlightWidth(Number(e.target.value))
                      : setDrawWidth(Number(e.target.value))
                  }
                  aria-label={preferences.language === 'he' ? 'עובי קו' : 'Stroke width'}
                  className="w-20 accent-[var(--accent-primary)]"
                />
                <span className="font-mono-num text-[11px] w-8 opacity-80">
                  {annotationMode === 'free-highlight' ? freeHighlightWidth : drawWidth}px
                </span>
              </label>

              {/* Stylus vs Finger Toggle */}
              <button
                type="button"
                onClick={() => setAllowFingerDraw((v) => !v)}
                aria-pressed={allowFingerDraw}
                title={
                  preferences.language === 'he'
                    ? 'עט/סטיילוס מצייר תמיד אוטומטית. הפעל כדי לצייר גם עם אצבע.'
                    : 'Stylus/pen draws automatically. Toggle to also draw with finger.'
                }
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                  allowFingerDraw ? 'glass-tile-active' : 'glass-tile'
                }`}
              >
                <Hand className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">
                  {allowFingerDraw
                    ? preferences.language === 'he'
                      ? 'ציור באצבע: פעיל'
                      : 'Finger draw: ON'
                    : preferences.language === 'he'
                      ? 'עט בלבד (אצבע גוללת)'
                      : 'Pen only (finger scrolls)'}
                </span>
                <span className="sm:hidden">
                  {allowFingerDraw ? (isHe ? 'אצבע' : 'Touch') : isHe ? 'עט' : 'Pen'}
                </span>
              </button>

              {/* Undo / Clear Page Strokes */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={!hasCurrentPageUndo}
                  onClick={() => void handleUndoLastStroke()}
                  title={preferences.language === 'he' ? 'בטל פעולה אחרונה' : 'Undo last ink action'}
                  aria-label={preferences.language === 'he' ? 'בטל פעולה אחרונה' : 'Undo last ink action'}
                  className="glass-tile rounded-full w-7.5 h-7.5 flex items-center justify-center cursor-pointer disabled:opacity-35"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={currentPageStrokes.length === 0}
                  onClick={() => void handleClearPageStrokes()}
                  title={preferences.language === 'he' ? 'נקה ציורים בעמוד' : 'Clear page drawings'}
                  aria-label={preferences.language === 'he' ? 'נקה ציורים בעמוד' : 'Clear page drawings'}
                  className="glass-tile rounded-full w-7.5 h-7.5 flex items-center justify-center text-red-400 cursor-pointer disabled:opacity-35"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => setAnnotationMode('select')}
            className="hidden sm:inline-flex glass-tile rounded-full px-3 py-1 text-xs font-semibold cursor-pointer"
          >
            {copy.close}
          </button>
        </div>
      )}

      {/* Main Reader Split Area */}
      <div className="relative flex-1 min-h-0 flex overflow-hidden">
        {/* Left Navigation Drawer */}
        {leftDrawerOpen && (
          <div
            className={
              layout.isCompactRail
                ? 'absolute inset-y-0 start-0 z-30 w-80 max-w-[90vw] shadow-xl overflow-hidden daf-anim-slide-inline'
                : 'w-72 xl:w-80 shrink-0 h-full overflow-hidden daf-anim-slide-inline'
            }
          >
            <ReaderLeftDrawer
              activeTab={leftTab}
              onTabChange={setLeftTab}
              onClose={() => setLeftDrawerOpen(false)}
              isPdf={Boolean(isPdf)}
              pdf={pdf}
              bookTitle={bookMeta?.displayName || bookMeta?.title}
              currentPage={currentPage}
              tocItems={mergedToc}
              docxHeadings={binary?.headings ?? []}
              onJumpToPage={(page) => {
                jumpToPage(page);
                if (layout.isNarrowViewport) setLeftDrawerOpen(false);
              }}
              onJumpToHeading={(id) => {
                setDocxHeadingJump({ id, nonce: Date.now() });
                if (layout.isNarrowViewport) setLeftDrawerOpen(false);
              }}
              onAddCustomToc={async (title, page) => {
                if (!bookMeta) return;
                const nextToc = [...(bookMeta.customToc ?? []), { title, page }];
                await updateBookMeta(bookId, { customToc: nextToc });
                await refreshLibrary();
              }}
              onBulkImportToc={async (items, replace) => {
                if (!bookMeta || items.length === 0) return;
                const nextToc = replace ? items : [...(bookMeta.customToc ?? []), ...items];
                await updateBookMeta(bookId, { customToc: nextToc });
                await refreshLibrary();
              }}
              onDeleteCustomToc={async (idx) => {
                if (!bookMeta) return;
                const custom = bookMeta.customToc ?? [];
                if (idx < 0 || idx >= custom.length) return;
                const nextToc = custom.filter((_, i) => i !== idx);
                await updateBookMeta(bookId, { customToc: nextToc });
                await refreshLibrary();
              }}
              searchQuery={searchQuery}
              onSearchQueryChange={setSearchQuery}
              onSelectSearchMatch={(m: PdfSearchMatch) => {
                setActiveSearchTarget({ page: m.page, matchIndexInPage: m.matchIndexInPage });
                jumpToPage(m.page);
                if (layout.isNarrowViewport) setLeftDrawerOpen(false);
              }}
            />
          </div>
        )}

        {/* Remaining area after optional left drawer so splitRatio never overflows */}
        <div className="relative flex-1 min-w-0 min-h-0 flex overflow-hidden">
        {/* Primary Document Canvas */}
        <div
          ref={canvasStageRef}
          className="relative min-w-0 min-h-0 flex flex-col flex-1 overflow-hidden"
          style={
            showSplitPane
              ? {
                  flexBasis: `${Math.round(
                    (leftDrawerOpen && !layout.isCompactRail
                      ? Math.min(0.62, Math.max(0.45, preferences.splitRatio))
                      : preferences.splitRatio) * 100
                  )}%`,
                  flexGrow: 0,
                  flexShrink: 0,
                }
              : undefined
          }
        >
          {/* Optional Theme Wallpaper Backdrop behind PDF/DOCX pages */}
          {showReaderWallpaper && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
            >
              <img
                src={resolvedWallpaperUrl}
                alt=""
                decoding="async"
                className="w-full h-full object-cover"
                style={{
                  transform: 'scale(1.03)',
                  opacity: activeTheme.tokens.isDark ? 0.55 : 0.45,
                }}
              />
              <div
                className="absolute inset-0"
                style={{
                  backgroundColor: activeTheme.tokens.isDark
                    ? 'rgba(4, 8, 20, 0.34)'
                    : 'rgba(241, 245, 249, 0.38)',
                }}
              />
            </div>
          )}

          <div className="relative z-10 flex flex-col flex-1 min-h-0 min-w-0">
          <ReadingRulerOverlay
            enabled={preferences.readingRulerEnabled}
            bandHeight={preferences.readingRulerHeight}
            containerRef={canvasStageRef}
          />
          {loadingDoc ? (
            <div className="flex-1 flex items-center justify-center text-sm" style={{ color: 'var(--text-muted)' }}>
              ...
            </div>
          ) : docError ? (
            <div className="flex-1 flex flex-col items-center justify-center p-6 text-center gap-3">
              <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                {docError}
              </p>
              <button
                type="button"
                onClick={handleBackToLibrary}
                className="rounded-lg px-4 py-2 text-sm font-medium cursor-pointer"
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  color: 'var(--accent-text)',
                }}
              >
                {copy.backToLibrary}
              </button>
            </div>
          ) : isPdf && pdf ? (
            <PdfVirtualCanvas
              pdf={pdf}
              initialPage={currentPage}
              zoomMode={zoomMode}
              customScale={customScale}
              paperFilter={preferences.paperFilter}
              layoutMode={preferences.pdfLayoutMode}
              spreadShowCover={preferences.spreadShowCover}
              rotationOffset={rotationOffset}
              annotations={annotations}
              annotationMode={annotationMode}
              activeAreaColor={activeAreaColor}
              drawColor={annotationMode === 'free-highlight' ? freeHighlightColor : drawColor}
              drawWidth={annotationMode === 'free-highlight' ? freeHighlightWidth : drawWidth}
              eraserSize={eraserSize}
              eraserBehavior={eraserBehavior}
              allowFingerDraw={allowFingerDraw}
              searchQuery={searchQuery}
              activeSearchTarget={activeSearchTarget}
              jumpRequest={jumpRequest}
              transparentBackdrop={showReaderWallpaper}
              onCurrentPageChange={setCurrentPage}
              onScaleComputed={setEffectiveScale}
              onScrollDirectionChange={
                preferences.readerAutoHideHeader ? handleScrollDirectionChange : undefined
              }
              onTextSelection={(sel) => {
                setPendingSelection(sel);
                setPendingNoteMode(false);
              }}
              onAreaHighlightCreate={(page, rect, color) => {
                void handleCreateAreaHighlight(page, rect, color);
              }}
              onStrokeCreate={(payload) => {
                void handleStrokeCreate(payload);
              }}
              onCommitErase={(payload) => {
                void handleCommitErase(payload);
              }}
              onStylusButtonEraseChange={handleStylusButtonEraseChange}
              onSelectAnnotation={(ann) => {
                if (ann.type === 'area-highlight') {
                  setPendingCommentPin(null);
                  setActiveCommentPin(null);
                  setSelectedAreaHighlight(ann);
                }
              }}
              onPlaceCommentPin={(payload) => {
                setActiveCommentPin(null);
                setCommentPinDraft('');
                setPendingCommentPin(payload);
              }}
              onOpenCommentPin={(payload) => {
                setPendingCommentPin(null);
                setEditingCommentPinDraft(payload.annotation.note || '');
                setActiveCommentPin(payload);
              }}
              onPinchZoom={(nextScale) => {
                setZoomMode('custom');
                setCustomScale(nextScale);
              }}
            />
          ) : binary?.html ? (
            <DocxReaderView
              html={binary.html}
              headings={binary.headings ?? []}
              jumpToHeadingId={docxHeadingJump}
              paperFilter={preferences.paperFilter}
              zoomScale={customScale}
              transparentBackdrop={showReaderWallpaper}
            />
          ) : null}
          </div>
        </div>

        {/* Draggable Split Divider */}
        {showSplitPane && (
          <div
            role="separator"
            aria-orientation="vertical"
            tabIndex={0}
            onPointerDown={() => setIsResizingSplit(true)}
            className="w-1.5 shrink-0 cursor-col-resize hover:opacity-100 opacity-60 transition-opacity"
            style={{ backgroundColor: 'var(--border-hairline)' }}
          />
        )}

        {/* Right Split Pane (Desktop/Wide Tablet) */}
        {showSplitPane && (
          <div className="flex-1 min-w-[280px] min-h-0 flex flex-col overflow-hidden">

            {rightTool === 'comments' && (
              <CommentsPanel
                annotations={annotations}
                isHe={isHe}
                onJumpToPage={(page) => jumpToPage(page)}
                onUpdateComment={async (id, nextText) => {
                  await handleUpdateAnnotationRecord(id, { note: nextText });
                }}
                onDeleteComment={async (id) => {
                  await handleDeleteAnnotationRecord(id);
                }}
                onClose={() => setRightTool('none')}
              />
            )}

            {rightTool === 'docs' && bookMeta && (
              <Suspense fallback={null}>
                <DocsEditorPanel
                  book={bookMeta}
                  currentPage={currentPage}
                  onUpdateScratchpad={(html) => updateBookScratchpad(bookId, html)}
                  onClose={() => setRightTool('none')}
                />
              </Suspense>
            )}

            {rightTool === 'reference' && (
              <SplitReferencePane
                currentBook={bookMeta}
                source={referenceSource}
                paperFilter={preferences.paperFilter}
                onChangeSource={setReferenceSource}
                onClose={() => setRightTool('none')}
              />
            )}
          </div>
        )}
        </div>

        {/* Dedicated Full-Height Mobile/Narrow Sheet Overlay */}
        {showSheetPane && (
          <div
            className="absolute inset-0 z-30 flex flex-col daf-anim-sheet"
            style={{ backgroundColor: 'var(--bg-surface)' }}
          >
            {rightTool === 'comments' && (
              <CommentsPanel
                annotations={annotations}
                isHe={isHe}
                onJumpToPage={(page) => {
                  jumpToPage(page);
                  setRightTool('none');
                }}
                onUpdateComment={async (id, nextText) => {
                  await handleUpdateAnnotationRecord(id, { note: nextText });
                }}
                onDeleteComment={async (id) => {
                  await handleDeleteAnnotationRecord(id);
                }}
                onClose={() => setRightTool('none')}
              />
            )}

            {rightTool === 'docs' && bookMeta && (
              <Suspense fallback={null}>
                <DocsEditorPanel
                  book={bookMeta}
                  currentPage={currentPage}
                  onUpdateScratchpad={(html) => updateBookScratchpad(bookId, html)}
                  onClose={() => setRightTool('none')}
                />
              </Suspense>
            )}

            {rightTool === 'reference' && (
              <SplitReferencePane
                currentBook={bookMeta}
                source={referenceSource}
                paperFilter={preferences.paperFilter}
                onChangeSource={setReferenceSource}
                onClose={() => setRightTool('none')}
              />
            )}
          </div>
        )}
      </div>

      {/* Compact Mobile Thumb-Zone Reader Footer */}
      {layout.isNarrowViewport && (
        <div
          className="glass-bar lg-bar-tint shrink-0 border-t border-x-0 border-b-0 min-h-[54px] px-2 flex items-center justify-around safe-pb"
          style={{
            borderColor: 'var(--border-hairline)',
          }}
        >
          {isPdf && (
            <button
              type="button"
              onClick={() => {
                setLeftTab('search');
                setLeftDrawerOpen(true);
              }}
              aria-label={copy.searchInBook}
              className="min-w-[48px] min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              <Search className="w-[18px] h-[18px]" />
              <span className="text-[10px] font-medium">{isHe ? 'חיפוש' : 'Find'}</span>
            </button>
          )}
          {isPdf ? (
            <button
              type="button"
              onClick={() => setAnnotationMode((m) => (m === 'select' ? 'draw' : 'select'))}
              aria-label={isHe ? 'כלי ציור' : 'Draw tools'}
              aria-pressed={annotationMode !== 'select'}
              className="min-w-[48px] min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl cursor-pointer transition-colors"
              style={{
                color: annotationMode !== 'select' ? 'var(--accent-primary)' : 'var(--text-secondary)',
              }}
            >
              <PenTool className="w-[18px] h-[18px]" />
              <span className="text-[10px] font-semibold">{isHe ? 'עט' : 'Draw'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={cyclePaperFilter}
              aria-label={copy.paperFilter}
              className="min-w-[48px] min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl cursor-pointer"
              style={{
                color:
                  preferences.paperFilter !== 'original'
                    ? 'var(--accent-primary)'
                    : 'var(--text-secondary)',
              }}
            >
              <SunMoon className="w-[18px] h-[18px]" />
              <span className="text-[10px] font-medium">{isHe ? 'דף' : 'Page'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setRightTool((t) => (t === 'docs' ? 'none' : 'docs'))}
            aria-label={isHe ? 'עורך מסמכים' : 'Docs Studio'}
            className="min-w-[44px] min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl cursor-pointer"
            style={{
              color: rightTool === 'docs' ? 'var(--accent-primary)' : 'var(--text-secondary)',
            }}
          >
            <FileText className="w-[18px] h-[18px]" />
            <span className="text-[10px] font-medium">{isHe ? 'מסמך' : 'Docs'}</span>
          </button>
          <button
            type="button"
            onClick={toggleCalculator}
            aria-label={copy.calculator}
            className="min-w-[44px] min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl cursor-pointer"
            style={{
              color:
                calculatorWindow.open && !calculatorWindow.minimized
                  ? 'var(--accent-primary)'
                  : 'var(--text-secondary)',
            }}
          >
            <Calculator className="w-[18px] h-[18px]" />
            <span className="text-[10px] font-medium">{isHe ? 'מחשבון' : 'Calc'}</span>
          </button>
          <button
            type="button"
            onClick={() => setRightTool('reference')}
            aria-label={copy.references}
            className="min-w-[48px] min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
          >
            <BookOpen className="w-[18px] h-[18px]" />
            <span className="text-[10px] font-medium">{isHe ? 'עזרים' : 'Refs'}</span>
          </button>
        </div>
      )}

      {/* Floating Text Selection Highlight & Note Popover */}
      {pendingSelection && (
        <div
          className="fixed z-50 rounded-2xl border p-2 shadow-xl backdrop-blur-xl daf-anim-pop"
          style={{
            left: `${Math.min(window.innerWidth - 280, Math.max(12, pendingSelection.anchorClientX - 130))}px`,
            top: `${Math.max(56, pendingSelection.anchorClientY - (pendingNoteMode ? 140 : 56))}px`,
            backgroundColor: 'color-mix(in srgb, var(--bg-surface) 96%, transparent)',
            borderColor: 'var(--border-hairline)',
            width: pendingNoteMode ? '268px' : 'auto',
          }}
        >
          {!pendingNoteMode ? (
            <div className="flex items-center gap-2">
              {HIGHLIGHT_OPTIONS.map((opt) => (
                <button
                  key={opt.color}
                  type="button"
                  onClick={() => void handleCommitHighlight(opt.color)}
                  aria-label={`${copy.highlight} ${opt.color}`}
                  className="w-7 h-7 rounded-full border cursor-pointer hover:scale-105 transition-transform"
                  style={{
                    backgroundColor: opt.hex,
                    borderColor: 'rgba(0,0,0,0.15)',
                  }}
                />
              ))}
              <div className="w-px h-5" style={{ backgroundColor: 'var(--border-hairline)' }} />
              <button
                type="button"
                onClick={() => setPendingNoteMode(true)}
                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-lg min-h-[34px] cursor-pointer"
                style={{ color: 'var(--text-primary)' }}
              >
                <MessageSquarePlus className="w-3.5 h-3.5" />
                <span>{copy.addNote}</span>
              </button>
              <button
                type="button"
                onClick={() => setPendingSelection(null)}
                aria-label={copy.close}
                className="px-1.5 py-1 text-xs cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                ✕
              </button>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleCommitHighlight('amber', pendingNoteDraft);
                pushToast(copy.saveNote, 'success');
              }}
              className="space-y-2"
            >
              <textarea
                value={pendingNoteDraft}
                onChange={(e) => setPendingNoteDraft(e.target.value)}
                placeholder={copy.addNote}
                rows={3}
                autoFocus
                className="w-full rounded-xl border px-2.5 py-1.5 text-xs"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                }}
              />
              <div className="flex justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setPendingNoteMode(false);
                    setPendingSelection(null);
                  }}
                  className="rounded-lg border px-2.5 py-1 text-xs cursor-pointer"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  {copy.cancel}
                </button>
                <button
                  type="submit"
                  className="rounded-lg px-3 py-1 text-xs font-medium cursor-pointer"
                  style={{
                    backgroundColor: 'var(--accent-primary)',
                    color: 'var(--accent-text)',
                  }}
                >
                  {copy.saveNote}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Anchored Pinned Comment Composer Popup */}
      {pendingCommentPin && (
        <div
          data-testid="pdf-comment-composer"
          className="fixed z-50 lg-popover rounded-[var(--radius-tile)] p-3 w-[272px] max-w-[calc(100vw-24px)] daf-anim-pop"
          style={{
            left: `${Math.min(window.innerWidth - 284, Math.max(12, pendingCommentPin.anchorClientX - 136))}px`,
            top: `${Math.min(window.innerHeight - 190, Math.max(58, pendingCommentPin.anchorClientY + 10))}px`,
            color: 'var(--text-primary)',
          }}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const text = commentPinDraft.trim();
              if (!text) return;
              const { page, xPct, yPct } = pendingCommentPin;
              await handleAddComment(page, text, [{ xPct, yPct, wPct: 0, hPct: 0 }]);
              setPendingCommentPin(null);
              setCommentPinDraft('');
              pushToast(isHe ? 'התגובה הוצמדה לעמוד' : 'Comment pinned', 'success');
            }}
            className="space-y-2"
          >
            <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
              <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--accent-primary)' }}>
                <MessageSquarePlus className="w-3.5 h-3.5" />
                {isHe ? `תגובה · עמ׳ ${pendingCommentPin.page}` : `Comment · p. ${pendingCommentPin.page}`}
              </span>
              <button
                type="button"
                onClick={() => setPendingCommentPin(null)}
                aria-label={copy.close}
                className="p-0.5 rounded-full opacity-70 hover:opacity-100 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <textarea
              value={commentPinDraft}
              onChange={(e) => setCommentPinDraft(e.target.value)}
              placeholder={isHe ? 'כתבו תגובה…' : 'Write a comment…'}
              rows={3}
              autoFocus
              className="glass-input w-full rounded-[var(--radius-input)] px-2.5 py-1.5 text-xs resize-none"
            />
            <div className="flex justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setPendingCommentPin(null)}
                className="glass-tile px-2.5 py-1 text-xs cursor-pointer"
              >
                {copy.cancel}
              </button>
              <button
                type="submit"
                disabled={!commentPinDraft.trim()}
                className="glass-tile-primary px-3 py-1 text-xs font-semibold cursor-pointer disabled:opacity-45"
              >
                {isHe ? 'שמירה' : 'Pin'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Anchored Pinned Comment View/Edit/Resolve/Delete Popover */}
      {activeCommentPin && (
        <div
          data-testid="pdf-comment-popover"
          className="fixed z-50 lg-popover rounded-[var(--radius-tile)] p-3 w-[280px] max-w-[calc(100vw-24px)] daf-anim-pop space-y-2"
          style={{
            left: `${Math.min(window.innerWidth - 292, Math.max(12, activeCommentPin.anchorClientX - 140))}px`,
            top: `${Math.min(window.innerHeight - 210, Math.max(58, activeCommentPin.anchorClientY + 14))}px`,
            color: 'var(--text-primary)',
          }}
        >
          <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
            <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--accent-primary)' }}>
              <MessageSquarePlus className="w-3.5 h-3.5" />
              {isHe ? `עמ׳ ${activeCommentPin.annotation.page}` : `Page ${activeCommentPin.annotation.page}`}
              {activeCommentPin.annotation.resolved && (
                <span className="opacity-70">· {isHe ? 'טופל' : 'Resolved'}</span>
              )}
            </span>
            <button
              type="button"
              onClick={() => setActiveCommentPin(null)}
              aria-label={copy.close}
              className="p-0.5 rounded-full opacity-70 hover:opacity-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <textarea
            value={editingCommentPinDraft}
            onChange={(e) => setEditingCommentPinDraft(e.target.value)}
            rows={3}
            className="glass-input w-full rounded-[var(--radius-input)] px-2.5 py-1.5 text-xs resize-none"
          />
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={async () => {
                  const id = activeCommentPin.annotation.id;
                  if (id != null) {
                    const nextResolved = !activeCommentPin.annotation.resolved;
                    await handleUpdateAnnotationRecord(id, { resolved: nextResolved });
                    setActiveCommentPin({
                      ...activeCommentPin,
                      annotation: { ...activeCommentPin.annotation, resolved: nextResolved },
                    });
                  }
                }}
                title={isHe ? 'סימון כטופל' : 'Toggle resolved'}
                className="glass-tile p-1.5 cursor-pointer"
                style={{
                  color: activeCommentPin.annotation.resolved
                    ? 'var(--accent-primary)'
                    : 'var(--text-secondary)',
                }}
              >
                <Check className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={async () => {
                  const id = activeCommentPin.annotation.id;
                  if (id != null) {
                    await handleDeleteAnnotationRecord(id);
                  }
                  setActiveCommentPin(null);
                }}
                title={isHe ? 'מחיקה' : 'Delete comment'}
                className="glass-tile p-1.5 text-red-500 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
            <button
              type="button"
              disabled={!editingCommentPinDraft.trim()}
              onClick={async () => {
                const id = activeCommentPin.annotation.id;
                const nextNote = editingCommentPinDraft.trim();
                if (id != null && nextNote) {
                  await handleUpdateAnnotationRecord(id, { note: nextNote });
                  pushToast(copy.saveNote, 'success');
                }
                setActiveCommentPin(null);
              }}
              className="glass-tile-primary px-3 py-1 text-xs font-semibold cursor-pointer disabled:opacity-45"
            >
              {isHe ? 'עדכון' : 'Save'}
            </button>
          </div>
        </div>
      )}

      {/* Compact Delete Action Bar for Selected Area Highlight */}
      {selectedAreaHighlight && (
        <div
          role="dialog"
          aria-label={isHe ? 'הדגשת אזור שנבחרה' : 'Selected area highlight'}
          data-testid="area-highlight-action-bar"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[65] glass-panel daf-anim-pop px-3.5 py-2 flex items-center gap-3 shadow-2xl"
          style={{
            borderRadius: 'var(--radius-card)',
            color: 'var(--text-primary)',
          }}
        >
          <span
            className="w-3.5 h-3.5 rounded-[3px] shrink-0 border"
            aria-hidden="true"
            style={{
              backgroundColor:
                selectedAreaHighlight.color === 'amber'
                  ? 'rgba(250, 204, 21, 0.55)'
                  : selectedAreaHighlight.color === 'mint'
                    ? 'rgba(52, 211, 153, 0.55)'
                    : selectedAreaHighlight.color === 'sky'
                      ? 'rgba(56, 189, 248, 0.55)'
                      : 'rgba(251, 113, 133, 0.55)',
              borderColor: 'var(--border-hairline)',
            }}
          />
          <span className="text-xs font-semibold whitespace-nowrap">
            {isHe
              ? `הדגשת אזור · עמ׳ ${selectedAreaHighlight.page}`
              : `Area highlight · p. ${selectedAreaHighlight.page}`}
          </span>
          <button
            type="button"
            data-testid="delete-selected-area-highlight"
            onClick={async () => {
              const id = selectedAreaHighlight.id;
              if (typeof id === 'number') {
                await handleDeleteAnnotationRecord(id);
                pushToast(isHe ? 'הדגשת האזור נמחקה' : 'Area highlight deleted', 'info');
              }
              setSelectedAreaHighlight(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-input)] px-2.5 py-1 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-500/15 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            {copy.deleteAnnotation}
          </button>
          <button
            type="button"
            onClick={() => setSelectedAreaHighlight(null)}
            aria-label={copy.close}
            className="p-1 rounded-full opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Document Word Count & Reading Stats Modal (Google Docs-style) */}
      <ModalDialog
        open={statsModalOpen}
        title={isHe ? 'סטטיסטיקות מסמך וספירת מילים' : 'Document Stats & Word Count'}
        onClose={() => setStatsModalOpen(false)}
      >
        {(() => {
          const highlightsCount = annotations.filter(
            (a) => a.type === 'highlight' || a.type === 'area-highlight' || a.type === 'free-highlight'
          ).length;
          const drawingsCount = annotations.filter((a) => a.type === 'drawing').length;
          const commentsCount = annotations.filter((a) => a.type === 'comment' || Boolean(a.note?.trim())).length;
          const bookmarksCount = annotations.filter((a) => a.type === 'bookmark').length;
          const scratchPlain = (bookMeta?.scratchpadHtml || '').replace(/<[^>]+>/g, ' ').trim();
          const scratchWords = scratchPlain ? scratchPlain.split(/\s+/).filter(Boolean).length : 0;
          const docxPlain = (binary?.html || '').replace(/<[^>]+>/g, ' ').trim();
          const estimatedWords = docxPlain
            ? docxPlain.split(/\s+/).filter(Boolean).length
            : totalPages * 320;
          const minsLeft = estimateReadingMinutes(currentPage, totalPages);
          const pct = computeReadingPercent(currentPage, totalPages);

          const rows: Array<{ label: string; value: string; ltr?: boolean }> = [
            { label: isHe ? 'עמודים' : 'Pages', value: `${currentPage} / ${totalPages}`, ltr: true },
            { label: isHe ? 'התקדמות קריאה' : 'Progress', value: `${pct}%`, ltr: true },
            {
              label: isHe ? 'זמן קריאה משוער שנותר' : 'Est. Reading Time Left',
              value: isHe ? `${minsLeft} דק׳` : `${minsLeft} min`,
            },
            { label: isHe ? 'מילים משוערות במסמך' : 'Estimated Words', value: estimatedWords.toLocaleString(), ltr: true },
            { label: isHe ? 'מילים במסמך ההערות' : 'Scratchpad Words', value: scratchWords.toLocaleString(), ltr: true },
            { label: isHe ? 'הדגשות' : 'Highlights', value: String(highlightsCount), ltr: true },
            { label: isHe ? 'תגובות והערות' : 'Comments & Notes', value: String(commentsCount), ltr: true },
            { label: isHe ? 'ציורים חופשיים' : 'Freehand Drawings', value: String(drawingsCount), ltr: true },
            { label: isHe ? 'סימניות' : 'Bookmarks', value: String(bookmarksCount), ltr: true },
          ];

          return (
            <div className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
              {rows.map((r) => (
                <div
                  key={r.label}
                  className="flex items-center justify-between gap-4 py-2.5 text-sm"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <span style={{ color: 'var(--text-secondary)' }}>{r.label}</span>
                  <span
                    dir={r.ltr ? 'ltr' : undefined}
                    className="font-mono-num font-bold tabular-nums"
                  >
                    {r.value}
                  </span>
                </div>
              ))}
            </div>
          );
        })()}
      </ModalDialog>

      <PrintBookModal
        open={printModalOpen}
        onClose={() => setPrintModalOpen(false)}
        pdf={pdf}
        bookTitle={bookMeta ? bookMeta.displayName || bookMeta.title : 'Book'}
        currentPage={currentPage}
        totalPages={totalPages}
        isHe={isHe}
      />
    </div>
  );
};
