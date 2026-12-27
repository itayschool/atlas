import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  computePickerPosition,
  getAccessibleTextColor,
  hexToHsv,
  hexToRgb,
  hsvToHex,
  hsvToRgb,
  isValidHex,
  normalizeHex,
  rgbToHex,
  rgbToHsv,
} from './colorUtils';

test('normalizeHex and isValidHex handle shorthand, prefixes, and invalid strings', () => {
  assert.equal(isValidHex('#fff'), true);
  assert.equal(isValidHex('2563eb'), true);
  assert.equal(isValidHex('#12345'), false);
  assert.equal(isValidHex('purple'), false);

  assert.equal(normalizeHex('#0af'), '#00AAFF');
  assert.equal(normalizeHex('2563eb'), '#2563EB');
  assert.equal(normalizeHex('  #AbCdEf '), '#ABCDEF');
  assert.equal(normalizeHex('invalid'), null);
});

test('hex <-> rgb <-> hsv round-trips accurately across primary and neutral colors', () => {
  const samples = ['#000000', '#FFFFFF', '#FF0000', '#00FF00', '#0000FF', '#2563EB', '#F59E0B', '#EC4899'];
  for (const hex of samples) {
    const rgb = hexToRgb(hex);
    assert.ok(rgb, `Expected valid RGB for ${hex}`);
    assert.equal(rgbToHex(rgb), hex);

    const hsv = rgbToHsv(rgb);
    const back = hsvToRgb(hsv);
    assert.ok(Math.abs(back.r - rgb.r) <= 1, `R mismatch for ${hex}: ${back.r} vs ${rgb.r}`);
    assert.ok(Math.abs(back.g - rgb.g) <= 1, `G mismatch for ${hex}: ${back.g} vs ${rgb.g}`);
    assert.ok(Math.abs(back.b - rgb.b) <= 1, `B mismatch for ${hex}: ${back.b} vs ${rgb.b}`);
  }

  assert.equal(hsvToHex({ h: 0, s: 100, v: 100 }), '#FF0000');
  assert.equal(hsvToHex({ h: 120, s: 100, v: 100 }), '#00FF00');
  assert.equal(hsvToHex({ h: 240, s: 100, v: 100 }), '#0000FF');
  assert.deepEqual(hexToHsv('#FFFFFF'), { h: 0, s: 0, v: 100 });
});

test('getAccessibleTextColor returns crisp foreground for light and dark colors', () => {
  assert.equal(getAccessibleTextColor('#FFFFFF'), '#0F172A');
  assert.equal(getAccessibleTextColor('#FACC15'), '#0F172A');
  assert.equal(getAccessibleTextColor('#0F172A'), '#FFFFFF');
  assert.equal(getAccessibleTextColor('#2563EB'), '#FFFFFF');
});

test('computePickerPosition flips upward near viewport bottom and stays clamped within margins', () => {
  const below = computePickerPosition(
    { top: 100, bottom: 132, left: 200, right: 232 },
    { width: 276, height: 340 },
    { width: 1280, height: 800 },
    { gap: 8, margin: 12, isRtl: false }
  );
  assert.equal(below.placement, 'bottom');
  assert.equal(below.top, 140);
  assert.equal(below.left, 200);

  const flipped = computePickerPosition(
    { top: 680, bottom: 712, left: 10, right: 42 },
    { width: 276, height: 340 },
    { width: 1280, height: 800 },
    { gap: 8, margin: 12, isRtl: true }
  );
  assert.equal(flipped.placement, 'top');
  assert.equal(flipped.top, 332);
  assert.equal(flipped.left, 12);
});
