import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildAuroraWaveBuffer,
  buildCrystalPrismBuffer,
  buildLiquidCapsuleBuffer,
} from './liquidGlassMaps';

function samplePixel(buf: { width: number; data: Uint8ClampedArray }, x: number, y: number) {
  const i = (y * buf.width + x) * 4;
  return { r: buf.data[i], g: buf.data[i + 1], b: buf.data[i + 2], a: buf.data[i + 3] };
}

test('buildLiquidCapsuleBuffer keeps flat center neutral and bends pixels symmetrically on curved rims', () => {
  const buf = buildLiquidCapsuleBuffer(256, 80, 0.44);
  const center = samplePixel(buf, 128, 40);
  assert.equal(center.r, 128);
  assert.equal(center.g, 128);
  assert.equal(center.a, 255);

  const topRim = samplePixel(buf, 128, 2);
  const bottomRim = samplePixel(buf, 128, 77);
  assert.ok(topRim.g > 180, `Expected strong downward Y refraction at top rim, got ${topRim.g}`);
  assert.ok(bottomRim.g < 76, `Expected strong upward Y refraction at bottom rim, got ${bottomRim.g}`);

  const leftRim = samplePixel(buf, 2, 40);
  const rightRim = samplePixel(buf, 253, 40);
  assert.ok(leftRim.r > 180, `Expected strong X refraction at left cap, got ${leftRim.r}`);
  assert.ok(rightRim.r < 76, `Expected strong X refraction at right cap, got ${rightRim.r}`);
});

test('buildCrystalPrismBuffer differs from smooth liquid capsule with faceted interior micro-refraction', () => {
  const liquid = buildLiquidCapsuleBuffer(256, 80, 0.44);
  const prism = buildCrystalPrismBuffer(256, 80);
  let diffCount = 0;
  for (let i = 0; i < liquid.data.length; i += 4) {
    if (Math.abs(liquid.data[i] - prism.data[i]) > 6 || Math.abs(liquid.data[i + 1] - prism.data[i + 1]) > 6) {
      diffCount++;
    }
  }
  assert.ok(diffCount > 1500, `Expected crystal prism map to differ strongly from liquid map, got ${diffCount} px`);
});

test('buildAuroraWaveBuffer produces distinct wave-modulated refraction along the rim', () => {
  const liquid = buildLiquidCapsuleBuffer(256, 80, 0.44);
  const aurora = buildAuroraWaveBuffer(256, 80);
  const center = samplePixel(aurora, 128, 40);
  assert.equal(center.a, 255);
  let diffCount = 0;
  for (let i = 0; i < liquid.data.length; i += 4) {
    if (Math.abs(liquid.data[i] - aurora.data[i]) > 6 || Math.abs(liquid.data[i + 1] - aurora.data[i + 1]) > 6) {
      diffCount++;
    }
  }
  assert.ok(diffCount > 1500, `Expected aurora wave map to differ strongly from liquid map, got ${diffCount} px`);
});
