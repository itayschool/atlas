import React, { memo, useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { highlightTextLayerMatches, schedulePdfPageRender } from '../../services/pdfService';
import {
  doesEraserHitRects,
  eraseFromAnnotationStrokes,
  sampleEraserCenters,
  type EraserBehavior,
} from '../../services/inkEraser';
import {
  anyEventHasStylusEraserButton,
  buildPressureRibbonPath,
  hasPressureVariation,
  isStylusEraserButton,
  isStylusEraserButtonsHeld,
  isStylusPointerType,
  normalizePressure,
  resolveBarrelEraseMove,
  resolveStylusDownAction,
  shouldDiscardStrokeOnBarrelSwitch,
  smoothPressure,
} from '../../services/stylusInk';
import { stylusBarrelTracker } from '../../services/stylusBarrelTracker';
import type {
  AnnotationRecord,
  HighlightColor,
  NormalizedRect,
  PdfRotation,
  StrokePoint,
} from '../../types/library';

export type PdfAnnotationMode = 'select' | 'area' | 'draw' | 'free-highlight' | 'eraser' | 'comment';

function isStylusPointer(pointerType: string): boolean {
  return isStylusPointerType(pointerType);
}

const PEN_HOVER_UNLOCK_MS = 750;

interface PdfPageViewProps {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  width: number;
  height: number;
  renderScale: number;
  rotationOffset?: PdfRotation;
  priority: number;
  pageShadowCss?: string;
  pageRadiusPx?: number;
  annotations: AnnotationRecord[];
  annotationMode: PdfAnnotationMode;
  activeAreaColor: HighlightColor;
  drawColor?: string;
  drawWidth?: number;
  eraserSize?: number;
  eraserBehavior?: EraserBehavior;
  allowFingerDraw?: boolean;
  searchQuery: string;
  activeMatchIndexInPage?: number;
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
}

const HIGHLIGHT_STYLES: Record<HighlightColor, string> = {
  amber: 'rgba(250, 204, 21, 0.36)',
  mint: 'rgba(52, 211, 153, 0.34)',
  sky: 'rgba(56, 189, 248, 0.34)',
  rose: 'rgba(251, 113, 133, 0.34)',
};

const HIGHLIGHT_BORDERS: Record<HighlightColor, string> = {
  amber: 'rgba(217, 119, 6, 0.65)',
  mint: 'rgba(5, 150, 105, 0.65)',
  sky: 'rgba(2, 132, 199, 0.65)',
  rose: 'rgba(225, 29, 72, 0.65)',
};

function pointsToSvgPath(pts: StrokePoint[]): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) {
    const p = pts[0];
    return `M ${p.xPct.toFixed(2)} ${p.yPct.toFixed(2)} L ${(p.xPct + 0.01).toFixed(2)} ${p.yPct.toFixed(2)}`;
  }
  let d = `M ${pts[0].xPct.toFixed(2)} ${pts[0].yPct.toFixed(2)}`;
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1];
    const cur = pts[i];
    const midX = (prev.xPct + cur.xPct) / 2;
    const midY = (prev.yPct + cur.yPct) / 2;
    d += ` Q ${prev.xPct.toFixed(2)} ${prev.yPct.toFixed(2)} ${midX.toFixed(2)} ${midY.toFixed(2)}`;
  }
  const last = pts[pts.length - 1];
  d += ` L ${last.xPct.toFixed(2)} ${last.yPct.toFixed(2)}`;
  return d;
}

const PdfPageViewInner: React.FC<PdfPageViewProps> = ({
  pdf,
  pageNumber,
  width,
  height,
  renderScale,
  rotationOffset = 0,
  priority,
  pageShadowCss,
  pageRadiusPx,
  annotations,
  annotationMode,
  activeAreaColor,
  drawColor = '#2563EB',
  drawWidth = 3,
  eraserSize = 24,
  eraserBehavior = 'partial',
  allowFingerDraw = false,
  searchQuery,
  activeMatchIndexInPage,
  onTextSelection,
  onAreaHighlightCreate,
  onStrokeCreate,
  onCommitErase,
  onStylusButtonEraseChange,
  onSelectAnnotation,
  onPlaceCommentPin,
  onOpenCommentPin,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textLayerRef = useRef<HTMLDivElement>(null);
  const [hasPaintedOnce, setHasPaintedOnce] = useState(false);

  // Track hardware stylus presence so touch-action switches to 'none' while the pen is hovering or drawing,
  // with auto-expiring timers so finger scrolling can never stay permanently locked on Android/S24 Ultra.
  const ownerIdRef = useRef<symbol>(Symbol('pdf-page-view'));
  const penHoverRef = useRef(false);
  const penHoverTimerRef = useRef<number | null>(null);
  const [barrelEraseUi, setBarrelEraseUi] = useState(() => stylusBarrelTracker.isBarrelActive());
  const onStylusButtonEraseChangeRef = useRef(onStylusButtonEraseChange);
  onStylusButtonEraseChangeRef.current = onStylusButtonEraseChange;
  const onCommitEraseRef = useRef(onCommitErase);
  onCommitEraseRef.current = onCommitErase;
  const onStrokeCreateRef = useRef(onStrokeCreate);
  onStrokeCreateRef.current = onStrokeCreate;
  const annotationsRef = useRef(annotations);
  annotationsRef.current = annotations;
  const eraserSizeRef = useRef(eraserSize);
  eraserSizeRef.current = eraserSize;
  const eraserBehaviorRef = useRef(eraserBehavior);
  eraserBehaviorRef.current = eraserBehavior;

  // Manual area drag state (for scanned PDFs / diagrams)
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [dragCurrent, setDragCurrent] = useState<{ x: number; y: number } | null>(null);

  // Active freehand ink / free-highlight stroke state
  const activeStrokeRef = useRef<{
    pointerId: number;
    pointerType: string;
    kind: 'drawing' | 'free-highlight';
    points: StrokePoint[];
    color: string;
    width: number;
    lastPressure: number;
    startedAt: number;
  } | null>(null);
  const [liveStroke, setLiveStroke] = useState<{
    kind: 'drawing' | 'free-highlight';
    points: StrokePoint[];
    color: string;
    width: number;
  } | null>(null);

  // Remember the user's last drawing tool so mid-stroke barrel release restores it synchronously
  const lastUserToolRef = useRef<'drawing' | 'free-highlight'>('drawing');
  if (annotationMode === 'draw') {
    lastUserToolRef.current = 'drawing';
  } else if (annotationMode === 'free-highlight') {
    lastUserToolRef.current = 'free-highlight';
  }

  // Active eraser drag session & live visual preview (batched commit to IndexedDB on lift)
  const eraseSessionRef = useRef<{
    pointerId: number;
    pointerType: string;
    startedByBarrel: boolean;
    sawBarrelBitDuringSession: boolean;
    zeroBarrelFrames: number;
    lastPx: { x: number; y: number };
    working: Map<
      number,
      {
        original: AnnotationRecord;
        currentStrokes: StrokePoint[][];
        modified: boolean;
        deleted: boolean;
      }
    >;
  } | null>(null);
  const [liveErasePreview, setLiveErasePreview] = useState<Map<number, StrokePoint[][] | null> | null>(null);
  const [eraserCursor, setEraserCursor] = useState<{ x: number; y: number } | null>(null);

  const isDrawToolActive = annotationMode === 'draw' || annotationMode === 'free-highlight';
  const isEraserActive = annotationMode === 'eraser';

  const isStylusSessionActive = () =>
    isStylusPointer(activeStrokeRef.current?.pointerType ?? '') ||
    isStylusPointer(eraseSessionRef.current?.pointerType ?? '');

  const clearPenHoverTimer = () => {
    if (penHoverTimerRef.current !== null) {
      window.clearTimeout(penHoverTimerRef.current);
      penHoverTimerRef.current = null;
    }
  };

  const computeBaseTouchAction = () =>
    barrelEraseUi ||
    stylusBarrelTracker.isBarrelActive() ||
    ((isDrawToolActive || isEraserActive) && allowFingerDraw)
      ? 'none'
      : 'pan-x pan-y';

  const lockContainerTouch = (locked: boolean) => {
    const el = containerRef.current;
    if (!el) return;
    el.style.touchAction = locked ? 'none' : computeBaseTouchAction();
  };

  const clearPenHoverAndUnlock = () => {
    clearPenHoverTimer();
    penHoverRef.current = false;
    if (!isStylusSessionActive() && !stylusBarrelTracker.isBarrelActive()) {
      lockContainerTouch(false);
    }
  };

  const markPenHover = () => {
    penHoverRef.current = true;
    lockContainerTouch(true);
    clearPenHoverTimer();
    penHoverTimerRef.current = window.setTimeout(() => {
      penHoverTimerRef.current = null;
      if (!isStylusSessionActive() && !stylusBarrelTracker.isBarrelActive()) {
        penHoverRef.current = false;
        lockContainerTouch(false);
      }
    }, PEN_HOVER_UNLOCK_MS);
  };

  // Keep touch-action synced whenever tool or finger-draw preference changes,
  // without wiping touch-action: none while an S Pen is hovering or holding its barrel button.
  useEffect(() => {
    if (!isStylusSessionActive() && !penHoverRef.current && !stylusBarrelTracker.isBarrelActive()) {
      lockContainerTouch(false);
    }
  }, [annotationMode, allowFingerDraw]);

  // Attach to the single global ref-counted S Pen barrel-button tracker so hover/barrel/contextmenu
  // events over toolbars, page gaps, or child elements never drop barrel-erase state.
  useEffect(() => {
    const detach = stylusBarrelTracker.attach();
    const unsubState = stylusBarrelTracker.subscribeState((active) => {
      setBarrelEraseUi(active);
      onStylusButtonEraseChangeRef.current?.(active);
      if (active) {
        lockContainerTouch(true);
      } else if (!isStylusSessionActive() && !penHoverRef.current) {
        lockContainerTouch(false);
      }
    });
    const unsubSignal = stylusBarrelTracker.subscribeSignal((payload) => {
      const el = containerRef.current;
      if (!el) return;

      // If this page currently owns an active stylus stroke and a delayed barrel signal
      // (contextmenu / auxclick / buttons: 32) arrives, convert straight to erasing.
      const activeStroke = activeStrokeRef.current;
      if (activeStroke && isStylusPointer(activeStroke.pointerType) && onCommitEraseRef.current) {
        const strokeAgeMs = payload.now - activeStroke.startedAt;
        if (
          shouldDiscardStrokeOnBarrelSwitch({
            strokeAgeMs,
            pointCount: activeStroke.points.length,
          })
        ) {
          activeStrokeRef.current = null;
          setLiveStroke(null);
        } else {
          commitActiveStrokeRef();
        }
        stylusBarrelTracker.setEraseOwner(ownerIdRef.current, true);
        beginEraseAtClient(
          activeStroke.pointerId,
          activeStroke.pointerType,
          payload.clientX,
          payload.clientY,
          true,
          payload.source === 'pointer' || payload.source === 'pointerrawupdate'
        );
        return;
      }

      // Show circular eraser cursor while hovering over this page with barrel held
      if (!eraseSessionRef.current && !activeStrokeRef.current) {
        const rect = el.getBoundingClientRect();
        if (
          payload.clientX >= rect.left &&
          payload.clientX <= rect.right &&
          payload.clientY >= rect.top &&
          payload.clientY <= rect.bottom
        ) {
          markPenHover();
          setEraserCursor({
            x: payload.clientX - rect.left,
            y: payload.clientY - rect.top,
          });
        }
      }
    });

    const el = containerRef.current;
    const onTouchMoveGuard = (ev: TouchEvent) => {
      if (isStylusSessionActive()) {
        if (ev.cancelable) ev.preventDefault();
      }
    };
    const onContextMenuGuard = (ev: MouseEvent) => {
      if (
        isStylusSessionActive() ||
        penHoverRef.current ||
        stylusBarrelTracker.isBarrelActive() ||
        stylusBarrelTracker.isRecentPen()
      ) {
        ev.preventDefault();
        ev.stopPropagation();
      }
    };
    el?.addEventListener('touchmove', onTouchMoveGuard, { passive: false });
    el?.addEventListener('contextmenu', onContextMenuGuard, { capture: true });
    el?.addEventListener('auxclick', onContextMenuGuard, { capture: true });

    return () => {
      el?.removeEventListener('touchmove', onTouchMoveGuard);
      el?.removeEventListener('contextmenu', onContextMenuGuard, { capture: true });
      el?.removeEventListener('auxclick', onContextMenuGuard, { capture: true });
      unsubSignal();
      unsubState();
      stylusBarrelTracker.setEraseOwner(ownerIdRef.current, false);
      detach();
      clearPenHoverTimer();
    };
  }, []);

  // Reset paint state & clear buffers only when document or page identity changes
  useEffect(() => {
    setHasPaintedOnce(false);
    const canvas = canvasRef.current;
    const textLayer = textLayerRef.current;
    return () => {
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
      }
      if (textLayer) {
        textLayer.innerHTML = '';
      }
    };
  }, [pdf, pageNumber, rotationOffset]);

  const priorityRef = useRef(priority);
  priorityRef.current = priority;

  // Schedule crisp HiDPI render whenever settled renderScale or rotation changes
  useEffect(() => {
    const canvas = canvasRef.current;
    const textLayer = textLayerRef.current;
    if (!canvas) return;

    let disposed = false;
    let cancelRender: (() => void) | null = null;

    pdf
      .getPage(pageNumber)
      .then((page) => {
        if (disposed) return;
        const handle = schedulePdfPageRender({
          renderKey: `${pdf.fingerprints?.[0] ?? 'doc'}-p${pageNumber}-r${rotationOffset}-s${renderScale.toFixed(3)}`,
          priority: priorityRef.current,
          page,
          scale: renderScale,
          rotationOffset,
          canvas,
          textLayerContainer: textLayer,
          searchQuery,
          activeMatchIndexInPage,
          onComplete: () => {
            if (!disposed) setHasPaintedOnce(true);
          },
        });
        cancelRender = () => {
          handle.cancel();
        };
      })
      .catch((err) => {
        console.error('Failed to get PDF page', pageNumber, err);
      });

    return () => {
      disposed = true;
      cancelRender?.();
    };
  }, [pdf, pageNumber, renderScale, rotationOffset]);

  // Re-apply search highlights cleanly without re-rendering the whole canvas
  useEffect(() => {
    if (!hasPaintedOnce || !textLayerRef.current) return;
    highlightTextLayerMatches(textLayerRef.current, searchQuery, activeMatchIndexInPage);
  }, [hasPaintedOnce, searchQuery, activeMatchIndexInPage]);

  const captureTextSelection = () => {
    if (annotationMode !== 'select') return;
    const selection = window.getSelection();
    const container = containerRef.current;
    if (!selection || selection.isCollapsed || !container) return;

    const text = selection.toString().trim();
    if (!text) return;

    const range = selection.getRangeAt(0);
    if (!container.contains(range.commonAncestorContainer)) return;

    const containerRect = container.getBoundingClientRect();
    if (containerRect.width <= 0 || containerRect.height <= 0) return;

    const clientRects = Array.from(range.getClientRects()).filter(
      (r) => r.width > 1 && r.height > 1
    );
    if (clientRects.length === 0) return;

    const normalized: NormalizedRect[] = clientRects.map((r) => ({
      xPct: Math.max(0, Math.min(100, ((r.left - containerRect.left) / containerRect.width) * 100)),
      yPct: Math.max(0, Math.min(100, ((r.top - containerRect.top) / containerRect.height) * 100)),
      wPct: Math.max(0.5, Math.min(100, (r.width / containerRect.width) * 100)),
      hPct: Math.max(0.5, Math.min(100, (r.height / containerRect.height) * 100)),
    }));

    const firstRect = clientRects[0];
    onTextSelection({
      page: pageNumber,
      text,
      rects: normalized,
      anchorClientX: firstRect.left + firstRect.width / 2,
      anchorClientY: firstRect.top,
    });
  };

  const toPctPoint = (clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0 };
    return {
      x: Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100)),
      y: Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100)),
    };
  };

  const shouldStartStroke = (e: React.PointerEvent<HTMLElement>): 'drawing' | 'free-highlight' | null => {
    if (!onStrokeCreate) return null;
    if (e.pointerType === 'pen') {
      return annotationMode === 'free-highlight' ? 'free-highlight' : 'drawing';
    }
    if (e.pointerType === 'touch') {
      // Never start a finger stroke while an S Pen is actively drawing (palm rejection!)
      if (activeStrokeRef.current?.pointerType === 'pen' || penHoverRef.current) return null;
      if (!allowFingerDraw) return null;
      if (annotationMode === 'free-highlight') return 'free-highlight';
      if (annotationMode === 'draw') return 'drawing';
      return null;
    }
    if (e.pointerType === 'mouse' && e.button === 0) {
      if (annotationMode === 'free-highlight') return 'free-highlight';
      if (annotationMode === 'draw') return 'drawing';
    }
    return null;
  };

  const commitActiveStrokeRef = () => {
    const active = activeStrokeRef.current;
    if (!active) return;
    activeStrokeRef.current = null;
    setLiveStroke(null);
    if (active.points.length > 0 && onStrokeCreateRef.current) {
      onStrokeCreateRef.current({
        page: pageNumber,
        kind: active.kind,
        points: active.points,
        color: active.color,
        strokeWidth: active.width,
      });
    }
  };

  const beginStroke = (e: React.PointerEvent<HTMLElement>, kind: 'drawing' | 'free-highlight') => {
    e.preventDefault();
    e.stopPropagation();
    if (isStylusPointer(e.pointerType)) {
      clearPenHoverTimer();
      penHoverRef.current = true;
      lockContainerTouch(true);
    }
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without capture
    }
    const pt = toPctPoint(e.clientX, e.clientY);
    const p = normalizePressure(e.pressure, e.pointerType, 0.5);
    const strokeWidth = kind === 'free-highlight' ? Math.max(10, drawWidth * 3.5) : drawWidth;
    const stroke = {
      pointerId: e.pointerId,
      pointerType: e.pointerType,
      kind,
      points: [{ xPct: pt.x, yPct: pt.y, pressure: p }],
      color: drawColor,
      width: strokeWidth,
      lastPressure: p,
      startedAt: performance.now(),
    };
    activeStrokeRef.current = stroke;
    setLiveStroke({ kind, points: stroke.points, color: stroke.color, width: stroke.width });
  };

  const toLocalPxPoint = (clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) {
      return { x: 0, y: 0, width, height };
    }
    return {
      x: clientX - rect.left,
      y: clientY - rect.top,
      width: rect.width,
      height: rect.height,
    };
  };

  const shouldStartErase = (e: React.PointerEvent<HTMLElement>): boolean => {
    if (!onCommitErase) return false;
    if (isStylusEraserButton(e)) return true;
    if (annotationMode !== 'eraser') return false;
    if (isStylusPointer(e.pointerType)) return true;
    if (e.pointerType === 'touch') {
      if (isStylusSessionActive()) return false;
      return allowFingerDraw;
    }
    return e.pointerType === 'mouse' && e.button === 0;
  };

  const applyEraseSweep = (fromPx: { x: number; y: number }, toPx: { x: number; y: number }, pageW: number, pageH: number) => {
    const session = eraseSessionRef.current;
    if (!session) return;
    const radiusPx = Math.max(4, eraserSizeRef.current / 2);
    const centersPx = sampleEraserCenters(fromPx, toPx, Math.max(4, radiusPx * 0.45));
    let anyChanged = false;

    for (const entry of session.working.values()) {
      if (entry.deleted) continue;
      if (entry.original.type === 'area-highlight') {
        if (
          doesEraserHitRects(entry.original.rects, {
            pageWidth: pageW,
            pageHeight: pageH,
            eraserRadiusPx: radiusPx,
            centersPx,
          })
        ) {
          anyChanged = true;
          entry.modified = true;
          entry.deleted = true;
        }
        continue;
      }
      const defaultW = entry.original.type === 'free-highlight' ? 14 : 3;
      const res = eraseFromAnnotationStrokes(entry.currentStrokes, {
        behavior: eraserBehaviorRef.current,
        pageWidth: pageW,
        pageHeight: pageH,
        eraserRadiusPx: radiusPx,
        strokeWidthPx: entry.original.strokeWidth || defaultW,
        centersPx,
      });
      if (res.changed) {
        anyChanged = true;
        entry.modified = true;
        entry.deleted = res.deleted;
        entry.currentStrokes = res.nextStrokes;
      }
    }

    if (anyChanged) {
      const nextPreview = new Map<number, StrokePoint[][] | null>();
      for (const [id, entry] of session.working.entries()) {
        if (entry.modified) {
          nextPreview.set(id, entry.deleted ? null : entry.currentStrokes);
        }
      }
      setLiveErasePreview(nextPreview);
    }
  };

  const commitActiveEraseRef = () => {
    const session = eraseSessionRef.current;
    if (!session) return;
    eraseSessionRef.current = null;
    setLiveErasePreview(null);

    const updates: Array<{ id: number; strokes: StrokePoint[][] }> = [];
    const deletedIds: number[] = [];
    const previousRecords: AnnotationRecord[] = [];
    for (const [id, entry] of session.working.entries()) {
      if (!entry.modified) continue;
      previousRecords.push(entry.original);
      if (entry.deleted) {
        deletedIds.push(id);
      } else {
        updates.push({ id, strokes: entry.currentStrokes });
      }
    }
    if (previousRecords.length > 0 && onCommitEraseRef.current) {
      onCommitEraseRef.current({ page: pageNumber, updates, deletedIds, previousRecords });
    }
  };

  const beginEraseAtClient = (
    pointerId: number,
    pointerType: string,
    clientX: number,
    clientY: number,
    startedByBarrel: boolean,
    sawBarrelBit: boolean
  ) => {
    if (isStylusPointer(pointerType)) {
      clearPenHoverTimer();
      penHoverRef.current = true;
      lockContainerTouch(true);
    }
    const local = toLocalPxPoint(clientX, clientY);
    const working = new Map<
      number,
      {
        original: AnnotationRecord;
        currentStrokes: StrokePoint[][];
        modified: boolean;
        deleted: boolean;
      }
    >();
    for (const ann of annotationsRef.current) {
      if (typeof ann.id !== 'number' || ann.page !== pageNumber) continue;
      if (
        (ann.type === 'drawing' || ann.type === 'free-highlight') &&
        Array.isArray(ann.strokes) &&
        ann.strokes.length > 0
      ) {
        working.set(ann.id, {
          original: ann,
          currentStrokes: ann.strokes,
          modified: false,
          deleted: false,
        });
      } else if (
        ann.type === 'area-highlight' &&
        Array.isArray(ann.rects) &&
        ann.rects.length > 0
      ) {
        working.set(ann.id, {
          original: ann,
          currentStrokes: [],
          modified: false,
          deleted: false,
        });
      }
    }
    const pt = { x: local.x, y: local.y };
    eraseSessionRef.current = {
      pointerId,
      pointerType,
      startedByBarrel,
      sawBarrelBitDuringSession: sawBarrelBit,
      zeroBarrelFrames: 0,
      lastPx: pt,
      working,
    };
    setEraserCursor(pt);
    applyEraseSweep(pt, pt, local.width, local.height);
  };

  const beginErase = (e: React.PointerEvent<HTMLElement>, startedByBarrel = false) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without capture
    }
    beginEraseAtClient(
      e.pointerId,
      e.pointerType,
      e.clientX,
      e.clientY,
      startedByBarrel,
      isStylusEraserButtonsHeld(e)
    );
  };

  const handleContainerPointerEnter = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isStylusPointer(e.pointerType)) {
      markPenHover();
      if (isStylusEraserButton(e)) {
        stylusBarrelTracker.triggerBarrel(e.clientX, e.clientY, 'pointer', true);
      }
    }
  };

  const handleContainerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Finger touch always unlocks scroll immediately when no stylus stroke/erase is actively down
    if (e.pointerType === 'touch' && !isStylusSessionActive()) {
      clearPenHoverAndUnlock();
    }

    if (isStylusPointer(e.pointerType)) {
      clearPenHoverTimer();
      penHoverRef.current = true;
      lockContainerTouch(true);
      stylusBarrelTracker.setStylusDown(true);

      const now = performance.now();
      const action = resolveStylusDownAction({
        event: e,
        annotationMode,
        hoverBarrelLatched: stylusBarrelTracker.isBarrelActive(now),
        lastBarrelSeenAt: stylusBarrelTracker.getState().lastBarrelSeenAt,
        now,
      });

      if (action === 'barrel-erase') {
        stylusBarrelTracker.setEraseOwner(ownerIdRef.current, true);
        if (onCommitEraseRef.current) {
          beginErase(e, true);
        }
        return;
      }

      if (action === 'tool-erase' && onCommitEraseRef.current) {
        beginErase(e, false);
        return;
      }

      if (action === 'area-ignore') return;

      const kind = shouldStartStroke(e);
      if (kind) {
        beginStroke(e, kind);
      }
      return;
    }

    if (shouldStartErase(e)) {
      beginErase(e, false);
      return;
    }

    if (annotationMode === 'area' || annotationMode === 'eraser') return;
    const kind = shouldStartStroke(e);
    if (kind) {
      beginStroke(e, kind);
    }
  };

  const handleContainerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const isPen = isStylusPointer(e.pointerType);
    const activeErase = eraseSessionRef.current;
    const activeStroke = activeStrokeRef.current;

    const nativeEv = e.nativeEvent as PointerEvent & {
      getCoalescedEvents?: () => PointerEvent[];
    };
    const coalescedSamples =
      isPen && typeof nativeEv.getCoalescedEvents === 'function'
        ? nativeEv.getCoalescedEvents()
        : [];

    if (isPen) {
      const hasThisPointerSession =
        activeStroke?.pointerId === e.pointerId || activeErase?.pointerId === e.pointerId;
      if (!hasThisPointerSession) {
        markPenHover();
      }

      const barrelHeld =
        coalescedSamples.length > 0
          ? anyEventHasStylusEraserButton([e, ...coalescedSamples])
          : isStylusEraserButton(e);

      // Mid-stroke S Pen barrel button press: seamlessly switch from drawing -> erasing
      if (barrelHeld && activeStroke && activeStroke.pointerId === e.pointerId) {
        const strokeAgeMs = performance.now() - activeStroke.startedAt;
        if (
          shouldDiscardStrokeOnBarrelSwitch({
            strokeAgeMs,
            pointCount: activeStroke.points.length,
          })
        ) {
          activeStrokeRef.current = null;
          setLiveStroke(null);
        } else {
          commitActiveStrokeRef();
        }
        stylusBarrelTracker.setEraseOwner(ownerIdRef.current, true);
        if (onCommitEraseRef.current) {
          beginErase(e, true);
        }
        return;
      }

      // While dragging with a barrel-initiated erase session, use pure transition logic
      if (activeErase && activeErase.pointerId === e.pointerId && activeErase.startedByBarrel) {
        const res = resolveBarrelEraseMove({
          event: e,
          sawBarrelBitDuringSession: activeErase.sawBarrelBitDuringSession,
          zeroBarrelFrames: activeErase.zeroBarrelFrames,
        });
        activeErase.sawBarrelBitDuringSession = res.sawBarrelBitDuringSession;
        activeErase.zeroBarrelFrames = res.zeroBarrelFrames;
        if (res.transition === 'switch-back-to-draw' || res.transition === 'end-erase') {
          commitActiveEraseRef();
          stylusBarrelTracker.setEraseOwner(ownerIdRef.current, false);
          stylusBarrelTracker.releaseBarrel(true);
          setEraserCursor(null);
          if (res.transition === 'switch-back-to-draw' && onStrokeCreateRef.current) {
            beginStroke(e, lastUserToolRef.current);
          }
          return;
        }
      }
    }

    if (
      (annotationMode === 'eraser' || stylusBarrelTracker.isBarrelActive()) &&
      e.pointerType !== 'touch'
    ) {
      const local = toLocalPxPoint(e.clientX, e.clientY);
      setEraserCursor({ x: local.x, y: local.y });
    }

    const eraseSession = eraseSessionRef.current;
    if (eraseSession && eraseSession.pointerId === e.pointerId) {
      e.preventDefault();
      const local = toLocalPxPoint(e.clientX, e.clientY);
      const curPt = { x: local.x, y: local.y };
      setEraserCursor(curPt);
      if (Math.hypot(curPt.x - eraseSession.lastPx.x, curPt.y - eraseSession.lastPx.y) >= 1) {
        applyEraseSweep(eraseSession.lastPx, curPt, local.width, local.height);
        eraseSession.lastPx = curPt;
      }
      return;
    }

    const active = activeStrokeRef.current;
    if (!active || active.pointerId !== e.pointerId) return;
    e.preventDefault();

    // Sample coalesced hardware events for silky high-Hz S Pen handwriting!
    const samples = coalescedSamples.length > 0 ? coalescedSamples : [nativeEv];

    const appended: StrokePoint[] = [];
    let lastPt = active.points[active.points.length - 1];
    let lastPressure = active.lastPressure;

    for (const s of samples) {
      const pt = toPctPoint(s.clientX, s.clientY);
      const dist = lastPt ? Math.hypot(pt.x - lastPt.xPct, pt.y - lastPt.yPct) : 1;
      if (lastPt && dist < 0.14) continue;
      const rawP = normalizePressure(s.pressure, e.pointerType, lastPressure);
      const smoothedP = isPen ? smoothPressure(lastPressure, rawP) : rawP;
      const nextPt: StrokePoint = {
        xPct: pt.x,
        yPct: pt.y,
        pressure: smoothedP,
      };
      appended.push(nextPt);
      lastPt = nextPt;
      lastPressure = smoothedP;
    }

    if (appended.length === 0) return;
    active.points = [...active.points, ...appended];
    active.lastPressure = lastPressure;
    setLiveStroke({
      kind: active.kind,
      points: active.points,
      color: active.color,
      width: active.width,
    });
  };

  const finishStroke = (e: React.PointerEvent<HTMLDivElement>) => {
    const isPen = isStylusPointer(e.pointerType);
    const wasEraseForPointer =
      eraseSessionRef.current && eraseSessionRef.current.pointerId === e.pointerId
        ? eraseSessionRef.current
        : null;

    if (wasEraseForPointer) {
      commitActiveEraseRef();
    } else if (activeStrokeRef.current && activeStrokeRef.current.pointerId === e.pointerId) {
      commitActiveStrokeRef();
    }

    try {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore synthetic events without capture
    }

    // Clear barrel-erase ownership BEFORE unlocking touch-action so lifting the S Pen immediately
    // restores finger scrolling on Samsung S24/S25 Ultra.
    if (isPen) {
      const wasBarrelHeld =
        stylusBarrelTracker.isBarrelActive() || Boolean(wasEraseForPointer?.startedByBarrel);
      stylusBarrelTracker.setStylusDown(false);
      stylusBarrelTracker.setEraseOwner(ownerIdRef.current, false);

      if (e.type === 'pointercancel') {
        const recentContextMenu =
          performance.now() - stylusBarrelTracker.getLastContextMenuAt() <= 200;
        if (!isStylusEraserButtonsHeld(e) && !recentContextMenu) {
          stylusBarrelTracker.releaseBarrel(true);
          setEraserCursor(null);
        }
      } else {
        const stillHeld = isStylusEraserButtonsHeld(e);
        if (!stillHeld) {
          stylusBarrelTracker.releaseBarrel(true);
          if (wasBarrelHeld || annotationMode !== 'eraser') {
            setEraserCursor(null);
          }
        }
      }
    }

    if (!isStylusSessionActive()) {
      clearPenHoverAndUnlock();
    }
  };

  const handleContainerPointerLeave = (e: React.PointerEvent<HTMLDivElement>) => {
    // Do NOT wipe the global barrel latch here — moving from toolbar/page-gap/child span
    // onto this page must preserve S Pen barrel-button state.
    if (isStylusPointer(e.pointerType)) {
      if (!activeStrokeRef.current && !eraseSessionRef.current) {
        clearPenHoverAndUnlock();
      }
    }
    if (!eraseSessionRef.current) setEraserCursor(null);
  };

  const handleContainerPointerOut = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isStylusPointer(e.pointerType)) return;
    const related = e.relatedTarget as Node | null;
    if (related && containerRef.current?.contains(related)) return;
    if (!activeStrokeRef.current && !eraseSessionRef.current) {
      clearPenHoverAndUnlock();
      setEraserCursor(null);
    }
  };

  const pageHighlights = annotations.filter((a) => {
    if (a.page !== pageNumber || (a.type !== 'highlight' && a.type !== 'area-highlight')) {
      return false;
    }
    if (liveErasePreview && typeof a.id === 'number' && liveErasePreview.get(a.id) === null) {
      return false;
    }
    return true;
  });
  const areaHighlightCount = pageHighlights.filter((a) => a.type === 'area-highlight').length;
  const pageStrokes = annotations
    .filter(
      (a) =>
        a.page === pageNumber &&
        (a.type === 'drawing' || a.type === 'free-highlight') &&
        Array.isArray(a.strokes) &&
        a.strokes.length > 0
    )
    .map((ann) => {
      if (liveErasePreview && typeof ann.id === 'number' && liveErasePreview.has(ann.id)) {
        const preview = liveErasePreview.get(ann.id);
        if (!preview || preview.length === 0) return null;
        return { ...ann, strokes: preview };
      }
      return ann;
    })
    .filter((ann): ann is AnnotationRecord => ann !== null);

  const pageComments = annotations.filter(
    (a) =>
      a.page === pageNumber &&
      a.type === 'comment' &&
      Array.isArray(a.rects) &&
      a.rects.length > 0
  );

  const totalPolylineCount = pageStrokes.reduce((sum, a) => sum + (a.strokes?.length ?? 0), 0);

  const previewAreaRect =
    dragStart && dragCurrent
      ? {
          xPct: Math.min(dragStart.x, dragCurrent.x),
          yPct: Math.min(dragStart.y, dragCurrent.y),
          wPct: Math.abs(dragCurrent.x - dragStart.x),
          hPct: Math.abs(dragCurrent.y - dragStart.y),
        }
      : null;

  const renderStrokeSvgNode = (
    key: string,
    pts: StrokePoint[],
    color: string,
    strokeW: number,
    isFreeHi: boolean
  ) => {
    const opacity = isFreeHi ? 0.38 : 0.94;
    if (hasPressureVariation(pts)) {
      return (
        <path
          key={key}
          d={buildPressureRibbonPath(pts, strokeW, width, height, isFreeHi)}
          fill={color}
          fillOpacity={opacity}
        />
      );
    }
    return (
      <path
        key={key}
        d={pointsToSvgPath(pts)}
        fill="none"
        stroke={color}
        strokeWidth={strokeW}
        strokeOpacity={opacity}
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    );
  };

  return (
    <div
      ref={containerRef}
      data-testid="pdf-page-view"
      data-page-number={pageNumber}
      data-stroke-count={pageStrokes.length}
      data-segment-count={totalPolylineCount}
      data-area-highlight-count={areaHighlightCount}
      data-stylus-erase={isEraserActive || barrelEraseUi ? 'true' : 'false'}
      data-eraser-cursor={eraserCursor ? 'true' : 'false'}
      onMouseUp={captureTextSelection}
      onClick={(e) => {
        if (annotationMode !== 'select' || barrelEraseUi) return;
        const sel = window.getSelection();
        if (sel && !sel.isCollapsed && sel.toString().trim().length > 0) return;
        const local = toLocalPxPoint(e.clientX, e.clientY);
        const hit = [...pageHighlights]
          .reverse()
          .find(
            (ann) =>
              ann.type === 'area-highlight' &&
              doesEraserHitRects(ann.rects, {
                pageWidth: local.width,
                pageHeight: local.height,
                eraserRadiusPx: 2,
                centersPx: [{ x: local.x, y: local.y }],
              })
          );
        if (hit) {
          onSelectAnnotation(hit);
        }
      }}
      onTouchEnd={() => {
        if (annotationMode === 'select' && !isStylusSessionActive()) {
          setTimeout(captureTextSelection, 60);
        }
      }}
      onPointerEnter={handleContainerPointerEnter}
      onPointerDown={handleContainerPointerDown}
      onPointerMove={handleContainerPointerMove}
      onPointerUp={finishStroke}
      onPointerCancel={finishStroke}
      onPointerLeave={handleContainerPointerLeave}
      onPointerOut={handleContainerPointerOut}
      onContextMenu={(e) => {
        if (
          isStylusSessionActive() ||
          penHoverRef.current ||
          stylusBarrelTracker.isBarrelActive() ||
          stylusBarrelTracker.isRecentPen() ||
          annotationMode !== 'select'
        ) {
          e.preventDefault();
        }
      }}
      className={`relative mx-auto bg-white border select-none ${
        pageRadiusPx === undefined ? 'rounded-[4px]' : ''
      } ${pageShadowCss === undefined ? 'shadow-sm' : ''} ${
        isEraserActive || barrelEraseUi
          ? eraserCursor
            ? 'cursor-none'
            : 'cursor-crosshair'
          : isDrawToolActive
            ? 'cursor-crosshair'
            : ''
      }`}
      style={{
        width: `${width}px`,
        height: `${height}px`,
        borderColor: 'var(--border-hairline)',
        ...(pageShadowCss !== undefined ? { boxShadow: pageShadowCss } : {}),
        ...(pageRadiusPx !== undefined ? { borderRadius: `${pageRadiusPx}px` } : {}),
        touchAction: computeBaseTouchAction(),
        WebkitUserSelect: 'none',
        WebkitTouchCallout: 'none',
      }}
    >
      <canvas
        ref={canvasRef}
        className="block w-full h-full"
        style={{ borderRadius: pageRadiusPx !== undefined ? `${Math.max(0, pageRadiusPx - 1)}px` : '3px' }}
      />

      {!hasPaintedOnce && (
        <div
          className="absolute inset-0 flex items-center justify-center text-xs font-mono-num"
          style={{
            backgroundColor: 'var(--bg-subtle)',
            color: 'var(--text-muted)',
          }}
        >
          {pageNumber}
        </div>
      )}

      {/* Normalized Highlights Overlay */}
      <div className="absolute inset-0 pointer-events-none z-[1]">
        {pageHighlights.map((ann) =>
          ann.rects.map((r, idx) => (
            <button
              key={`${ann.id ?? ann.createdAt}-${idx}`}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectAnnotation(ann);
              }}
              aria-label={ann.note || ann.text || `Highlight page ${pageNumber}`}
              className={`absolute rounded-[2px] transition-opacity hover:opacity-90 ${
                annotationMode === 'select' && !barrelEraseUi
                  ? 'pointer-events-auto cursor-pointer'
                  : 'pointer-events-none'
              }`}
              style={{
                left: `${r.xPct}%`,
                top: `${r.yPct}%`,
                width: `${r.wPct}%`,
                height: `${r.hPct}%`,
                backgroundColor: HIGHLIGHT_STYLES[ann.color],
                border:
                  ann.type === 'area-highlight'
                    ? `1.5px solid ${HIGHLIGHT_BORDERS[ann.color]}`
                    : 'none',
              }}
            />
          ))
        )}
      </div>

      {/* Freehand Drawings & Freehand Highlights SVG Layer (pressure-sensitive for S Pen!) */}
      {(pageStrokes.length > 0 || liveStroke) && (
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full pointer-events-none z-[4]"
          aria-hidden="true"
        >
          {pageStrokes.map((ann) => {
            const isFreeHi = ann.type === 'free-highlight';
            const color = ann.strokeColor || (isFreeHi ? '#FACC15' : '#2563EB');
            const strokeW = ann.strokeWidth || (isFreeHi ? 14 : 3);
            return ann.strokes!.map((pts, idx) =>
              renderStrokeSvgNode(`${ann.id ?? ann.createdAt}-s${idx}`, pts, color, strokeW, isFreeHi)
            );
          })}
          {liveStroke &&
            renderStrokeSvgNode(
              'live-stroke',
              liveStroke.points,
              liveStroke.color,
              liveStroke.width,
              liveStroke.kind === 'free-highlight'
            )}
        </svg>
      )}

      {/* Live Circular Eraser Cursor Ring */}
      {(isEraserActive || barrelEraseUi) && eraserCursor && (
        <div
          aria-hidden="true"
          className="absolute rounded-full pointer-events-none z-[5]"
          style={{
            left: `${eraserCursor.x}px`,
            top: `${eraserCursor.y}px`,
            width: `${eraserSize}px`,
            height: `${eraserSize}px`,
            transform: 'translate(-50%, -50%)',
            backgroundColor: 'rgba(255, 255, 255, 0.18)',
            border: '1.5px solid rgba(15, 23, 42, 0.78)',
            boxShadow: '0 0 0 1px rgba(255, 255, 255, 0.85), inset 0 0 0 1px rgba(255, 255, 255, 0.5)',
          }}
        />
      )}

      {/* Selectable PDF.js TextLayer */}
      <div
        ref={textLayerRef}
        className={`daf-text-layer ${annotationMode !== 'select' || barrelEraseUi ? 'pointer-events-none' : ''}`}
      />

      {/* Manual Area Highlight Interaction Surface (for scanned PDFs / diagrams) */}
      {annotationMode === 'area' && (
        <div
          className="absolute inset-0 z-[3] cursor-crosshair touch-none"
          onContextMenu={(e) => e.preventDefault()}
          onPointerDown={(e) => {
            if (isStylusPointer(e.pointerType)) {
              clearPenHoverTimer();
              penHoverRef.current = true;
              lockContainerTouch(true);
              stylusBarrelTracker.setStylusDown(true);
              const now = performance.now();
              const action = resolveStylusDownAction({
                event: e,
                annotationMode,
                hoverBarrelLatched: stylusBarrelTracker.isBarrelActive(now),
                lastBarrelSeenAt: stylusBarrelTracker.getState().lastBarrelSeenAt,
                now,
              });
              if (action === 'barrel-erase') {
                stylusBarrelTracker.setEraseOwner(ownerIdRef.current, true);
                if (onCommitEraseRef.current) {
                  beginErase(e, true);
                }
                return;
              }
              if (onStrokeCreateRef.current) {
                beginStroke(e, 'free-highlight');
                return;
              }
            }
            e.currentTarget.setPointerCapture(e.pointerId);
            const pt = toPctPoint(e.clientX, e.clientY);
            setDragStart(pt);
            setDragCurrent(pt);
          }}
          onPointerMove={(e) => {
            if (activeStrokeRef.current || eraseSessionRef.current) {
              handleContainerPointerMove(e as unknown as React.PointerEvent<HTMLDivElement>);
              return;
            }
            if (!dragStart) return;
            setDragCurrent(toPctPoint(e.clientX, e.clientY));
          }}
          onPointerUp={(e) => {
            if (activeStrokeRef.current || eraseSessionRef.current) {
              finishStroke(e as unknown as React.PointerEvent<HTMLDivElement>);
              return;
            }
            if (!dragStart) return;
            const end = toPctPoint(e.clientX, e.clientY);
            const wPct = Math.abs(end.x - dragStart.x);
            const hPct = Math.abs(end.y - dragStart.y);

            const finalRect: NormalizedRect =
              wPct < 1.5 && hPct < 1.5
                ? {
                    xPct: Math.max(2, Math.min(82, end.x - 9)),
                    yPct: Math.max(1, Math.min(95, end.y - 1.5)),
                    wPct: 18,
                    hPct: 3.2,
                  }
                : {
                    xPct: Math.min(dragStart.x, end.x),
                    yPct: Math.min(dragStart.y, end.y),
                    wPct,
                    hPct,
                  };

            setDragStart(null);
            setDragCurrent(null);
            onAreaHighlightCreate(pageNumber, finalRect, activeAreaColor);
          }}
          onPointerCancel={(e) => {
            if (activeStrokeRef.current || eraseSessionRef.current) {
              finishStroke(e as unknown as React.PointerEvent<HTMLDivElement>);
              return;
            }
            setDragStart(null);
            setDragCurrent(null);
          }}
        >
          {previewAreaRect && (
            <div
              className="absolute rounded-[2px]"
              style={{
                left: `${previewAreaRect.xPct}%`,
                top: `${previewAreaRect.yPct}%`,
                width: `${previewAreaRect.wPct}%`,
                height: `${previewAreaRect.hPct}%`,
                backgroundColor: HIGHLIGHT_STYLES[activeAreaColor],
                border: `1.5px dashed ${HIGHLIGHT_BORDERS[activeAreaColor]}`,
              }}
            />
          )}
        </div>
      )}

      {/* Clickable Pinned Comment Buttons anchored to page positions */}
      {pageComments.length > 0 && (
        <div className="absolute inset-0 pointer-events-none z-[9]">
          {pageComments.map((ann) => {
            const pt = ann.rects[0];
            if (!pt) return null;
            const resolved = Boolean(ann.resolved);
            return (
              <button
                key={`pin-${ann.id ?? ann.createdAt}`}
                type="button"
                data-testid="pdf-comment-pin"
                onClick={(e) => {
                  e.stopPropagation();
                  const r = e.currentTarget.getBoundingClientRect();
                  if (onOpenCommentPin) {
                    onOpenCommentPin({
                      annotation: ann,
                      anchorClientX: r.left + r.width / 2,
                      anchorClientY: r.bottom + 6,
                    });
                  } else {
                    onSelectAnnotation(ann);
                  }
                }}
                title={ann.note || 'Comment'}
                aria-label={ann.note || `Comment on page ${pageNumber}`}
                className={`absolute pointer-events-auto -translate-x-1/2 -translate-y-1/2 w-7 h-7 rounded-full rounded-full-strict flex items-center justify-center shadow-lg border cursor-pointer transition-transform hover:scale-110 ${
                  resolved ? 'opacity-55' : ''
                }`}
                style={{
                  left: `${pt.xPct}%`,
                  top: `${pt.yPct}%`,
                  backgroundColor: resolved ? '#64748B' : 'var(--accent-primary)',
                  color: '#FFFFFF',
                  borderColor: 'rgba(255,255,255,0.9)',
                }}
              >
                <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-current" aria-hidden="true">
                  <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
                </svg>
              </button>
            );
          })}
        </div>
      )}

      {/* Place Comment Pin Interaction Layer */}
      {annotationMode === 'comment' && (
        <div
          data-testid="pdf-comment-placement-layer"
          className="absolute inset-0 z-[7] cursor-crosshair"
          onClick={(e) => {
            e.stopPropagation();
            if (!onPlaceCommentPin) return;
            const pt = toPctPoint(e.clientX, e.clientY);
            onPlaceCommentPin({
              page: pageNumber,
              xPct: Math.max(4, Math.min(96, pt.x)),
              yPct: Math.max(4, Math.min(96, pt.y)),
              anchorClientX: e.clientX,
              anchorClientY: e.clientY,
            });
          }}
        />
      )}
    </div>
  );
};

export const PdfPageView = memo(PdfPageViewInner);
