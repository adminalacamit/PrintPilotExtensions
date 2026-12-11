import type { CaptureRecord } from './capture-types';
import type { EncodedSlice } from './pdf-generator';
import type { PageSlice, PixelRowProvider } from './smart-split';

const MAX_CHUNK_HEIGHT_PX = 8192;

export interface StitchedChunk {
  startY: number;
  height: number;
  canvas: HTMLCanvasElement;
}

export interface StitchedCapture {
  width: number;
  height: number;
  chunks: StitchedChunk[];
  createRowProvider(): PixelRowProvider;
  encodeSlice(slice: PageSlice, format?: 'jpeg' | 'png', quality?: number): Promise<EncodedSlice>;
  exportFullImageBlob(format: 'png' | 'jpeg', quality?: number): Promise<Blob>;
}

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode captured tile image.'));
    img.src = dataUrl;
  });
}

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
 * Stitches captured viewport tiles into one or more vertically chunked canvases
 * so even ultra-tall pages (>16,384px) render cleanly without hitting browser canvas limits.
 */
export async function stitchCaptureRecord(record: CaptureRecord): Promise<StitchedCapture> {
  if (record.tiles.length === 0) {
    throw new Error('Capture contains no frames.');
  }

  const firstImg = await loadImage(record.tiles[0].dataUrl);
  const scaleX = firstImg.naturalWidth / Math.max(1, record.viewportWidthCss);
  const scaleY = firstImg.naturalHeight / Math.max(1, record.viewportHeightCss);

  const totalWidth = firstImg.naturalWidth;
  const totalHeight = Math.max(
    firstImg.naturalHeight,
    Math.round(record.totalHeightCss * scaleY),
  );

  // Create vertical canvas chunks
  const chunks: StitchedChunk[] = [];
  for (let y = 0; y < totalHeight; y += MAX_CHUNK_HEIGHT_PX) {
    const chunkH = Math.min(MAX_CHUNK_HEIGHT_PX, totalHeight - y);
    const canvas = document.createElement('canvas');
    canvas.width = totalWidth;
    canvas.height = chunkH;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, totalWidth, chunkH);
    }
    chunks.push({ startY: y, height: chunkH, canvas });
  }

  // Paint each tile across intersecting chunks
  for (let i = 0; i < record.tiles.length; i++) {
    const tile = record.tiles[i];
    const img = i === 0 ? firstImg : await loadImage(tile.dataUrl);
    const tileY = Math.round(tile.scrollY * scaleY);
    const tileBottom = tileY + img.naturalHeight;

    for (const chunk of chunks) {
      const chunkBottom = chunk.startY + chunk.height;
      if (tileBottom <= chunk.startY || tileY >= chunkBottom) continue;

      const ctx = chunk.canvas.getContext('2d');
      if (!ctx) continue;

      const overlapTop = Math.max(tileY, chunk.startY);
      const overlapBottom = Math.min(tileBottom, chunkBottom);
      const srcY = overlapTop - tileY;
      const drawH = overlapBottom - overlapTop;
      const dstY = overlapTop - chunk.startY;

      if (drawH > 0) {
        ctx.drawImage(
          img,
          0,
          srcY,
          Math.min(img.naturalWidth, totalWidth),
          drawH,
          0,
          dstY,
          Math.min(img.naturalWidth, totalWidth),
          drawH,
        );
      }
    }
  }

  // Ensure scaleX is referenced cleanly if needed in future horizontal stitching
  void scaleX;

  function drawRangeToCanvas(startY: number, height: number): HTMLCanvasElement {
    const out = document.createElement('canvas');
    out.width = totalWidth;
    out.height = Math.max(1, height);
    const ctx = out.getContext('2d');
    if (!ctx) return out;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, out.width, out.height);

    const endY = startY + height;
    for (const chunk of chunks) {
      const chunkBottom = chunk.startY + chunk.height;
      if (chunkBottom <= startY || chunk.startY >= endY) continue;

      const overlapTop = Math.max(startY, chunk.startY);
      const overlapBottom = Math.min(endY, chunkBottom);
      const srcY = overlapTop - chunk.startY;
      const drawH = overlapBottom - overlapTop;
      const dstY = overlapTop - startY;

      if (drawH > 0) {
        ctx.drawImage(chunk.canvas, 0, srcY, totalWidth, drawH, 0, dstY, totalWidth, drawH);
      }
    }

    return out;
  }

  return {
    width: totalWidth,
    height: totalHeight,
    chunks,
    createRowProvider(): PixelRowProvider {
      // Cache ImageData per chunk lazily for fast smart-split scanning
      const chunkDataCache = new Map<number, Uint8ClampedArray>();
      return {
        width: totalWidth,
        height: totalHeight,
        getRow(y: number): Uint8ClampedArray {
          const clampedY = Math.max(0, Math.min(totalHeight - 1, y));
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
          const offset = localY * totalWidth * 4;
          return data.subarray(offset, offset + totalWidth * 4);
        },
      };
    },
    async encodeSlice(
      slice: PageSlice,
      format: 'jpeg' | 'png' = 'jpeg',
      quality = 0.92,
    ): Promise<EncodedSlice> {
      const sliceCanvas = drawRangeToCanvas(slice.startY, slice.height);
      const mimeType = format === 'png' ? 'image/png' : 'image/jpeg';
      const blob = await canvasToBlob(sliceCanvas, mimeType, format === 'jpeg' ? quality : undefined);
      const bytes = new Uint8Array(await blob.arrayBuffer());
      return {
        bytes,
        format,
        width: sliceCanvas.width,
        height: sliceCanvas.height,
      };
    },
    async exportFullImageBlob(format: 'png' | 'jpeg', quality = 0.92): Promise<Blob> {
      const mimeType = format === 'png' ? 'image/png' : 'image/jpeg';
      if (chunks.length === 1) {
        return canvasToBlob(chunks[0].canvas, mimeType, format === 'jpeg' ? quality : undefined);
      }
      // Combine chunks into one canvas (downscaling gracefully only if exceeding 16,384px limit)
      const MAX_SINGLE_CANVAS_H = 16384;
      const scale = totalHeight > MAX_SINGLE_CANVAS_H ? MAX_SINGLE_CANVAS_H / totalHeight : 1;
      const out = document.createElement('canvas');
      out.width = Math.max(1, Math.round(totalWidth * scale));
      out.height = Math.max(1, Math.round(totalHeight * scale));
      const ctx = out.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, out.width, out.height);
        for (const chunk of chunks) {
          ctx.drawImage(
            chunk.canvas,
            0,
            0,
            chunk.canvas.width,
            chunk.canvas.height,
            0,
            Math.round(chunk.startY * scale),
            out.width,
            Math.round(chunk.height * scale),
          );
        }
      }
      return canvasToBlob(out, mimeType, format === 'jpeg' ? quality : undefined);
    },
  };
}
