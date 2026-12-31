import type { NormalizedRect, StrokePoint } from '../types/library';

export type EraserBehavior = 'partial' | 'stroke';

export interface PixelPoint {
  x: number;
  y: number;
  pressure?: number;
}

export interface EraseStrokesOptions {
  /** Eraser mode: remove entire stroke annotation or cut only intersected segments. */
  behavior: EraserBehavior;
  /** Rendered page width in CSS pixels (preserves circular geometry on non-square pages). */
  pageWidth: number;
  /** Rendered page height in CSS pixels. */
  pageHeight: number;
  /** Eraser radius in CSS pixels (half of diameter). */
  eraserRadiusPx: number;
  /** Stroke width in CSS pixels (expands hit radius to match visible ink). */
  strokeWidthPx: number;
  /** Circle centers along the pointer path in CSS pixels. */
  centersPx: Array<{ x: number; y: number }>;
}

export interface EraseRectsOptions {
  /** Rendered page width in CSS pixels. */
  pageWidth: number;
  /** Rendered page height in CSS pixels. */
  pageHeight: number;
  /** Eraser radius in CSS pixels (half of diameter). */
  eraserRadiusPx: number;
  /** Circle centers along the pointer path in CSS pixels. */
  centersPx: Array<{ x: number; y: number }>;
}

export interface EraseStrokesResult {
  changed: boolean;
  deleted: boolean;
  nextStrokes: StrokePoint[][];
}

const EPS = 1e-6;

/**
 * Generates evenly spaced circle centers from `from` to `to` (inclusive) so fast drags
 * never skip over thin ink strokes.
 */
export function sampleEraserCenters(
  from: { x: number; y: number },
  to: { x: number; y: number },
  stepPx: number
): Array<{ x: number; y: number }> {
  const safeStep = Math.max(2, stepPx);
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy);
  if (dist <= safeStep) {
    return dist < 0.01 ? [{ x: to.x, y: to.y }] : [from, to];
  }
  const steps = Math.ceil(dist / safeStep);
  const out: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    out.push({ x: from.x + dx * t, y: from.y + dy * t });
  }
  return out;
}

/**
 * Squared Euclidean distance from point P to line segment AB.
 */
export function pointToSegmentDistanceSq(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  if (lenSq <= EPS) {
    return (px - ax) * (px - ax) + (py - ay) * (py - ay);
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / lenSq));
  const cx = ax + t * abx;
  const cy = ay + t * aby;
  return (px - cx) * (px - cx) + (py - cy) * (py - cy);
}

/**
 * Returns true if any vertex or segment of `pts` touches or lies inside circle `(cx, cy, r)`.
 */
export function polylineIntersectsCircle(
  pts: PixelPoint[],
  cx: number,
  cy: number,
  radius: number
): boolean {
  if (pts.length === 0 || radius < 0) return false;
  const rSq = radius * radius;
  if (pts.length === 1) {
    const dx = pts[0].x - cx;
    const dy = pts[0].y - cy;
    return dx * dx + dy * dy <= rSq;
  }
  for (let i = 0; i < pts.length - 1; i++) {
    if (pointToSegmentDistanceSq(cx, cy, pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y) <= rSq) {
      return true;
    }
  }
  return false;
}

function interpolatePoint(a: PixelPoint, b: PixelPoint, t: number): PixelPoint {
  const pressure =
    a.pressure !== undefined || b.pressure !== undefined
      ? (a.pressure ?? 0.5) + ((b.pressure ?? 0.5) - (a.pressure ?? 0.5)) * t
      : undefined;
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    pressure,
  };
}

/**
 * Computes exact parameter intervals `[tStart, tEnd]` in `[0, 1]` where segment AB lies
 * strictly outside circle `(cx, cy, radius)`.
 */
function segmentOutsideIntervals(
  a: PixelPoint,
  b: PixelPoint,
  cx: number,
  cy: number,
  radius: number
): Array<[number, number]> {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const fx = a.x - cx;
  const fy = a.y - cy;

  const qa = dx * dx + dy * dy;
  const rSq = radius * radius;

  if (qa <= EPS) {
    return fx * fx + fy * fy > rSq ? [[0, 1]] : [];
  }

  const qb = 2 * (fx * dx + fy * dy);
  const qc = fx * fx + fy * fy - rSq;
  const disc = qb * qb - 4 * qa * qc;

  // Segment line never enters the circle
  if (disc <= 0) {
    return [[0, 1]];
  }

  const sqrtDisc = Math.sqrt(disc);
  const t1 = (-qb - sqrtDisc) / (2 * qa);
  const t2 = (-qb + sqrtDisc) / (2 * qa);

  // Intersection entirely before or after segment [0, 1]
  if (t2 <= 0 || t1 >= 1) {
    return [[0, 1]];
  }

  const enter = Math.max(0, t1);
  const exit = Math.min(1, t2);
  const outside: Array<[number, number]> = [];
  if (enter > EPS) {
    outside.push([0, enter]);
  }
  if (exit < 1 - EPS) {
    outside.push([exit, 1]);
  }
  return outside;
}

/**
 * Removes the portion of a polyline inside circle `(cx, cy, radius)` and returns zero,
 * one, or multiple remaining polylines with exact intersection endpoints.
 */
export function clipPolylineOutsideCircle(
  pts: PixelPoint[],
  cx: number,
  cy: number,
  radius: number
): { changed: boolean; polylines: PixelPoint[][] } {
  if (pts.length === 0) return { changed: false, polylines: [] };

  const rSq = radius * radius;
  if (pts.length === 1) {
    const dx = pts[0].x - cx;
    const dy = pts[0].y - cy;
    if (dx * dx + dy * dy <= rSq) {
      return { changed: true, polylines: [] };
    }
    return { changed: false, polylines: [pts] };
  }

  const result: PixelPoint[][] = [];
  let current: PixelPoint[] = [];
  let changed = false;

  const pushUnique = (run: PixelPoint[], pt: PixelPoint) => {
    const last = run[run.length - 1];
    if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) > 0.05) {
      run.push(pt);
    }
  };

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const outside = segmentOutsideIntervals(a, b, cx, cy, radius);

    if (outside.length === 1 && outside[0][0] === 0 && outside[0][1] === 1) {
      if (current.length === 0) pushUnique(current, a);
      pushUnique(current, b);
      continue;
    }

    changed = true;

    if (outside.length === 0) {
      if (current.length >= 2) result.push(current);
      current = [];
      continue;
    }

    for (const [tStart, tEnd] of outside) {
      const startPt = tStart === 0 ? a : interpolatePoint(a, b, tStart);
      const endPt = tEnd === 1 ? b : interpolatePoint(a, b, tEnd);

      if (tStart > 0) {
        if (current.length >= 2) result.push(current);
        current = [];
      }

      pushUnique(current, startPt);
      pushUnique(current, endPt);

      if (tEnd < 1) {
        if (current.length >= 2) result.push(current);
        current = [];
      }
    }
  }

  if (current.length >= 2) {
    result.push(current);
  }

  if (!changed) {
    return { changed: false, polylines: [pts] };
  }
  return { changed: true, polylines: result };
}

function toPixelPolyline(pts: StrokePoint[], pageWidth: number, pageHeight: number): PixelPoint[] {
  return pts.map((p) => ({
    x: (p.xPct / 100) * pageWidth,
    y: (p.yPct / 100) * pageHeight,
    pressure: p.pressure,
  }));
}

function toNormalizedPolyline(
  pts: PixelPoint[],
  pageWidth: number,
  pageHeight: number
): StrokePoint[] {
  return pts.map((p) => ({
    xPct: Math.max(0, Math.min(100, (p.x / pageWidth) * 100)),
    yPct: Math.max(0, Math.min(100, (p.y / pageHeight) * 100)),
    ...(p.pressure !== undefined ? { pressure: p.pressure } : {}),
  }));
}

/**
 * Applies an eraser swipe across all polylines inside a single ink `AnnotationRecord`.
 * Returns whether anything changed, whether the entire annotation should be deleted,
 * and the updated normalized `strokes` array.
 */
export function eraseFromAnnotationStrokes(
  strokes: StrokePoint[][],
  options: EraseStrokesOptions
): EraseStrokesResult {
  const { behavior, pageWidth, pageHeight, eraserRadiusPx, strokeWidthPx, centersPx } = options;
  if (
    strokes.length === 0 ||
    centersPx.length === 0 ||
    pageWidth <= 0 ||
    pageHeight <= 0 ||
    eraserRadiusPx <= 0
  ) {
    return { changed: false, deleted: false, nextStrokes: strokes };
  }

  const effectiveRadius = eraserRadiusPx + Math.max(0, strokeWidthPx) * 0.5;
  let pixelPolylines = strokes.map((s) => toPixelPolyline(s, pageWidth, pageHeight));

  if (behavior === 'stroke') {
    for (const poly of pixelPolylines) {
      for (const center of centersPx) {
        if (polylineIntersectsCircle(poly, center.x, center.y, effectiveRadius)) {
          return { changed: true, deleted: true, nextStrokes: [] };
        }
      }
    }
    return { changed: false, deleted: false, nextStrokes: strokes };
  }

  let changed = false;
  for (const center of centersPx) {
    if (pixelPolylines.length === 0) break;
    const nextPolys: PixelPoint[][] = [];
    for (const poly of pixelPolylines) {
      const clipped = clipPolylineOutsideCircle(poly, center.x, center.y, effectiveRadius);
      if (clipped.changed) changed = true;
      for (const piece of clipped.polylines) {
        nextPolys.push(piece);
      }
    }
    pixelPolylines = nextPolys;
  }

  if (!changed) {
    return { changed: false, deleted: false, nextStrokes: strokes };
  }
  if (pixelPolylines.length === 0) {
    return { changed: true, deleted: true, nextStrokes: [] };
  }
  return {
    changed: true,
    deleted: false,
    nextStrokes: pixelPolylines.map((poly) => toNormalizedPolyline(poly, pageWidth, pageHeight)),
  };
}

/**
 * Returns true if any sampled eraser circle intersects or touches any normalized rectangle
 * (used for deleting area highlights cleanly with both partial and whole-stroke erasers).
 */
export function doesEraserHitRects(
  rects: NormalizedRect[],
  options: EraseRectsOptions
): boolean {
  const { pageWidth, pageHeight, eraserRadiusPx, centersPx } = options;
  if (
    rects.length === 0 ||
    centersPx.length === 0 ||
    pageWidth <= 0 ||
    pageHeight <= 0 ||
    eraserRadiusPx <= 0
  ) {
    return false;
  }

  const rSq = eraserRadiusPx * eraserRadiusPx;
  for (const r of rects) {
    const left = (r.xPct / 100) * pageWidth;
    const right = ((r.xPct + r.wPct) / 100) * pageWidth;
    const top = (r.yPct / 100) * pageHeight;
    const bottom = ((r.yPct + r.hPct) / 100) * pageHeight;

    for (const center of centersPx) {
      const clampedX = Math.max(left, Math.min(center.x, right));
      const clampedY = Math.max(top, Math.min(center.y, bottom));
      const dx = center.x - clampedX;
      const dy = center.y - clampedY;
      if (dx * dx + dy * dy <= rSq) {
        return true;
      }
    }
  }
  return false;
}
