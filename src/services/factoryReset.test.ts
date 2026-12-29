import test from 'node:test';
import assert from 'node:assert/strict';
import { APP_DATABASE_NAMES, performFactoryReset } from './factoryReset';

test('performFactoryReset clears database, deletes current and legacy DBs, wipes storage, and clears only user caches', async () => {
  const events: string[] = [];
  const deletedDbs: string[] = [];
  const deletedCaches: string[] = [];

  await performFactoryReset({
    clearDatabase: async () => {
      events.push('clearDb');
    },
    deleteDatabase: async (name) => {
      deletedDbs.push(name);
      events.push(`deleteDb:${name}`);
    },
    localStorageRef: {
      clear: () => events.push('clearLocalStorage'),
    },
    sessionStorageRef: {
      clear: () => events.push('clearSessionStorage'),
    },
    cachesRef: {
      keys: async () => ['workbox-precache-v2-app', 'wallpapers-res-cache', 'wallpaper-thumbs-cache'],
      delete: async (name) => {
        deletedCaches.push(name);
        return true;
      },
    },
  });

  assert.equal(events[0], 'clearDb');
  assert.deepEqual(deletedDbs, [...APP_DATABASE_NAMES]);
  assert.ok(events.includes('clearLocalStorage'));
  assert.ok(events.includes('clearSessionStorage'));
  assert.deepEqual(deletedCaches, ['wallpapers-res-cache', 'wallpaper-thumbs-cache']);
});

test('performFactoryReset finishes gracefully even when database and cache APIs throw', async () => {
  let lsCleared = false;
  let ssCleared = false;

  await performFactoryReset({
    clearDatabase: async () => {
      throw new Error('DB locked');
    },
    deleteDatabase: async () => {
      throw new Error('Delete blocked');
    },
    localStorageRef: {
      clear: () => {
        lsCleared = true;
      },
    },
    sessionStorageRef: {
      clear: () => {
        ssCleared = true;
      },
    },
    cachesRef: {
      keys: async () => {
        throw new Error('Cache unavailable');
      },
      delete: async () => false,
    },
  });

  assert.equal(lsCleared, true);
  assert.equal(ssCleared, true);
});
