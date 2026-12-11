import { describe, expect, it } from 'vitest';
import { getMarginPt, getPaperSizeSpec, PAPER_SIZES } from '../src/shared/paper-sizes';

describe('paper-sizes', () => {
  it('includes all standard common paper sizes in portrait and landscape plus full-image', () => {
    const ids = PAPER_SIZES.map((p) => p.id);
    expect(ids).toContain('a4-portrait');
    expect(ids).toContain('a4-landscape');
    expect(ids).toContain('letter-portrait');
    expect(ids).toContain('letter-landscape');
    expect(ids).toContain('legal-portrait');
    expect(ids).toContain('legal-landscape');
    expect(ids).toContain('a3-portrait');
    expect(ids).toContain('a5-portrait');
    expect(ids).toContain('b5-portrait');
    expect(ids).toContain('tabloid-portrait');
    expect(ids).toContain('executive-portrait');
    expect(ids).toContain('full-image');
  });

  it('has accurate PDF point dimensions for A4 and US Letter', () => {
    const a4 = getPaperSizeSpec('a4-portrait');
    expect(a4.widthPt).toBeCloseTo(595.28, 1);
    expect(a4.heightPt).toBeCloseTo(841.89, 1);

    const a4Land = getPaperSizeSpec('a4-landscape');
    expect(a4Land.widthPt).toBeCloseTo(841.89, 1);
    expect(a4Land.heightPt).toBeCloseTo(595.28, 1);

    const letter = getPaperSizeSpec('letter-portrait');
    expect(letter.widthPt).toBe(612);
    expect(letter.heightPt).toBe(792);

    const legal = getPaperSizeSpec('legal-portrait');
    expect(legal.widthPt).toBe(612);
    expect(legal.heightPt).toBe(1008);
  });

  it('returns null dimensions for continuous full-image mode', () => {
    const full = getPaperSizeSpec('full-image');
    expect(full.widthPt).toBeNull();
    expect(full.heightPt).toBeNull();
  });

  it('returns monotonically increasing margin presets', () => {
    expect(getMarginPt('none')).toBe(0);
    expect(getMarginPt('small')).toBeGreaterThan(0);
    expect(getMarginPt('normal')).toBeGreaterThan(getMarginPt('small'));
  });
});
