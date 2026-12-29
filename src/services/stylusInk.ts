import type { StrokePoint } from '../types/library';

export interface PointerLike {
  pointerType: string;
  button?: number;
  buttons?: number;
  pressure?: number;
}

/**
 * Bitmask covering stylus eraser/barrel buttons across Android One UI, Chrome, and Windows Ink:
 * - 32 (1 << 5): BUTTON_STYLUS_PRIMARY / eraser barrel button (Samsung S Pen primary)
 * - 64 (1 << 6): BUTTON_STYLUS_SECONDARY
 * - 2  (1 << 1): SECONDARY button (some Android WebViews / Windows Ink builds)
 */
const STYLUS_ERASER_BUTTONS_MASK = 32 | 64 | 2;

/**
 * Detects whether a stylus/S Pen side barrel button or hardware eraser tip is active.
 * - Samsung S Pen side button typically reports `button === 5` or `(buttons & 32) !== 0`,
 *   some builds report secondary stylus (`button === 6` / `buttons & 64`) or secondary (`button === 2` / `buttons & 2`).
 * - Hardware eraser pointerType (`'eraser'`) also matches.
 */
export function isStylusEraserButton(e: PointerLike): boolean {
  if (e.pointerType === 'eraser') return true;
  if (e.pointerType !== 'pen') return false;
  const button = e.button ?? -1;
  const buttons = e.buttons ?? 0;
  return (
    button === 5 ||
    button === 6 ||
    button === 2 ||
    (buttons & STYLUS_ERASER_BUTTONS_MASK) !== 0
  );
}

/**
 * Checks whether the stylus eraser/barrel button is currently held down based on `buttons` bitmask.
 * Prefer this on `pointerup` / `pointercancel` where `e.button` reports which button was *released*.
 */
export function isStylusEraserButtonsHeld(e: PointerLike): boolean {
  if (e.pointerType === 'eraser') return true;
  if (e.pointerType !== 'pen') return false;
  return ((e.buttons ?? 0) & STYLUS_ERASER_BUTTONS_MASK) !== 0;
}

/**
 * Time window (ms) during which a barrel-button press observed while hovering stays latched
 * on tip contact. Works around Chromium Android / Samsung One UI stripping `buttons: 32`
 * down to `buttons: 1` on `pointerdown`.
 */
export const STYLUS_BARREL_LATCH_MS = 450;

export type StylusDownAction = 'barrel-erase' | 'tool-erase' | 'area-ignore' | 'draw';

/**
 * Decides what a stylus `pointerdown` event should do across standard W3C devices and
 * Samsung S24 Ultra / Chrome Android hardware quirks.
 */
export function resolveStylusDownAction(options: {
  event: PointerLike;
  annotationMode: 'select' | 'area' | 'draw' | 'free-highlight' | 'eraser';
  hoverBarrelLatched: boolean;
  lastBarrelSeenAt: number;
  now: number;
  latchWindowMs?: number;
}): StylusDownAction {
  const { event, annotationMode, hoverBarrelLatched, lastBarrelSeenAt, now } = options;
  const latchMs = options.latchWindowMs ?? STYLUS_BARREL_LATCH_MS;

  if (isStylusEraserButton(event)) {
    return 'barrel-erase';
  }

  const withinLatch = lastBarrelSeenAt > 0 && now - lastBarrelSeenAt <= latchMs;
  if (hoverBarrelLatched || withinLatch) {
    return 'barrel-erase';
  }

  if (annotationMode === 'eraser') return 'tool-erase';
  if (annotationMode === 'area') return 'area-ignore';
  return 'draw';
}

/**
 * Normalizes raw PointerEvent pressure into a safe [0.08, 1.0] range.
 */
export function normalizePressure(raw: unknown, pointerType: string, fallback = 0.5): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return fallback;
  // Many non-stylus devices report 0 or 0.5 constantly when dragging
  if (pointerType !== 'pen' && raw <= 0) return fallback;
  if (raw <= 0) return 0.12;
  return Math.max(0.08, Math.min(1, raw));
}

/**
 * Smooths sudden pressure spikes from hardware digitizers for silky ink width transitions.
 */
export function smoothPressure(prev: number, next: number, alpha = 0.48): number {
  const clamped = Math.max(0.08, Math.min(1, next));
  const blended = prev + (clamped - prev) * alpha;
  return Math.round(blended * 1000) / 1000;
}

/**
 * Returns true when a stroke contains meaningful pressure dynamics (i.e. real stylus ink).
 */
export function hasPressureVariation(points: StrokePoint[], threshold = 0.08): boolean {
  if (points.length < 3) return false;
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < points.length; i++) {
    const p = points[i].pressure ?? 0.5;
    if (p < min) min = p;
    if (p > max) max = p;
    if (max - min >= threshold) return true;
  }
  return false;
}

/**
 * Converts a normalized stroke pressure value into a pixel width multiplier.
 * Pens get expressive nib scaling; highlighters keep gentler chisel variation.
 */
export function getPressureWidthFactor(pressure: number, isHighlighter: boolean): number {
  const p = Math.max(0.08, Math.min(1, pressure));
  if (isHighlighter) {
    return 0.78 + p * 0.56;
  }
  return 0.36 + Math.pow(p, 0.85) * 1.48;
}

/**
 * Builds a filled variable-width SVG ribbon path in page percentage coordinates (`0..100`).
 * Requires rendered `pageWidth` and `pageHeight` so nib thickness remains circular/isotropic
 * regardless of page aspect ratio (e.g. A4 portrait vs landscape slides).
 */
export function buildPressureRibbonPath(
  points: StrokePoint[],
  baseWidthPx: number,
  pageWidth: number,
  pageHeight: number,
  isHighlighter = false
): string {
  if (points.length === 0 || pageWidth <= 0 || pageHeight <= 0) return '';

  const toPx = (pt: StrokePoint) => ({
    x: (pt.xPct / 100) * pageWidth,
    y: (pt.yPct / 100) * pageHeight,
    p: pt.pressure ?? 0.5,
  });

  if (points.length === 1) {
    const pt = toPx(points[0]);
    const r = Math.max(0.6, (baseWidthPx * getPressureWidthFactor(pt.p, isHighlighter)) / 2);
    const rx = (r / pageWidth) * 100;
    const ry = (r / pageHeight) * 100;
    const cx = points[0].xPct;
    const cy = points[0].yPct;
    return `M ${(cx - rx).toFixed(2)} ${cy.toFixed(2)} A ${rx.toFixed(2)} ${ry.toFixed(2)} 0 1 0 ${(cx + rx).toFixed(2)} ${cy.toFixed(2)} A ${rx.toFixed(2)} ${ry.toFixed(2)} 0 1 0 ${(cx - rx).toFixed(2)} ${cy.toFixed(2)} Z`;
  }

  const pxPts = points.map(toPx);
  const leftSide: Array<{ x: number; y: number }> = [];
  const rightSide: Array<{ x: number; y: number }> = [];

  for (let i = 0; i < pxPts.length; i++) {
    const prev = pxPts[Math.max(0, i - 1)];
    const cur = pxPts[i];
    const next = pxPts[Math.min(pxPts.length - 1, i + 1)];

    let dx = next.x - prev.x;
    let dy = next.y - prev.y;
    const len = Math.hypot(dx, dy);
    if (len < 0.001) {
      dx = 1;
      dy = 0;
    } else {
      dx /= len;
      dy /= len;
    }

    const nx = -dy;
    const ny = dx;
    const halfW = Math.max(
      0.4,
      (baseWidthPx * getPressureWidthFactor(cur.p, isHighlighter)) / 2
    );

    leftSide.push({ x: cur.x + nx * halfW, y: cur.y + ny * halfW });
    rightSide.push({ x: cur.x - nx * halfW, y: cur.y - ny * halfW });
  }

  const pctX = (x: number) => ((x / pageWidth) * 100).toFixed(2);
  const pctY = (y: number) => ((y / pageHeight) * 100).toFixed(2);

  let d = `M ${pctX(leftSide[0].x)} ${pctY(leftSide[0].y)}`;
  for (let i = 1; i < leftSide.length; i++) {
    const prev = leftSide[i - 1];
    const cur = leftSide[i];
    const midX = (prev.x + cur.x) / 2;
    const midY = (prev.y + cur.y) / 2;
    d += ` Q ${pctX(prev.x)} ${pctY(prev.y)} ${pctX(midX)} ${pctY(midY)}`;
  }
  const lastL = leftSide[leftSide.length - 1];
  const lastR = rightSide[rightSide.length - 1];
  d += ` L ${pctX(lastL.x)} ${pctY(lastL.y)} L ${pctX(lastR.x)} ${pctY(lastR.y)}`;

  for (let i = rightSide.length - 2; i >= 0; i--) {
    const prev = rightSide[i + 1];
    const cur = rightSide[i];
    const midX = (prev.x + cur.x) / 2;
    const midY = (prev.y + cur.y) / 2;
    d += ` Q ${pctX(prev.x)} ${pctY(prev.y)} ${pctX(midX)} ${pctY(midY)}`;
  }

  d += ` L ${pctX(rightSide[0].x)} ${pctY(rightSide[0].y)} Z`;
  return d;
}
