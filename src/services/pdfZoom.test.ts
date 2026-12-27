import assert from 'node:assert/strict';
import { test } from 'node:test';
import { captureZoomAnchor, computeScrollTopForZoomAnchor, getPageTopOffset } from './pdfZoom';

test('getPageTopOffset accounts for heterogeneous page heights and fixed gap', () => {
  const heights = [800, 1000, 600];
  const getH = (i: number) => heights[i];
  assert.equal(getPageTopOffset(0, getH, 16), 0);
  assert.equal(getPageTopOffset(1, getH, 16), 816);
  assert.equal(getPageTopOffset(2, getH, 16), 1832);
});

test('captureZoomAnchor and computeScrollTopForZoomAnchor keep exact page position across 100% -> 200% -> 75% zoom', () => {
  const baseHeights = [842, 842, 1000, 842, 842];
  const gapPx = 16;
  const focalY = 260;

  const atScale = (s: number) => (i: number) => Math.floor(baseHeights[i] * s);

  // Start viewing ~35% down page 3 (index 2) at scale 1.0
  const initialPageTop = getPageTopOffset(2, atScale(1.0), gapPx);
  const initialScrollTop = initialPageTop + 350 - focalY;

  const anchor = captureZoomAnchor({
    scrollTop: initialScrollTop,
    focalY,
    pageCount: baseHeights.length,
    getPageHeight: atScale(1.0),
    gapPx,
  });

  assert.equal(anchor.pageIndex, 2);
  assert.ok(Math.abs(anchor.offsetFrac - 0.35) < 0.005);

  // Zoom in to 2.0x — verify exact same page and fraction remain under focalY
  const scrollAt2x = computeScrollTopForZoomAnchor({
    anchor,
    pageCount: baseHeights.length,
    getPageHeight: atScale(2.0),
    gapPx,
  });
  const check2x = captureZoomAnchor({
    scrollTop: scrollAt2x,
    focalY,
    pageCount: baseHeights.length,
    getPageHeight: atScale(2.0),
    gapPx,
  });
  assert.equal(check2x.pageIndex, 2);
  assert.ok(Math.abs(check2x.offsetFrac - anchor.offsetFrac) < 0.005);

  // Zoom out to 0.75x — still anchored to page 3 (index 2)
  const scrollAt075x = computeScrollTopForZoomAnchor({
    anchor,
    pageCount: baseHeights.length,
    getPageHeight: atScale(0.75),
    gapPx,
  });
  const check075x = captureZoomAnchor({
    scrollTop: scrollAt075x,
    focalY,
    pageCount: baseHeights.length,
    getPageHeight: atScale(0.75),
    gapPx,
  });
  assert.equal(check075x.pageIndex, 2);
  assert.ok(Math.abs(check075x.offsetFrac - anchor.offsetFrac) < 0.005);
});
