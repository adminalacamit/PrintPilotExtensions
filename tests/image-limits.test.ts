import { describe, expect, it } from 'vitest';
import {
  computeScaledDimensions,
  GOOGLE_DOCS_MAX_PIXELS,
  MAX_SINGLE_CANVAS_HEIGHT,
} from '../src/shared/image-limits';

describe('image-limits', () => {
  it('leaves images under both height and pixel limits unchanged', () => {
    const res = computeScaledDimensions(1920, 4000, {
      maxHeight: MAX_SINGLE_CANVAS_HEIGHT,
      maxPixels: GOOGLE_DOCS_MAX_PIXELS,
    });
    expect(res.resized).toBe(false);
    expect(res.width).toBe(1920);
    expect(res.height).toBe(4000);
    expect(res.scale).toBe(1);
  });

  it('downscales proportionally when total pixels exceed Google Docs 25M limit', () => {
    // 2880 x 12000 = 34,560,000 px (> 25,000,000)
    const res = computeScaledDimensions(2880, 12000, {
      maxPixels: GOOGLE_DOCS_MAX_PIXELS,
    });
    expect(res.resized).toBe(true);
    expect(res.width * res.height).toBeLessThanOrEqual(GOOGLE_DOCS_MAX_PIXELS);
    expect(res.width * res.height).toBeGreaterThan(GOOGLE_DOCS_MAX_PIXELS * 0.98);
    expect(res.width / res.height).toBeCloseTo(2880 / 12000, 2);
  });

  it('respects both maxHeight and maxPixels simultaneously', () => {
    const res = computeScaledDimensions(1000, 30000, {
      maxHeight: MAX_SINGLE_CANVAS_HEIGHT,
      maxPixels: GOOGLE_DOCS_MAX_PIXELS,
    });
    expect(res.resized).toBe(true);
    expect(res.height).toBeLessThanOrEqual(MAX_SINGLE_CANVAS_HEIGHT);
    expect(res.width * res.height).toBeLessThanOrEqual(GOOGLE_DOCS_MAX_PIXELS);
  });

  it('handles extreme edge cases without producing zero dimensions', () => {
    const res = computeScaledDimensions(10000, 10000, { maxPixels: 100 });
    expect(res.width).toBeGreaterThanOrEqual(1);
    expect(res.height).toBeGreaterThanOrEqual(1);
    expect(res.width * res.height).toBeLessThanOrEqual(100);
  });
});
