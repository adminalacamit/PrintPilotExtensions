import type { FrameClipRect } from './capture-types';

const DEFAULT_PADDING_CSS = 32;
const MIN_CLIP_WIDTH_CSS = 200;
/** Only narrow when it removes a meaningful amount of empty margin. */
const MAX_NARROW_RATIO = 0.92;

/**
 * Narrows a scroll-container clip horizontally to the measured content column.
 * Chat-style apps center a ~700px column inside a very wide pane; without this the
 * capture is mostly empty margin. Returns the original clip when there is nothing to gain.
 */
export function narrowClipToContent(
  clip: FrameClipRect,
  contentLeftCss: number,
  contentRightCss: number,
  paddingCss = DEFAULT_PADDING_CSS,
): FrameClipRect {
  if (
    !Number.isFinite(contentLeftCss) ||
    !Number.isFinite(contentRightCss) ||
    contentRightCss <= contentLeftCss
  ) {
    return clip;
  }

  const clipRight = clip.leftCss + clip.widthCss;
  const left = Math.max(clip.leftCss, Math.floor(contentLeftCss - paddingCss));
  const right = Math.min(clipRight, Math.ceil(contentRightCss + paddingCss));
  const width = right - left;

  if (width < MIN_CLIP_WIDTH_CSS || width > clip.widthCss * MAX_NARROW_RATIO) {
    return clip;
  }

  return { ...clip, leftCss: left, widthCss: width };
}
