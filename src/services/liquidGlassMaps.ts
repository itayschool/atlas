/**
 * Generates physically inspired Signed Distance Field (SDF) displacement maps
 * for Chromium's `backdrop-filter: url(#liquid-glass-refraction)` and
 * `#liquid-glass-prism` SVG filters.
 *
 * Red channel encodes X displacement (128 = neutral).
 * Green channel encodes Y displacement (128 = neutral).
 */

export interface DisplacementBuffer {
  width: number;
  height: number;
  /** RGBA byte array (length = width * height * 4) */
  data: Uint8ClampedArray;
}

function clampByte(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}

/**
 * Rounded-box SDF (exact distance to pill/capsule contour; negative inside).
 */
function roundedRectSdf(
  px: number,
  py: number,
  halfW: number,
  halfH: number,
  radius: number
): number {
  const qx = Math.abs(px) - (halfW - radius);
  const qy = Math.abs(py) - (halfH - radius);
  const outX = Math.max(qx, 0);
  const outY = Math.max(qy, 0);
  return Math.hypot(outX, outY) + Math.min(Math.max(qx, qy), 0) - radius;
}

/**
 * Squircle/convex bezel profile derivative (Apple Liquid Glass-like smooth rim).
 * dNorm in [0, 1] where 0 = outer edge, 1 = inner flat center.
 * Returns slope magnitude in [0, 1] peaking sharply near the outer rim.
 */
function squircleRimSlope(dNorm: number): number {
  const t = Math.max(0, Math.min(1, dNorm));
  // Smooth convex profile: steepest at outer rim, smoothly approaches 0 inward
  const inv = 1 - t;
  return Math.pow(inv, 1.85);
}

/**
 * Computes a smooth Snell's Law capsule/pill lens displacement map.
 * - Center is exact neutral gray (128, 128) so interior text stays crisp.
 * - Rim bends background pixels strongly perpendicular to the rounded contour,
 *   producing real edge lensing/magnification like liquid glass over scrolling content.
 */
export function buildLiquidCapsuleBuffer(
  width = 256,
  height = 80,
  bezelRatio = 0.44
): DisplacementBuffer {
  const data = new Uint8ClampedArray(width * height * 4);
  const halfW = width / 2;
  const halfH = height / 2;
  const radius = Math.min(halfW, halfH) - 1;
  const bezelPx = Math.max(10, Math.min(halfW, halfH) * bezelRatio * 2);
  const eps = 1;

  for (let y = 0; y < height; y++) {
    const py = y + 0.5 - halfH;
    for (let x = 0; x < width; x++) {
      const px = x + 0.5 - halfW;
      const dist = roundedRectSdf(px, py, halfW - 1, halfH - 1, radius);
      const idx = (y * width + x) * 4;

      if (dist > 0) {
        // Outside shape: neutral
        data[idx] = 128;
        data[idx + 1] = 128;
        data[idx + 2] = 128;
        data[idx + 3] = 255;
        continue;
      }

      const depth = -dist; // distance inward from edge
      if (depth >= bezelPx) {
        // Flat optical center: zero warp
        data[idx] = 128;
        data[idx + 1] = 128;
        data[idx + 2] = 128;
        data[idx + 3] = 255;
        continue;
      }

      // Compute outward normal via central finite differences of the SDF
      const dx =
        roundedRectSdf(px + eps, py, halfW - 1, halfH - 1, radius) -
        roundedRectSdf(px - eps, py, halfW - 1, halfH - 1, radius);
      const dy =
        roundedRectSdf(px, py + eps, halfW - 1, halfH - 1, radius) -
        roundedRectSdf(px, py - eps, halfW - 1, halfH - 1, radius);
      const len = Math.hypot(dx, dy) || 1;
      const nx = dx / len;
      const ny = dy / len;

      const dNorm = depth / bezelPx;
      const slope = squircleRimSlope(dNorm);

      // Push pixels inward from the rim (convex magnifying lens bend)
      const dispX = -nx * slope * 127;
      const dispY = -ny * slope * 127;

      data[idx] = clampByte(128 + dispX);
      data[idx + 1] = clampByte(128 + dispY);
      data[idx + 2] = 128;
      data[idx + 3] = 255;
    }
  }
  return { width, height, data };
}

/**
 * Computes a faceted Crystal Prism displacement map with crisp geometric bevel
 * planes around the rim and an optically flat center so text stays razor-sharp.
 */
export function buildCrystalPrismBuffer(
  width = 256,
  height = 80
): DisplacementBuffer {
  const data = new Uint8ClampedArray(width * height * 4);
  const halfW = width / 2;
  const halfH = height / 2;
  const radius = Math.min(halfW, halfH) * 0.65;
  const bezelPx = Math.max(12, Math.min(halfW, halfH) * 0.78);
  const eps = 1;

  for (let y = 0; y < height; y++) {
    const py = y + 0.5 - halfH;
    for (let x = 0; x < width; x++) {
      const px = x + 0.5 - halfW;
      const dist = roundedRectSdf(px, py, halfW - 1, halfH - 1, radius);
      const idx = (y * width + x) * 4;

      if (dist > 0) {
        data[idx] = 128;
        data[idx + 1] = 128;
        data[idx + 2] = 128;
        data[idx + 3] = 255;
        continue;
      }

      const depth = -dist;
      if (depth >= bezelPx) {
        // Flat optical window in the center: crystal clear legibility
        data[idx] = 128;
        data[idx + 1] = 128;
        data[idx + 2] = 128;
        data[idx + 3] = 255;
        continue;
      }

      const dx =
        roundedRectSdf(px + eps, py, halfW - 1, halfH - 1, radius) -
        roundedRectSdf(px - eps, py, halfW - 1, halfH - 1, radius);
      const dy =
        roundedRectSdf(px, py + eps, halfW - 1, halfH - 1, radius) -
        roundedRectSdf(px, py - eps, halfW - 1, halfH - 1, radius);
      const len = Math.hypot(dx, dy) || 1;
      const nx = dx / len;
      const ny = dy / len;

      // Two crisp planar bevel steps (outer primary cut + inner secondary cut)
      const dNorm = depth / bezelPx;
      const bevelSlope = dNorm < 0.48 ? 0.92 : 0.46;
      // Rotate normal slightly along diagonal to give a clean prism facet offset
      const angleShift = dNorm < 0.48 ? 0.22 : -0.14;
      const rx = nx * Math.cos(angleShift) - ny * Math.sin(angleShift);
      const ry = nx * Math.sin(angleShift) + ny * Math.cos(angleShift);

      data[idx] = clampByte(128 - rx * bevelSlope * 116);
      data[idx + 1] = clampByte(128 - ry * bevelSlope * 116);
      data[idx + 2] = 128;
      data[idx + 3] = 255;
    }
  }
  return { width, height, data };
}

export function buildAuroraWaveBuffer(
  width = 256,
  height = 80
): DisplacementBuffer {
  const data = new Uint8ClampedArray(width * height * 4);
  const halfW = width / 2;
  const halfH = height / 2;
  const radius = Math.min(halfW, halfH) - 1;
  const bezelPx = Math.max(12, Math.min(halfW, halfH) * 0.68);
  const eps = 1;

  for (let y = 0; y < height; y++) {
    const py = y + 0.5 - halfH;
    for (let x = 0; x < width; x++) {
      const px = x + 0.5 - halfW;
      const dist = roundedRectSdf(px, py, halfW - 1, halfH - 1, radius);
      const idx = (y * width + x) * 4;

      if (dist > 0) {
        data[idx] = 128;
        data[idx + 1] = 128;
        data[idx + 2] = 128;
        data[idx + 3] = 255;
        continue;
      }

      const depth = -dist;
      const dNorm = Math.min(1, depth / bezelPx);
      const edgeWeight = Math.pow(1 - dNorm, 1.45);
      if (edgeWeight < 0.01) {
        data[idx] = 128;
        data[idx + 1] = 128;
        data[idx + 2] = 128;
        data[idx + 3] = 255;
        continue;
      }

      const dx =
        roundedRectSdf(px + eps, py, halfW - 1, halfH - 1, radius) -
        roundedRectSdf(px - eps, py, halfW - 1, halfH - 1, radius);
      const dy =
        roundedRectSdf(px, py + eps, halfW - 1, halfH - 1, radius) -
        roundedRectSdf(px, py - eps, halfW - 1, halfH - 1, radius);
      const len = Math.hypot(dx, dy) || 1;
      const nx = dx / len;
      const ny = dy / len;

      const waveA = Math.sin((x / width) * Math.PI * 4 + (y / height) * Math.PI * 1.5);
      const waveB = Math.cos((x / width) * Math.PI * 2.5 - (y / height) * Math.PI * 2);
      const tx = -ny;
      const ty = nx;

      const dispX = (-nx * 0.72 + tx * waveA * 0.42) * edgeWeight * 110;
      const dispY = (-ny * 0.72 + ty * waveB * 0.42) * edgeWeight * 110;

      data[idx] = clampByte(128 + dispX);
      data[idx + 1] = clampByte(128 + dispY);
      data[idx + 2] = 128;
      data[idx + 3] = 255;
    }
  }
  return { width, height, data };
}

function bufferToDataUrl(buffer: DisplacementBuffer): string {
  if (typeof document === 'undefined') return '';
  const canvas = document.createElement('canvas');
  canvas.width = buffer.width;
  canvas.height = buffer.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  const imageData = ctx.createImageData(buffer.width, buffer.height);
  imageData.data.set(buffer.data);
  ctx.putImageData(imageData, 0, 0);
  return canvas.toDataURL('image/png');
}

let cachedLiquidUrl: string | null = null;
let cachedPrismUrl: string | null = null;
let cachedAuroraUrl: string | null = null;

export function getLiquidCapsuleDataUrl(): string {
  if (cachedLiquidUrl !== null) return cachedLiquidUrl;
  cachedLiquidUrl = bufferToDataUrl(buildLiquidCapsuleBuffer(256, 80, 0.44));
  return cachedLiquidUrl;
}

export function getCrystalPrismDataUrl(): string {
  if (cachedPrismUrl !== null) return cachedPrismUrl;
  cachedPrismUrl = bufferToDataUrl(buildCrystalPrismBuffer(256, 80));
  return cachedPrismUrl;
}

export function getAuroraWaveDataUrl(): string {
  if (cachedAuroraUrl !== null) return cachedAuroraUrl;
  cachedAuroraUrl = bufferToDataUrl(buildAuroraWaveBuffer(256, 80));
  return cachedAuroraUrl;
}
