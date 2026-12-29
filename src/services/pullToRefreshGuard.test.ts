import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shouldPreventPullToRefresh } from './pullToRefreshGuard';

test('shouldPreventPullToRefresh blocks only single-finger downward pull when at top', () => {
  // Classic pull-to-refresh at top of page -> block!
  assert.equal(
    shouldPreventPullToRefresh({
      touchCount: 1,
      startX: 200,
      startY: 180,
      currentX: 205,
      currentY: 260,
      allAncestorsAtTop: true,
      isEditableTarget: false,
    }),
    true
  );

  // Scrolling down into the page (finger moves UP, dy < 0) -> allow!
  assert.equal(
    shouldPreventPullToRefresh({
      touchCount: 1,
      startX: 200,
      startY: 300,
      currentX: 200,
      currentY: 180,
      allAncestorsAtTop: true,
      isEditableTarget: false,
    }),
    false
  );

  // Scrolling back up while NOT at top -> allow!
  assert.equal(
    shouldPreventPullToRefresh({
      touchCount: 1,
      startX: 200,
      startY: 180,
      currentX: 200,
      currentY: 260,
      allAncestorsAtTop: false,
      isEditableTarget: false,
    }),
    false
  );

  // Pinch zoom (2 fingers) -> allow!
  assert.equal(
    shouldPreventPullToRefresh({
      touchCount: 2,
      startX: 200,
      startY: 180,
      currentX: 200,
      currentY: 260,
      allAncestorsAtTop: true,
      isEditableTarget: false,
    }),
    false
  );

  // Horizontal swipe -> allow!
  assert.equal(
    shouldPreventPullToRefresh({
      touchCount: 1,
      startX: 100,
      startY: 200,
      currentX: 240,
      currentY: 215,
      allAncestorsAtTop: true,
      isEditableTarget: false,
    }),
    false
  );

  // Editable input/Docs editor -> allow!
  assert.equal(
    shouldPreventPullToRefresh({
      touchCount: 1,
      startX: 200,
      startY: 180,
      currentX: 200,
      currentY: 260,
      allAncestorsAtTop: true,
      isEditableTarget: true,
    }),
    false
  );
});
