import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { useWorkspace } from '../../context/WorkspaceContext';
import {
  buildPageSpreads,
  findSpreadIndexForPage,
  resolveEffectiveLayoutMode,
} from '../../services/readerUtils';
import { getPaperTheme } from '../../services/paperThemes';
import {
  captureZoomAnchor,
  computeScrollTopForZoomAnchor,
  type ZoomAnchor,
} from '../../services/pdfZoom';
import { MAX_PDF_SCALE, MIN_PDF_SCALE } from '../../services/referenceState';
import type { EraserBehavior } from '../../services/inkEraser';
import { detectDeviceProfile } from '../../services/deviceProfile';
import {
  PAGE_GAP_PX_MAP,
  PAGE_RADIUS_PX_MAP,
  PAGE_SHADOW_CSS_MAP,
  computeEffectivePdfRenderLimits,
  isProbablyTouchDevice,
  resolveEffectivePerformanceMode,
} from '../../services/performanceConfig';
import type {
  AnnotationRecord,
  HighlightColor,
  NormalizedRect,
  PdfLayoutMode,
  PdfRotation,
  ReaderPaperFilter,
  StrokePoint,
} from '../../types/library';
import { PdfPageView, type PdfAnnotationMode } from './PdfPageView';

const EMPTY_ANNOTATIONS: AnnotationRecord[] = [];

export type ZoomMode = 'fit-width' | 'fit-page' | 'custom';

interface PdfVirtualCanvasProps {
  pdf: PDFDocumentProxy;
  initialPage: number;
  zoomMode: ZoomMode;
  customScale: number;
  paperFilter: ReaderPaperFilter;
  transparentBackdrop?: boolean;
  layoutMode?: PdfLayoutMode;
  spreadShowCover?: boolean;
  rotationOffset?: PdfRotation;
  annotations: AnnotationRecord[];
  annotationMode: PdfAnnotationMode;
  activeAreaColor: HighlightColor;
  drawColor?: string;
  drawWidth?: number;
  eraserSize?: number;
  eraserBehavior?: EraserBehavior;
  allowFingerDraw?: boolean;
  searchQuery: string;
  activeSearchTarget?: { page: number; matchIndexInPage: number } | null;
  jumpRequest?: { page: number; nonce: number } | null;
  onCurrentPageChange: (page: number) => void;
  onScaleComputed?: (effectiveScale: number) => void;
  onTextSelection: (payload: {
    page: number;
    text: string;
    rects: NormalizedRect[];
    anchorClientX: number;
    anchorClientY: number;
  }) => void;
  onAreaHighlightCreate: (page: number, rect: NormalizedRect, color: HighlightColor) => void;
  onStrokeCreate?: (payload: {
    page: number;
    kind: 'drawing' | 'free-highlight';
    points: StrokePoint[];
    color: string;
    strokeWidth: number;
  }) => void;
  onCommitErase?: (payload: {
    page: number;
    updates: Array<{ id: number; strokes: StrokePoint[][] }>;
    deletedIds: number[];
    previousRecords: AnnotationRecord[];
  }) => void;
  onStylusButtonEraseChange?: (held: boolean) => void;
  onSelectAnnotation: (annotation: AnnotationRecord) => void;
  onPlaceCommentPin?: (payload: {
    page: number;
    xPct: number;
    yPct: number;
    anchorClientX: number;
    anchorClientY: number;
  }) => void;
  onOpenCommentPin?: (payload: {
    annotation: AnnotationRecord;
    anchorClientX: number;
    anchorClientY: number;
  }) => void;
  onPinchZoom?: (nextScale: number) => void;
  onScrollDirectionChange?: (hidden: boolean) => void;
}

interface PageBaseSize {
  width: number;
  height: number;
}

export const PdfVirtualCanvas: React.FC<PdfVirtualCanvasProps> = ({
  pdf,
  initialPage,
  zoomMode,
  customScale,
  paperFilter,
  transparentBackdrop = false,
  layoutMode = 'continuous',
  spreadShowCover = true,
  rotationOffset = 0,
  annotations,
  annotationMode,
  activeAreaColor,
  drawColor,
  drawWidth,
  eraserSize,
  eraserBehavior,
  allowFingerDraw,
  searchQuery,
  activeSearchTarget,
  jumpRequest,
  onCurrentPageChange,
  onScaleComputed,
  onTextSelection,
  onAreaHighlightCreate,
  onStrokeCreate,
  onCommitErase,
  onStylusButtonEraseChange,
  onSelectAnnotation,
  onPlaceCommentPin,
  onOpenCommentPin,
  onPinchZoom,
  onScrollDirectionChange,
}) => {
  const { preferences, copy } = useWorkspace();
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [containerSize, setContainerSize] = useState({ width: 800, height: 900 });
  const [baseSize, setBaseSize] = useState<PageBaseSize>({ width: 595, height: 842 });
  const [pageSizes, setPageSizes] = useState<Record<number, PageBaseSize>>({});
  const [pagedCurrentPage, setPagedCurrentPage] = useState(Math.max(1, initialPage));
  const initializedRef = useRef(false);
  const pendingInitialJumpRef = useRef(initialPage > 1);
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartScaleRef = useRef<number>(customScale);
  const zoomLayerRef = useRef<HTMLDivElement>(null);
  const zoomBadgeRef = useRef<HTMLDivElement>(null);
  const skipNextZoomAnimRef = useRef(false);
  const pendingCommitScrollRef = useRef<{ left: number; top: number } | null>(null);

  // Smooth page-anchored zoom state (prevents multi-page scroll jumps)
  const focalRatioRef = useRef<{ x: number; y: number } | null>(null);
  const zoomAnchorRef = useRef<ZoomAnchor | null>(null);
  const isZoomAnimatingRef = useRef(false);
  const prevVisualScaleRef = useRef<number | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const [showZoomBadge, setShowZoomBadge] = useState(false);
  const zoomBadgeTimerRef = useRef<number | null>(null);
  const PAGE_GAP_PX = PAGE_GAP_PX_MAP[preferences.pdfPageGap] ?? 16;
  const pageRadiusPx = PAGE_RADIUS_PX_MAP[preferences.pdfPageRadius] ?? 4;
  const pageShadowCss = PAGE_SHADOW_CSS_MAP[preferences.pdfPageShadow] ?? PAGE_SHADOW_CSS_MAP.soft;

  const pdfOverscan = useMemo(() => {
    const isTouch = isProbablyTouchDevice();
    const perfMode = resolveEffectivePerformanceMode(preferences.performanceMode, isTouch);
    return computeEffectivePdfRenderLimits({
      tier: detectDeviceProfile().tier,
      performanceMode: perfMode,
      sharpness: preferences.pdfSharpness,
      isTouchDevice: isTouch,
    }).overscan;
  }, [preferences.performanceMode, preferences.pdfSharpness]);

  // Pre-group annotations by page so adding/drawing on page N keeps React.memo intact on all other pages
  const annotationsByPage = useMemo(() => {
    const map = new Map<number, AnnotationRecord[]>();
    for (const ann of annotations) {
      let bucket = map.get(ann.page);
      if (!bucket) {
        bucket = [];
        map.set(ann.page, bucket);
      }
      bucket.push(ann);
    }
    return map;
  }, [annotations]);

  const effectiveLayoutMode = useMemo(
    () => resolveEffectiveLayoutMode(layoutMode, containerSize.width),
    [layoutMode, containerSize.width]
  );
  const isPaginated = effectiveLayoutMode !== 'continuous';
  const spreads = useMemo(
    () => buildPageSpreads(pdf.numPages, effectiveLayoutMode, spreadShowCover),
    [pdf.numPages, effectiveLayoutMode, spreadShowCover]
  );

  // Observe scroll viewport dimensions without forcing remounts
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setContainerSize({
          width: Math.floor(rect.width),
          height: Math.floor(rect.height),
        });
      }
    };
    update();

    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Measure first page dimensions honoring active rotation
  useEffect(() => {
    let active = true;
    initializedRef.current = false;
    pendingInitialJumpRef.current = initialPage > 1;
    zoomAnchorRef.current = null;
    setPageSizes({});

    pdf
      .getPage(1)
      .then((page1) => {
        if (!active) return;
        const rotation = (page1.rotate + rotationOffset + 360) % 360;
        const vp = page1.getViewport({ scale: 1, rotation });
        const size1 = { width: vp.width, height: vp.height };
        setBaseSize(size1);
        setPageSizes({ 1: size1 });
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [pdf, rotationOffset, initialPage]);

  // Keep pagedCurrentPage in sync when switching layout modes or documents
  useEffect(() => {
    setPagedCurrentPage(Math.min(pdf.numPages, Math.max(1, initialPage)));
  }, [pdf, effectiveLayoutMode]); // eslint-disable-line react-hooks/exhaustive-deps

  const activeSpreadIdx = useMemo(
    () => findSpreadIndexForPage(spreads, pagedCurrentPage),
    [spreads, pagedCurrentPage]
  );
  const activeSpread = activeSpreadIdx >= 0 ? spreads[activeSpreadIdx] : null;
  const isTwoPageVisible = effectiveLayoutMode === 'spread' && (activeSpread?.pages.length ?? 1) === 2;

  const effectiveScale = useMemo(() => {
    const padX = containerSize.width < 600 ? 16 : 48;
    const padY = 36;
    const availW = Math.max(240, containerSize.width - padX);
    const availH = Math.max(240, containerSize.height - padY);
    const spreadGap = isTwoPageVisible ? 16 : 0;
    const referenceWidth = isTwoPageVisible ? baseSize.width * 2 + spreadGap : baseSize.width;

    if (zoomMode === 'fit-width') {
      return Math.min(MAX_PDF_SCALE, Math.max(MIN_PDF_SCALE, availW / Math.max(1, referenceWidth)));
    }
    if (zoomMode === 'fit-page') {
      const sW = availW / Math.max(1, referenceWidth);
      const sH = availH / Math.max(1, baseSize.height);
      return Math.min(MAX_PDF_SCALE, Math.max(MIN_PDF_SCALE, Math.min(sW, sH)));
    }
    return Math.min(MAX_PDF_SCALE, Math.max(MIN_PDF_SCALE, customScale));
  }, [containerSize, baseSize, zoomMode, customScale, isTwoPageVisible]);

  const [visualScale, setVisualScale] = useState(effectiveScale);
  const [settledRenderScale, setSettledRenderScale] = useState(effectiveScale);
  const visualScaleRef = useRef(visualScale);
  visualScaleRef.current = visualScale;

  useEffect(() => {
    onScaleComputed?.(effectiveScale);
  }, [effectiveScale, onScaleComputed]);

  // Helper for exact scaled page height at any scale
  const getPageHeightAtScale = useCallback(
    (index: number, scale: number) => {
      const pageNum = index + 1;
      const raw = pageSizes[pageNum] ?? baseSize;
      return Math.max(160, Math.floor(raw.height * scale));
    },
    [pageSizes, baseSize]
  );

  // Smooth eased scale interpolation toward target effectiveScale with locked page anchor
  useEffect(() => {
    const prefersReduced =
      preferences.reduceMotion ||
      preferences.simpleMode ||
      (typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

    if (animFrameRef.current !== null) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }

    const from = visualScaleRef.current;
    const to = effectiveScale;

    if (Math.abs(to - from) < 0.002) {
      skipNextZoomAnimRef.current = false;
      isZoomAnimatingRef.current = false;
      zoomAnchorRef.current = null;
      setVisualScale(to);
      setSettledRenderScale(to);
      return;
    }

    // Pinch-to-zoom commits instantaneously to the exact finger scale & scroll position (zero competing easing)
    if (skipNextZoomAnimRef.current) {
      skipNextZoomAnimRef.current = false;
      isZoomAnimatingRef.current = false;
      zoomAnchorRef.current = null;
      setVisualScale(to);
      setSettledRenderScale(to);
      return;
    }

    // Lock the exact page + fractional Y offset under the focal point BEFORE scale shifts
    const scroller = scrollContainerRef.current;
    if (scroller && !isPaginated) {
      const focal = focalRatioRef.current ?? { x: 0.5, y: 0.35 };
      const focalY = scroller.clientHeight * focal.y;
      zoomAnchorRef.current = captureZoomAnchor({
        scrollTop: scroller.scrollTop,
        focalY,
        pageCount: pdf.numPages,
        getPageHeight: (idx) => getPageHeightAtScale(idx, from),
        gapPx: PAGE_GAP_PX,
      });
    }

    if (prefersReduced) {
      isZoomAnimatingRef.current = true;
      setVisualScale(to);
      setSettledRenderScale(to);
      requestAnimationFrame(() => {
        isZoomAnimatingRef.current = false;
        zoomAnchorRef.current = null;
        focalRatioRef.current = null;
      });
      return;
    }

    setShowZoomBadge(true);
    if (zoomBadgeTimerRef.current !== null) {
      window.clearTimeout(zoomBadgeTimerRef.current);
    }
    zoomBadgeTimerRef.current = window.setTimeout(() => setShowZoomBadge(false), 750);

    isZoomAnimatingRef.current = true;
    const startTime = performance.now();
    const duration = 160;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const current = from + (to - from) * eased;
      setVisualScale(current);

      if (t < 1) {
        animFrameRef.current = requestAnimationFrame(tick);
      } else {
        animFrameRef.current = null;
        setVisualScale(to);
        setSettledRenderScale(to);
        requestAnimationFrame(() => {
          isZoomAnimatingRef.current = false;
          zoomAnchorRef.current = null;
          focalRatioRef.current = null;
        });
      }
    };

    animFrameRef.current = requestAnimationFrame(tick);
    return () => {
      if (animFrameRef.current !== null) {
        cancelAnimationFrame(animFrameRef.current);
        animFrameRef.current = null;
      }
    };
  }, [effectiveScale, preferences.reduceMotion, preferences.simpleMode, isPaginated, pdf.numPages, getPageHeightAtScale]);

  // Debounce crisp PDF re-render when live gestures stream scale changes
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSettledRenderScale(visualScale);
    }, 120);
    return () => window.clearTimeout(timer);
  }, [visualScale]);

  // Ctrl/Cmd + Wheel smooth focal-point zoom
  useEffect(() => {
    const scroller = scrollContainerRef.current;
    if (!scroller || !onPinchZoom) return;

    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const rect = scroller.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        focalRatioRef.current = {
          x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
          y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
        };
      }
      const factor = Math.exp(-e.deltaY * 0.0018);
      const next = Math.min(MAX_PDF_SCALE, Math.max(MIN_PDF_SCALE, Number((effectiveScale * factor).toFixed(3))));
      onPinchZoom(next);
    };

    scroller.addEventListener('wheel', onWheel, { passive: false });
    return () => scroller.removeEventListener('wheel', onWheel);
  }, [effectiveScale, onPinchZoom]);

  // Native non-passive 2-finger GPU pinch-to-zoom (60-120fps compositor transform during gesture, single commit on release)
  const effectiveScaleRef = useRef(effectiveScale);
  effectiveScaleRef.current = effectiveScale;
  const onPinchZoomRef = useRef(onPinchZoom);
  onPinchZoomRef.current = onPinchZoom;

  useEffect(() => {
    const scroller = scrollContainerRef.current;
    if (!scroller) return;

    let active = false;
    let startDist = 0;
    let startScale = 1;
    let startMidX = 0;
    let startMidY = 0;
    let startScrollLeft = 0;
    let startScrollTop = 0;
    let curRatio = 1;
    let curTx = 0;
    let curTy = 0;
    let lastMidX = 0;
    let lastMidY = 0;
    let rafId: number | null = null;
    let latestTouches: { x0: number; y0: number; x1: number; y1: number } | null = null;

    const resetTransform = () => {
      const layer = zoomLayerRef.current;
      if (layer) {
        layer.style.transform = '';
        layer.style.transformOrigin = '';
        layer.style.willChange = '';
      }
    };

    const applyFrame = () => {
      rafId = null;
      if (!active || !latestTouches || !startDist) return;
      const layer = zoomLayerRef.current;
      const rect = scroller.getBoundingClientRect();
      const { x0, y0, x1, y1 } = latestTouches;
      const dist = Math.hypot(x0 - x1, y0 - y1);
      if (dist <= 0) return;

      const rawRatio = dist / startDist;
      const clampedScale = Math.min(MAX_PDF_SCALE, Math.max(MIN_PDF_SCALE, startScale * rawRatio));
      const ratio = clampedScale / Math.max(0.001, startScale);

      const midX = (x0 + x1) / 2 - rect.left;
      const midY = (y0 + y1) / 2 - rect.top;
      lastMidX = midX;
      lastMidY = midY;

      // Document coordinate under initial pinch midpoint relative to the zoomLayer origin
      const contentX = startScrollLeft + startMidX;
      const contentY = startScrollTop + startMidY;

      // Keep that exact document point locked under the live midpoint (smooth pinch + 2-finger pan!)
      curRatio = ratio;
      curTx = startScrollLeft + midX - contentX * ratio;
      curTy = startScrollTop + midY - contentY * ratio;

      if (layer) {
        layer.style.transformOrigin = '0 0';
        layer.style.willChange = 'transform';
        layer.style.transform = `translate3d(${curTx}px, ${curTy}px, 0) scale(${ratio})`;
      }

      if (zoomBadgeRef.current) {
        zoomBadgeRef.current.textContent = `${Math.round(clampedScale * 100)}%`;
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        if (e.cancelable) e.preventDefault();
        if (animFrameRef.current !== null) {
          cancelAnimationFrame(animFrameRef.current);
          animFrameRef.current = null;
        }
        const rect = scroller.getBoundingClientRect();
        const x0 = e.touches[0].clientX;
        const y0 = e.touches[0].clientY;
        const x1 = e.touches[1].clientX;
        const y1 = e.touches[1].clientY;
        const dist = Math.hypot(x0 - x1, y0 - y1);
        if (dist < 10) return;

        active = true;
        isZoomAnimatingRef.current = true;
        startDist = dist;
        startScale = visualScaleRef.current || effectiveScaleRef.current;
        startMidX = (x0 + x1) / 2 - rect.left;
        startMidY = (y0 + y1) / 2 - rect.top;
        lastMidX = startMidX;
        lastMidY = startMidY;
        startScrollLeft = scroller.scrollLeft;
        startScrollTop = scroller.scrollTop;
        curRatio = 1;
        curTx = 0;
        curTy = 0;

        pinchStartDistRef.current = dist;
        pinchStartScaleRef.current = startScale;
        focalRatioRef.current = {
          x: Math.max(0, Math.min(1, startMidX / Math.max(1, rect.width))),
          y: Math.max(0, Math.min(1, startMidY / Math.max(1, rect.height))),
        };
        setShowZoomBadge(true);
        if (zoomBadgeTimerRef.current !== null) {
          window.clearTimeout(zoomBadgeTimerRef.current);
          zoomBadgeTimerRef.current = null;
        }
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && active) {
        if (e.cancelable) e.preventDefault();
        latestTouches = {
          x0: e.touches[0].clientX,
          y0: e.touches[0].clientY,
          x1: e.touches[1].clientX,
          y1: e.touches[1].clientY,
        };
        if (rafId === null) {
          rafId = window.requestAnimationFrame(applyFrame);
        }
      }
    };

    const commitPinch = () => {
      if (!active) return;
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (latestTouches && startDist > 0) {
        applyFrame();
      }
      active = false;
      pinchStartDistRef.current = null;
      latestTouches = null;

      const finalScale = Math.min(
        MAX_PDF_SCALE,
        Math.max(MIN_PDF_SCALE, Number((startScale * curRatio).toFixed(3)))
      );

      // Compute exact scroll offsets that match the final GPU transform visually
      const contentX = startScrollLeft + startMidX;
      const contentY = startScrollTop + startMidY;
      const exactRatio = finalScale / Math.max(0.001, startScale);
      const nextScrollLeft = Math.max(0, contentX * exactRatio - lastMidX);
      const nextScrollTop = Math.max(0, contentY * exactRatio - lastMidY);

      resetTransform();

      if (Math.abs(finalScale - startScale) > 0.003 && onPinchZoomRef.current) {
        pendingCommitScrollRef.current = { left: nextScrollLeft, top: nextScrollTop };
        skipNextZoomAnimRef.current = true;
        visualScaleRef.current = finalScale;
        setVisualScale(finalScale);
        setSettledRenderScale(finalScale);
        onPinchZoomRef.current(finalScale);
      } else {
        isZoomAnimatingRef.current = false;
      }

      if (zoomBadgeTimerRef.current !== null) {
        window.clearTimeout(zoomBadgeTimerRef.current);
      }
      zoomBadgeTimerRef.current = window.setTimeout(() => setShowZoomBadge(false), 650);
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        commitPinch();
      }
    };

    scroller.addEventListener('touchstart', onTouchStart, { passive: false });
    scroller.addEventListener('touchmove', onTouchMove, { passive: false });
    scroller.addEventListener('touchend', onTouchEnd, { passive: true });
    scroller.addEventListener('touchcancel', onTouchEnd, { passive: true });
    return () => {
      scroller.removeEventListener('touchstart', onTouchStart);
      scroller.removeEventListener('touchmove', onTouchMove);
      scroller.removeEventListener('touchend', onTouchEnd);
      scroller.removeEventListener('touchcancel', onTouchEnd);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      resetTransform();
    };
  }, []);

  const getPageDimensions = useCallback(
    (index: number) => {
      const pageNum = index + 1;
      const raw = pageSizes[pageNum] ?? baseSize;
      return {
        width: Math.max(80, Math.floor(raw.width * visualScale)),
        height: Math.max(110, Math.floor(raw.height * visualScale)),
      };
    },
    [pageSizes, baseSize, visualScale]
  );

  const rowVirtualizer = useVirtualizer({
    count: isPaginated ? 0 : pdf.numPages,
    getScrollElement: () => scrollContainerRef.current,
    estimateSize: (index) => getPageDimensions(index).height + PAGE_GAP_PX,
    overscan: pdfOverscan,
  });

  // Synchronously re-measure virtualizer AND restore exact page anchor (or committed pinch scroll) before paint
  useLayoutEffect(() => {
    const scroller = scrollContainerRef.current;
    const prev = prevVisualScaleRef.current;
    prevVisualScaleRef.current = visualScale;
    if (!scroller || prev === null || Math.abs(prev - visualScale) < 0.0001) return;

    const commitScroll = pendingCommitScrollRef.current;
    if (commitScroll) {
      pendingCommitScrollRef.current = null;
      if (!isPaginated) {
        rowVirtualizer.measure();
      }
      scroller.scrollLeft = commitScroll.left;
      scroller.scrollTop = commitScroll.top;
      requestAnimationFrame(() => {
        isZoomAnimatingRef.current = false;
      });
      return;
    }

    if (!isPaginated) {
      rowVirtualizer.measure();

      const anchor =
        zoomAnchorRef.current ??
        captureZoomAnchor({
          scrollTop: scroller.scrollTop,
          focalY: scroller.clientHeight * (focalRatioRef.current?.y ?? 0.35),
          pageCount: pdf.numPages,
          getPageHeight: (idx) => getPageHeightAtScale(idx, prev),
          gapPx: PAGE_GAP_PX,
        });

      const targetTop = computeScrollTopForZoomAnchor({
        anchor,
        pageCount: pdf.numPages,
        getPageHeight: (idx) => getPageHeightAtScale(idx, visualScale),
        gapPx: PAGE_GAP_PX,
      });
      scroller.scrollTop = targetTop;
    }

    const ratio = visualScale / prev;
    const focalX = focalRatioRef.current?.x ?? 0.5;
    const anchorX = scroller.clientWidth * focalX;
    scroller.scrollLeft = Math.max(0, (scroller.scrollLeft + anchorX) * ratio - anchorX);
  }, [visualScale, isPaginated, rowVirtualizer, pdf.numPages, getPageHeightAtScale, PAGE_GAP_PX]);

  // Jump to initial saved reading page once page 1 size resolves (continuous mode)
  useEffect(() => {
    if (isPaginated || initializedRef.current || pdf.numPages === 0) return;
    if (initialPage > 1 && Object.keys(pageSizes).length === 0) return;
    initializedRef.current = true;
    const targetIdx = Math.min(pdf.numPages - 1, Math.max(0, initialPage - 1));
    if (targetIdx > 0) {
      pendingInitialJumpRef.current = true;
      requestAnimationFrame(() => {
        rowVirtualizer.measure();
        rowVirtualizer.scrollToIndex(targetIdx, { align: 'start' });
        requestAnimationFrame(() => {
          rowVirtualizer.scrollToIndex(targetIdx, { align: 'start' });
          window.setTimeout(() => {
            pendingInitialJumpRef.current = false;
          }, 120);
        });
      });
    } else {
      pendingInitialJumpRef.current = false;
    }
  }, [pdf, initialPage, isPaginated, rowVirtualizer, pageSizes]);

  // Jump on explicit TOC / Page Input / Search selection
  useEffect(() => {
    if (!jumpRequest) return;
    const clamped = Math.min(pdf.numPages, Math.max(1, jumpRequest.page));
    if (isPaginated) {
      setPagedCurrentPage(clamped);
      scrollContainerRef.current?.scrollTo({ top: 0 });
    } else {
      rowVirtualizer.scrollToIndex(clamped - 1, { align: 'start' });
    }
  }, [jumpRequest, pdf.numPages, isPaginated, rowVirtualizer]);

  const virtualItems = rowVirtualizer.getVirtualItems();

  // Compute current centered page cleanly from virtual items with rAF throttling (continuous mode)
  useEffect(() => {
    if (isPaginated) return;
    const scroller = scrollContainerRef.current;
    if (!scroller) return;

    let rafId: number | null = null;
    let lastReportedPage = -1;
    let lastScrollTop = scroller.scrollTop;
    let lastHidden = false;

    const processScroll = () => {
      rafId = null;
      if (isZoomAnimatingRef.current || pendingInitialJumpRef.current) return;

      const curTop = scroller.scrollTop;
      const deltaY = curTop - lastScrollTop;
      if (onScrollDirectionChange && Math.abs(deltaY) > 10) {
        const shouldHide = curTop > 72 && deltaY > 0;
        if (shouldHide !== lastHidden) {
          lastHidden = shouldHide;
          onScrollDirectionChange(shouldHide);
        }
        lastScrollTop = curTop;
      } else if (curTop <= 24 && lastHidden && onScrollDirectionChange) {
        lastHidden = false;
        onScrollDirectionChange(false);
        lastScrollTop = curTop;
      }

      const items = rowVirtualizer.getVirtualItems();
      if (items.length === 0) return;
      const center = curTop + scroller.clientHeight * 0.35;
      let best = items[0];
      let bestDist = Infinity;
      for (const item of items) {
        const mid = (item.start + item.end) / 2;
        const dist = Math.abs(mid - center);
        if (dist < bestDist) {
          bestDist = dist;
          best = item;
        }
      }
      const nextPage = best.index + 1;
      if (nextPage !== lastReportedPage) {
        lastReportedPage = nextPage;
        onCurrentPageChange(nextPage);
      }
    };

    const handleScroll = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(processScroll);
    };

    scroller.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      scroller.removeEventListener('scroll', handleScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [isPaginated, rowVirtualizer, onCurrentPageChange, onScrollDirectionChange]);

  const goToSpreadStep = useCallback(
    (delta: -1 | 1) => {
      if (spreads.length === 0 || activeSpreadIdx < 0) return;
      const nextIdx = Math.min(spreads.length - 1, Math.max(0, activeSpreadIdx + delta));
      const target = spreads[nextIdx];
      if (!target) return;
      setPagedCurrentPage(target.anchorPage);
      onCurrentPageChange(target.anchorPage);
      scrollContainerRef.current?.scrollTo({ top: 0 });
    },
    [spreads, activeSpreadIdx, onCurrentPageChange]
  );

  const filterClass = getPaperTheme(paperFilter).pdfClass;

  const centerPage =
    virtualItems.length > 0
      ? virtualItems[Math.floor(virtualItems.length / 2)].index + 1
      : initialPage;

  const isRtl = preferences.language === 'he';

  return (
    <div
      ref={scrollContainerRef}
      dir="ltr"
      className={`relative flex-1 h-full overflow-y-auto overflow-x-auto overscroll-y-contain px-2 sm:px-6 py-4 sm:py-5 ${filterClass}`}
      style={{
        backgroundColor: transparentBackdrop ? 'transparent' : 'var(--bg-canvas)',
        touchAction: 'pan-x pan-y',
      }}
    >
      {showZoomBadge && (
        <div
          ref={zoomBadgeRef}
          className="sticky top-2 z-20 mx-auto w-fit px-3 py-1 rounded-md border text-xs font-mono-num shadow-sm pointer-events-none daf-anim-pop tabular-nums"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--text-primary)',
          }}
        >
          {Math.round(visualScale * 100)}%
        </div>
      )}

      <div ref={zoomLayerRef} className={isPaginated ? 'min-h-full' : 'w-full'}>
      {isPaginated && activeSpread ? (
        <div className="relative min-h-full flex flex-col items-center justify-start gap-4 py-1">
          <div
            className={`my-auto flex items-start justify-center gap-4 ${
              isRtl && activeSpread.pages.length === 2 ? 'flex-row-reverse' : 'flex-row'
            }`}
          >
            {activeSpread.pages.map((pageNum) => {
              const dims = getPageDimensions(pageNum - 1);
              const activeMatchIndexInPage =
                activeSearchTarget && activeSearchTarget.page === pageNum
                  ? activeSearchTarget.matchIndexInPage
                  : undefined;

              return (
                <div key={`spread-${pageNum}-r${rotationOffset}`} className="shrink-0">
                  <PdfPageView
                    pdf={pdf}
                    pageNumber={pageNum}
                    width={dims.width}
                    height={dims.height}
                    renderScale={settledRenderScale}
                    rotationOffset={rotationOffset}
                    priority={0}
                    pageShadowCss={pageShadowCss}
                    pageRadiusPx={pageRadiusPx}
                    annotations={annotationsByPage.get(pageNum) ?? EMPTY_ANNOTATIONS}
                    annotationMode={annotationMode}
                    activeAreaColor={activeAreaColor}
                    drawColor={drawColor}
                    drawWidth={drawWidth}
                    eraserSize={eraserSize}
                    eraserBehavior={eraserBehavior}
                    allowFingerDraw={allowFingerDraw}
                    searchQuery={searchQuery}
                    activeMatchIndexInPage={activeMatchIndexInPage}
                    onTextSelection={onTextSelection}
                    onAreaHighlightCreate={onAreaHighlightCreate}
                    onStrokeCreate={onStrokeCreate}
                    onCommitErase={onCommitErase}
                    onStylusButtonEraseChange={onStylusButtonEraseChange}
                    onSelectAnnotation={onSelectAnnotation}
                    onPlaceCommentPin={onPlaceCommentPin}
                    onOpenCommentPin={onOpenCommentPin}
                  />
                </div>
              );
            })}
          </div>

          {/* Quiet Apple Books / Zotero-style paginated controls */}
          <div
            dir={isRtl ? 'rtl' : 'ltr'}
            className="flex items-center gap-3 pt-1 text-xs font-mono-num tabular-nums"
            style={{ color: 'var(--text-secondary)' }}
          >
            <button
              type="button"
              onClick={() => goToSpreadStep(-1)}
              disabled={activeSpreadIdx <= 0}
              aria-label={copy.prevPage}
              className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] rounded-lg border cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed hover:opacity-80"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              {isRtl ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
            <span dir="ltr">
              {activeSpread.pages.length === 2
                ? `${activeSpread.pages[0]}–${activeSpread.pages[1]} / ${pdf.numPages}`
                : `${activeSpread.pages[0]} / ${pdf.numPages}`}
            </span>
            <button
              type="button"
              onClick={() => goToSpreadStep(1)}
              disabled={activeSpreadIdx >= spreads.length - 1}
              aria-label={copy.nextPage}
              className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] rounded-lg border cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed hover:opacity-80"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              {isRtl ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
            </button>
          </div>
        </div>
      ) : (
        <div
          style={{
            height: `${rowVirtualizer.getTotalSize()}px`,
            width: '100%',
            position: 'relative',
          }}
        >
          {virtualItems.map((virtualRow) => {
            const pageNum = virtualRow.index + 1;
            const dims = getPageDimensions(virtualRow.index);
            const priority = Math.abs(pageNum - centerPage);
            const activeMatchIndexInPage =
              activeSearchTarget && activeSearchTarget.page === pageNum
                ? activeSearchTarget.matchIndexInPage
                : undefined;

            return (
              <div
                key={virtualRow.key}
                data-index={virtualRow.index}
                ref={rowVirtualizer.measureElement}
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  width: '100%',
                  transform: `translateY(${virtualRow.start}px)`,
                  paddingBottom: `${PAGE_GAP_PX}px`,
                }}
              >
                <PdfPageView
                  pdf={pdf}
                  pageNumber={pageNum}
                  width={dims.width}
                  height={dims.height}
                  renderScale={settledRenderScale}
                  rotationOffset={rotationOffset}
                  priority={priority}
                  pageShadowCss={pageShadowCss}
                  pageRadiusPx={pageRadiusPx}
                  annotations={annotationsByPage.get(pageNum) ?? EMPTY_ANNOTATIONS}
                  annotationMode={annotationMode}
                  activeAreaColor={activeAreaColor}
                  drawColor={drawColor}
                  drawWidth={drawWidth}
                  eraserSize={eraserSize}
                  eraserBehavior={eraserBehavior}
                  allowFingerDraw={allowFingerDraw}
                  searchQuery={searchQuery}
                  activeMatchIndexInPage={activeMatchIndexInPage}
                  onTextSelection={onTextSelection}
                  onAreaHighlightCreate={onAreaHighlightCreate}
                  onStrokeCreate={onStrokeCreate}
                  onCommitErase={onCommitErase}
                  onStylusButtonEraseChange={onStylusButtonEraseChange}
                  onSelectAnnotation={onSelectAnnotation}
                  onPlaceCommentPin={onPlaceCommentPin}
                  onOpenCommentPin={onOpenCommentPin}
                />
              </div>
            );
          })}
        </div>
      )}
      </div>
    </div>
  );
};
