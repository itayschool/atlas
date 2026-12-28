import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildPressureRibbonPath,
  getPressureWidthFactor,
  hasPressureVariation,
  isStylusEraserButton,
  isStylusEraserButtonsHeld,
  normalizePressure,
  smoothPressure,
} from './stylusInk';

test('isStylusEraserButton detects S Pen barrel button, combined bitmasks, secondary stylus button, and eraser pointer', () => {
  assert.equal(isStylusEraserButton({ pointerType: 'pen', button: 5, buttons: 0 }), true);
  assert.equal(isStylusEraserButton({ pointerType: 'pen', button: 5, buttons: 1 }), true);
  assert.equal(isStylusEraserButton({ pointerType: 'pen', button: 0, buttons: 32 }), true);
  assert.equal(isStylusEraserButton({ pointerType: 'pen', button: -1, buttons: 33 }), true);
  assert.equal(isStylusEraserButton({ pointerType: 'pen', button: 6, buttons: 0 }), true);
  assert.equal(isStylusEraserButton({ pointerType: 'pen', button: 0, buttons: 64 }), true);
  assert.equal(isStylusEraserButton({ pointerType: 'pen', button: 2, buttons: 2 }), true);
  assert.equal(isStylusEraserButton({ pointerType: 'pen', button: 0, buttons: 3 }), true);
  assert.equal(isStylusEraserButton({ pointerType: 'eraser', button: 0, buttons: 1 }), true);
  assert.equal(isStylusEraserButton({ pointerType: 'pen', button: 0, buttons: 1 }), false);
  assert.equal(isStylusEraserButton({ pointerType: 'pen', button: 0, buttons: 0 }), false);
  assert.equal(isStylusEraserButton({ pointerType: 'touch', button: 0, buttons: 32 }), false);
  assert.equal(isStylusEraserButton({ pointerType: 'mouse', button: 2, buttons: 2 }), false);
});

test('isStylusEraserButtonsHeld relies on buttons bitmask for pointerup/cancel safety', () => {
  // On pointerup when button 5 is released, e.button is 5 while e.buttons is 0
  assert.equal(isStylusEraserButtonsHeld({ pointerType: 'pen', button: 5, buttons: 0 }), false);
  assert.equal(isStylusEraserButtonsHeld({ pointerType: 'pen', button: 0, buttons: 32 }), true);
  assert.equal(isStylusEraserButtonsHeld({ pointerType: 'pen', button: 0, buttons: 33 }), true);
  assert.equal(isStylusEraserButtonsHeld({ pointerType: 'pen', button: 0, buttons: 64 }), true);
  assert.equal(isStylusEraserButtonsHeld({ pointerType: 'pen', button: 0, buttons: 2 }), true);
  assert.equal(isStylusEraserButtonsHeld({ pointerType: 'pen', button: 0, buttons: 1 }), false);
  assert.equal(isStylusEraserButtonsHeld({ pointerType: 'eraser', button: 0, buttons: 0 }), true);
  assert.equal(isStylusEraserButtonsHeld({ pointerType: 'touch', button: 0, buttons: 32 }), false);
});

test('normalizePressure and smoothPressure clamp safely and smooth digitizer spikes', () => {
  assert.equal(normalizePressure(0, 'pen'), 0.12);
  assert.equal(normalizePressure(0, 'mouse'), 0.5);
  assert.equal(normalizePressure(1.4, 'pen'), 1);
  assert.equal(normalizePressure(0.65, 'pen'), 0.65);

  const smoothed = smoothPressure(0.2, 1.0, 0.5);
  assert.equal(smoothed, 0.6);
});

test('hasPressureVariation distinguishes variable stylus strokes from flat mouse strokes', () => {
  assert.equal(
    hasPressureVariation([
      { xPct: 10, yPct: 10, pressure: 0.5 },
      { xPct: 20, yPct: 12, pressure: 0.5 },
      { xPct: 30, yPct: 15, pressure: 0.5 },
    ]),
    false
  );
  assert.equal(
    hasPressureVariation([
      { xPct: 10, yPct: 10, pressure: 0.15 },
      { xPct: 20, yPct: 12, pressure: 0.55 },
      { xPct: 30, yPct: 15, pressure: 0.9 },
    ]),
    true
  );
});

test('buildPressureRibbonPath produces closed SVG path and scales width monotonically with pressure', () => {
  assert.ok(getPressureWidthFactor(0.95, false) > getPressureWidthFactor(0.15, false) * 2.5);
  assert.ok(getPressureWidthFactor(0.95, true) > getPressureWidthFactor(0.15, true));

  const d = buildPressureRibbonPath(
    [
      { xPct: 10, yPct: 20, pressure: 0.2 },
      { xPct: 30, yPct: 22, pressure: 0.7 },
      { xPct: 50, yPct: 25, pressure: 0.4 },
    ],
    4,
    800,
    1100
  );
  assert.ok(d.startsWith('M '));
  assert.ok(d.endsWith(' Z'));
  assert.ok(d.includes(' Q '));

  const dot = buildPressureRibbonPath([{ xPct: 50, yPct: 50, pressure: 0.8 }], 4, 800, 1100);
  assert.ok(dot.includes(' A '));
  assert.ok(dot.endsWith(' Z'));
});
