import React, { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { highlightTextLayerMatches, schedulePdfPageRender } from '../../services/pdfService';
import {
  eraseFromAnnotationStrokes,
  sampleEraserCenters,
  type EraserBehavior,
} from '../../services/inkEraser';
import type {
  AnnotationRecord,
  HighlightColor,
  NormalizedRect,
  PdfRotation,
  StrokePoint,
} from '../../types/library';

export type PdfAnnotationMode = 'select' | 'area' | 'draw' | 'free-highlight' | 'eraser';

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
    d += ` L ${pts[i].xPct.toFixed(2)} ${pts[i].yPct.toFixed(2)}`;
  }
  return d;
}

export const PdfPageView: React.FC<PdfPageViewProps> = ({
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
  onSelectAnnotation,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textLayerRef = useRef<HTMLDivElement>(null);
  const [hasPaintedOnce, setHasPaintedOnce] = useState(false);

  // Manual area drag state (for scanned PDFs / diagrams)
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [dragCurrent, setDragCurrent] = useState<{ x: number; y: number } | null>(null);

  // Active freehand ink / free-highlight stroke state
  const activeStrokeRef = useRef<{
    pointerId: number;
    kind: 'drawing' | 'free-highlight';
    points: StrokePoint[];
    color: string;
    width: number;
  } | null>(null);
  const [liveStroke, setLiveStroke] = useState<{
    kind: 'drawing' | 'free-highlight';
    points: StrokePoint[];
    color: string;
    width: number;
  } | null>(null);

  // Active eraser drag session & live visual preview (batched commit to IndexedDB on lift)
  const eraseSessionRef = useRef<{
    pointerId: number;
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

  /**
   * Automatic stylus/pen vs finger separation:
   * - Hardware stylus (`pointerType === 'pen'`) ALWAYS draws/highlights automatically.
   * - Finger (`pointerType === 'touch'`) scrolls/pans normally unless `allowFingerDraw` is enabled.
   * - Mouse draws when `annotationMode` is `'draw'` or `'free-highlight'`.
   */
  const shouldStartStroke = (e: React.PointerEvent<HTMLElement>): 'drawing' | 'free-highlight' | null => {
    if (!onStrokeCreate) return null;
    if (e.pointerType === 'pen') {
      return annotationMode === 'free-highlight' ? 'free-highlight' : 'drawing';
    }
    if (e.pointerType === 'touch') {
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

  const beginStroke = (e: React.PointerEvent<HTMLElement>, kind: 'drawing' | 'free-highlight') => {
    e.preventDefault();
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without capture
    }
    const pt = toPctPoint(e.clientX, e.clientY);
    const strokeWidth = kind === 'free-highlight' ? Math.max(10, drawWidth * 3.5) : drawWidth;
    const stroke = {
      pointerId: e.pointerId,
      kind,
      points: [{ xPct: pt.x, yPct: pt.y, pressure: e.pressure || 0.5 }],
      color: drawColor,
      width: strokeWidth,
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

  /**
   * Determines whether this pointer down event should erase strokes:
   * - Hardware stylus eraser end (`button === 5` or `buttons & 32`) always erases.
   * - When `annotationMode === 'eraser'`, pen & left-button mouse erase immediately,
   *   while finger touch scrolls unless `allowFingerDraw` is enabled.
   */
  const shouldStartErase = (e: React.PointerEvent<HTMLElement>): boolean => {
    if (!onCommitErase) return false;
    const isStylusEraserButton =
      e.pointerType === 'pen' && (e.button === 5 || (e.buttons & 32) !== 0);
    if (isStylusEraserButton) return true;
    if (annotationMode !== 'eraser') return false;
    if (e.pointerType === 'pen') return true;
    if (e.pointerType === 'touch') return allowFingerDraw;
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

  const beginErase = (e: React.PointerEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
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
    eraseSessionRef.current = { pointerId: e.pointerId, lastPx: pt, working };
    setEraserCursor(pt);
    applyEraseSweep(pt, pt, local.width, local.height);
  };

  const finishErase = (e: React.PointerEvent<HTMLDivElement>) => {
    const session = eraseSessionRef.current;
    if (!session || session.pointerId !== e.pointerId) return;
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

  const handleContainerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (shouldStartErase(e)) {
      beginErase(e);
      return;
    }
    // Allow stylus (`pen`) to auto-draw even when toolbar is in select mode!
    if (annotationMode === 'area' || annotationMode === 'eraser') return;
    const kind = shouldStartStroke(e);
    if (kind) {
      beginStroke(e, kind);
    }
  };

  const handleContainerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (annotationMode === 'eraser' && e.pointerType !== 'touch') {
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
    const pt = toPctPoint(e.clientX, e.clientY);
    const prev = active.points[active.points.length - 1];
    // Thin redundant sub-pixel samples to keep IndexedDB payloads tiny and smooth
    if (prev && Math.hypot(pt.x - prev.xPct, pt.y - prev.yPct) < 0.18) return;
    active.points = [...active.points, { xPct: pt.x, yPct: pt.y, pressure: e.pressure || 0.5 }];
    setLiveStroke({
      kind: active.kind,
      points: active.points,
      color: active.color,
      width: active.width,
    });
  };

  const finishStroke = (e: React.PointerEvent<HTMLDivElement>) => {
    if (eraseSessionRef.current && eraseSessionRef.current.pointerId === e.pointerId) {
      finishErase(e);
      return;
    }
    const active = activeStrokeRef.current;
    if (!active || active.pointerId !== e.pointerId) return;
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

  const isDrawToolActive = annotationMode === 'draw' || annotationMode === 'free-highlight';
  const isEraserActive = annotationMode === 'eraser';

  return (
    <div
      ref={containerRef}
      data-testid="pdf-page-view"
      data-page-number={pageNumber}
      data-stroke-count={pageStrokes.length}
      data-segment-count={totalPolylineCount}
      onMouseUp={captureTextSelection}
      onTouchEnd={() => {
        if (annotationMode === 'select') setTimeout(captureTextSelection, 60);
      }}
      onPointerDown={handleContainerPointerDown}
      onPointerMove={handleContainerPointerMove}
      onPointerUp={finishStroke}
      onPointerCancel={finishStroke}
      onPointerLeave={() => {
        if (!eraseSessionRef.current) setEraserCursor(null);
      }}
      className={`relative mx-auto bg-white shadow-sm border select-none rounded-[4px] ${
        isEraserActive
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
        // Only lock touch scrolling when explicitly drawing/erasing with finger; stylus auto-works while finger scrolls!
        touchAction: (isDrawToolActive || isEraserActive) && allowFingerDraw ? 'none' : 'pan-x pan-y pinch-zoom',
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

      {/* Freehand Drawings & Freehand Highlights SVG Layer */}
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
            return ann.strokes!.map((pts, idx) => (
              <path
                key={`${ann.id ?? ann.createdAt}-s${idx}`}
                d={pointsToSvgPath(pts)}
                fill="none"
                stroke={color}
                strokeWidth={strokeW}
                strokeOpacity={isFreeHi ? 0.38 : 0.94}
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            ));
          })}
          {liveStroke && (
            <path
              d={pointsToSvgPath(liveStroke.points)}
              fill="none"
              stroke={liveStroke.color}
              strokeWidth={liveStroke.width}
              strokeOpacity={liveStroke.kind === 'free-highlight' ? 0.38 : 0.94}
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>
      )}

      {/* Live Circular Eraser Cursor Ring */}
      {isEraserActive && eraserCursor && (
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
        className={`daf-text-layer ${annotationMode !== 'select' ? 'pointer-events-none' : ''}`}
      />

      {/* Manual Area Highlight Interaction Surface (for scanned PDFs / diagrams) */}
      {annotationMode === 'area' && (
        <div
          className="absolute inset-0 z-[3] cursor-crosshair touch-none"
          onPointerDown={(e) => {
            if (e.pointerType === 'pen' && onStrokeCreate) {
              beginStroke(e, 'free-highlight');
              return;
            }
            e.currentTarget.setPointerCapture(e.pointerId);
            const pt = toPctPoint(e.clientX, e.clientY);
            setDragStart(pt);
            setDragCurrent(pt);
          }}
          onPointerMove={(e) => {
            if (activeStrokeRef.current) {
              handleContainerPointerMove(e as unknown as React.PointerEvent<HTMLDivElement>);
              return;
            }
            if (!dragStart) return;
            setDragCurrent(toPctPoint(e.clientX, e.clientY));
          }}
          onPointerUp={(e) => {
            if (activeStrokeRef.current) {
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
          onPointerCancel={() => {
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
