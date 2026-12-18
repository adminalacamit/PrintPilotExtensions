import { describe, expect, it } from 'vitest';
import { narrowClipToContent } from '../src/shared/clip-narrow';
import type { FrameClipRect } from '../src/shared/capture-types';

const pane: FrameClipRect = {
  leftCss: 295,
  topCss: 46,
  widthCss: 1705,
  heightCss: 1100,
  outerViewportWidthCss: 2000,
  outerViewportHeightCss: 1211,
};

describe('narrowClipToContent', () => {
  it('crops a wide pane to the centered content column plus padding', () => {
    const clip = narrowClipToContent(pane, 1003, 1715);
    expect(clip.leftCss).toBe(971);
    expect(clip.widthCss).toBe(1715 + 32 - 971);
    expect(clip.topCss).toBe(pane.topCss);
    expect(clip.heightCss).toBe(pane.heightCss);
    expect(clip.outerViewportWidthCss).toBe(2000);
  });

  it('never grows beyond the original pane', () => {
    const clip = narrowClipToContent(pane, 300, 1990, 100);
    expect(clip).toEqual(pane);
  });

  it('keeps the original clip when content already fills the pane', () => {
    expect(narrowClipToContent(pane, 300, 1995)).toEqual(pane);
  });

  it('keeps the original clip for missing or invalid bounds', () => {
    expect(narrowClipToContent(pane, Infinity, -Infinity)).toEqual(pane);
    expect(narrowClipToContent(pane, 900, 900)).toEqual(pane);
  });

  it('keeps the original clip when the measured column is implausibly narrow', () => {
    expect(narrowClipToContent(pane, 1000, 1050, 10)).toEqual(pane);
  });
});
