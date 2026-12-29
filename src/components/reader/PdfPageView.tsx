import React, { memo, useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { highlightTextLayerMatches, schedulePdfPageRender } from '../../services/pdfService';
import {
  eraseFromAnnotationStrokes,
  sampleEraserCenters,
  type EraserBehavior,
} from '../../services/inkEraser';
import {
  buildPressureRibbonPath,
  hasPressureVariation,
  isStylusEraserButton,
  isStylusEraserButtonsHeld,
  normalizePressure,
  resolveStylusDownAction,
  smoothPressure,
} from '../../services/stylusInk';
import type {
  AnnotationRecord,
  HighlightColor,
  NormalizedRect,
  PdfRotation,
  StrokePoint,
} from '../../types/library';

export type PdfAnnotationMode = 'select' | 'area' | 'draw' | 'free-highlight' | 'eraser';

function isStylusPointer(pointerType: string): boolean {
  return pointerType === 'pen' || pointerType === 'eraser';
}

const PEN_HOVER_UNLOCK_MS = 450;
const BARREL_HOVER_EXPIRE_MS = 650;

interface PdfPageViewProps {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  width: number;
  height: number;
  renderScale: number;
  rotationOffset?: PdfRotation;
  priority: number;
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
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textLayerRef = useRef<HTMLDivElement>(null);
  const [hasPaintedOnce, setHasPaintedOnce] = useState(false);

  // Track hardware stylus presence so touch-action switches to 'none' while the pen is hovering or drawing,
  // with auto-expiring timers so finger scrolling can never stay permanently locked on Android/S24 Ultra.
  const penHoverRef = useRef(false);
  const penHoverTimerRef = useRef<number | null>(null);
  const barrelEraseHeldRef = useRef(false);
  const barrelEraseTimerRef = useRef<number | null>(null);
  const lastBarrelSeenAtRef = useRef(0);
  const hoverZeroButtonsStreakRef = useRef(0);
  const [barrelEraseUi, setBarrelEraseUi] = useState(false);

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

  const clearBarrelEraseTimer = () => {
    if (barrelEraseTimerRef.current !== null) {
      window.clearTimeout(barrelEraseTimerRef.current);
      barrelEraseTimerRef.current = null;
    }
  };

  const computeBaseTouchAction = () =>
    barrelEraseUi ||
    barrelEraseHeldRef.current ||
    ((isDrawToolActive || isEraserActive) && allowFingerDraw)
      ? 'none'
      : 'pan-x pan-y pinch-zoom';

  const lockContainerTouch = (locked: boolean) => {
    const el = containerRef.current;
    if (!el) return;
    el.style.touchAction = locked ? 'none' : computeBaseTouchAction();
  };

  const clearPenHoverAndUnlock = () => {
    clearPenHoverTimer();
    penHoverRef.current = false;
    if (!isStylusSessionActive()) {
      lockContainerTouch(false);
    }
  };

  const markPenHover = () => {
    penHoverRef.current = true;
    lockContainerTouch(true);
    clearPenHoverTimer();
    penHoverTimerRef.current = window.setTimeout(() => {
      penHoverTimerRef.current = null;
      if (!isStylusSessionActive()) {
        penHoverRef.current = false;
        lockContainerTouch(false);
      }
    }, PEN_HOVER_UNLOCK_MS);
  };

  const setBarrelEraseHeld = (next: boolean, autoExpire = false) => {
    clearBarrelEraseTimer();
    if (barrelEraseHeldRef.current !== next) {
      barrelEraseHeldRef.current = next;
      setBarrelEraseUi(next);
      onStylusButtonEraseChange?.(next);
    }
    if (next) {
      lockContainerTouch(true);
    }
    if (next && autoExpire) {
      barrelEraseTimerRef.current = window.setTimeout(() => {
        barrelEraseTimerRef.current = null;
        if (!eraseSessionRef.current?.startedByBarrel && barrelEraseHeldRef.current) {
          barrelEraseHeldRef.current = false;
          setBarrelEraseUi(false);
          onStylusButtonEraseChange?.(false);
          if (!isStylusSessionActive() && !penHoverRef.current) {
            lockContainerTouch(false);
          }
        }
      }, BARREL_HOVER_EXPIRE_MS);
    }
  };

  // Keep touch-action synced whenever tool or finger-draw preference changes,
  // without wiping touch-action: none while an S Pen is hovering or holding its barrel button.
  useEffect(() => {
    if (!isStylusSessionActive() && !penHoverRef.current && !barrelEraseHeldRef.current) {
      lockContainerTouch(false);
    }
  }, [annotationMode, allowFingerDraw]);

  // Prevent Android Chrome / Samsung One UI from hijacking active S Pen strokes as scroll/pan,
  // WITHOUT ever locking finger scrolling after the S Pen is lifted.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onTouchMoveGuard = (ev: TouchEvent) => {
      if (isStylusSessionActive()) {
        if (ev.cancelable) ev.preventDefault();
      }
    };
    const onContextMenuGuard = (ev: MouseEvent) => {
      const recentBarrel =
        lastBarrelSeenAtRef.current > 0 && performance.now() - lastBarrelSeenAtRef.current < 900;
      if (isStylusSessionActive() || penHoverRef.current || barrelEraseHeldRef.current || recentBarrel) {
        ev.preventDefault();
        ev.stopPropagation();
      }
    };
    const onSelectStartGuard = (ev: Event) => {
      if (isStylusSessionActive() || barrelEraseHeldRef.current) {
        ev.preventDefault();
      }
    };
    const onNativePointerEnter = (ev: PointerEvent) => {
      if (isStylusPointer(ev.pointerType)) {
        markPenHover();
        if (isStylusEraserButton(ev)) {
          hoverZeroButtonsStreakRef.current = 0;
          lastBarrelSeenAtRef.current = performance.now();
          setBarrelEraseHeld(true, true);
        }
      }
    };
    const onPointerRawUpdate = (ev: Event) => {
      const pe = ev as PointerEvent;
      if (!isStylusPointer(pe.pointerType)) return;
      if (isStylusEraserButton(pe)) {
        hoverZeroButtonsStreakRef.current = 0;
        lastBarrelSeenAtRef.current = performance.now();
        setBarrelEraseHeld(true, !isStylusSessionActive());
      }
    };
    el.addEventListener('pointerenter', onNativePointerEnter);
    el.addEventListener('pointerrawupdate', onPointerRawUpdate, { capture: true });
    el.addEventListener('touchmove', onTouchMoveGuard, { passive: false });
    el.addEventListener('contextmenu', onContextMenuGuard, { capture: true });
    el.addEventListener('auxclick', onContextMenuGuard, { capture: true });
    el.addEventListener('selectstart', onSelectStartGuard, { capture: true });
    window.addEventListener('contextmenu', onContextMenuGuard, { capture: true });
    return () => {
      el.removeEventListener('pointerenter', onNativePointerEnter);
      el.removeEventListener('pointerrawupdate', onPointerRawUpdate, { capture: true });
      el.removeEventListener('touchmove', onTouchMoveGuard);
      el.removeEventListener('contextmenu', onContextMenuGuard, { capture: true });
      el.removeEventListener('auxclick', onContextMenuGuard, { capture: true });
      el.removeEventListener('selectstart', onSelectStartGuard, { capture: true });
      window.removeEventListener('contextmenu', onContextMenuGuard, { capture: true });
      clearPenHoverTimer();
      clearBarrelEraseTimer();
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
    if (active.points.length > 0 && onStrokeCreate) {
      onStrokeCreate({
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
    const radiusPx = Math.max(4, eraserSize / 2);
    const centersPx = sampleEraserCenters(fromPx, toPx, Math.max(4, radiusPx * 0.45));
    let anyChanged = false;

    for (const entry of session.working.values()) {
      if (entry.deleted) continue;
      const defaultW = entry.original.type === 'free-highlight' ? 14 : 3;
      const res = eraseFromAnnotationStrokes(entry.currentStrokes, {
        behavior: eraserBehavior,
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
    if (previousRecords.length > 0 && onCommitErase) {
      onCommitErase({ page: pageNumber, updates, deletedIds, previousRecords });
    }
  };

  const beginErase = (e: React.PointerEvent<HTMLElement>, startedByBarrel = false) => {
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
    const local = toLocalPxPoint(e.clientX, e.clientY);
    const working = new Map<
      number,
      {
        original: AnnotationRecord;
        currentStrokes: StrokePoint[][];
        modified: boolean;
        deleted: boolean;
      }
    >();
    for (const ann of annotations) {
      if (
        typeof ann.id === 'number' &&
        ann.page === pageNumber &&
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
      }
    }
    const pt = { x: local.x, y: local.y };
    eraseSessionRef.current = {
      pointerId: e.pointerId,
      pointerType: e.pointerType,
      startedByBarrel,
      sawBarrelBitDuringSession: isStylusEraserButtonsHeld(e),
      zeroBarrelFrames: 0,
      lastPx: pt,
      working,
    };
    setEraserCursor(pt);
    applyEraseSweep(pt, pt, local.width, local.height);
  };

  const handleContainerPointerEnter = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isStylusPointer(e.pointerType)) {
      markPenHover();
      if (isStylusEraserButton(e)) {
        setBarrelEraseHeld(true, true);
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

      const action = resolveStylusDownAction({
        event: e,
        annotationMode,
        hoverBarrelLatched: barrelEraseHeldRef.current,
        lastBarrelSeenAt: lastBarrelSeenAtRef.current,
        now: performance.now(),
      });

      if (action === 'barrel-erase') {
        lastBarrelSeenAtRef.current = performance.now();
        hoverZeroButtonsStreakRef.current = 0;
        setBarrelEraseHeld(true, false);
        if (onCommitErase) {
          beginErase(e, true);
        }
        return;
      }

      if (action === 'tool-erase' && onCommitErase) {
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

    if (isPen) {
      const hasThisPointerSession =
        activeStroke?.pointerId === e.pointerId || activeErase?.pointerId === e.pointerId;
      if (!hasThisPointerSession) {
        markPenHover();
      }

      const barrelHeld = isStylusEraserButton(e);

      // Mid-stroke S Pen barrel button press: seamlessly switch from drawing -> erasing
      if (barrelHeld && activeStroke && activeStroke.pointerId === e.pointerId) {
        commitActiveStrokeRef();
        setBarrelEraseHeld(true, false);
        if (onCommitErase) {
          beginErase(e, true);
        }
        return;
      }

      // While dragging with a barrel-initiated erase session:
      // - If we actually saw the barrel bitmask (buttons & 32/64/2), releasing it mid-stroke
      //   for 2 consecutive move frames (or an explicit button 5/6/2 release) switches seamlessly
      //   back to drawing with the user's selected tool (just like Samsung Notes).
      // - If Chrome Android stripped bit 32 on pointerdown and we entered via hover latch,
      //   keep erasing for the full drag until pointerup.
      if (activeErase && activeErase.pointerId === e.pointerId) {
        if (activeErase.startedByBarrel) {
          const barrelNowHeld = isStylusEraserButtonsHeld(e);
          if (barrelNowHeld) {
            activeErase.sawBarrelBitDuringSession = true;
            activeErase.zeroBarrelFrames = 0;
            lastBarrelSeenAtRef.current = performance.now();
          } else {
            const explicitRelease = e.button === 5 || e.button === 6 || e.button === 2;
            if (activeErase.sawBarrelBitDuringSession || explicitRelease) {
              activeErase.zeroBarrelFrames += 1;
              if (explicitRelease || activeErase.zeroBarrelFrames >= 2) {
                commitActiveEraseRef();
                lastBarrelSeenAtRef.current = 0;
                setBarrelEraseHeld(false, false);
                setEraserCursor(null);
                if ((e.buttons & 1) !== 0 && onStrokeCreate) {
                  beginStroke(e, lastUserToolRef.current);
                }
                return;
              }
            }
          }
        }
      } else {
        if (barrelHeld) {
          hoverZeroButtonsStreakRef.current = 0;
          lastBarrelSeenAtRef.current = performance.now();
          setBarrelEraseHeld(true, true);
        } else if ((e.buttons ?? 0) === 0 && (e.pressure ?? 0) === 0) {
          // Only clear hover barrel latch after 2 clean zero-button/zero-pressure hover frames
          // so a single stray One UI drop before pointerdown never kills erasing.
          hoverZeroButtonsStreakRef.current += 1;
          if (hoverZeroButtonsStreakRef.current >= 2) {
            lastBarrelSeenAtRef.current = 0;
            if (barrelEraseHeldRef.current) {
              setBarrelEraseHeld(false, false);
            }
          }
        }
      }
    }

    if ((annotationMode === 'eraser' || barrelEraseHeldRef.current) && e.pointerType !== 'touch') {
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
    const nativeEv = e.nativeEvent as PointerEvent & {
      getCoalescedEvents?: () => PointerEvent[];
    };
    const samples =
      isPen && typeof nativeEv.getCoalescedEvents === 'function'
        ? nativeEv.getCoalescedEvents()
        : [nativeEv];

    const appended: StrokePoint[] = [];
    let lastPt = active.points[active.points.length - 1];
    let lastPressure = active.lastPressure;

    for (const s of samples.length > 0 ? samples : [nativeEv]) {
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

    // Clear barrel-erase state BEFORE unlocking touch-action so lifting the S Pen immediately
    // restores finger scrolling on Samsung S24 Ultra (which often skips pointerleave).
    if (isPen) {
      const wasBarrelHeld =
        barrelEraseHeldRef.current || Boolean(wasEraseForPointer?.startedByBarrel);
      hoverZeroButtonsStreakRef.current = 0;
      if (e.type === 'pointercancel') {
        lastBarrelSeenAtRef.current = 0;
        setBarrelEraseHeld(false, false);
        setEraserCursor(null);
      } else {
        const stillHeld = isStylusEraserButtonsHeld(e);
        if (!stillHeld) {
          lastBarrelSeenAtRef.current = 0;
        }
        setBarrelEraseHeld(stillHeld, stillHeld);
        if (!stillHeld && (wasBarrelHeld || annotationMode !== 'eraser')) {
          setEraserCursor(null);
        }
      }
    }

    if (!isStylusSessionActive()) {
      clearPenHoverAndUnlock();
    }
  };

  const handleContainerPointerLeave = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isStylusPointer(e.pointerType)) {
      if (!activeStrokeRef.current && !eraseSessionRef.current) {
        hoverZeroButtonsStreakRef.current = 0;
        lastBarrelSeenAtRef.current = 0;
        setBarrelEraseHeld(false, false);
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
      hoverZeroButtonsStreakRef.current = 0;
      lastBarrelSeenAtRef.current = 0;
      setBarrelEraseHeld(false, false);
      clearPenHoverAndUnlock();
      setEraserCursor(null);
    }
  };

  const pageHighlights = annotations.filter(
    (a) => a.page === pageNumber && (a.type === 'highlight' || a.type === 'area-highlight')
  );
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
      data-stylus-erase={isEraserActive || barrelEraseUi ? 'true' : 'false'}
      data-eraser-cursor={eraserCursor ? 'true' : 'false'}
      onMouseUp={captureTextSelection}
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
          barrelEraseHeldRef.current ||
          annotationMode !== 'select'
        ) {
          e.preventDefault();
        }
      }}
      className={`relative mx-auto bg-white shadow-sm border select-none rounded-[4px] ${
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
        touchAction: computeBaseTouchAction(),
      }}
    >
      <canvas ref={canvasRef} className="block w-full h-full rounded-[3px]" />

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
              className="absolute pointer-events-auto cursor-pointer rounded-[2px] transition-opacity hover:opacity-90"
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
              if (isStylusEraserButton(e) && onCommitErase) {
                setBarrelEraseHeld(true, false);
                beginErase(e, true);
                return;
              }
              if (onStrokeCreate) {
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
    </div>
  );
};

export const PdfPageView = memo(PdfPageViewInner);
