import { registerSW } from 'virtual:pwa-register';
import {
  INITIAL_PWA_UPDATE_STATE,
  PWA_AUTO_CHECK_INTERVAL_MS,
  isAppShellCacheName,
  reducePWAUpdateState,
  shouldAutoCheckForUpdate,
  type PWAUpdateEvent,
  type PWAUpdateState,
} from './pwaUpdateLogic';

const listeners = new Set<() => void>();
let initialized = false;
let state: PWAUpdateState = INITIAL_PWA_UPDATE_STATE;
let registrationRef: ServiceWorkerRegistration | null = null;
let updateSWFn: ((reloadPage?: boolean) => Promise<void>) | null = null;
let periodicTimer: number | null = null;

function dispatch(event: PWAUpdateEvent) {
  state = reducePWAUpdateState(state, event);
  listeners.forEach((fn) => fn());
}

/**
 * Waits briefly for a newly discovered installing service worker to finish downloading
 * and move into the `waiting` state so `needRefresh` triggers right after a manual check.
 */
async function waitForInstallingWorker(reg: ServiceWorkerRegistration): Promise<boolean> {
  if (reg.waiting) return true;
  const worker = reg.installing;
  if (!worker) return false;

  return new Promise<boolean>((resolve) => {
    const timeout = window.setTimeout(() => {
      worker.removeEventListener('statechange', onChange);
      resolve(Boolean(reg.waiting));
    }, 8000);

    const onChange = () => {
      if (worker.state === 'installed') {
        window.clearTimeout(timeout);
        worker.removeEventListener('statechange', onChange);
        resolve(Boolean(navigator.serviceWorker.controller));
      } else if (worker.state === 'redundant') {
        window.clearTimeout(timeout);
        worker.removeEventListener('statechange', onChange);
        resolve(false);
      }
    };
    worker.addEventListener('statechange', onChange);
  });
}

/**
 * Registers the Service Worker in prompt mode and automatically checks for updates
 * on startup, on visibility return, on reconnect, and every 30 minutes.
 */
export function initPWAUpdateCapture(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  if (!('serviceWorker' in navigator)) {
    dispatch({ type: 'UNSUPPORTED' });
    return;
  }

  updateSWFn = registerSW({
    immediate: true,
    onNeedRefresh() {
      dispatch({ type: 'UPDATE_FOUND' });
    },
    onOfflineReady() {
      dispatch({ type: 'OFFLINE_READY' });
    },
    onRegisteredSW(_swUrl, registration) {
      if (registration) {
        registrationRef = registration;
        if (registration.waiting && navigator.serviceWorker.controller) {
          dispatch({ type: 'UPDATE_FOUND' });
        }
      }
    },
    onRegisterError(err) {
      const msg = err instanceof Error ? err.message : String(err);
      dispatch({ type: 'CHECK_ERROR', message: msg, at: Date.now() });
    },
  });

  // Also capture an existing registration if the app booted while an update was already waiting
  navigator.serviceWorker
    .getRegistration()
    .then((reg) => {
      if (!reg) return;
      registrationRef = reg;
      if (reg.waiting && navigator.serviceWorker.controller) {
        dispatch({ type: 'UPDATE_FOUND' });
      }
    })
    .catch(() => undefined);

  const maybeAutoCheck = () => {
    if (
      shouldAutoCheckForUpdate({
        isOnline: navigator.onLine,
        isBusy: state.status === 'checking' || state.status === 'applying',
        needRefresh: state.needRefresh,
        lastCheckedAt: state.lastCheckedAt,
        now: Date.now(),
      })
    ) {
      void checkForPWAUpdate();
    }
  };

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      maybeAutoCheck();
    }
  });

  window.addEventListener('online', () => {
    maybeAutoCheck();
  });

  periodicTimer = window.setInterval(() => {
    maybeAutoCheck();
  }, PWA_AUTO_CHECK_INTERVAL_MS);

  // Clean up interval on hot module unload (if ever present)
  if (typeof import.meta !== 'undefined' && (import.meta as unknown as { hot?: { dispose: (fn: () => void) => void } }).hot) {
    (import.meta as unknown as { hot: { dispose: (fn: () => void) => void } }).hot.dispose(() => {
      if (periodicTimer !== null) {
        window.clearInterval(periodicTimer);
        periodicTimer = null;
      }
    });
  }
}

export function getPWAUpdateSnapshot(): PWAUpdateState {
  return state;
}

export function subscribePWAUpdate(listener: () => void): () => void {
  initPWAUpdateCapture();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Actively queries the server for a newer Service Worker / app bundle without uninstalling
 * the WebAPK or clearing any user books, highlights, notes, or settings.
 */
export async function checkForPWAUpdate(): Promise<'update-available' | 'up-to-date' | 'offline' | 'unsupported' | 'error'> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    dispatch({ type: 'UNSUPPORTED' });
    return 'unsupported';
  }
  if (!navigator.onLine) {
    dispatch({ type: 'OFFLINE', at: Date.now() });
    return 'offline';
  }

  dispatch({ type: 'CHECK_START' });

  try {
    const reg = registrationRef ?? (await navigator.serviceWorker.getRegistration()) ?? null;
    if (!reg) {
      dispatch({ type: 'UP_TO_DATE', at: Date.now() });
      return 'up-to-date';
    }
    registrationRef = reg;

    if (reg.waiting && navigator.serviceWorker.controller) {
      dispatch({ type: 'UPDATE_FOUND' });
      return 'update-available';
    }

    await reg.update();

    if (reg.waiting && navigator.serviceWorker.controller) {
      dispatch({ type: 'UPDATE_FOUND' });
      return 'update-available';
    }

    if (reg.installing) {
      const found = await waitForInstallingWorker(reg);
      if (found) {
        dispatch({ type: 'UPDATE_FOUND' });
        return 'update-available';
      }
    }

    dispatch({ type: 'UP_TO_DATE', at: Date.now() });
    return 'up-to-date';
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    dispatch({ type: 'CHECK_ERROR', message, at: Date.now() });
    return 'error';
  }
}

/**
 * Activates the downloaded waiting Service Worker and reloads the app shell in place.
 * IndexedDB user library data is completely untouched.
 */
export async function applyPWAUpdate(): Promise<void> {
  dispatch({ type: 'APPLY_START' });

  try {
    if (updateSWFn) {
      await updateSWFn(true);
      return;
    }

    const reg = registrationRef ?? (await navigator.serviceWorker?.getRegistration?.()) ?? null;
    if (reg?.waiting) {
      await new Promise<void>((resolve) => {
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          window.location.reload();
          resolve();
        };
        navigator.serviceWorker.addEventListener('controllerchange', finish, { once: true });
        reg.waiting?.postMessage({ type: 'SKIP_WAITING' });
        window.setTimeout(finish, 2500);
      });
      return;
    }
  } catch {
    // Fall through to reload if direct SW activation throws
  }

  window.location.reload();
}

export function dismissPWAUpdateBanner(): void {
  dispatch({ type: 'DISMISS_BANNER' });
}

/**
 * Clears cached app-shell assets (NEVER touches IndexedDB books, notes, highlights, or wallpapers)
 * and reloads from the network so an installed WebAPK can always pull the latest build immediately.
 */
export async function forceRefreshAppShell(): Promise<void> {
  dispatch({ type: 'APPLY_START' });

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.update().catch(() => undefined);
        if (reg.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
      }
    }
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => isAppShellCacheName(k)).map((k) => caches.delete(k))
      );
    }
  } catch {
    // Still reload even if Cache Storage cleanup fails
  }

  window.location.reload();
}
