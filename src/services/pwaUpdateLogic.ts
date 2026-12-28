export type PWAUpdateStatus =
  | 'idle'
  | 'checking'
  | 'up-to-date'
  | 'update-available'
  | 'applying'
  | 'offline'
  | 'unsupported'
  | 'error';

export interface PWAUpdateState {
  status: PWAUpdateStatus;
  needRefresh: boolean;
  offlineReady: boolean;
  bannerDismissed: boolean;
  lastCheckedAt: number | null;
  errorMessage: string | null;
}

export const INITIAL_PWA_UPDATE_STATE: PWAUpdateState = {
  status: 'idle',
  needRefresh: false,
  offlineReady: false,
  bannerDismissed: false,
  lastCheckedAt: null,
  errorMessage: null,
};

export const PWA_AUTO_CHECK_INTERVAL_MS = 30 * 60 * 1000; // 30 minutes
export const PWA_VISIBILITY_THROTTLE_MS = 60 * 1000; // 1 minute

export type PWAUpdateEvent =
  | { type: 'CHECK_START' }
  | { type: 'UPDATE_FOUND' }
  | { type: 'UP_TO_DATE'; at: number }
  | { type: 'OFFLINE_READY' }
  | { type: 'OFFLINE'; at: number }
  | { type: 'UNSUPPORTED' }
  | { type: 'CHECK_ERROR'; message: string; at: number }
  | { type: 'APPLY_START' }
  | { type: 'DISMISS_BANNER' }
  | { type: 'SHOW_BANNER' };

/**
 * Pure state machine governing in-app PWA / WebAPK update flow.
 */
export function reducePWAUpdateState(
  state: PWAUpdateState,
  event: PWAUpdateEvent
): PWAUpdateState {
  switch (event.type) {
    case 'CHECK_START':
      return {
        ...state,
        status: state.needRefresh ? 'update-available' : 'checking',
        errorMessage: null,
      };
    case 'UPDATE_FOUND':
      return {
        ...state,
        status: 'update-available',
        needRefresh: true,
        bannerDismissed: false,
        errorMessage: null,
      };
    case 'UP_TO_DATE':
      return {
        ...state,
        // Never clear an already waiting update when another check completes
        status: state.needRefresh ? 'update-available' : 'up-to-date',
        lastCheckedAt: event.at,
        errorMessage: null,
      };
    case 'OFFLINE_READY':
      return {
        ...state,
        offlineReady: true,
      };
    case 'OFFLINE':
      return {
        ...state,
        status: state.needRefresh ? 'update-available' : 'offline',
        lastCheckedAt: event.at,
      };
    case 'UNSUPPORTED':
      return {
        ...state,
        status: 'unsupported',
        errorMessage: null,
      };
    case 'CHECK_ERROR':
      return {
        ...state,
        status: state.needRefresh ? 'update-available' : 'error',
        lastCheckedAt: event.at,
        errorMessage: event.message,
      };
    case 'APPLY_START':
      return {
        ...state,
        status: 'applying',
      };
    case 'DISMISS_BANNER':
      return {
        ...state,
        bannerDismissed: true,
      };
    case 'SHOW_BANNER':
      return {
        ...state,
        bannerDismissed: false,
      };
    default:
      return state;
  }
}

/**
 * Determines whether an automatic check should run when the user brings the app
 * back to the foreground or reconnects online.
 */
export function shouldAutoCheckForUpdate(options: {
  isOnline: boolean;
  isBusy: boolean;
  needRefresh: boolean;
  lastCheckedAt: number | null;
  now: number;
  minIntervalMs?: number;
}): boolean {
  if (!options.isOnline || options.isBusy || options.needRefresh) return false;
  if (options.lastCheckedAt === null) return true;
  const minInterval = options.minIntervalMs ?? PWA_VISIBILITY_THROTTLE_MS;
  return options.now - options.lastCheckedAt >= minInterval;
}

/**
 * Formats the last-checked timestamp into a concise localized time string.
 */
export function formatLastCheckedLabel(
  lastCheckedAt: number | null,
  language: 'he' | 'en'
): string | null {
  if (lastCheckedAt === null || !Number.isFinite(lastCheckedAt)) return null;
  const d = new Date(lastCheckedAt);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return language === 'he' ? `נבדק ב-${hh}:${mm}` : `Checked at ${hh}:${mm}`;
}

/**
 * Identifies Cache Storage buckets that belong to the app shell / precache
 * (never touching user IndexedDB databases such as DafLibraryDB).
 */
export function isAppShellCacheName(name: string): boolean {
  const lower = name.toLowerCase();
  return (
    lower.includes('workbox') ||
    lower.includes('precache') ||
    lower.includes('runtime') ||
    lower.includes('atlas')
  );
}
