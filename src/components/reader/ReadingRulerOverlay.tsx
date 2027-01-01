import React, { useCallback, useEffect, useRef } from 'react';
import { GripHorizontal } from 'lucide-react';
import { computeRulerLayout } from '../../services/readingRuler';

interface ReadingRulerOverlayProps {
  enabled: boolean;
  bandHeight: number;
  containerRef: React.RefObject<HTMLElement | null>;
}

/**
 * High-refresh GPU-composited horizontal reading ruler / focus band overlay.
 * Uses direct DOM `translate3d` updates inside `requestAnimationFrame` (zero React
 * re-renders per pointer frame) so dragging with fingers on mobile is silky smooth
 * in both directions without fighting scrolling or pull-to-refresh.
 */
export const ReadingRulerOverlay: React.FC<ReadingRulerOverlayProps> = ({
  enabled,
  bandHeight,
  containerRef,
}) => {
  const topMaskRef = useRef<HTMLDivElement | null>(null);
  const bottomMaskRef = useRef<HTMLDivElement | null>(null);
  const bandRef = useRef<HTMLDivElement | null>(null);
  const handleRef = useRef<HTMLDivElement | null>(null);

  const ratioRef = useRef<number>(0.36);
  const pendingClientYRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const draggingPointerIdRef = useRef<number | null>(null);
  const dragOffsetYRef = useRef<number>(0);

  const applyAtLocalY = useCallback(
    (localY: number, containerHeight: number) => {
      const layout = computeRulerLayout(localY, containerHeight, bandHeight);
      if (containerHeight > 0) {
        ratioRef.current = layout.centerY / containerHeight;
      }
      if (topMaskRef.current) {
        topMaskRef.current.style.transform = `translate3d(0, ${layout.topMaskTranslateY}px, 0)`;
      }
      if (bottomMaskRef.current) {
        bottomMaskRef.current.style.transform = `translate3d(0, ${layout.bottomMaskTranslateY}px, 0)`;
      }
      if (bandRef.current) {
        bandRef.current.style.height = `${layout.bandHeight}px`;
        bandRef.current.style.transform = `translate3d(0, ${layout.bandTranslateY}px, 0)`;
      }
      if (handleRef.current) {
        handleRef.current.style.transform = `translate3d(0, ${layout.handleTranslateY}px, 0)`;
      }
    },
    [bandHeight]
  );

  const flushPendingFrame = useCallback(() => {
    rafRef.current = null;
    const container = containerRef.current;
    if (!container || pendingClientYRef.current === null) return;
    const rect = container.getBoundingClientRect();
    const targetLocalY = pendingClientYRef.current - rect.top - dragOffsetYRef.current;
    applyAtLocalY(targetLocalY, rect.height);
    pendingClientYRef.current = null;
  }, [applyAtLocalY, containerRef]);

  const scheduleAtClientY = useCallback(
    (clientY: number) => {
      pendingClientYRef.current = clientY;
      if (rafRef.current === null) {
        rafRef.current = window.requestAnimationFrame(flushPendingFrame);
      }
    },
    [flushPendingFrame]
  );

  // Sync ruler position on mount, bandHeight change, and container resize/rotation
  useEffect(() => {
    if (!enabled) return;
    const container = containerRef.current;
    if (!container) return;

    const syncFromRatio = () => {
      const rect = container.getBoundingClientRect();
      if (rect.height > 0) {
        applyAtLocalY(rect.height * ratioRef.current, rect.height);
      }
    };

    syncFromRatio();

    const ro =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncFromRatio) : null;
    ro?.observe(container);

    // Desktop mouse/pen hover tracking only — touch uses the dedicated smooth drag handle
    const onPointerMove = (e: PointerEvent) => {
      if (draggingPointerIdRef.current !== null) return;
      if (e.pointerType === 'mouse' || e.pointerType === 'pen') {
        dragOffsetYRef.current = 0;
        scheduleAtClientY(e.clientY);
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const handleEl = handleRef.current;
    const onHandleTouchMove = (ev: TouchEvent) => {
      if (ev.cancelable) ev.preventDefault();
      ev.stopPropagation();
    };
    const onHandleTouchStart = (ev: TouchEvent) => {
      ev.stopPropagation();
    };
    handleEl?.addEventListener('touchstart', onHandleTouchStart, { passive: true });
    handleEl?.addEventListener('touchmove', onHandleTouchMove, { passive: false });

    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      handleEl?.removeEventListener('touchstart', onHandleTouchStart);
      handleEl?.removeEventListener('touchmove', onHandleTouchMove);
      ro?.disconnect();
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [enabled, containerRef, applyAtLocalY, scheduleAtClientY]);

  if (!enabled) return null;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const container = containerRef.current;
    if (!container) return;
    draggingPointerIdRef.current = e.pointerId;
    const rect = container.getBoundingClientRect();
    const currentCenterY = rect.height * ratioRef.current;
    dragOffsetYRef.current = e.clientY - rect.top - currentCenterY;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without capture
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingPointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    scheduleAtClientY(e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingPointerIdRef.current !== e.pointerId) return;
    draggingPointerIdRef.current = null;
    dragOffsetYRef.current = 0;
    try {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
  };

  return (
    <div
      aria-hidden="true"
      data-testid="reading-ruler-overlay"
      className="pointer-events-none absolute inset-0 z-20 overflow-hidden select-none"
    >
      {/* Top dim mask (GPU translate3d only — zero layout thrashing) */}
      <div
        ref={topMaskRef}
        className="absolute inset-0 will-change-transform"
        style={{
          backgroundColor: 'rgba(15, 23, 42, 0.24)',
          transform: 'translate3d(0, -100%, 0)',
        }}
      />
      {/* Bottom dim mask */}
      <div
        ref={bottomMaskRef}
        className="absolute inset-0 will-change-transform"
        style={{
          backgroundColor: 'rgba(15, 23, 42, 0.24)',
          transform: 'translate3d(0, 100%, 0)',
        }}
      />
      {/* Focus band hairline guide */}
      <div
        ref={bandRef}
        className="absolute inset-x-0 top-0 will-change-transform"
        style={{
          height: `${Math.max(20, Math.round(bandHeight / 2)) * 2}px`,
          borderTop: '1px solid color-mix(in srgb, var(--accent-primary) 45%, transparent)',
          borderBottom: '1.5px solid color-mix(in srgb, var(--accent-primary) 72%, transparent)',
        }}
      />
      {/* Ergonomic touch drag handle (zero transform transition so it stays 1:1 locked to the ruler band) */}
      <div
        ref={handleRef}
        data-testid="reading-ruler-handle"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="group pointer-events-auto absolute top-0 end-2.5 h-11 min-w-[44px] px-2.5 rounded-full flex items-center justify-center cursor-ns-resize shadow-md border will-change-transform"
        style={{
          touchAction: 'none',
          backgroundColor: 'var(--glass-popover-bg)',
          borderColor: 'color-mix(in srgb, var(--accent-primary) 55%, var(--border-hairline))',
          color: 'var(--accent-primary)',
        }}
      >
        <GripHorizontal className="w-4 h-4 transition-transform duration-100 group-active:scale-90" />
      </div>
    </div>
  );
};
