import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildPressureRibbonPath,
  getPressureWidthFactor,
  hasPressureVariation,
  isStylusEraserButton,
  isStylusEraserButtonsHeld,
  normalizePressure,
  resolveStylusDownAction,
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

test('resolveStylusDownAction honors hover barrel latch when Chrome Android strips bit 32 on contact', () => {
  // Direct barrel press on pointerdown
  assert.equal(
    resolveStylusDownAction({
      event: { pointerType: 'pen', button: 5, buttons: 33 },
      annotationMode: 'draw',
      hoverBarrelLatched: false,
      lastBarrelSeenAt: 0,
      now: 1000,
    }),
    'barrel-erase'
  );

  // Android Chrome stripped bit 32 right on pointerdown after hover saw buttons: 32
  assert.equal(
    resolveStylusDownAction({
      event: { pointerType: 'pen', button: 0, buttons: 1 },
      annotationMode: 'draw',
      hoverBarrelLatched: true,
      lastBarrelSeenAt: 920,
      now: 1000,
    }),
    'barrel-erase'
  );

  // Stray single drop within latch window
  assert.equal(
    resolveStylusDownAction({
      event: { pointerType: 'pen', button: 0, buttons: 1 },
      annotationMode: 'select',
      hoverBarrelLatched: false,
      lastBarrelSeenAt: 850,
      now: 1000,
    }),
    'barrel-erase'
  );

  // Expired latch & not held -> normal draw
  assert.equal(
    resolveStylusDownAction({
      event: { pointerType: 'pen', button: 0, buttons: 1 },
      annotationMode: 'draw',
      hoverBarrelLatched: false,
      lastBarrelSeenAt: 100,
      now: 1000,
    }),
    'draw'
  );

  // Explicit toolbar eraser mode
  assert.equal(
    resolveStylusDownAction({
      event: { pointerType: 'pen', button: 0, buttons: 1 },
      annotationMode: 'eraser',
      hoverBarrelLatched: false,
      lastBarrelSeenAt: 0,
      now: 1000,
    }),
    'tool-erase'
  );

  // Normal area mode with no barrel button
  assert.equal(
    resolveStylusDownAction({
      event: { pointerType: 'pen', button: 0, buttons: 1 },
      annotationMode: 'area',
      hoverBarrelLatched: false,
      lastBarrelSeenAt: 0,
      now: 1000,
    }),
    'area-ignore'
  );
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
