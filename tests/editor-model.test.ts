import { describe, expect, it } from 'vitest';
import {
  clampCropRect,
  EditorHistory,
  hasEdits,
  normalizeRect,
  viewPointToSource,
} from '../src/shared/editor-model';

describe('editor-model', () => {
  it('keeps pen strokes independent from the live draft across undo and redo', () => {
    const history = new EditorHistory();
    const points = [{ x: 5, y: 10 }, { x: 12, y: 20 }];
    history.addAnnotation({ type: 'pen', id: '1', points, strokeWidth: 3, color: '#123456' });
    points[0].x = 100;
    history.addAnnotation({
      type: 'ellipse', id: '2', x: 1, y: 1, width: 15, height: 20, color: '#123456', strokeWidth: 3,
    });
    expect(history.undo().annotations[0]).toMatchObject({ points: [{ x: 5, y: 10 }, { x: 12, y: 20 }] });
    expect(history.redo().annotations[1].type).toBe('ellipse');
  });

  it('normalizes dragged rectangles regardless of drag direction and clamps to bounds', () => {
    const r = normalizeRect(300, 400, 100, 50, 500, 500);
    expect(r).toEqual({ x: 100, y: 50, width: 200, height: 350 });

    const clamped = normalizeRect(-50, -20, 999, 888, 500, 400);
    expect(clamped).toEqual({ x: 0, y: 0, width: 500, height: 400 });
  });

  it('rejects tiny crops below minimum pixel threshold', () => {
    expect(clampCropRect({ x: 10, y: 10, width: 8, height: 8 }, 500, 500)).toBeNull();
    expect(clampCropRect({ x: 10, y: 20, width: 120, height: 80 }, 500, 500)).toEqual({
      x: 10,
      y: 20,
      width: 120,
      height: 80,
    });
  });

  it('maps view coordinates back into source image space when cropped', () => {
    expect(viewPointToSource(40, 60, null)).toEqual({ x: 40, y: 60 });
    expect(viewPointToSource(40, 60, { x: 100, y: 250, width: 400, height: 400 })).toEqual({
      x: 140,
      y: 310,
    });
  });

  it('supports immutable undo, redo, branch clearing, and reset in EditorHistory', () => {
    const history = new EditorHistory();
    expect(history.canUndo).toBe(false);
    expect(history.canRedo).toBe(false);
    expect(hasEdits(history.state)).toBe(false);

    history.addAnnotation({
      id: 'a1',
      type: 'blur',
      x: 10,
      y: 20,
      width: 100,
      height: 40,
      blockSize: 16,
    });
    expect(history.state.annotations).toHaveLength(1);
    expect(history.canUndo).toBe(true);
    expect(hasEdits(history.state)).toBe(true);

    history.setCrop({ x: 0, y: 10, width: 300, height: 200 });
    expect(history.state.crop).toEqual({ x: 0, y: 10, width: 300, height: 200 });

    // Undo crop
    history.undo();
    expect(history.state.crop).toBeNull();
    expect(history.state.annotations).toHaveLength(1);
    expect(history.canRedo).toBe(true);

    // Redo crop
    history.redo();
    expect(history.state.crop).toEqual({ x: 0, y: 10, width: 300, height: 200 });

    // Undo and commit new annotation -> clears redo branch
    history.undo();
    history.addAnnotation({
      id: 'a2',
      type: 'text',
      x: 50,
      y: 50,
      text: 'Check total',
      color: '#ef4444',
      fontSize: 28,
      withBackground: true,
    });
    expect(history.canRedo).toBe(false);
    expect(history.state.annotations).toHaveLength(2);

    // Reset all edits (and allow undoing the reset!)
    history.resetAll();
    expect(hasEdits(history.state)).toBe(false);
    expect(history.canUndo).toBe(true);
    history.undo();
    expect(history.state.annotations).toHaveLength(2);
  });
});
