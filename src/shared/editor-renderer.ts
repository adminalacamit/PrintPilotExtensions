import type { Annotation, CropRect, EditorState } from './editor-model';
import type { EncodedSlice } from './pdf-generator';
import type { PageSlice, PixelRowProvider } from './smart-split';
import {
  exportChunksToBlob,
  type FullImageExportOptions,
  type StitchedCapture,
  type StitchedChunk,
} from './stitcher';

const MAX_CHUNK_HEIGHT_PX = 8192;

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality?: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error(`Failed to encode canvas as ${mimeType}`));
          return;
        }
        resolve(blob);
      },
      mimeType,
      quality,
    );
  });
}

/**
 * Applies a mosaic effect by averaging the colors in each pixel block.
 */
function applyMosaicBlur(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  blockSize: number,
): void {
  const cw = ctx.canvas.width;
  const ch = ctx.canvas.height;
  const rx = Math.max(0, Math.floor(x));
  const ry = Math.max(0, Math.floor(y));
  const rx2 = Math.min(cw, Math.ceil(x + width));
  const ry2 = Math.min(ch, Math.ceil(y + height));
  const rw = rx2 - rx;
  const rh = ry2 - ry;
  if (rw <= 0 || rh <= 0) return;

  const imgData = ctx.getImageData(rx, ry, rw, rh);
  const data = imgData.data;
  const step = Math.max(6, Math.round(blockSize));

  for (let by = 0; by < rh; by += step) {
    const bh = Math.min(step, rh - by);
    for (let bx = 0; bx < rw; bx += step) {
      const bw = Math.min(step, rw - bx);
      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      let count = 0;

      for (let py = by; py < by + bh; py++) {
        for (let px = bx; px < bx + bw; px++) {
          const idx = (py * rw + px) * 4;
          rSum += data[idx];
          gSum += data[idx + 1];
          bSum += data[idx + 2];
          count++;
        }
      }

      const avgR = Math.round(rSum / count);
      const avgG = Math.round(gSum / count);
      const avgB = Math.round(bSum / count);

      for (let py = by; py < by + bh; py++) {
        for (let px = bx; px < bx + bw; px++) {
          const idx = (py * rw + px) * 4;
          data[idx] = avgR;
          data[idx + 1] = avgG;
          data[idx + 2] = avgB;
          data[idx + 3] = 255;
        }
      }
    }
  }

  ctx.putImageData(imgData, rx, ry);
}

function drawArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  strokeWidth: number,
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 2) return;

  const angle = Math.atan2(dy, dx);
  const headLen = Math.max(14, strokeWidth * 4.2);
  const headAngle = Math.PI / 6.5;

  const shaftEndX = x2 - Math.cos(angle) * (headLen * 0.72);
  const shaftEndY = y2 - Math.sin(angle) * (headLen * 0.72);

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = strokeWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(shaftEndX, shaftEndY);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(
    x2 - headLen * Math.cos(angle - headAngle),
    y2 - headLen * Math.sin(angle - headAngle),
  );
  ctx.lineTo(
    x2 - headLen * Math.cos(angle + headAngle),
    y2 - headLen * Math.sin(angle + headAngle),
  );
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawTextAnnotation(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  color: string,
  fontSize: number,
  withBackground: boolean,
): void {
  const lines = text.split('\n').filter((l) => l.length > 0);
  if (lines.length === 0) return;

  ctx.save();
  ctx.font = `700 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
  ctx.textBaseline = 'top';

  const lineHeight = Math.round(fontSize * 1.3);
  const padX = Math.round(fontSize * 0.45);
  const padY = Math.round(fontSize * 0.28);

  let maxWidth = 0;
  for (const line of lines) {
    maxWidth = Math.max(maxWidth, ctx.measureText(line).width);
  }
  const boxW = maxWidth + padX * 2;
  const boxH = lines.length * lineHeight + padY * 2;

  if (withBackground) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2, Math.round(fontSize * 0.08));
    const r = Math.max(6, Math.round(fontSize * 0.25));
    ctx.beginPath();
    ctx.roundRect(x - padX, y - padY, boxW, boxH, r);
    ctx.fill();
    ctx.stroke();
  }

  ctx.fillStyle = color;
  lines.forEach((line, idx) => {
    ctx.fillText(line, x, y + idx * lineHeight);
  });
  ctx.restore();
}

/**
 * Renders a list of source-space annotations onto a target canvas shifted by (offsetX, offsetY).
 */
export function renderAnnotationsOnCanvas(
  ctx: CanvasRenderingContext2D,
  annotations: readonly Annotation[],
  offsetX: number,
  offsetY: number,
): void {
  const cw = ctx.canvas.width;
  const ch = ctx.canvas.height;

  for (const ann of annotations) {
    if (ann.type === 'redact') {
      const left = Math.floor(ann.x - offsetX);
      const top = Math.floor(ann.y - offsetY);
      const right = Math.ceil(ann.x + ann.width - offsetX);
      const bottom = Math.ceil(ann.y + ann.height - offsetY);
      ctx.save();
      ctx.fillStyle = '#000000';
      ctx.fillRect(left, top, right - left, bottom - top);
      ctx.restore();
    } else if (ann.type === 'blur') {
      const lx = ann.x - offsetX;
      const ly = ann.y - offsetY;
      if (lx + ann.width < 0 || ly + ann.height < 0 || lx > cw || ly > ch) continue;
      applyMosaicBlur(ctx, lx, ly, ann.width, ann.height, ann.blockSize);
    } else if (ann.type === 'highlight') {
      const lx = ann.x - offsetX;
      const ly = ann.y - offsetY;
      if (lx + ann.width < 0 || ly + ann.height < 0 || lx > cw || ly > ch) continue;
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      ctx.globalAlpha = ann.opacity;
      ctx.fillStyle = ann.color;
      ctx.fillRect(lx, ly, ann.width, ann.height);
      ctx.restore();
    } else if (ann.type === 'pen') {
      ctx.save();
      ctx.strokeStyle = ann.color;
      ctx.lineWidth = ann.strokeWidth;
      ctx.lineJoin = ctx.lineCap = 'round';
      ctx.beginPath();
      for (const point of ann.points) ctx.lineTo(point.x - offsetX, point.y - offsetY);
      ctx.stroke();
      ctx.restore();
    } else if (ann.type === 'rect' || ann.type === 'ellipse') {
      const lx = ann.x - offsetX;
      const ly = ann.y - offsetY;
      if (lx + ann.width + ann.strokeWidth < 0 || ly + ann.height + ann.strokeWidth < 0) continue;
      if (lx - ann.strokeWidth > cw || ly - ann.strokeWidth > ch) continue;
      ctx.save();
      ctx.strokeStyle = ann.color;
      ctx.lineWidth = ann.strokeWidth;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      if (ann.type === 'ellipse') {
        ctx.ellipse(lx + ann.width / 2, ly + ann.height / 2, ann.width / 2, ann.height / 2, 0, 0, Math.PI * 2);
      } else {
        ctx.roundRect(lx, ly, ann.width, ann.height, Math.min(8, ann.strokeWidth * 1.5));
      }
      ctx.stroke();
      ctx.restore();
    } else if (ann.type === 'arrow') {
      const x1 = ann.x1 - offsetX;
      const y1 = ann.y1 - offsetY;
      const x2 = ann.x2 - offsetX;
      const y2 = ann.y2 - offsetY;
      const margin = ann.strokeWidth * 6;
      if (
        Math.max(x1, x2) + margin < 0 ||
        Math.max(y1, y2) + margin < 0 ||
        Math.min(x1, x2) - margin > cw ||
        Math.min(y1, y2) - margin > ch
      ) {
        continue;
      }
      drawArrow(ctx, x1, y1, x2, y2, ann.color, ann.strokeWidth);
    } else if (ann.type === 'step') {
      const x = ann.x - offsetX;
      const y = ann.y - offsetY;
      const radius = Math.round(ann.fontSize * 0.8);
      if (x + radius < 0 || y + radius < 0 || x - radius > cw || y - radius > ch) continue;
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fillStyle = ann.color;
      ctx.fill();
      ctx.lineWidth = Math.max(2, radius / 10);
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.font = `bold ${ann.fontSize}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeText(String(ann.number), x, y, radius * 1.5);
      ctx.fillText(String(ann.number), x, y, radius * 1.5);
      ctx.restore();
    } else if (ann.type === 'text') {
      const lx = ann.x - offsetX;
      const ly = ann.y - offsetY;
      if (ly > ch + ann.fontSize * 4 || ly + ann.fontSize * 12 < 0) continue;
      drawTextAnnotation(
        ctx,
        lx,
        ly,
        ann.text,
        ann.color,
        ann.fontSize,
        ann.withBackground,
      );
    }
  }
}

/**
 * Draws a live crop selection overlay (dimmed outside area + dashed frame) on a chunk canvas.
 */
export function renderCropDraftOverlay(
  ctx: CanvasRenderingContext2D,
  cropDraft: CropRect,
  offsetX: number,
  offsetY: number,
): void {
  const cw = ctx.canvas.width;
  const ch = ctx.canvas.height;
  const lx = cropDraft.x - offsetX;
  const ly = cropDraft.y - offsetY;
  const rx = lx + cropDraft.width;
  const by = ly + cropDraft.height;

  ctx.save();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.48)';

  // Draw dimmed mask outside the crop rectangle using even-odd path
  ctx.beginPath();
  ctx.rect(0, 0, cw, ch);
  const clipX = Math.max(0, lx);
  const clipY = Math.max(0, ly);
  const clipW = Math.max(0, Math.min(cw, rx) - clipX);
  const clipH = Math.max(0, Math.min(ch, by) - clipY);
  if (clipW > 0 && clipH > 0) {
    ctx.rect(clipX, clipY, clipW, clipH);
  }
  ctx.fill('evenodd');

  // Selection border
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.strokeRect(lx, ly, cropDraft.width, cropDraft.height);

  ctx.strokeStyle = '#2563eb';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 6]);
  ctx.strokeRect(lx, ly, cropDraft.width, cropDraft.height);
  ctx.restore();
}

/**
 * Draws a rectangular sub-region from source stitched chunks onto a destination canvas context.
 */
export function drawSourceRegion(
  sourceChunks: readonly StitchedChunk[],
  dstCtx: CanvasRenderingContext2D,
  srcX: number,
  srcY: number,
  width: number,
  height: number,
): void {
  dstCtx.fillStyle = '#ffffff';
  dstCtx.fillRect(0, 0, width, height);

  const srcEndY = srcY + height;
  for (const chunk of sourceChunks) {
    const chunkBottom = chunk.startY + chunk.height;
    if (chunkBottom <= srcY || chunk.startY >= srcEndY) continue;

    const overlapTop = Math.max(srcY, chunk.startY);
    const overlapBottom = Math.min(srcEndY, chunkBottom);
    const localSrcY = overlapTop - chunk.startY;
    const drawH = overlapBottom - overlapTop;
    const dstY = overlapTop - srcY;

    if (drawH > 0) {
      dstCtx.drawImage(
        chunk.canvas,
        srcX,
        localSrcY,
        width,
        drawH,
        0,
        dstY,
        width,
        drawH,
      );
    }
  }
}

/**
 * Produces a composited, cropped, annotated StitchedCapture ready for live display,
 * smart PDF splitting, PNG/JPG download, clipboard copy, and PrintPilot handoff.
 */
export function buildEditedCapture(
  source: StitchedCapture,
  editorState: EditorState,
  draftAnnotation?: Annotation | null,
  draftCrop?: CropRect | null,
): StitchedCapture {
  const activeCrop = editorState.crop;
  const originX = activeCrop ? activeCrop.x : 0;
  const originY = activeCrop ? activeCrop.y : 0;
  const outWidth = activeCrop ? activeCrop.width : source.width;
  const outHeight = activeCrop ? activeCrop.height : source.height;

  const allAnnotations = draftAnnotation
    ? [...editorState.annotations, draftAnnotation]
    : editorState.annotations;

  const chunks: StitchedChunk[] = [];
  for (let y = 0; y < outHeight; y += MAX_CHUNK_HEIGHT_PX) {
    const chunkH = Math.min(MAX_CHUNK_HEIGHT_PX, outHeight - y);
    const canvas = document.createElement('canvas');
    canvas.width = outWidth;
    canvas.height = chunkH;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      drawSourceRegion(source.chunks, ctx, originX, originY + y, outWidth, chunkH);
      if (allAnnotations.length > 0) {
        renderAnnotationsOnCanvas(ctx, allAnnotations, originX, originY + y);
      }
      if (draftCrop) {
        renderCropDraftOverlay(ctx, draftCrop, originX, originY + y);
      }
    }
    chunks.push({ startY: y, height: chunkH, canvas });
  }

  function renderSliceCanvas(slice: PageSlice): HTMLCanvasElement {
    const out = document.createElement('canvas');
    out.width = outWidth;
    out.height = Math.max(1, slice.height);
    const ctx = out.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      drawSourceRegion(chunks, ctx, 0, slice.startY, outWidth, slice.height);
    }
    return out;
  }

  return {
    width: outWidth,
    height: outHeight,
    chunks,
    createRowProvider(): PixelRowProvider {
      const chunkDataCache = new Map<number, Uint8ClampedArray>();
      return {
        width: outWidth,
        height: outHeight,
        getRow(y: number): Uint8ClampedArray {
          const clampedY = Math.max(0, Math.min(outHeight - 1, y));
          const chunkIdx = Math.min(
            chunks.length - 1,
            Math.floor(clampedY / MAX_CHUNK_HEIGHT_PX),
          );
          const chunk = chunks[chunkIdx];
          let data = chunkDataCache.get(chunkIdx);
          if (!data) {
            const ctx = chunk.canvas.getContext('2d', { willReadFrequently: true });
            data = ctx
              ? ctx.getImageData(0, 0, chunk.canvas.width, chunk.canvas.height).data
              : new Uint8ClampedArray(chunk.canvas.width * chunk.canvas.height * 4);
            chunkDataCache.set(chunkIdx, data);
          }
          const localY = Math.max(0, Math.min(chunk.height - 1, clampedY - chunk.startY));
          const offset = localY * outWidth * 4;
          return data.subarray(offset, offset + outWidth * 4);
        },
      };
    },
    async encodeSlice(
      slice: PageSlice,
      format: 'jpeg' | 'png' = 'jpeg',
      quality = 0.92,
    ): Promise<EncodedSlice> {
      const sliceCanvas = renderSliceCanvas(slice);
      const mimeType = format === 'png' ? 'image/png' : 'image/jpeg';
      const blob = await canvasToBlob(
        sliceCanvas,
        mimeType,
        format === 'jpeg' ? quality : undefined,
      );
      const bytes = new Uint8Array(await blob.arrayBuffer());
      return {
        bytes,
        format,
        width: sliceCanvas.width,
        height: sliceCanvas.height,
      };
    },
    async exportFullImageBlob(
      format: 'png' | 'jpeg',
      quality = 0.92,
      options?: FullImageExportOptions,
    ): Promise<Blob> {
      return exportChunksToBlob(chunks, outWidth, outHeight, format, quality, options);
    },
  };
}
