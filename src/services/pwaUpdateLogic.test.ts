import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  INITIAL_PWA_UPDATE_STATE,
  formatLastCheckedLabel,
  isAppShellCacheName,
  reducePWAUpdateState,
  shouldAutoCheckForUpdate,
} from './pwaUpdateLogic';

test('reducePWAUpdateState transitions cleanly through check, update-available, dismiss, and apply', () => {
  let state = INITIAL_PWA_UPDATE_STATE;
  state = reducePWAUpdateState(state, { type: 'CHECK_START' });
  assert.equal(state.status, 'checking');

  state = reducePWAUpdateState(state, { type: 'UP_TO_DATE', at: 1000 });
  assert.equal(state.status, 'up-to-date');
  assert.equal(state.lastCheckedAt, 1000);

  state = reducePWAUpdateState(state, { type: 'UPDATE_FOUND' });
  assert.equal(state.status, 'update-available');
  assert.equal(state.needRefresh, true);
  assert.equal(state.bannerDismissed, false);

  // Subsequent up-to-date check must NOT erase a waiting update
  state = reducePWAUpdateState(state, { type: 'UP_TO_DATE', at: 2000 });
  assert.equal(state.status, 'update-available');
  assert.equal(state.needRefresh, true);
  assert.equal(state.lastCheckedAt, 2000);

  // Dismissing hides banner while keeping update ready for Settings
  state = reducePWAUpdateState(state, { type: 'DISMISS_BANNER' });
  assert.equal(state.bannerDismissed, true);
  assert.equal(state.needRefresh, true);

  // Applying switches to applying state
  state = reducePWAUpdateState(state, { type: 'APPLY_START' });
  assert.equal(state.status, 'applying');
});

test('reducePWAUpdateState preserves update-available state across offline and error events', () => {
  let state = reducePWAUpdateState(INITIAL_PWA_UPDATE_STATE, { type: 'UPDATE_FOUND' });
  state = reducePWAUpdateState(state, { type: 'OFFLINE', at: 500 });
  assert.equal(state.status, 'update-available');
  state = reducePWAUpdateState(state, { type: 'CHECK_ERROR', message: 'boom', at: 600 });
  assert.equal(state.status, 'update-available');

  let clean = reducePWAUpdateState(INITIAL_PWA_UPDATE_STATE, { type: 'CHECK_ERROR', message: 'network', at: 700 });
  assert.equal(clean.status, 'error');
  assert.equal(clean.errorMessage, 'network');
});

test('shouldAutoCheckForUpdate respects online, busy, waiting update, and throttle window', () => {
  assert.equal(
    shouldAutoCheckForUpdate({ isOnline: true, isBusy: false, needRefresh: false, lastCheckedAt: null, now: 1000 }),
    true
  );
  assert.equal(
    shouldAutoCheckForUpdate({ isOnline: false, isBusy: false, needRefresh: false, lastCheckedAt: null, now: 1000 }),
    false
  );
  assert.equal(
    shouldAutoCheckForUpdate({ isOnline: true, isBusy: true, needRefresh: false, lastCheckedAt: null, now: 1000 }),
    false
  );
  assert.equal(
    shouldAutoCheckForUpdate({ isOnline: true, isBusy: false, needRefresh: true, lastCheckedAt: null, now: 1000 }),
    false
  );
  assert.equal(
    shouldAutoCheckForUpdate({
      isOnline: true,
      isBusy: false,
      needRefresh: false,
      lastCheckedAt: 1000,
      now: 30_000,
      minIntervalMs: 60_000,
    }),
    false
  );
  assert.equal(
    shouldAutoCheckForUpdate({
      isOnline: true,
      isBusy: false,
      needRefresh: false,
      lastCheckedAt: 1000,
      now: 70_000,
      minIntervalMs: 60_000,
    }),
    true
  );
});

test('formatLastCheckedLabel formats Hebrew and English timestamps cleanly', () => {
  assert.equal(formatLastCheckedLabel(null, 'he'), null);
  const sample = new Date(2026, 0, 1, 9, 5).getTime();
  assert.equal(formatLastCheckedLabel(sample, 'he'), 'נבדק ב-09:05');
  assert.equal(formatLastCheckedLabel(sample, 'en'), 'Checked at 09:05');
});

test('isAppShellCacheName matches workbox/precache buckets without matching unrelated caches', () => {
  assert.equal(isAppShellCacheName('workbox-precache-v2-https://example.com/'), true);
  assert.equal(isAppShellCacheName('workbox-runtime'), true);
  assert.equal(isAppShellCacheName('wallpapers-res-cache'), false);
  assert.equal(isAppShellCacheName('google-fonts-cache'), false);
});
