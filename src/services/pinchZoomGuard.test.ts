import assert from 'node:assert/strict';
import test from 'node:test';
import {
  shouldPreventBrowserPinchZoom,
  shouldPreventBrowserWheelZoom,
} from './pinchZoomGuard.ts';

test('shouldPreventBrowserPinchZoom blocks only multi-touch gestures', () => {
  assert.equal(shouldPreventBrowserPinchZoom({ touchCount: 0 }), false);
  assert.equal(shouldPreventBrowserPinchZoom({ touchCount: 1 }), false);
  assert.equal(shouldPreventBrowserPinchZoom({ touchCount: 2 }), true);
  assert.equal(shouldPreventBrowserPinchZoom({ touchCount: 3 }), true);
});

test('shouldPreventBrowserPinchZoom also blocks pinch on editable targets', () => {
  assert.equal(
    shouldPreventBrowserPinchZoom({ touchCount: 2, isEditableTarget: true }),
    true
  );
  assert.equal(
    shouldPreventBrowserPinchZoom({ touchCount: 1, isEditableTarget: true }),
    false
  );
});

test('shouldPreventBrowserWheelZoom blocks Ctrl/Cmd wheel zoom only', () => {
  assert.equal(shouldPreventBrowserWheelZoom(false), false);
  assert.equal(shouldPreventBrowserWheelZoom(true), true);
});
