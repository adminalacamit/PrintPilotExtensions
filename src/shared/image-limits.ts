export const MAX_PDF_BYTES = 50 * 1024 * 1024;
export const MAX_STITCH_PIXELS = 64_000_000;
export const GOOGLE_DOCS_MAX_PIXELS = 25_000_000;
export const MAX_SINGLE_CANVAS_HEIGHT = 16_384;

export interface ScaledDimensions {
  width: number;
  height: number;
  scale: number;
  resized: boolean;
}

/**
 * Computes aspect-preserving target dimensions respecting both maximum height
 * (e.g. browser single-canvas limit) and maximum pixel area (e.g. Google Docs
 * 25,000,000 pixel clipboard limit). Guarantees width * height <= maxPixels
 * whenever maxPixels is provided and >= 1.
 */
export function computeScaledDimensions(
  sourceWidth: number,
  sourceHeight: number,
  options: { maxHeight?: number; maxPixels?: number } = {},
): ScaledDimensions {
  const w = Math.max(1, Math.round(sourceWidth));
  const h = Math.max(1, Math.round(sourceHeight));

  let scale = 1;
  if (options.maxHeight && options.maxHeight > 0 && h > options.maxHeight) {
    scale = Math.min(scale, options.maxHeight / h);
  }
  if (options.maxPixels && options.maxPixels > 0 && w * h * scale * scale > options.maxPixels) {
    scale = Math.min(scale, Math.sqrt(options.maxPixels / (w * h)));
  }

  if (scale >= 1) {
    return { width: w, height: h, scale: 1, resized: false };
  }

  let outW = Math.max(1, Math.floor(w * scale));
  let outH = Math.max(1, Math.floor(h * scale));

  if (options.maxPixels && options.maxPixels > 0) {
    while (outW * outH > options.maxPixels && (outW > 1 || outH > 1)) {
      if (outH >= outW && outH > 1) {
        outH -= 1;
      } else if (outW > 1) {
        outW -= 1;
      }
    }
  }

  return {
    width: outW,
    height: outH,
    scale: outH / h,
    resized: outW < w || outH < h,
  };
}
