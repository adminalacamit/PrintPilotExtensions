export type EditorTool = 'pen' | 'ellipse' | 'none' | 'crop' | 'redact' | 'blur' | 'highlight' | 'arrow' | 'rect' | 'text' | 'step';

export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface RedactAnnotation extends CropRect {
  id: string;
  type: 'redact';
}

export interface BlurAnnotation {
  id: string;
  type: 'blur';
  x: number;
  y: number;
  width: number;
  height: number;
  /** Mosaic block size in native image pixels */
  blockSize: number;
}

export interface HighlightAnnotation {
  id: string;
  type: 'highlight';
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  opacity: number;
}

export interface RectAnnotation {
  id: string;
  type: 'rect' | 'ellipse';
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  strokeWidth: number;
}

export interface ArrowAnnotation {
  id: string;
  type: 'arrow';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  strokeWidth: number;
}

export interface TextAnnotation {
  id: string;
  type: 'text';
  x: number;
  y: number;
  text: string;
  color: string;
  fontSize: number;
  withBackground: boolean;
}

export interface StepAnnotation {
  id: string;
  type: 'step';
  x: number;
  y: number;
  number: number;
  color: string;
  fontSize: number;
}

export interface PenAnnotation {
  id: string;
  type: 'pen';
  points: { x: number; y: number }[];
  color: string;
  strokeWidth: number;
}

export type Annotation =
  | PenAnnotation
  | RedactAnnotation
  | BlurAnnotation
  | HighlightAnnotation
  | RectAnnotation
  | ArrowAnnotation
  | TextAnnotation
  | StepAnnotation;

export interface EditorState {
  crop: CropRect | null;
  annotations: Annotation[];
}

export function createEmptyEditorState(): EditorState {
  return {
    crop: null,
    annotations: [],
  };
}

export function cloneEditorState(state: EditorState): EditorState {
  return {
    crop: state.crop ? { ...state.crop } : null,
    annotations: state.annotations.map((ann) => ann.type === 'pen'
      ? { ...ann, points: ann.points.map(point => ({ ...point })) }
      : { ...ann }),
  };
}

export function hasEdits(state: EditorState): boolean {
  return state.crop !== null || state.annotations.length > 0;
}

/**
 * Normalizes a dragged box (x1,y1 -> x2,y2) and clamps it within image bounds.
 */
export function normalizeRect(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  maxWidth: number,
  maxHeight: number,
): CropRect {
  const left = Math.max(0, Math.min(maxWidth, Math.round(Math.min(x1, x2))));
  const top = Math.max(0, Math.min(maxHeight, Math.round(Math.min(y1, y2))));
  const right = Math.max(0, Math.min(maxWidth, Math.round(Math.max(x1, x2))));
  const bottom = Math.max(0, Math.min(maxHeight, Math.round(Math.max(y1, y2))));
  return {
    x: left,
    y: top,
    width: Math.max(0, right - left),
    height: Math.max(0, bottom - top),
  };
}

/**
 * Clamps a crop rectangle to valid positive bounds inside the source image.
 * Returns null if the resulting crop is too tiny (< 16x16 px).
 */
export function clampCropRect(
  rect: CropRect,
  imageWidth: number,
  imageHeight: number,
  minSizePx = 16,
): CropRect | null {
  const normalized = normalizeRect(
    rect.x,
    rect.y,
    rect.x + rect.width,
    rect.y + rect.height,
    imageWidth,
    imageHeight,
  );
  if (normalized.width < minSizePx || normalized.height < minSizePx) {
    return null;
  }
  return normalized;
}

/**
 * Maps a point from currently visible (possibly cropped) coordinates into
 * original source image coordinates.
 */
export function viewPointToSource(
  viewX: number,
  viewY: number,
  crop: CropRect | null,
): { x: number; y: number } {
  return {
    x: Math.round(viewX + (crop?.x ?? 0)),
    y: Math.round(viewY + (crop?.y ?? 0)),
  };
}

export function generateAnnotationId(): string {
  return `ann-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Immutable Undo / Redo history manager for non-destructive screenshot editing.
 */
export class EditorHistory {
  private past: EditorState[] = [];
  private present: EditorState;
  private future: EditorState[] = [];
  private readonly maxHistory: number;

  constructor(initial?: EditorState, maxHistory = 50) {
    this.present = initial ? cloneEditorState(initial) : createEmptyEditorState();
    this.maxHistory = maxHistory;
  }

  get state(): EditorState {
    return this.present;
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  commit(nextState: EditorState): EditorState {
    this.past.push(cloneEditorState(this.present));
    if (this.past.length > this.maxHistory) {
      this.past.shift();
    }
    this.present = cloneEditorState(nextState);
    this.future = [];
    return this.present;
  }

  addAnnotation(annotation: Annotation): EditorState {
    return this.commit({
      crop: this.present.crop,
      annotations: [...this.present.annotations, annotation],
    });
  }

  setCrop(crop: CropRect | null): EditorState {
    return this.commit({
      crop: crop ? { ...crop } : null,
      annotations: this.present.annotations,
    });
  }

  resetAll(): EditorState {
    if (!hasEdits(this.present)) return this.present;
    return this.commit(createEmptyEditorState());
  }

  undo(): EditorState {
    const prev = this.past.pop();
    if (!prev) return this.present;
    this.future.push(cloneEditorState(this.present));
    this.present = prev;
    return this.present;
  }

  redo(): EditorState {
    const next = this.future.pop();
    if (!next) return this.present;
    this.past.push(cloneEditorState(this.present));
    this.present = next;
    return this.present;
  }
}
