import type { ZoomMode } from '../components/reader/PdfVirtualCanvas';

export interface SavedReferenceState {
  page: number;
  zoomMode: ZoomMode;
  customScale: number;
  webZoom: number;
  updatedAt: number;
}

export const REFERENCE_STATE_STORAGE_KEY = 'atlas_reference_state_v1';
const MAX_SAVED_KEYS = 40;

export const DEFAULT_REFERENCE_STATE: SavedReferenceState = {
  page: 1,
  zoomMode: 'fit-width',
  customScale: 1,
  webZoom: 1,
  updatedAt: 0,
};

export function clampHelperPage(value: unknown, maxPages?: number): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? Math.floor(value) : 1;
  const clampedMin = Math.max(1, n);
  if (typeof maxPages === 'number' && Number.isFinite(maxPages) && maxPages >= 1) {
    return Math.min(Math.floor(maxPages), clampedMin);
  }
  return clampedMin;
}

export const MIN_PDF_SCALE = 0.2;
export const MAX_PDF_SCALE = 5.0;
export const MIN_WEB_ZOOM = 0.35;
export const MAX_WEB_ZOOM = 3.5;

export function clampHelperScale(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 1;
  return Number(Math.max(MIN_PDF_SCALE, Math.min(MAX_PDF_SCALE, value)).toFixed(3));
}

export function clampWebZoom(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 1;
  return Number(Math.max(MIN_WEB_ZOOM, Math.min(MAX_WEB_ZOOM, value)).toFixed(2));
}

export function stepWebZoom(current: number, delta: number): number {
  return clampWebZoom(current + delta);
}

export function buildReferenceKey(params: {
  kind: 'builtin' | 'book' | 'tiktek' | 'web';
  catalogId?: string;
  bookId?: number;
  url?: string;
}): string {
  if (params.kind === 'builtin' && params.catalogId) {
    return `builtin:${params.catalogId}`;
  }
  if (params.kind === 'book' && typeof params.bookId === 'number') {
    return `book:${params.bookId}`;
  }
  if (params.kind === 'tiktek') {
    return 'web:tiktek';
  }
  if (params.url) {
    // Normalize relative/full builtin URLs so formulas.pdf shares state between modal and split pane
    const lower = params.url.toLowerCase();
    if (lower.includes('formulas.pdf')) return 'builtin:BUILTIN_FORMULAS';
    if (lower.includes('geometry.pdf')) return 'builtin:BUILTIN_GEOMETRY';
    return `url:${params.url.slice(0, 140)}`;
  }
  return 'default';
}

export function parseReferenceStateMap(raw: string | null): Record<string, SavedReferenceState> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, SavedReferenceState> = {};
    for (const [key, val] of Object.entries(parsed as Record<string, unknown>)) {
      if (!val || typeof val !== 'object') continue;
      const rec = val as Partial<SavedReferenceState>;
      const zoomMode: ZoomMode =
        rec.zoomMode === 'fit-page' || rec.zoomMode === 'custom' ? rec.zoomMode : 'fit-width';
      out[key] = {
        page: clampHelperPage(rec.page),
        zoomMode,
        customScale: clampHelperScale(rec.customScale),
        webZoom: clampWebZoom(rec.webZoom),
        updatedAt: typeof rec.updatedAt === 'number' && Number.isFinite(rec.updatedAt) ? rec.updatedAt : 0,
      };
    }
    return out;
  } catch {
    return {};
  }
}

export function pruneReferenceStateMap(
  map: Record<string, SavedReferenceState>,
  maxEntries = MAX_SAVED_KEYS
): Record<string, SavedReferenceState> {
  const entries = Object.entries(map);
  if (entries.length <= maxEntries) return map;
  entries.sort((a, b) => b[1].updatedAt - a[1].updatedAt);
  return Object.fromEntries(entries.slice(0, maxEntries));
}

export function loadReferenceState(key: string): SavedReferenceState {
  if (typeof window === 'undefined') return { ...DEFAULT_REFERENCE_STATE };
  try {
    const map = parseReferenceStateMap(window.localStorage.getItem(REFERENCE_STATE_STORAGE_KEY));
    const found = map[key];
    return found ? { ...found } : { ...DEFAULT_REFERENCE_STATE };
  } catch {
    return { ...DEFAULT_REFERENCE_STATE };
  }
}

export function saveReferenceState(
  key: string,
  patch: Partial<Omit<SavedReferenceState, 'updatedAt'>>
): SavedReferenceState {
  const current = loadReferenceState(key);
  const next: SavedReferenceState = {
    page: patch.page !== undefined ? clampHelperPage(patch.page) : current.page,
    zoomMode:
      patch.zoomMode === 'fit-width' || patch.zoomMode === 'fit-page' || patch.zoomMode === 'custom'
        ? patch.zoomMode
        : current.zoomMode,
    customScale:
      patch.customScale !== undefined ? clampHelperScale(patch.customScale) : current.customScale,
    webZoom: patch.webZoom !== undefined ? clampWebZoom(patch.webZoom) : current.webZoom,
    updatedAt: Date.now(),
  };

  if (typeof window !== 'undefined') {
    try {
      const map = parseReferenceStateMap(window.localStorage.getItem(REFERENCE_STATE_STORAGE_KEY));
      map[key] = next;
      const pruned = pruneReferenceStateMap(map);
      window.localStorage.setItem(REFERENCE_STATE_STORAGE_KEY, JSON.stringify(pruned));
    } catch {
      // Ignore quota errors gracefully
    }
  }
  return next;
}
