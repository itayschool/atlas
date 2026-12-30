import type { StrokePoint } from '../types/library';

export interface PointerLike {
  pointerType?: string;
  button?: number;
  buttons?: number;
  pressure?: number;
}

/**
 * Bitmask covering stylus eraser/barrel buttons across Android One UI, Chrome,
 * Samsung Internet, Android WebView, and Windows Ink:
 * - 32 (1 << 5): BUTTON_STYLUS_PRIMARY / eraser barrel button (Samsung S Pen primary)
 * - 64 (1 << 6): BUTTON_STYLUS_SECONDARY
 * - 2  (1 << 1): SECONDARY button (some Android WebViews / Samsung Internet / Windows Ink builds)
 */
export const STYLUS_ERASER_BUTTONS_MASK = 32 | 64 | 2;

/**
 * Time window (ms) during which a barrel-button press observed while hovering (or via
 * `contextmenu` / `auxclick` / `mousedown`) stays latched on tip contact.
 * Works around Chromium Android / Samsung One UI stripping `buttons: 32` down to
 * `buttons: 1` on `pointerdown` (Chromium issue #40241490).
 */
export const STYLUS_BARREL_LATCH_MS = 900;

/**
 * Minimum time (ms) after seeing a barrel signal before consecutive zero-button hover frames
 * are allowed to clear the hover latch. Prevents brief One UI drops during the hover-to-glass
 * approach from killing barrel erase right before `pointerdown`.
 */
export const STYLUS_BARREL_MIN_HOLD_MS = 260;

/**
 * Consecutive clean zero-button/zero-pressure hover frames required (after MIN_HOLD_MS)
 * before releasing a hover-latched barrel state.
 */
export const STYLUS_BARREL_CLEAR_HOVER_FRAMES = 4;

/**
 * Window (ms) after any stylus pointer event during which a synthetic MouseEvent
 * `contextmenu` / `auxclick` / `mousedown` (missing `pointerType`) is still treated
 * as originating from the S Pen side button.
 */
export const STYLUS_RECENT_PEN_WINDOW_MS = 900;

/**
 * Maximum age (ms) and point count for converting a freshly started stylus stroke
 * into barrel erase when a delayed `contextmenu` / `auxclick` / `buttons: 32` signal arrives.
 */
export const STYLUS_CONVERT_STROKE_MAX_AGE_MS = 300;
export const STYLUS_CONVERT_STROKE_MAX_POINTS = 8;

export function isStylusPointerType(pointerType?: string): boolean {
  return pointerType === 'pen' || pointerType === 'eraser';
}

/**
 * Detects whether a stylus/S Pen side barrel button or hardware eraser tip is active.
 * - Samsung S Pen side button typically reports `button === 5` or `(buttons & 32) !== 0`.
 * - Some builds report secondary stylus (`button === 6` / `buttons & 64`) or secondary (`button === 2` / `buttons & 2`).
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
 * Checks if any PointerEvent or coalesced sample carries the stylus eraser/barrel button.
 */
export function anyEventHasStylusEraserButton(events: PointerLike[]): boolean {
  for (let i = 0; i < events.length; i++) {
    if (isStylusEraserButton(events[i])) return true;
  }
  return false;
}

/**
 * Matches Android stylus barrel/eraser key events emitted by Samsung One UI
 * or WebView shells (`KEYCODE_STYLUS_BUTTON_PRIMARY` 308, `SECONDARY` 309,
 * `TERTIARY` 310, or logical key `'Eraser'`).
 */
export function isStylusEraserKeyEvent(ev: { key?: string; keyCode?: number; code?: string }): boolean {
  const key = ev.key ?? '';
  const code = ev.code ?? '';
  const keyCode = ev.keyCode ?? 0;
  return (
    key === 'Eraser' ||
    code === 'Eraser' ||
    keyCode === 308 ||
    keyCode === 309 ||
    keyCode === 310
  );
}

/**
 * Detects whether a TouchEvent contains a hardware stylus touch point (`touchType === 'stylus'`).
 * Regular fingers report `'direct'` (or `undefined`), so finger scrolling stays untouched.
 */
export function hasStylusTouch(ev: {
  touches?: ArrayLike<unknown>;
  changedTouches?: ArrayLike<unknown>;
}): boolean {
  const lists = [ev.touches, ev.changedTouches];
  for (const list of lists) {
    if (!list) continue;
    for (let i = 0; i < list.length; i++) {
      const item = list[i] as { touchType?: string } | null | undefined;
      if (item?.touchType === 'stylus') return true;
    }
  }
  return false;
}

/**
 * Determines whether a `contextmenu`, `auxclick`, or `mousedown` event came from
 * an S Pen / stylus side button rather than a regular mouse right-click or finger long-press.
 */
export function isBarrelContextOrAuxEvent(options: {
  eventType: 'contextmenu' | 'auxclick' | 'mousedown';
  pointerType?: string;
  button?: number;
  buttons?: number;
  lastPenSeenAt: number;
  now: number;
  windowMs?: number;
}): boolean {
  const { eventType, pointerType, lastPenSeenAt, now } = options;
  const button = options.button ?? -1;
  const buttons = options.buttons ?? 0;
  const windowMs = options.windowMs ?? STYLUS_RECENT_PEN_WINDOW_MS;

  // Never hijack real mouse right-clicks or finger long-presses
  if (pointerType === 'mouse' || pointerType === 'touch') return false;

  const isBarrelButton =
    button === 5 || button === 6 || button === 2 || (buttons & STYLUS_ERASER_BUTTONS_MASK) !== 0;

  if (isStylusPointerType(pointerType)) {
    return eventType === 'contextmenu' || isBarrelButton;
  }

  // Fallback for Android browsers that emit MouseEvent contextmenu/auxclick/mousedown
  // without `pointerType` while the S Pen is hovering or contacting the screen.
  const recentPen = lastPenSeenAt > 0 && now - lastPenSeenAt <= windowMs;
  if (!recentPen) return false;
  return eventType === 'contextmenu' || isBarrelButton;
}

/**
 * Pure hover-latch state used to survive Chromium Android / Samsung One UI dropping
 * `buttons: 32` between hover frames and `pointerdown`.
 */
export interface BarrelLatchState {
  lastPenSeenAt: number;
  lastBarrelSeenAt: number;
  latched: boolean;
  zeroHoverFrames: number;
}

export function createBarrelLatchState(): BarrelLatchState {
  return {
    lastPenSeenAt: 0,
    lastBarrelSeenAt: 0,
    latched: false,
    zeroHoverFrames: 0,
  };
}

export function isBarrelLatchActive(
  state: BarrelLatchState,
  now: number,
  latchWindowMs = STYLUS_BARREL_LATCH_MS
): boolean {
  if (state.lastBarrelSeenAt <= 0) return false;
  return state.latched && now - state.lastBarrelSeenAt <= latchWindowMs;
}

export function markBarrelLatch(_state: BarrelLatchState, now: number): BarrelLatchState {
  return {
    lastPenSeenAt: now,
    lastBarrelSeenAt: now,
    latched: true,
    zeroHoverFrames: 0,
  };
}

export function clearBarrelLatch(state: BarrelLatchState): BarrelLatchState {
  return {
    ...state,
    lastBarrelSeenAt: 0,
    latched: false,
    zeroHoverFrames: 0,
  };
}

/**
 * Advances the barrel-latch state on a stylus hover `pointermove` / `pointerrawupdate` event.
 */
export function updateBarrelLatchOnHover(
  state: BarrelLatchState,
  event: PointerLike,
  now: number,
  options?: {
    minHoldMs?: number;
    clearHoverFrames?: number;
    latchWindowMs?: number;
  }
): BarrelLatchState {
  if (!isStylusPointerType(event.pointerType)) return state;

  const minHoldMs = options?.minHoldMs ?? STYLUS_BARREL_MIN_HOLD_MS;
  const clearHoverFrames = options?.clearHoverFrames ?? STYLUS_BARREL_CLEAR_HOVER_FRAMES;
  const latchWindowMs = options?.latchWindowMs ?? STYLUS_BARREL_LATCH_MS;

  if (isStylusEraserButton(event)) {
    return markBarrelLatch(state, now);
  }

  const next: BarrelLatchState = {
    ...state,
    lastPenSeenAt: now,
  };

  if (!next.latched) {
    return next;
  }

  // Expire if latch window elapsed
  if (next.lastBarrelSeenAt > 0 && now - next.lastBarrelSeenAt > latchWindowMs) {
    return clearBarrelLatch(next);
  }

  // Only clear on sustained clean zero-button/zero-pressure hover AFTER minHoldMs,
  // so One UI dropping bit 32 right before tip contact never kills erasing.
  if ((event.buttons ?? 0) === 0 && (event.pressure ?? 0) === 0) {
    const streak = next.zeroHoverFrames + 1;
    const heldLongEnough = now - next.lastBarrelSeenAt >= minHoldMs;
    if (heldLongEnough && streak >= clearHoverFrames) {
      return clearBarrelLatch(next);
    }
    return { ...next, zeroHoverFrames: streak };
  }

  return next;
}

export type StylusDownAction = 'barrel-erase' | 'tool-erase' | 'area-ignore' | 'draw';

/**
 * Decides what a stylus `pointerdown` event should do across standard W3C devices and
 * Samsung S24/S25 Ultra / Chrome Android hardware quirks.
 */
export function resolveStylusDownAction(options: {
  event: PointerLike;
  annotationMode: 'select' | 'area' | 'draw' | 'free-highlight' | 'eraser' | 'comment';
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
  if (annotationMode === 'area' || annotationMode === 'comment') return 'area-ignore';
  return 'draw';
}

export type BarrelMoveTransition = 'keep-erasing' | 'switch-back-to-draw' | 'end-erase';

/**
 * Resolves how an active barrel-initiated erase drag should respond to a `pointermove` event.
 * - If the device reported the barrel bitmask during contact, releasing it for >= 3 consecutive
 *   frames (or emitting an explicit button 5/6/2 release) smoothly returns to drawing.
 * - If Chrome Android stripped bit 32 on contact (`!sawBarrelBitDuringSession`), keep erasing
 *   for the entire drag until `pointerup` / `pointercancel`.
 */
export function resolveBarrelEraseMove(options: {
  event: PointerLike;
  sawBarrelBitDuringSession: boolean;
  zeroBarrelFrames: number;
  clearFramesThreshold?: number;
}): {
  transition: BarrelMoveTransition;
  sawBarrelBitDuringSession: boolean;
  zeroBarrelFrames: number;
} {
  const { event, sawBarrelBitDuringSession, zeroBarrelFrames } = options;
  const threshold = options.clearFramesThreshold ?? 3;

  if (isStylusEraserButtonsHeld(event)) {
    return {
      transition: 'keep-erasing',
      sawBarrelBitDuringSession: true,
      zeroBarrelFrames: 0,
    };
  }

  const explicitRelease = event.button === 5 || event.button === 6 || event.button === 2;
  if (sawBarrelBitDuringSession || explicitRelease) {
    const nextZero = zeroBarrelFrames + 1;
    if (explicitRelease || nextZero >= threshold) {
      const tipStillDown = ((event.buttons ?? 0) & 1) !== 0;
      return {
        transition: tipStillDown ? 'switch-back-to-draw' : 'end-erase',
        sawBarrelBitDuringSession,
        zeroBarrelFrames: 0,
      };
    }
    return {
      transition: 'keep-erasing',
      sawBarrelBitDuringSession,
      zeroBarrelFrames: nextZero,
    };
  }

  return {
    transition: 'keep-erasing',
    sawBarrelBitDuringSession: false,
    zeroBarrelFrames,
  };
}

/**
 * Determines whether a freshly started stylus stroke should be discarded (instead of committed
 * as an accidental ink dot) when a delayed S Pen barrel signal (`contextmenu` / `buttons: 32`)
 * arrives immediately after `pointerdown`.
 */
export function shouldDiscardStrokeOnBarrelSwitch(options: {
  strokeAgeMs: number;
  pointCount: number;
  maxAgeMs?: number;
  maxPoints?: number;
}): boolean {
  const maxAge = options.maxAgeMs ?? STYLUS_CONVERT_STROKE_MAX_AGE_MS;
  const maxPts = options.maxPoints ?? STYLUS_CONVERT_STROKE_MAX_POINTS;
  return options.strokeAgeMs <= maxAge && options.pointCount <= maxPts;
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
