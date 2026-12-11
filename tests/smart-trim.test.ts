import { describe, expect, it } from 'vitest';
import type { PixelRowProvider } from '../src/shared/smart-split';
import { detectHorizontalContentBounds } from '../src/shared/smart-trim';

function createSyntheticPage(
  width: number,
  height: number,
  paintRow: (y: number, row: Uint8ClampedArray) => void,
): PixelRowProvider {
  const rows = new Map<number, Uint8ClampedArray>();
  return {
    width,
    height,
    getRow(y: number): Uint8ClampedArray {
      let row = rows.get(y);
      if (!row) {
        row = new Uint8ClampedArray(width * 4);
        paintRow(y, row);
        rows.set(y, row);
      }
      return row;
    },
  };
}

function fillSpan(
  row: Uint8ClampedArray,
  startX: number,
  endX: number,
  r: number,
  g: number,
  b: number,
): void {
  for (let x = startX; x < endX; x++) {
    const idx = x * 4;
    row[idx] = r;
    row[idx + 1] = g;
    row[idx + 2] = b;
    row[idx + 3] = 255;
  }
}

describe('smart-trim (horizontal empty side margin removal)', () => {
  it('trims wide empty side margins on centered pages even with full-width colored sections/footers', () => {
    // 2000px wide monitor, centered content inside x=500..1500
    // Top 80% cream background (#f5f4f0), bottom 20% dark green footer (#121b17)
    const provider = createSyntheticPage(2000, 1000, (y, row) => {
      if (y < 800) {
        fillSpan(row, 0, 2000, 245, 244, 240);
        if (y >= 50 && y <= 750) {
          fillSpan(row, 500, 1500, 30, 35, 42);
        }
      } else {
        fillSpan(row, 0, 2000, 18, 27, 23);
        if (y >= 830 && y <= 950) {
          fillSpan(row, 520, 1480, 220, 225, 220);
        }
      }
    });

    const crop = detectHorizontalContentBounds(provider);
    expect(crop).not.toBeNull();
    expect(crop!.y).toBe(0);
    expect(crop!.height).toBe(1000);
    // Content is 500..1500 with ~40px breathing padding -> ~460..1540 (width ~1080)
    expect(crop!.x).toBeGreaterThan(400);
    expect(crop!.x).toBeLessThanOrEqual(500);
    expect(crop!.x + crop!.width).toBeGreaterThanOrEqual(1500);
    expect(crop!.width).toBeLessThan(1200);
  });

  it('returns null when page content already spans the full width', () => {
    const provider = createSyntheticPage(1440, 600, (y, row) => {
      fillSpan(row, 0, 1440, 255, 255, 255);
      if (y > 40 && y < 560) {
        fillSpan(row, 16, 1424, 20, 20, 20);
      }
    });

    expect(detectHorizontalContentBounds(provider)).toBeNull();
  });

  it('returns null on completely blank uniform pages', () => {
    const provider = createSyntheticPage(1600, 800, (_y, row) => {
      fillSpan(row, 0, 1600, 255, 255, 255);
    });

    expect(detectHorizontalContentBounds(provider)).toBeNull();
  });
});
