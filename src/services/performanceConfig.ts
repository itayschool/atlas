import type {
  PdfPageGap,
  PdfPageRadius,
  PdfPageShadow,
  PdfSharpness,
  PerformanceMode,
} from '../types/library';

export const PAGE_GAP_PX_MAP: Record<PdfPageGap, number> = {
  tight: 8,
  normal: 16,
  airy: 28,
};

export const PAGE_RADIUS_PX_MAP: Record<PdfPageRadius, number> = {
  sharp: 0,
  subtle: 4,
  rounded: 12,
};

export const PAGE_SHADOW_CSS_MAP: Record<PdfPageShadow, string> = {
  none: 'none',
  soft: '0 2px 10px -2px rgba(15, 23, 42, 0.14)',
  deep: '0 14px 32px -10px rgba(15, 23, 42, 0.34), 0 4px 10px -2px rgba(15, 23, 42, 0.14)',
};

export interface EffectivePdfRenderLimits {
  maxCanvasDim: number;
  concurrency: number;
  dprCap: number;
  overscan: number;
}

export function resolveEffectivePerformanceMode(
  mode: PerformanceMode | undefined,
  isTouchDevice: boolean
): PerformanceMode {
  if (mode === 'quality' || mode === 'balanced' || mode === 'battery') {
    return mode;
  }
  return isTouchDevice ? 'balanced' : 'quality';
}

export function shouldEnableSvgRefraction(params: {
  glassType: 'liquid' | 'frosted';
  liquidGlassEnabled: boolean;
  simpleMode: boolean;
  performanceMode: PerformanceMode;
  isTouchDevice: boolean;
}): boolean {
  if (params.simpleMode || !params.liquidGlassEnabled || params.glassType !== 'liquid') {
    return false;
  }
  // Keep authentic underwater SVG refraction active in both Quality & Balanced modes;
  // only Battery mode disables it for maximum thermal/power savings.
  if (params.performanceMode === 'battery') return false;
  return true;
}

export function computeEffectiveBlurPx(
  rawBlurPx: number,
  performanceMode: PerformanceMode,
  isTouchDevice: boolean
): number {
  const safe = Number.isFinite(rawBlurPx) ? Math.max(0, Math.min(40, rawBlurPx)) : 16;
  if (performanceMode === 'battery') {
    return Math.min(safe, 4);
  }
  if (performanceMode === 'balanced') {
    return Math.min(safe, isTouchDevice ? 10 : 14);
  }
  return isTouchDevice ? Math.min(safe, 18) : safe;
}

export function computeEffectivePdfRenderLimits(params: {
  tier: 'low' | 'balanced' | 'high';
  performanceMode: PerformanceMode;
  sharpness: PdfSharpness;
  isTouchDevice?: boolean;
}): EffectivePdfRenderLimits {
  const base =
    params.tier === 'low'
      ? { maxCanvasDim: 1500, concurrency: 1, dprCap: 1.5, overscan: 1 }
      : params.tier === 'balanced'
        ? { maxCanvasDim: 1850, concurrency: 2, dprCap: 1.75, overscan: 1 }
        : { maxCanvasDim: 2200, concurrency: 3, dprCap: 2.0, overscan: 2 };

  let maxCanvasDim = base.maxCanvasDim;
  let concurrency = base.concurrency;
  let dprCap = base.dprCap;
  let overscan = base.overscan;

  if (params.performanceMode === 'battery') {
    maxCanvasDim = Math.min(maxCanvasDim, 1400);
    concurrency = 1;
    dprCap = Math.min(dprCap, 1.25);
    overscan = 0;
  } else if (params.performanceMode === 'balanced') {
    maxCanvasDim = Math.min(maxCanvasDim, params.isTouchDevice ? 1750 : 2000);
    concurrency = Math.min(concurrency, 2);
    dprCap = Math.min(dprCap, params.isTouchDevice ? 1.6 : 1.85);
    overscan = 1;
  }

  if (params.sharpness === 'saver') {
    maxCanvasDim = Math.min(maxCanvasDim, 1380);
    dprCap = Math.min(dprCap, 1.25);
  } else if (params.sharpness === 'sharp') {
    maxCanvasDim = Math.max(maxCanvasDim, params.performanceMode === 'battery' ? 1800 : 2600);
    dprCap = Math.max(dprCap, params.performanceMode === 'battery' ? 1.5 : 2.35);
  }

  return { maxCanvasDim, concurrency, dprCap, overscan };
}

export function isProbablyTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(
    window.matchMedia?.('(pointer: coarse)').matches ||
      (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1)
  );
}
