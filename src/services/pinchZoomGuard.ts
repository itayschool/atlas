/**
 * Pure helper + global event guard that prevents browser-level pinch-zoom and
 * Ctrl/Cmd+wheel page zoom so only the app's own PDF/reader zoom handles them.
 */

export interface BrowserPinchGuardInput {
  touchCount: number;
  isEditableTarget?: boolean;
}

export function shouldPreventBrowserPinchZoom(input: BrowserPinchGuardInput): boolean {
  return input.touchCount >= 2;
}

export function shouldPreventBrowserWheelZoom(ctrlOrMeta: boolean): boolean {
  return Boolean(ctrlOrMeta);
}

/**
 * Installs non-passive listeners on `document` that block native browser pinch-zoom
 * (Chrome Android, Samsung Internet, Firefox, and iOS Safari gesture events) without
 * calling `stopPropagation()`, so in-app pinch handlers still receive every touch sample.
 */
export function installPinchZoomGuard(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => undefined;
  }

  const onTouchStart = (ev: TouchEvent) => {
    if (ev.cancelable && shouldPreventBrowserPinchZoom({ touchCount: ev.touches.length })) {
      ev.preventDefault();
    }
  };

  const onTouchMove = (ev: TouchEvent) => {
    if (ev.cancelable && shouldPreventBrowserPinchZoom({ touchCount: ev.touches.length })) {
      ev.preventDefault();
    }
  };

  const onGesture = (ev: Event) => {
    if (ev.cancelable) {
      ev.preventDefault();
    }
  };

  const onWheel = (ev: WheelEvent) => {
    if (ev.cancelable && shouldPreventBrowserWheelZoom(ev.ctrlKey || ev.metaKey)) {
      ev.preventDefault();
    }
  };

  document.addEventListener('touchstart', onTouchStart, { passive: false });
  document.addEventListener('touchmove', onTouchMove, { passive: false });
  document.addEventListener('gesturestart', onGesture, { passive: false });
  document.addEventListener('gesturechange', onGesture, { passive: false });
  document.addEventListener('gestureend', onGesture, { passive: false });
  document.addEventListener('wheel', onWheel, { passive: false });

  return () => {
    document.removeEventListener('touchstart', onTouchStart);
    document.removeEventListener('touchmove', onTouchMove);
    document.removeEventListener('gesturestart', onGesture);
    document.removeEventListener('gesturechange', onGesture);
    document.removeEventListener('gestureend', onGesture);
    document.removeEventListener('wheel', onWheel);
  };
}
