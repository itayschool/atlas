export interface StorageLike {
  clear: () => void;
}

export interface CacheStorageLike {
  keys: () => Promise<string[]>;
  delete: (name: string) => Promise<boolean>;
}

export interface FactoryResetDeps {
  clearDatabase?: () => Promise<void>;
  deleteDatabase?: (name: string) => Promise<void>;
  localStorageRef?: StorageLike | null;
  sessionStorageRef?: StorageLike | null;
  cachesRef?: CacheStorageLike | null;
}

export const APP_DATABASE_NAMES = ['DafLibraryDB', 'JotItLibraryDB'] as const;

export const USER_CACHE_NAMES = [
  'wallpapers-res-cache',
  'wallpaper-thumbs-cache',
] as const;

function defaultDeleteIndexedDb(name: string): Promise<void> {
  if (typeof indexedDB === 'undefined') return Promise.resolve();
  return new Promise((resolve) => {
    try {
      const req = indexedDB.deleteDatabase(name);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
      req.onblocked = () => resolve();
    } catch {
      resolve();
    }
  });
}

/**
 * Completely wipes all user-created data, preferences, library books, annotations,
 * shelves, uploaded wallpapers, calculator memory, and cached wallpaper assets so the
 * next load behaves like a brand-new first visit.
 *
 * Preserves the Workbox app-shell precache so installed PWAs still open cleanly offline.
 */
export async function performFactoryReset(deps: FactoryResetDeps = {}): Promise<void> {
  // 1. Clear live Dexie tables first (if provided) so any open handles drop rows immediately
  if (deps.clearDatabase) {
    try {
      await deps.clearDatabase();
    } catch {
      // Continue deleting databases & storage even if a table clear fails
    }
  }

  // 2. Delete both current and legacy IndexedDB databases
  const deleteDb = deps.deleteDatabase ?? defaultDeleteIndexedDb;
  await Promise.allSettled(APP_DATABASE_NAMES.map((name) => deleteDb(name)));

  // 3. Clear all origin localStorage and sessionStorage keys
  const ls =
    deps.localStorageRef !== undefined
      ? deps.localStorageRef
      : typeof window !== 'undefined'
        ? window.localStorage
        : null;
  try {
    ls?.clear();
  } catch {
    // Ignore storage access errors in restricted contexts
  }

  const ss =
    deps.sessionStorageRef !== undefined
      ? deps.sessionStorageRef
      : typeof window !== 'undefined'
        ? window.sessionStorage
        : null;
  try {
    ss?.clear();
  } catch {
    // Ignore storage access errors in restricted contexts
  }

  // 4. Clear user wallpaper runtime caches without wiping the PWA app shell
  const cacheApi =
    deps.cachesRef !== undefined
      ? deps.cachesRef
      : typeof caches !== 'undefined'
        ? caches
        : null;
  if (cacheApi) {
    try {
      const keys = await cacheApi.keys();
      const userCacheSet = new Set<string>(USER_CACHE_NAMES);
      await Promise.allSettled(
        keys.filter((k) => userCacheSet.has(k)).map((k) => cacheApi.delete(k))
      );
    } catch {
      // Ignore cache API failures gracefully
    }
  }
}
