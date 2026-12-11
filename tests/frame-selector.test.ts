import { describe, expect, it } from 'vitest';
import { selectCaptureFrame, type FrameProbeResult } from '../src/shared/frame-selector';

describe('frame-selector', () => {
  it('returns null when no frames are provided', () => {
    expect(selectCaptureFrame([])).toBeNull();
  });

  it('prefers the top frame on regular scrollable web pages', () => {
    const frames: FrameProbeResult[] = [
      {
        frameId: 0,
        isTop: true,
        url: 'https://example.com',
        totalWidthCss: 1280,
        totalHeightCss: 4800,
        viewportWidthCss: 1280,
        viewportHeightCss: 800,
      },
      {
        frameId: 12,
        isTop: false,
        url: 'https://ads.example.net/widget',
        totalWidthCss: 300,
        totalHeightCss: 900,
        viewportWidthCss: 300,
        viewportHeightCss: 250,
      },
    ];
    expect(selectCaptureFrame(frames)?.frameId).toBe(0);
  });

  it('selects a scrollable iframe when the top frame does not scroll', () => {
    const frames: FrameProbeResult[] = [
      {
        frameId: 0,
        isTop: true,
        url: 'https://erp.company.local/shell',
        totalWidthCss: 1440,
        totalHeightCss: 900,
        viewportWidthCss: 1440,
        viewportHeightCss: 900,
      },
      {
        frameId: 42,
        isTop: false,
        url: 'https://erp.company.local/report',
        totalWidthCss: 1200,
        totalHeightCss: 5200,
        viewportWidthCss: 1200,
        viewportHeightCss: 820,
      },
    ];
    expect(selectCaptureFrame(frames)?.frameId).toBe(42);
  });

  it('ignores tiny tracking/chat iframes even when the top frame is static', () => {
    const frames: FrameProbeResult[] = [
      {
        frameId: 0,
        isTop: true,
        url: 'https://example.com',
        totalWidthCss: 1280,
        totalHeightCss: 800,
        viewportWidthCss: 1280,
        viewportHeightCss: 800,
      },
      {
        frameId: 7,
        isTop: false,
        url: 'https://chat.example.com',
        totalWidthCss: 150,
        totalHeightCss: 1200,
        viewportWidthCss: 150,
        viewportHeightCss: 150,
      },
    ];
    expect(selectCaptureFrame(frames)?.frameId).toBe(0);
  });

  it('selects a dominant scrollable iframe when it holds much more content than a slightly scrollable shell', () => {
    const frames: FrameProbeResult[] = [
      {
        frameId: 0,
        isTop: true,
        url: 'https://portal.example.com',
        totalWidthCss: 1440,
        totalHeightCss: 960,
        viewportWidthCss: 1440,
        viewportHeightCss: 900,
      },
      {
        frameId: 99,
        isTop: false,
        url: 'https://docs.example.com/viewer',
        totalWidthCss: 1200,
        totalHeightCss: 6400,
        viewportWidthCss: 1200,
        viewportHeightCss: 800,
      },
    ];
    expect(selectCaptureFrame(frames)?.frameId).toBe(99);
  });
});
