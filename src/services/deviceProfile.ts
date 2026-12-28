import type { GlassIntensity, WallpaperResolution } from '../types/library';

export interface DeviceProfile {
  memoryGb: number | null;
  cpuCores: number | null;
  tier: 'low' | 'balanced' | 'high';
}

export interface DeviceRecommendedDefaults {
  simpleMode: boolean;
  wallpaperResolution: WallpaperResolution;
  glassIntensity: GlassIntensity;
  pdfMaxCanvasDim: number;
  pdfRenderConcurrency: number;
  pdfDprCap: number;
}

/**
 * Classifies hardware capability from browser-exposed RAM & core hints.
 * NOTE: The W3C `navigator.deviceMemory` spec caps reported values at `8` on
 * Chrome/Samsung Internet/Edge (so 8 GB, 12 GB S24 Ultra, and 16+ GB devices all report `8`).
 * Therefore only genuinely constrained devices (`<= 4 GB` or `<= 6 GB`) default to Simple Mode,
 * while `>= 8 GB` devices get full Liquid Glass mode out of the box.
 */
export function classifyDeviceProfile(
  memoryGb: number | null | undefined,
  cpuCores: number | null | undefined
): DeviceProfile {
  const mem = typeof memoryGb === 'number' && Number.isFinite(memoryGb) && memoryGb > 0 ? memoryGb : null;
  const cores = typeof cpuCores === 'number' && Number.isFinite(cpuCores) && cpuCores > 0 ? cpuCores : null;

  if (mem !== null) {
    if (mem <= 4) return { memoryGb: mem, cpuCores: cores, tier: 'low' };
    if (mem < 8) return { memoryGb: mem, cpuCores: cores, tier: 'balanced' };
    return { memoryGb: mem, cpuCores: cores, tier: 'high' };
  }

  if (cores !== null) {
    if (cores <= 4) return { memoryGb: null, cpuCores: cores, tier: 'low' };
    if (cores <= 6) return { memoryGb: null, cpuCores: cores, tier: 'balanced' };
    return { memoryGb: null, cpuCores: cores, tier: 'high' };
  }

  return { memoryGb: null, cpuCores: null, tier: 'high' };
}

export function formatDeviceMemoryLabel(memoryGb: number | null, isHe: boolean): string {
  if (memoryGb === null) return '';
  if (memoryGb >= 8) {
    return isHe ? '8GB+ RAM (מקסימום דיווח דפדפן)' : '8GB+ RAM (browser cap)';
  }
  return `${memoryGb}GB RAM`;
}

export function detectDeviceProfile(): DeviceProfile {
  if (typeof navigator === 'undefined') {
    return { memoryGb: null, cpuCores: null, tier: 'high' };
  }
  const nav = navigator as Navigator & { deviceMemory?: number };
  return classifyDeviceProfile(nav.deviceMemory, nav.hardwareConcurrency);
}

export function getRecommendedDefaults(profile: DeviceProfile): DeviceRecommendedDefaults {
  if (profile.tier === 'low') {
    return {
      simpleMode: true,
      wallpaperResolution: '720p',
      glassIntensity: 'clear',
      pdfMaxCanvasDim: 1500,
      pdfRenderConcurrency: 1,
      pdfDprCap: 1.5,
    };
  }
  if (profile.tier === 'balanced') {
    return {
      simpleMode: true,
      wallpaperResolution: '720p',
      glassIntensity: 'subtle',
      pdfMaxCanvasDim: 1850,
      pdfRenderConcurrency: 2,
      pdfDprCap: 1.75,
    };
  }
  return {
    simpleMode: false,
    wallpaperResolution: '1080p',
    glassIntensity: 'balanced',
    pdfMaxCanvasDim: 2200,
    pdfRenderConcurrency: 3,
    pdfDprCap: 2,
  };
}

let cachedLimits: DeviceRecommendedDefaults | null = null;

export function getPdfPerformanceLimits(): {
  maxCanvasDim: number;
  concurrency: number;
  dprCap: number;
} {
  if (!cachedLimits) {
    cachedLimits = getRecommendedDefaults(detectDeviceProfile());
  }
  return {
    maxCanvasDim: cachedLimits.pdfMaxCanvasDim,
    concurrency: cachedLimits.pdfRenderConcurrency,
    dprCap: cachedLimits.pdfDprCap,
  };
}
