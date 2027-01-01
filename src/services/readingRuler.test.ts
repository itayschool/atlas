import assert from 'node:assert/strict';
import test from 'node:test';
import { clampRulerCenterY, computeRulerLayout } from './readingRuler.ts';

test('clampRulerCenterY handles zero and invalid container heights safely', () => {
  assert.equal(clampRulerCenterY(100, 0, 80), 0);
  assert.equal(clampRulerCenterY(100, -50, 80), 0);
  assert.equal(clampRulerCenterY(100, Number.NaN, 80), 0);
});

test('clampRulerCenterY clamps band within container top and bottom edges', () => {
  assert.equal(clampRulerCenterY(0, 800, 80), 40);
  assert.equal(clampRulerCenterY(-120, 800, 80), 40);
  assert.equal(clampRulerCenterY(790, 800, 80), 760);
  assert.equal(clampRulerCenterY(1200, 800, 80), 760);
  assert.equal(clampRulerCenterY(320, 800, 80), 320);
});

test('clampRulerCenterY enforces minimum half-band of 20px and falls back on NaN rawY', () => {
  assert.equal(clampRulerCenterY(5, 600, 10), 20);
  assert.equal(clampRulerCenterY(Number.NaN, 500, 80), 180);
});

test('computeRulerLayout returns consistent GPU translateY offsets', () => {
  const layout = computeRulerLayout(300, 800, 80);
  assert.equal(layout.centerY, 300);
  assert.equal(layout.half, 40);
  assert.equal(layout.bandHeight, 80);
  // Top mask sits above y = 260 (300 - 40) when mask height is 800
  assert.equal(layout.topMaskTranslateY, -540);
  // Bottom mask starts at y = 340 (300 + 40)
  assert.equal(layout.bottomMaskTranslateY, 340);
  // Band starts at y = 260
  assert.equal(layout.bandTranslateY, 260);
  // Handle is 44px tall, centered at 300 => top at 278
  assert.equal(layout.handleTranslateY, 278);
});

test('computeRulerLayout stays centered when band exceeds container height', () => {
  const layout = computeRulerLayout(10, 60, 200);
  assert.equal(layout.centerY, 30);
  assert.equal(layout.bandHeight, 200);
});
