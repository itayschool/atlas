import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  anyEventHasStylusEraserButton,
  buildPressureRibbonPath,
  clearBarrelLatch,
  createBarrelLatchState,
  getPressureWidthFactor,
  hasPressureVariation,
  hasStylusTouch,
  isBarrelContextOrAuxEvent,
  isBarrelLatchActive,
  isStylusEraserButton,
  isStylusEraserButtonsHeld,
  isStylusEraserKeyEvent,
  normalizePressure,
  resolveBarrelEraseMove,
  resolveStylusDownAction,
  shouldDiscardStrokeOnBarrelSwitch,
  smoothPressure,
  updateBarrelLatchOnHover,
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

test('anyEventHasStylusEraserButton catches barrel presses inside coalesced samples', () => {
  assert.equal(
    anyEventHasStylusEraserButton([
      { pointerType: 'pen', button: 0, buttons: 1 },
      { pointerType: 'pen', button: 0, buttons: 33 },
    ]),
    true
  );
  assert.equal(
    anyEventHasStylusEraserButton([
      { pointerType: 'pen', button: 0, buttons: 1 },
      { pointerType: 'pen', button: 0, buttons: 1 },
    ]),
    false
  );
});

test('hasStylusTouch matches only hardware stylus touch points and leaves finger touch untouched', () => {
  assert.equal(hasStylusTouch({ touches: [{ touchType: 'direct' }] }), false);
  assert.equal(hasStylusTouch({ touches: [{}] }), false);
  assert.equal(hasStylusTouch({ touches: [{ touchType: 'stylus' }] }), true);
  assert.equal(hasStylusTouch({ changedTouches: [{ touchType: 'stylus' }] }), true);
  assert.equal(
    hasStylusTouch({ touches: [{ touchType: 'direct' }, { touchType: 'stylus' }] }),
    true
  );
});

test('isBarrelContextOrAuxEvent attributes S Pen contextmenu/auxclick/mousedown without hijacking mouse or touch', () => {
  // Explicit pen pointerType
  assert.equal(
    isBarrelContextOrAuxEvent({
      eventType: 'contextmenu',
      pointerType: 'pen',
      lastPenSeenAt: 0,
      now: 1000,
    }),
    true
  );
  // Synthetic MouseEvent contextmenu missing pointerType right after pen hover
  assert.equal(
    isBarrelContextOrAuxEvent({
      eventType: 'contextmenu',
      lastPenSeenAt: 800,
      now: 1000,
    }),
    true
  );
  // auxclick / mousedown with button 5 or 2 shortly after pen hover
  assert.equal(
    isBarrelContextOrAuxEvent({
      eventType: 'mousedown',
      button: 2,
      buttons: 2,
      lastPenSeenAt: 850,
      now: 1000,
    }),
    true
  );
  assert.equal(
    isBarrelContextOrAuxEvent({
      eventType: 'auxclick',
      button: 5,
      lastPenSeenAt: 850,
      now: 1000,
    }),
    true
  );
  // Mouse right-click or finger long-press must NEVER trigger barrel erase
  assert.equal(
    isBarrelContextOrAuxEvent({
      eventType: 'contextmenu',
      pointerType: 'mouse',
      button: 2,
      lastPenSeenAt: 950,
      now: 1000,
    }),
    false
  );
  assert.equal(
    isBarrelContextOrAuxEvent({
      eventType: 'contextmenu',
      pointerType: 'touch',
      lastPenSeenAt: 950,
      now: 1000,
    }),
    false
  );
  // Stale pen timestamp must not match
  assert.equal(
    isBarrelContextOrAuxEvent({
      eventType: 'contextmenu',
      lastPenSeenAt: 100,
      now: 2000,
    }),
    false
  );
  // Normal primary left-click without barrel button must not match
  assert.equal(
    isBarrelContextOrAuxEvent({
      eventType: 'mousedown',
      button: 0,
      buttons: 1,
      lastPenSeenAt: 950,
      now: 1000,
    }),
    false
  );
});

test('updateBarrelLatchOnHover survives brief One UI zero-button drops before contact', () => {
  let state = createBarrelLatchState();
  // User presses S Pen side button while hovering
  state = updateBarrelLatchOnHover(
    state,
    { pointerType: 'pen', button: -1, buttons: 32, pressure: 0 },
    1000
  );
  assert.equal(isBarrelLatchActive(state, 1000), true);

  // One UI drops buttons to 0 for 3 consecutive hover frames right before touching glass (1020..1080ms)
  for (const t of [1020, 1040, 1060, 1080, 1100]) {
    state = updateBarrelLatchOnHover(
      state,
      { pointerType: 'pen', button: -1, buttons: 0, pressure: 0 },
      t
    );
    assert.equal(isBarrelLatchActive(state, t), true, `Latch must survive at t=${t}`);
  }

  // Sustained clean hover after minHoldMs (260ms+) and >=4 frames clears latch cleanly
  for (const t of [1270, 1290, 1310, 1330]) {
    state = updateBarrelLatchOnHover(
      state,
      { pointerType: 'pen', button: -1, buttons: 0, pressure: 0 },
      t
    );
  }
  assert.equal(isBarrelLatchActive(state, 1330), false);

  // Explicit clear works immediately
  state = updateBarrelLatchOnHover(
    state,
    { pointerType: 'pen', button: -1, buttons: 32, pressure: 0 },
    2000
  );
  state = clearBarrelLatch(state);
  assert.equal(isBarrelLatchActive(state, 2001), false);
});

test('resolveStylusDownAction honors hover barrel latch when Chrome Android strips bit 32 on contact', () => {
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

  // Works in select and area modes too
  assert.equal(
    resolveStylusDownAction({
      event: { pointerType: 'pen', button: 0, buttons: 1 },
      annotationMode: 'select',
      hoverBarrelLatched: false,
      lastBarrelSeenAt: 700,
      now: 1000,
    }),
    'barrel-erase'
  );
  assert.equal(
    resolveStylusDownAction({
      event: { pointerType: 'pen', button: 0, buttons: 1 },
      annotationMode: 'area',
      hoverBarrelLatched: true,
      lastBarrelSeenAt: 950,
      now: 1000,
    }),
    'barrel-erase'
  );

  // Expired latch & not held -> normal draw / tool-erase / area-ignore
  assert.equal(
    resolveStylusDownAction({
      event: { pointerType: 'pen', button: 0, buttons: 1 },
      annotationMode: 'draw',
      hoverBarrelLatched: false,
      lastBarrelSeenAt: 50,
      now: 1000,
    }),
    'draw'
  );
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

test('resolveBarrelEraseMove handles stripped bit 32, glitch tolerance, and mid-stroke release cleanly', () => {
  // Chrome stripped bit 32 on contact: never saw barrel bit -> keep erasing for entire drag
  const stripped = resolveBarrelEraseMove({
    event: { pointerType: 'pen', button: -1, buttons: 1 },
    sawBarrelBitDuringSession: false,
    zeroBarrelFrames: 5,
  });
  assert.equal(stripped.transition, 'keep-erasing');

  // Saw barrel bit -> 2 dropped frames stay in erase mode (glitch tolerance)
  let r = resolveBarrelEraseMove({
    event: { pointerType: 'pen', button: -1, buttons: 1 },
    sawBarrelBitDuringSession: true,
    zeroBarrelFrames: 0,
  });
  assert.equal(r.transition, 'keep-erasing');
  r = resolveBarrelEraseMove({
    event: { pointerType: 'pen', button: -1, buttons: 1 },
    sawBarrelBitDuringSession: r.sawBarrelBitDuringSession,
    zeroBarrelFrames: r.zeroBarrelFrames,
  });
  assert.equal(r.transition, 'keep-erasing');
  // 3rd clean frame with tip down -> switch back to drawing
  r = resolveBarrelEraseMove({
    event: { pointerType: 'pen', button: -1, buttons: 1 },
    sawBarrelBitDuringSession: r.sawBarrelBitDuringSession,
    zeroBarrelFrames: r.zeroBarrelFrames,
  });
  assert.equal(r.transition, 'switch-back-to-draw');

  // Explicit button 5 release with tip lifted -> end erase immediately
  const explicitUp = resolveBarrelEraseMove({
    event: { pointerType: 'pen', button: 5, buttons: 0 },
    sawBarrelBitDuringSession: true,
    zeroBarrelFrames: 0,
  });
  assert.equal(explicitUp.transition, 'end-erase');
});

test('shouldDiscardStrokeOnBarrelSwitch discards accidental start dots but keeps deliberate strokes', () => {
  assert.equal(shouldDiscardStrokeOnBarrelSwitch({ strokeAgeMs: 90, pointCount: 2 }), true);
  assert.equal(shouldDiscardStrokeOnBarrelSwitch({ strokeAgeMs: 280, pointCount: 6 }), true);
  assert.equal(shouldDiscardStrokeOnBarrelSwitch({ strokeAgeMs: 450, pointCount: 5 }), false);
  assert.equal(shouldDiscardStrokeOnBarrelSwitch({ strokeAgeMs: 120, pointCount: 20 }), false);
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

test('isStylusEraserKeyEvent detects Android stylus barrel/eraser key codes and leaves normal keys alone', () => {
  assert.equal(isStylusEraserKeyEvent({ key: 'Eraser', code: '' }), true);
  assert.equal(isStylusEraserKeyEvent({ key: '', code: 'Eraser' }), true);
  assert.equal(isStylusEraserKeyEvent({ keyCode: 308 }), true);
  assert.equal(isStylusEraserKeyEvent({ keyCode: 309 }), true);
  assert.equal(isStylusEraserKeyEvent({ keyCode: 310 }), true);
  assert.equal(isStylusEraserKeyEvent({ key: 'e', code: 'KeyE', keyCode: 69 }), false);
  assert.equal(isStylusEraserKeyEvent({ key: 'Escape', keyCode: 27 }), false);
});

test('resolveStylusDownAction ignores stylus drawing while in comment pin mode unless barrel is held', () => {
  assert.equal(
    resolveStylusDownAction({
      event: { pointerType: 'pen', button: 0, buttons: 1 },
      annotationMode: 'comment',
      hoverBarrelLatched: false,
      lastBarrelSeenAt: 0,
      now: 1000,
    }),
    'area-ignore'
  );
  assert.equal(
    resolveStylusDownAction({
      event: { pointerType: 'pen', button: 5, buttons: 33 },
      annotationMode: 'comment',
      hoverBarrelLatched: false,
      lastBarrelSeenAt: 0,
      now: 1000,
    }),
    'barrel-erase'
  );
});
