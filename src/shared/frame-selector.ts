export interface FrameProbeResult {
  frameId: number;
  isTop: boolean;
  url: string;
  totalWidthCss: number;
  totalHeightCss: number;
  viewportWidthCss: number;
  viewportHeightCss: number;
}

const MIN_IFRAME_DIMENSION_CSS = 200;
const MIN_SCROLLABLE_RANGE_CSS = 30;
const DOMINANT_AREA_RATIO = 0.45;

/**
 * Selects which frame in a tab should be scrolled during full-page capture.
 * Prefers the top frame unless the top frame does not scroll meaningfully (or a
 * large dominant iframe/frameset frame has significantly more scrollable content).
 */
export function selectCaptureFrame(frames: FrameProbeResult[]): FrameProbeResult | null {
  if (frames.length === 0) return null;

  const top = frames.find((f) => f.frameId === 0 || f.isTop) ?? frames[0];
  const topArea = Math.max(1, top.viewportWidthCss * top.viewportHeightCss);
  const topScrollable = Math.max(0, top.totalHeightCss - top.viewportHeightCss);

  const candidates = frames.filter((f) => {
    if (f.frameId === top.frameId) return false;
    if (f.viewportWidthCss < MIN_IFRAME_DIMENSION_CSS || f.viewportHeightCss < MIN_IFRAME_DIMENSION_CSS) {
      return false;
    }
    const scrollRange = f.totalHeightCss - f.viewportHeightCss;
    return scrollRange > MIN_SCROLLABLE_RANGE_CSS;
  });

  if (candidates.length === 0) {
    return top;
  }

  candidates.sort((a, b) => {
    const scoreA = (a.totalHeightCss - a.viewportHeightCss) * (a.viewportWidthCss * a.viewportHeightCss);
    const scoreB = (b.totalHeightCss - b.viewportHeightCss) * (b.viewportWidthCss * b.viewportHeightCss);
    return scoreB - scoreA;
  });

  const bestChild = candidates[0];
  const childArea = bestChild.viewportWidthCss * bestChild.viewportHeightCss;
  const childScrollable = bestChild.totalHeightCss - bestChild.viewportHeightCss;

  if (topScrollable <= MIN_SCROLLABLE_RANGE_CSS) {
    return bestChild;
  }

  if (childArea / topArea >= DOMINANT_AREA_RATIO && childScrollable > topScrollable + 50) {
    return bestChild;
  }

  return top;
}
