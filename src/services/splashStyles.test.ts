import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SPLASH_STYLE,
  SPLASH_STYLES,
  getSplashStyleOption,
  resolveSplashStyleId,
} from './splashStyles';

test('SPLASH_STYLES contains unique ids and localized labels', () => {
  const ids = new Set<string>();
  for (const style of SPLASH_STYLES) {
    assert.ok(!ids.has(style.id), `duplicate splash id: ${style.id}`);
    ids.add(style.id);
    assert.ok(style.labelEn.length > 0);
    assert.ok(style.labelHe.length > 0);
    assert.ok(style.descEn.length > 0);
    assert.ok(style.descHe.length > 0);
  }
  assert.ok(SPLASH_STYLES.length >= 6);
});

test('resolveSplashStyleId falls back safely on invalid values', () => {
  assert.equal(DEFAULT_SPLASH_STYLE, 'emblem-snap');
  assert.equal(resolveSplashStyleId(undefined), 'emblem-snap');
  assert.equal(resolveSplashStyleId('orbit-ring'), 'orbit-ring');
  assert.equal(resolveSplashStyleId('nonexistent'), DEFAULT_SPLASH_STYLE);
  assert.equal(resolveSplashStyleId(null), DEFAULT_SPLASH_STYLE);
  assert.equal(getSplashStyleOption('minimal-fade').id, 'minimal-fade');
});
