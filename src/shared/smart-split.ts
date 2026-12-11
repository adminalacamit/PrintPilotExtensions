export interface PageSlice {
  /** Inclusive starting Y coordinate in source image pixels */
  startY: number;
  /** Height of the slice in source image pixels */
  height: number;
}

/**
 * Provides RGBA pixel data for a single horizontal row (length = width * 4).
 */
export interface PixelRowProvider {
  width: number;
  height: number;
  getRow(y: number): Uint8ClampedArray;
}

export interface SmartSplitOptions {
  /** Maximum pixel height that fits on one PDF page content area */
  maxSliceHeight: number;
  /** Enable content-aware cut detection to avoid slicing text lines in half */
  smartSplitting: boolean;
  /** Fraction of maxSliceHeight defining the earliest allowed cut point (default 0.78) */
  minFillRatio?: number;
}

/**
 * Creates a PixelRowProvider directly from a flat RGBA Uint8ClampedArray buffer.
 */
export function createBufferRowProvider(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): PixelRowProvider {
  return {
    width,
    height,
    getRow(y: number): Uint8ClampedArray {
      const clampedY = Math.max(0, Math.min(height - 1, y));
      const start = clampedY * width * 4;
      return data.subarray(start, start + width * 4);
    },
  };
}

/**
 * Measures horizontal visual activity (color variance / edge transitions) in a pixel row.
 * Uniform whitespace or solid background rows score ~0; rows intersecting text or images score high.
 */
export function computeRowEnergy(row: Uint8ClampedArray, width: number): number {
  if (width <= 2) return 0;

  // Ignore 2% left/right edges where subtle borders or scrollbars might sit
  const startX = Math.floor(width * 0.02);
  const endX = Math.max(startX + 1, Math.ceil(width * 0.98));
  const sampleStep = width > 1200 ? 2 : 1;

  let prevIdx = startX * 4;
  let prevR = row[prevIdx];
  let prevG = row[prevIdx + 1];
  let prevB = row[prevIdx + 2];

  let totalDiff = 0;
  let samples = 0;

  for (let x = startX + sampleStep; x < endX; x += sampleStep) {
    const idx = x * 4;
    const r = row[idx];
    const g = row[idx + 1];
    const b = row[idx + 2];

    const diff = Math.abs(r - prevR) + Math.abs(g - prevG) + Math.abs(b - prevB);
    // Count noticeable transitions more heavily so anti-aliased text stands out sharply
    totalDiff += diff > 18 ? diff * 2 : diff * 0.25;
    samples++;

    prevR = r;
    prevG = g;
    prevB = b;
  }

  return samples > 0 ? totalDiff / samples : 0;
}

/**
 * Measures vertical difference between two adjacent rows to avoid cutting right across a glyph edge.
 */
function computeVerticalDiff(
  rowA: Uint8ClampedArray,
  rowB: Uint8ClampedArray,
  width: number,
): number {
  const startX = Math.floor(width * 0.02);
  const endX = Math.max(startX + 1, Math.ceil(width * 0.98));
  const sampleStep = width > 1200 ? 3 : 2;

  let totalDiff = 0;
  let samples = 0;

  for (let x = startX; x < endX; x += sampleStep) {
    const idx = x * 4;
    const diff =
      Math.abs(rowA[idx] - rowB[idx]) +
      Math.abs(rowA[idx + 1] - rowB[idx + 1]) +
      Math.abs(rowA[idx + 2] - rowB[idx + 2]);
    totalDiff += diff;
    samples++;
  }

  return samples > 0 ? totalDiff / samples : 0;
}

/**
 * Splits a tall screenshot into page-sized vertical slices.
 * When `smartSplitting` is true, scans upward from the ideal cut boundary to find the cleanest
 * whitespace / low-detail band so lines of text and UI elements are not sliced in half.
 */
export function computePageSlices(
  provider: PixelRowProvider,
  options: SmartSplitOptions,
): PageSlice[] {
  const totalHeight = provider.height;
  const maxSliceHeight = Math.max(1, Math.floor(options.maxSliceHeight));

  if (totalHeight <= 0) return [];
  if (totalHeight <= maxSliceHeight) {
    return [{ startY: 0, height: totalHeight }];
  }

  const slices: PageSlice[] = [];
  const minFillRatio = options.minFillRatio ?? 0.78;
  let currentY = 0;

  while (currentY < totalHeight) {
    const remaining = totalHeight - currentY;
    if (remaining <= maxSliceHeight) {
      slices.push({ startY: currentY, height: remaining });
      break;
    }

    if (!options.smartSplitting) {
      slices.push({ startY: currentY, height: maxSliceHeight });
      currentY += maxSliceHeight;
      continue;
    }

    const maxCutY = currentY + maxSliceHeight;
    const minCutY = Math.max(
      currentY + 1,
      currentY + Math.floor(maxSliceHeight * minFillRatio),
    );
    const windowSize = maxCutY - minCutY + 1;

    // Precompute row energies in the search window (plus a 3px padding for band context)
    const pad = 3;
    const scanStart = Math.max(0, minCutY - pad);
    const scanEnd = Math.min(totalHeight - 1, maxCutY + pad);
    const energies = new Float32Array(scanEnd - scanStart + 1);
    const rowsCache: Uint8ClampedArray[] = new Array(scanEnd - scanStart + 1);

    for (let y = scanStart; y <= scanEnd; y++) {
      const row = provider.getRow(y);
      rowsCache[y - scanStart] = row;
      energies[y - scanStart] = computeRowEnergy(row, provider.width);
    }

    let bestCutY = maxCutY;
    let bestScore = Number.POSITIVE_INFINITY;

    for (let y = minCutY; y <= maxCutY; y++) {
      const i = y - scanStart;
      const centerEnergy = energies[i];

      // Average energy over a small vertical band around candidate row y
      // so cuts prefer genuine paragraph/line gaps over 1px coincidences
      let bandEnergy = 0;
      let bandCount = 0;
      for (let d = -2; d <= 2; d++) {
        const idx = i + d;
        if (idx >= 0 && idx < energies.length) {
          bandEnergy += energies[idx];
          bandCount++;
        }
      }
      bandEnergy /= Math.max(1, bandCount);

      // Vertical transition directly across the cut line
      const prevIdx = Math.max(0, i - 1);
      const nextIdx = Math.min(rowsCache.length - 1, i + 1);
      const vDiff = computeVerticalDiff(
        rowsCache[prevIdx],
        rowsCache[nextIdx],
        provider.width,
      );

      // Gentle bias toward filling more of the page when multiple clean gaps exist
      const distanceFromBottomRatio = (maxCutY - y) / Math.max(1, windowSize);
      const positionPenalty = distanceFromBottomRatio * 1.5;

      const score = centerEnergy * 1.4 + bandEnergy * 1.1 + vDiff * 0.5 + positionPenalty;

      if (score < bestScore) {
        bestScore = score;
        bestCutY = y;
      }
    }

    const sliceHeight = Math.max(1, bestCutY - currentY);
    slices.push({ startY: currentY, height: sliceHeight });
    currentY += sliceHeight;
  }

  return slices;
}
