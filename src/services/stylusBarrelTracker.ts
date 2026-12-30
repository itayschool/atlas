import {
  clearBarrelLatch,
  createBarrelLatchState,
  hasStylusTouch,
  isBarrelContextOrAuxEvent,
  isBarrelLatchActive,
  isStylusEraserButton,
  isStylusEraserButtonsHeld,
  isStylusEraserKeyEvent,
  isStylusPointerType,
  markBarrelLatch,
  STYLUS_BARREL_LATCH_MS,
  STYLUS_RECENT_PEN_WINDOW_MS,
  updateBarrelLatchOnHover,
  type BarrelLatchState,
} from './stylusInk';

export interface BarrelSignalPayload {
  clientX: number;
  clientY: number;
  source: 'pointer' | 'pointerrawupdate' | 'contextmenu' | 'auxclick' | 'mousedown' | 'key';
  now: number;
}

type BarrelStateListener = (active: boolean) => void;
type BarrelSignalListener = (payload: BarrelSignalPayload) => void;

/**
 * Single ref-counted window-level tracker for S Pen / stylus barrel-button state.
 * Keeps one capture-phase listener set across all mounted PdfPageView instances so:
 * - Hovering with the side button pressed over margins, gaps, or toolbars still latches.
 * - Sibling pages' pointerleave events never wipe out an active barrel-erase session.
 * - Android StylusTextSelector / contextmenu / auxclick are blocked globally during stylus use
 *   without ever affecting finger scrolling or pinch-zoom (`touchType === 'direct'`).
 */
class StylusBarrelTracker {
  private refCount = 0;
  private state: BarrelLatchState = createBarrelLatchState();
  private lastContextMenuAt = 0;
  private expireTimer: number | null = null;
  private activeEraseOwners = new Set<symbol>();
  private activeStylusDown = false;
  private stateListeners = new Set<BarrelStateListener>();
  private signalListeners = new Set<BarrelSignalListener>();
  private lastNotifiedActive = false;

  attach(): () => void {
    if (typeof window === 'undefined') return () => undefined;
    this.refCount += 1;
    if (this.refCount === 1) {
      this.bindWindowListeners();
    }
    return () => {
      this.refCount = Math.max(0, this.refCount - 1);
      if (this.refCount === 0) {
        this.unbindWindowListeners();
        this.clearExpireTimer();
        this.activeEraseOwners.clear();
        this.activeStylusDown = false;
      }
    };
  }

  subscribeState(cb: BarrelStateListener): () => void {
    this.stateListeners.add(cb);
    return () => {
      this.stateListeners.delete(cb);
    };
  }

  subscribeSignal(cb: BarrelSignalListener): () => void {
    this.signalListeners.add(cb);
    return () => {
      this.signalListeners.delete(cb);
    };
  }

  getState(): BarrelLatchState {
    return this.state;
  }

  getLastContextMenuAt(): number {
    return this.lastContextMenuAt;
  }

  isBarrelActive(now = performance.now()): boolean {
    return this.activeEraseOwners.size > 0 || isBarrelLatchActive(this.state, now);
  }

  isRecentPen(now = performance.now(), windowMs = STYLUS_RECENT_PEN_WINDOW_MS): boolean {
    return this.state.lastPenSeenAt > 0 && now - this.state.lastPenSeenAt <= windowMs;
  }

  setEraseOwner(owner: symbol, active: boolean): void {
    if (active) {
      this.activeEraseOwners.add(owner);
      this.state = markBarrelLatch(this.state, performance.now());
      this.clearExpireTimer();
    } else {
      this.activeEraseOwners.delete(owner);
    }
    this.notifyState();
  }

  setStylusDown(down: boolean): void {
    this.activeStylusDown = down;
    if (down) {
      this.state = { ...this.state, lastPenSeenAt: performance.now() };
    }
  }

  triggerBarrel(
    clientX: number,
    clientY: number,
    source: BarrelSignalPayload['source'],
    autoExpire = true
  ): void {
    const now = performance.now();
    this.state = markBarrelLatch(this.state, now);
    this.notifyState();
    this.signalListeners.forEach((cb) => cb({ clientX, clientY, source, now }));
    if (autoExpire && this.activeEraseOwners.size === 0) {
      this.scheduleExpire();
    } else {
      this.clearExpireTimer();
    }
  }

  releaseBarrel(force = false): void {
    if (!force && this.activeEraseOwners.size > 0) return;
    this.clearExpireTimer();
    this.state = clearBarrelLatch(this.state);
    this.notifyState();
  }

  private scheduleExpire(): void {
    this.clearExpireTimer();
    this.expireTimer = window.setTimeout(() => {
      this.expireTimer = null;
      if (this.activeEraseOwners.size === 0) {
        const now = performance.now();
        if (!isBarrelLatchActive(this.state, now)) {
          this.state = clearBarrelLatch(this.state);
          this.notifyState();
        } else {
          const remaining = Math.max(
            60,
            STYLUS_BARREL_LATCH_MS - (now - this.state.lastBarrelSeenAt) + 20
          );
          this.expireTimer = window.setTimeout(() => {
            this.expireTimer = null;
            if (this.activeEraseOwners.size === 0) {
              this.state = clearBarrelLatch(this.state);
              this.notifyState();
            }
          }, remaining);
        }
      }
    }, STYLUS_BARREL_LATCH_MS + 30);
  }

  private clearExpireTimer(): void {
    if (this.expireTimer !== null) {
      window.clearTimeout(this.expireTimer);
      this.expireTimer = null;
    }
  }

  private notifyState(): void {
    const active = this.isBarrelActive();
    if (active === this.lastNotifiedActive) return;
    this.lastNotifiedActive = active;
    this.stateListeners.forEach((cb) => cb(active));
  }

  private handlePointerMove = (ev: PointerEvent) => {
    if (!isStylusPointerType(ev.pointerType)) return;
    const now = performance.now();

    // Check outer event + any coalesced high-Hz samples for barrel press
    const hasCoalesced = typeof ev.getCoalescedEvents === 'function';
    const samples = hasCoalesced ? ev.getCoalescedEvents() : [];
    const sawBarrel =
      isStylusEraserButton(ev) || samples.some((s) => isStylusEraserButton(s));

    if (sawBarrel) {
      this.state = markBarrelLatch(this.state, now);
      this.notifyState();
      if (this.activeEraseOwners.size === 0 && !this.activeStylusDown) {
        this.scheduleExpire();
      } else {
        this.clearExpireTimer();
      }
      this.signalListeners.forEach((cb) =>
        cb({ clientX: ev.clientX, clientY: ev.clientY, source: 'pointer', now })
      );
      return;
    }

    if (this.activeEraseOwners.size === 0 && !this.activeStylusDown) {
      this.state = updateBarrelLatchOnHover(this.state, ev, now);
      this.notifyState();
    } else {
      this.state = { ...this.state, lastPenSeenAt: now };
    }
  };

  private handlePointerRawUpdate = (ev: Event) => {
    const pe = ev as PointerEvent;
    if (!isStylusPointerType(pe.pointerType)) return;
    const now = performance.now();
    this.state = { ...this.state, lastPenSeenAt: now };
    if (isStylusEraserButton(pe)) {
      this.triggerBarrel(pe.clientX, pe.clientY, 'pointerrawupdate', this.activeEraseOwners.size === 0);
    }
  };

  private handlePointerDown = (ev: PointerEvent) => {
    if (!isStylusPointerType(ev.pointerType)) return;
    const now = performance.now();
    this.state = { ...this.state, lastPenSeenAt: now };
    if (isStylusEraserButton(ev)) {
      this.state = markBarrelLatch(this.state, now);
      this.clearExpireTimer();
      this.notifyState();
    }
  };

  private handlePointerUp = (ev: PointerEvent) => {
    if (!isStylusPointerType(ev.pointerType)) return;
    const now = performance.now();
    this.state = { ...this.state, lastPenSeenAt: now };
    if (this.activeEraseOwners.size === 0) {
      if (isStylusEraserButtonsHeld(ev)) {
        this.state = markBarrelLatch(this.state, now);
        this.scheduleExpire();
        this.notifyState();
      }
    }
  };

  private handleContextMenu = (ev: MouseEvent) => {
    const now = performance.now();
    const pointerType = (ev as PointerEvent).pointerType;
    const isBarrel = isBarrelContextOrAuxEvent({
      eventType: 'contextmenu',
      pointerType,
      button: ev.button,
      buttons: ev.buttons,
      lastPenSeenAt: this.state.lastPenSeenAt,
      now,
    });
    if (isBarrel) {
      ev.preventDefault();
      ev.stopPropagation();
      this.lastContextMenuAt = now;
      this.triggerBarrel(ev.clientX, ev.clientY, 'contextmenu', this.activeEraseOwners.size === 0);
      return;
    }
    if (this.activeStylusDown || this.isBarrelActive(now)) {
      ev.preventDefault();
      ev.stopPropagation();
    }
  };

  private handleAuxClick = (ev: MouseEvent) => {
    const now = performance.now();
    const pointerType = (ev as PointerEvent).pointerType;
    const isBarrel = isBarrelContextOrAuxEvent({
      eventType: 'auxclick',
      pointerType,
      button: ev.button,
      buttons: ev.buttons,
      lastPenSeenAt: this.state.lastPenSeenAt,
      now,
    });
    if (isBarrel) {
      ev.preventDefault();
      ev.stopPropagation();
      this.triggerBarrel(ev.clientX, ev.clientY, 'auxclick', this.activeEraseOwners.size === 0);
    }
  };

  private handleMouseDown = (ev: MouseEvent) => {
    const now = performance.now();
    const pointerType = (ev as PointerEvent).pointerType;
    const isBarrel = isBarrelContextOrAuxEvent({
      eventType: 'mousedown',
      pointerType,
      button: ev.button,
      buttons: ev.buttons,
      lastPenSeenAt: this.state.lastPenSeenAt,
      now,
    });
    if (isBarrel) {
      this.triggerBarrel(ev.clientX, ev.clientY, 'mousedown', this.activeEraseOwners.size === 0);
    }
  };

  private handleTouchGuard = (ev: TouchEvent) => {
    // Cancel Android OS stylus text selection / scroll / long-press BEFORE pointerdown fires,
    // without EVER touching regular finger scrolling (`touchType === 'direct'`).
    if (hasStylusTouch(ev) || this.activeStylusDown || this.activeEraseOwners.size > 0) {
      if (ev.cancelable) ev.preventDefault();
    }
  };

  private handleSelectStart = (ev: Event) => {
    const now = performance.now();
    if (this.activeStylusDown || this.isBarrelActive(now)) {
      ev.preventDefault();
    }
  };

  private handleDragStart = (ev: Event) => {
    const now = performance.now();
    if (this.activeStylusDown || this.isBarrelActive(now) || this.isRecentPen(now, 250)) {
      ev.preventDefault();
    }
  };

  private handleKeyDown = (ev: KeyboardEvent) => {
    if (!isStylusEraserKeyEvent(ev)) return;
    ev.preventDefault();
    this.triggerBarrel(0, 0, 'key', false);
  };

  private handleKeyUp = (ev: KeyboardEvent) => {
    if (!isStylusEraserKeyEvent(ev)) return;
    this.releaseBarrel(false);
  };

  private bindWindowListeners(): void {
    window.addEventListener('pointerdown', this.handlePointerDown, { capture: true });
    window.addEventListener('pointerenter', this.handlePointerMove, { capture: true });
    window.addEventListener('pointerover', this.handlePointerMove, { capture: true });
    window.addEventListener('pointermove', this.handlePointerMove, { capture: true });
    window.addEventListener('pointerrawupdate', this.handlePointerRawUpdate, { capture: true });
    window.addEventListener('pointerup', this.handlePointerUp, { capture: true });
    window.addEventListener('pointercancel', this.handlePointerUp, { capture: true });
    window.addEventListener('contextmenu', this.handleContextMenu, { capture: true });
    window.addEventListener('auxclick', this.handleAuxClick, { capture: true });
    window.addEventListener('mousedown', this.handleMouseDown, { capture: true });
    window.addEventListener('touchstart', this.handleTouchGuard, { capture: true, passive: false });
    window.addEventListener('touchmove', this.handleTouchGuard, { capture: true, passive: false });
    window.addEventListener('selectstart', this.handleSelectStart, { capture: true });
    window.addEventListener('dragstart', this.handleDragStart, { capture: true });
    window.addEventListener('keydown', this.handleKeyDown, { capture: true });
    window.addEventListener('keyup', this.handleKeyUp, { capture: true });
  }

  private unbindWindowListeners(): void {
    window.removeEventListener('pointerdown', this.handlePointerDown, { capture: true });
    window.removeEventListener('pointerenter', this.handlePointerMove, { capture: true });
    window.removeEventListener('pointerover', this.handlePointerMove, { capture: true });
    window.removeEventListener('pointermove', this.handlePointerMove, { capture: true });
    window.removeEventListener('pointerrawupdate', this.handlePointerRawUpdate, { capture: true });
    window.removeEventListener('pointerup', this.handlePointerUp, { capture: true });
    window.removeEventListener('pointercancel', this.handlePointerUp, { capture: true });
    window.removeEventListener('contextmenu', this.handleContextMenu, { capture: true });
    window.removeEventListener('auxclick', this.handleAuxClick, { capture: true });
    window.removeEventListener('mousedown', this.handleMouseDown, { capture: true });
    window.removeEventListener('touchstart', this.handleTouchGuard, { capture: true });
    window.removeEventListener('touchmove', this.handleTouchGuard, { capture: true });
    window.removeEventListener('selectstart', this.handleSelectStart, { capture: true });
    window.removeEventListener('dragstart', this.handleDragStart, { capture: true });
    window.removeEventListener('keydown', this.handleKeyDown, { capture: true });
    window.removeEventListener('keyup', this.handleKeyUp, { capture: true });
  }
}

export const stylusBarrelTracker = new StylusBarrelTracker();
