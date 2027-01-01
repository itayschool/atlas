/**
 * Pure geometry helpers for the GPU-composited reading ruler overlay.
 */

export interface RulerLayout {
  centerY: number;
  half: number;
  bandHeight: number;
  topMaskTranslateY: number;
  bottomMaskTranslateY: number;
  bandTranslateY: number;
  handleTranslateY: number;
}

export function clampRulerCenterY(
  rawY: number,
  containerHeight: number,
  bandHeight: number
): number {
  const safeContainer = Math.max(0, Number.isFinite(containerHeight) ? containerHeight : 0);
  if (safeContainer === 0) return 0;
  const half = Math.max(20, Math.round(bandHeight / 2));
  const minCenter = Math.min(safeContainer / 2, half);
  const maxCenter = Math.max(safeContainer / 2, safeContainer - half);
  const safeRaw = Number.isFinite(rawY) ? rawY : safeContainer * 0.36;
  return Math.max(minCenter, Math.min(maxCenter, safeRaw));
}

export function computeRulerLayout(
  rawY: number,
  containerHeight: number,
  bandHeight: number
): RulerLayout {
  const safeContainer = Math.max(0, Number.isFinite(containerHeight) ? containerHeight : 0);
  const half = Math.max(20, Math.round(bandHeight / 2));
  const centerY = clampRulerCenterY(rawY, safeContainer, bandHeight);
  const actualBandHeight = half * 2;
  const handleHeight = 44;

  return {
    centerY,
    half,
    bandHeight: actualBandHeight,
    // Top mask has height: 100% (safeContainer); shifting up by safeContainer - (centerY - half)
    topMaskTranslateY: centerY - half - safeContainer,
    // Bottom mask has height: 100% starting at top: 0; shifting down to centerY + half
    bottomMaskTranslateY: centerY + half,
    bandTranslateY: centerY - half,
    handleTranslateY: centerY - handleHeight / 2,
  };
}
