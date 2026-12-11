import type { CropRect } from './editor-model';
import type { PixelRowProvider } from './smart-split';

export interface SmartTrimOptions {
  /** Manhattan RGB distance threshold from row edge color (default 24) */
  colorTolerance?: number;
  /** Minimum fraction of total width that must be trimmed to activate (default 0.08 = 8%) */
  minTrimRatio?: number;
  /** Minimum absolute pixels trimmed to activate (default 80) */
  minTrimPx?: number;
  /** Horizontal breathing padding kept around detected content */
  paddingPx?: number;
}

function rgbDiff(
  row: Uint8ClampedArray,
  x: number,
  refR: number,
  refG: number,
  refB: number,
): number {
  const idx = x * 4;
  return (
    Math.abs(row[idx] - refR) +
    Math.abs(row[idx + 1] - refG) +
    Math.abs(row[idx + 2] - refB)
  );
}

/**
 * Detects uniform empty left/right background margins across a full-page capture
 * (including pages with alternating full-width colored sections or dark footers).
 * Returns a horizontal CropRect if meaningful empty side space exists, or null otherwise.
 */
export function detectHorizontalContentBounds(
  rowProvider: PixelRowProvider,
  options: SmartTrimOptions = {},
): CropRect | null {
  const { width, height } = rowProvider;
  if (width < 400 || height < 20) return null;

  const tolerance = options.colorTolerance ?? 24;
  const minTrimRatio = options.minTrimRatio ?? 0.08;
  const minTrimPx = options.minTrimPx ?? 80;
  const edgeInset = width > 24 ? 2 : 0;

  const sampleStep = Math.max(1, Math.floor(height / 500));

  let minLeft = width;
  let maxRight = -1;
  let contentRows = 0;

  for (let y = 0; y < height; y += sampleStep) {
    const row = rowProvider.getRow(y);
    if (row.length < width * 4) continue;

    const lRefIdx = edgeInset * 4;
    const lR = row[lRefIdx];
    const lG = row[lRefIdx + 1];
    const lB = row[lRefIdx + 2];

    const rRefIdx = (width - 1 - edgeInset) * 4;
    const rR = row[rRefIdx];
    const rG = row[rRefIdx + 1];
    const rB = row[rRefIdx + 2];

    let rowLeft = -1;
    for (let x = edgeInset; x < width - edgeInset - 1; x++) {
      if (
        rgbDiff(row, x, lR, lG, lB) > tolerance &&
        rgbDiff(row, x + 1, lR, lG, lB) > tolerance
      ) {
        rowLeft = x;
        break;
      }
    }

    if (rowLeft === -1) continue;

    let rowRight = -1;
    for (let x = width - 1 - edgeInset; x > rowLeft; x--) {
      if (
        rgbDiff(row, x, rR, rG, rB) > tolerance &&
        rgbDiff(row, x - 1, rR, rG, rB) > tolerance
      ) {
        rowRight = x;
        break;
      }
    }

    if (rowRight > rowLeft) {
      contentRows++;
      if (rowLeft < minLeft) minLeft = rowLeft;
      if (rowRight > maxRight) maxRight = rowRight;
      // Early exit if content already spans near both edges
      if (minLeft <= minTrimPx / 2 && width - 1 - maxRight <= minTrimPx / 2) {
        return null;
      }
    }
  }

  if (contentRows === 0 || maxRight <= minLeft) return null;

  const padX = options.paddingPx ?? Math.max(24, Math.min(48, Math.round(width * 0.02)));
  const cropX = Math.max(0, minLeft - padX);
  const cropRight = Math.min(width, maxRight + 1 + padX);
  const cropWidth = cropRight - cropX;

  const trimmedPx = width - cropWidth;
  const minRequiredTrim = Math.max(minTrimPx, Math.round(width * minTrimRatio));

  if (trimmedPx < minRequiredTrim || cropWidth < Math.min(360, width)) {
    return null;
  }

  return {
    x: cropX,
    y: 0,
    width: cropWidth,
    height,
  };
}
