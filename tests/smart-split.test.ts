import { describe, expect, it } from 'vitest';
import {
  computePageSlices,
  computeRowEnergy,
  createBufferRowProvider,
} from '../src/shared/smart-split';

function createBlankRgba(width: number, height: number): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(width * height * 4);
  buf.fill(255); // solid white background
  return buf;
}

function drawTextBand(
  buf: Uint8ClampedArray,
  width: number,
  yStart: number,
  yEnd: number,
): void {
  // Simulate dark text glyphs alternating horizontally across the row
  for (let y = yStart; y < yEnd; y++) {
    for (let x = 20; x < width - 20; x++) {
      if (x % 6 < 3) {
        const idx = (y * width + x) * 4;
        buf[idx] = 20;
        buf[idx + 1] = 24;
        buf[idx + 2] = 32;
        buf[idx + 3] = 255;
      }
    }
  }
}

describe('smart-split', () => {
  it('assigns zero energy to uniform rows and high energy to text rows', () => {
    const width = 200;
    const buf = createBlankRgba(width, 40);
    drawTextBand(buf, width, 10, 25);

    const provider = createBufferRowProvider(buf, width, 40);
    expect(computeRowEnergy(provider.getRow(2), width)).toBe(0);
    expect(computeRowEnergy(provider.getRow(15), width)).toBeGreaterThan(50);
  });

  it('avoids slicing through a simulated text line when smartSplitting is enabled', () => {
    const width = 200;
    const height = 500;
    const buf = createBlankRgba(width, height);

    // Draw dense text lines across the naive cut boundary (y = 200)
    // Leave a clean white paragraph gap between y = 172 and y = 186
    drawTextBand(buf, width, 140, 172);
    drawTextBand(buf, width, 186, 225);
    drawTextBand(buf, width, 240, 320);

    const provider = createBufferRowProvider(buf, width, height);

    // Naive split cuts right through y = 200 (middle of text band 186..225)
    const naiveSlices = computePageSlices(provider, {
      maxSliceHeight: 200,
      smartSplitting: false,
    });
    expect(naiveSlices[0].height).toBe(200);

    // Smart split moves the cut upward into the clean gap [172..186]
    const smartSlices = computePageSlices(provider, {
      maxSliceHeight: 200,
      smartSplitting: true,
    });
    expect(smartSlices[0].height).toBeGreaterThanOrEqual(172);
    expect(smartSlices[0].height).toBeLessThanOrEqual(186);

    // Verify slices cover the entire image contiguously with no gaps or overlaps
    const totalCovered = smartSlices.reduce((acc, s) => acc + s.height, 0);
    expect(totalCovered).toBe(height);
    for (let i = 1; i < smartSlices.length; i++) {
      expect(smartSlices[i].startY).toBe(
        smartSlices[i - 1].startY + smartSlices[i - 1].height,
      );
    }
  });

  it('returns a single slice when the page fits within one page height', () => {
    const width = 100;
    const height = 150;
    const provider = createBufferRowProvider(createBlankRgba(width, height), width, height);

    const slices = computePageSlices(provider, {
      maxSliceHeight: 300,
      smartSplitting: true,
    });
    expect(slices).toEqual([{ startY: 0, height: 150 }]);
  });
});
