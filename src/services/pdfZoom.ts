export interface ZoomAnchor {
  pageIndex: number;
  offsetFrac: number;
  focalY: number;
}

/**
 * Computes the top offset (in px) of a given page index inside the continuous scroll container
 * using exact scaled page heights and fixed inter-page gap padding.
 */
export function getPageTopOffset(
  pageIndex: number,
  getPageHeight: (index: number) => number,
  gapPx: number
): number {
  let top = 0;
  for (let i = 0; i < pageIndex; i++) {
    top += getPageHeight(i) + gapPx;
  }
  return top;
}

/**
 * Captures which page and fractional Y offset sits directly under `focalY` in the viewport.
 * Anchoring by page index + fraction prevents fixed padding and heterogeneous page heights
 * from causing multi-page drift when zooming in or out.
 */
export function captureZoomAnchor(params: {
  scrollTop: number;
  focalY: number;
  pageCount: number;
  getPageHeight: (index: number) => number;
  gapPx: number;
}): ZoomAnchor {
  const { scrollTop, focalY, pageCount, getPageHeight, gapPx } = params;
  if (pageCount <= 0) {
    return { pageIndex: 0, offsetFrac: 0, focalY };
  }

  const targetY = Math.max(0, scrollTop + focalY);
  let cursor = 0;
  for (let i = 0; i < pageCount; i++) {
    const h = Math.max(1, getPageHeight(i));
    const pageBottom = cursor + h;
    const itemBottom = pageBottom + gapPx;
    if (targetY <= itemBottom || i === pageCount - 1) {
      const clampedOffset = Math.max(0, Math.min(h, targetY - cursor));
      return {
        pageIndex: i,
        offsetFrac: clampedOffset / h,
        focalY,
      };
    }
    cursor = itemBottom;
  }

  return { pageIndex: pageCount - 1, offsetFrac: 0, focalY };
}

/**
 * Restores the exact scrollTop that keeps `anchor.pageIndex` at `anchor.offsetFrac`
 * directly underneath `anchor.focalY` after scaling pages.
 */
export function computeScrollTopForZoomAnchor(params: {
  anchor: ZoomAnchor;
  pageCount: number;
  getPageHeight: (index: number) => number;
  gapPx: number;
}): number {
  const { anchor, pageCount, getPageHeight, gapPx } = params;
  if (pageCount <= 0) return 0;

  const clampedIdx = Math.max(0, Math.min(pageCount - 1, anchor.pageIndex));
  const top = getPageTopOffset(clampedIdx, getPageHeight, gapPx);
  const pageH = Math.max(1, getPageHeight(clampedIdx));
  return Math.max(0, Math.round(top + anchor.offsetFrac * pageH - anchor.focalY));
}
