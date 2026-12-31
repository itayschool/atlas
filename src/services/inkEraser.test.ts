import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clipPolylineOutsideCircle,
  doesEraserHitRects,
  eraseFromAnnotationStrokes,
  polylineIntersectsCircle,
  sampleEraserCenters,
} from './inkEraser';
import type { NormalizedRect, StrokePoint } from '../types/library';

test('sampleEraserCenters subdivides long drags without skipping gaps', () => {
  const pts = sampleEraserCenters({ x: 0, y: 0 }, { x: 100, y: 0 }, 10);
  assert.equal(pts.length, 11);
  assert.deepEqual(pts[0], { x: 0, y: 0 });
  assert.deepEqual(pts[5], { x: 50, y: 0 });
  assert.deepEqual(pts[10], { x: 100, y: 0 });
});

test('polylineIntersectsCircle detects interior crossing and misses distant strokes', () => {
  const line = [
    { x: 10, y: 50 },
    { x: 90, y: 50 },
  ];
  assert.equal(polylineIntersectsCircle(line, 50, 52, 5), true);
  assert.equal(polylineIntersectsCircle(line, 50, 70, 5), false);
});

test('clipPolylineOutsideCircle splits a horizontal stroke into two clean halves', () => {
  const line = [
    { x: 0, y: 50, pressure: 0.2 },
    { x: 100, y: 50, pressure: 0.8 },
  ];
  const res = clipPolylineOutsideCircle(line, 50, 50, 10);
  assert.equal(res.changed, true);
  assert.equal(res.polylines.length, 2);

  // Left piece runs from x=0 to x=40 with interpolated pressure
  assert.equal(res.polylines[0][0].x, 0);
  assert.ok(Math.abs(res.polylines[0][1].x - 40) < 0.01);
  assert.ok(Math.abs((res.polylines[0][1].pressure ?? 0) - 0.44) < 0.01);

  // Right piece runs from x=60 to x=100 with interpolated pressure
  assert.ok(Math.abs(res.polylines[1][0].x - 60) < 0.01);
  assert.ok(Math.abs((res.polylines[1][0].pressure ?? 0) - 0.56) < 0.01);
  assert.equal(res.polylines[1][1].x, 100);
});

test('clipPolylineOutsideCircle handles single-point dots inside and outside radius', () => {
  const dot = [{ x: 50, y: 50 }];
  const inside = clipPolylineOutsideCircle(dot, 53, 54, 6);
  assert.equal(inside.changed, true);
  assert.equal(inside.polylines.length, 0);

  const outside = clipPolylineOutsideCircle(dot, 80, 50, 6);
  assert.equal(outside.changed, false);
  assert.equal(outside.polylines.length, 1);
});

test('clipPolylineOutsideCircle trims start and end tails cleanly', () => {
  const line = [
    { x: 0, y: 50 },
    { x: 100, y: 50 },
  ];
  const trimStart = clipPolylineOutsideCircle(line, 0, 50, 15);
  assert.equal(trimStart.changed, true);
  assert.equal(trimStart.polylines.length, 1);
  assert.ok(Math.abs(trimStart.polylines[0][0].x - 15) < 0.01);
  assert.equal(trimStart.polylines[0][1].x, 100);

  const trimEnd = clipPolylineOutsideCircle(line, 100, 50, 20);
  assert.equal(trimEnd.changed, true);
  assert.equal(trimEnd.polylines.length, 1);
  assert.equal(trimEnd.polylines[0][0].x, 0);
  assert.ok(Math.abs(trimEnd.polylines[0][1].x - 80) < 0.01);
});

test('eraseFromAnnotationStrokes deletes whole annotation in stroke mode and keeps untouched', () => {
  const horizontal: StrokePoint[][] = [
    [
      { xPct: 10, yPct: 20 },
      { xPct: 90, yPct: 20 },
    ],
  ];

  const miss = eraseFromAnnotationStrokes(horizontal, {
    behavior: 'stroke',
    pageWidth: 500,
    pageHeight: 800,
    eraserRadiusPx: 10,
    strokeWidthPx: 4,
    centersPx: [{ x: 250, y: 600 }],
  });
  assert.equal(miss.changed, false);
  assert.equal(miss.deleted, false);

  // Fast sweep from y=100 to y=250 crosses yPct=20 (y=160px)
  const hit = eraseFromAnnotationStrokes(horizontal, {
    behavior: 'stroke',
    pageWidth: 500,
    pageHeight: 800,
    eraserRadiusPx: 10,
    strokeWidthPx: 4,
    centersPx: sampleEraserCenters({ x: 250, y: 100 }, { x: 250, y: 250 }, 5),
  });
  assert.equal(hit.changed, true);
  assert.equal(hit.deleted, true);
  assert.equal(hit.nextStrokes.length, 0);
});

test('eraseFromAnnotationStrokes keeps circular geometry accurate on non-square A4 pages', () => {
  // On 500x1000 page, a stroke at y=500 (yPct=50) spanning x=0..500 (xPct=0..100).
  // Eraser at (250, 500) with radius 25px and strokeWidth 0 should cut 50px in X (10% of 500px),
  // AND a point 30px away in Y (y=530 -> yPct=53) must NOT be erased even though 3% < 5%!
  const horizontal: StrokePoint[][] = [
    [
      { xPct: 0, yPct: 50 },
      { xPct: 100, yPct: 50 },
    ],
  ];
  const cut = eraseFromAnnotationStrokes(horizontal, {
    behavior: 'partial',
    pageWidth: 500,
    pageHeight: 1000,
    eraserRadiusPx: 25,
    strokeWidthPx: 0,
    centersPx: [{ x: 250, y: 500 }],
  });
  assert.equal(cut.changed, true);
  assert.equal(cut.deleted, false);
  assert.equal(cut.nextStrokes.length, 2);
  assert.ok(Math.abs(cut.nextStrokes[0][1].xPct - 45) < 0.05);
  assert.ok(Math.abs(cut.nextStrokes[1][0].xPct - 55) < 0.05);

  const verticalMiss: StrokePoint[][] = [
    [
      { xPct: 0, yPct: 53 },
      { xPct: 100, yPct: 53 },
    ],
  ];
  const miss = eraseFromAnnotationStrokes(verticalMiss, {
    behavior: 'partial',
    pageWidth: 500,
    pageHeight: 1000,
    eraserRadiusPx: 25,
    strokeWidthPx: 0,
    centersPx: [{ x: 250, y: 500 }],
  });
  assert.equal(miss.changed, false);
  assert.equal(miss.deleted, false);
});

test('eraseFromAnnotationStrokes removes entire annotation in partial mode once nothing remains', () => {
  const shortLine: StrokePoint[][] = [
    [
      { xPct: 49, yPct: 50 },
      { xPct: 51, yPct: 50 },
    ],
  ];
  const res = eraseFromAnnotationStrokes(shortLine, {
    behavior: 'partial',
    pageWidth: 500,
    pageHeight: 500,
    eraserRadiusPx: 20,
    strokeWidthPx: 4,
    centersPx: [{ x: 250, y: 250 }],
  });
  assert.equal(res.changed, true);
  assert.equal(res.deleted, true);
  assert.equal(res.nextStrokes.length, 0);
});

test('doesEraserHitRects detects interior, edge, and fast swipe hits on area highlights', () => {
  // 20%-60% X (100..300px) and 20%-30% Y (160..240px) on a 500x800 page
  const rects: NormalizedRect[] = [{ xPct: 20, yPct: 20, wPct: 40, hPct: 10 }];

  // Inside the highlight
  assert.equal(
    doesEraserHitRects(rects, {
      pageWidth: 500,
      pageHeight: 800,
      eraserRadiusPx: 6,
      centersPx: [{ x: 200, y: 200 }],
    }),
    true
  );

  // Just outside the left edge, still within eraser radius (100 - 92 = 8 <= 10)
  assert.equal(
    doesEraserHitRects(rects, {
      pageWidth: 500,
      pageHeight: 800,
      eraserRadiusPx: 10,
      centersPx: [{ x: 92, y: 200 }],
    }),
    true
  );

  // Clearly outside the edge (100 - 80 = 20 > 10)
  assert.equal(
    doesEraserHitRects(rects, {
      pageWidth: 500,
      pageHeight: 800,
      eraserRadiusPx: 10,
      centersPx: [{ x: 80, y: 200 }],
    }),
    false
  );

  // Fast vertical swipe jumping over the highlight box
  assert.equal(
    doesEraserHitRects(rects, {
      pageWidth: 500,
      pageHeight: 800,
      eraserRadiusPx: 8,
      centersPx: sampleEraserCenters({ x: 200, y: 50 }, { x: 200, y: 400 }, 5),
    }),
    true
  );

  // Empty rects or invalid dimensions return false safely
  assert.equal(
    doesEraserHitRects([], {
      pageWidth: 500,
      pageHeight: 800,
      eraserRadiusPx: 12,
      centersPx: [{ x: 200, y: 200 }],
    }),
    false
  );
  assert.equal(
    doesEraserHitRects(rects, {
      pageWidth: 0,
      pageHeight: 800,
      eraserRadiusPx: 12,
      centersPx: [{ x: 200, y: 200 }],
    }),
    false
  );
});

test('doesEraserHitRects handles multi-rect highlights and non-square geometry accurately', () => {
  const rects: NormalizedRect[] = [
    { xPct: 10, yPct: 10, wPct: 10, hPct: 5 },
    { xPct: 70, yPct: 80, wPct: 20, hPct: 8 },
  ];

  // Hits second rect on a tall 500x1000 page (x=350..450, y=800..880)
  assert.equal(
    doesEraserHitRects(rects, {
      pageWidth: 500,
      pageHeight: 1000,
      eraserRadiusPx: 10,
      centersPx: [{ x: 400, y: 840 }],
    }),
    true
  );

  // 25px below first rect (y=150 -> 175) must miss when radius=20px even though 2.5% is small
  assert.equal(
    doesEraserHitRects(rects, {
      pageWidth: 500,
      pageHeight: 1000,
      eraserRadiusPx: 20,
      centersPx: [{ x: 75, y: 175 }],
    }),
    false
  );
});
