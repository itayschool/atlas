export interface PullGuardInput {
  touchCount: number;
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
  /** True when every scrollable ancestor along the touch target path is at scrollTop <= 0. */
  allAncestorsAtTop: boolean;
  /** True when the event originated inside a text input / editable surface. */
  isEditableTarget: boolean;
  /** True when the touch started on a horizontal scrollable strip or slider. */
  isHorizontalGesture?: boolean;
}

/**
 * Pure decision helper: returns true only when a single-finger downward pull at the
 * very top of the page would trigger mobile browser pull-to-refresh reload.
 */
export function shouldPreventPullToRefresh(input: PullGuardInput): boolean {
  if (input.touchCount !== 1) return false;
  if (input.isEditableTarget || input.isHorizontalGesture) return false;
  if (!input.allAncestorsAtTop) return false;

  const dx = input.currentX - input.startX;
  const dy = input.currentY - input.startY;
  // Only block clearly vertical downward pulls (never upward scroll or horizontal swipe)
  if (dy <= 2) return false;
  if (Math.abs(dx) > Math.abs(dy) * 1.15) return false;
  return true;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('[contenteditable="true"]'));
}

function areVerticalScrollAncestorsAtTop(target: EventTarget | null): boolean {
  let node: HTMLElement | null = target instanceof HTMLElement ? target : null;
  while (node && node !== document.body && node !== document.documentElement) {
    const style = window.getComputedStyle(node);
    const overflowY = style.overflowY;
    const isScrollable =
      (overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay') &&
      node.scrollHeight > node.clientHeight + 1;
    if (isScrollable && node.scrollTop > 1) {
      return false;
    }
    node = node.parentElement;
  }
  const docScrollTop =
    window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0;
  return docScrollTop <= 1;
}

/**
 * Installs a lightweight global touch guard complementing CSS `overscroll-behavior-y: none`
 * so Samsung Internet, Chrome Android, and installed WebAPKs never reload on downward swipe.
 */
export function installPullToRefreshGuard(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => undefined;
  }

  let startX = 0;
  let startY = 0;
  let tracking = false;
  let isEditable = false;
  let atTopAtStart = false;

  const onTouchStart = (ev: TouchEvent) => {
    if (ev.touches.length !== 1) {
      tracking = false;
      return;
    }
    const touch = ev.touches[0];
    startX = touch.clientX;
    startY = touch.clientY;
    tracking = true;
    isEditable = isEditableElement(ev.target);
    atTopAtStart = areVerticalScrollAncestorsAtTop(ev.target);
  };

  const onTouchMove = (ev: TouchEvent) => {
    if (!tracking || ev.touches.length !== 1) return;
    if (!ev.cancelable) return;
    const touch = ev.touches[0];
    const shouldBlock = shouldPreventPullToRefresh({
      touchCount: ev.touches.length,
      startX,
      startY,
      currentX: touch.clientX,
      currentY: touch.clientY,
      allAncestorsAtTop: atTopAtStart && areVerticalScrollAncestorsAtTop(ev.target),
      isEditableTarget: isEditable,
    });
    if (shouldBlock) {
      ev.preventDefault();
    }
  };

  const onTouchEnd = () => {
    tracking = false;
  };

  document.addEventListener('touchstart', onTouchStart, { passive: true });
  document.addEventListener('touchmove', onTouchMove, { passive: false });
  document.addEventListener('touchend', onTouchEnd, { passive: true });
  document.addEventListener('touchcancel', onTouchEnd, { passive: true });

  return () => {
    document.removeEventListener('touchstart', onTouchStart);
    document.removeEventListener('touchmove', onTouchMove);
    document.removeEventListener('touchend', onTouchEnd);
    document.removeEventListener('touchcancel', onTouchEnd);
  };
}
