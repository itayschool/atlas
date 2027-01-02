import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PAGE_GAP_PX_MAP,
  PAGE_RADIUS_PX_MAP,
  computeEffectiveBlurPx,
  computeEffectivePdfRenderLimits,
  shouldEnableSvgRefraction,
} from './performanceConfig';

test('shouldEnableSvgRefraction keeps liquid refraction active on quality and balanced modes, off in battery mode', () => {
  assert.equal(
    shouldEnableSvgRefraction({
      glassType: 'liquid',
      liquidGlassEnabled: true,
      simpleMode: false,
      performanceMode: 'battery',
      isTouchDevice: false,
    }),
    false
  );
  assert.equal(
    shouldEnableSvgRefraction({
      glassType: 'liquid',
      liquidGlassEnabled: true,
      simpleMode: false,
      performanceMode: 'balanced',
      isTouchDevice: true,
    }),
    true
  );
  assert.equal(
    shouldEnableSvgRefraction({
      glassType: 'liquid',
      liquidGlassEnabled: true,
      simpleMode: false,
      performanceMode: 'quality',
      isTouchDevice: true,
    }),
    true
  );
  assert.equal(
    shouldEnableSvgRefraction({
      glassType: 'liquid',
      liquidGlassEnabled: true,
      simpleMode: false,
      performanceMode: 'balanced',
      isTouchDevice: false,
    }),
    true
  );
  assert.equal(
    shouldEnableSvgRefraction({
      glassType: 'frosted',
      liquidGlassEnabled: true,
      simpleMode: false,
      performanceMode: 'quality',
      isTouchDevice: false,
    }),
    false
  );
});

test('computeEffectiveBlurPx caps blur radius cleanly by performance mode', () => {
  assert.equal(computeEffectiveBlurPx(28, 'quality', false), 28);
  assert.equal(computeEffectiveBlurPx(28, 'quality', true), 18);
  assert.equal(computeEffectiveBlurPx(28, 'balanced', true), 10);
  assert.equal(computeEffectiveBlurPx(28, 'balanced', false), 14);
  assert.equal(computeEffectiveBlurPx(28, 'battery', false), 4);
  assert.equal(computeEffectiveBlurPx(-5, 'quality', false), 0);
});

test('computeEffectivePdfRenderLimits prevents oversized bitmaps in battery & balanced touch modes', () => {
  const battery = computeEffectivePdfRenderLimits({
    tier: 'high',
    performanceMode: 'battery',
    sharpness: 'auto',
    isTouchDevice: true,
  });
  assert.equal(battery.concurrency, 1);
  assert.equal(battery.overscan, 0);
  assert.equal(battery.dprCap, 1.25);
  assert.equal(battery.maxCanvasDim, 1400);

  const balancedTouch = computeEffectivePdfRenderLimits({
    tier: 'high',
    performanceMode: 'balanced',
    sharpness: 'auto',
    isTouchDevice: true,
  });
  assert.equal(balancedTouch.concurrency, 2);
  assert.equal(balancedTouch.overscan, 1);
  assert.equal(balancedTouch.dprCap, 1.6);
  assert.equal(balancedTouch.maxCanvasDim, 1750);

  const sharpQuality = computeEffectivePdfRenderLimits({
    tier: 'high',
    performanceMode: 'quality',
    sharpness: 'sharp',
    isTouchDevice: false,
  });
  assert.equal(sharpQuality.maxCanvasDim, 2600);
  assert.equal(sharpQuality.dprCap, 2.35);
});

test('page gap and corner radius maps are ordered monotonically', () => {
  assert.ok(PAGE_GAP_PX_MAP.tight < PAGE_GAP_PX_MAP.normal);
  assert.ok(PAGE_GAP_PX_MAP.normal < PAGE_GAP_PX_MAP.airy);
  assert.ok(PAGE_RADIUS_PX_MAP.sharp < PAGE_RADIUS_PX_MAP.subtle);
  assert.ok(PAGE_RADIUS_PX_MAP.subtle < PAGE_RADIUS_PX_MAP.rounded);
});
