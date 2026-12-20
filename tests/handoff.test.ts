import { afterEach, describe, expect, it, vi } from 'vitest';
import { sendPdfToPrintPilot, type SendToPrintPilotPayload } from '../src/shared/printpilot-bridge';
import { MAX_PDF_BYTES, MAX_STITCH_PIXELS, computeScaledDimensions } from '../src/shared/image-limits';
import { createPixelRows, MAX_CHUNK_HEIGHT_PX } from '../src/shared/stitcher';
import { handoffMessages } from '../src/shared/handoff-messages';
import { SUPPORTED_LANGUAGES } from '../src/shared/i18n';

function send(pdfBytes = new Uint8Array([37, 80, 68, 70, 45])) {
  const payload: SendToPrintPilotPayload = {
    filename: 'sample.pdf', title: 'Test', sourceUrl: '', capturedAtIso: '2026-12-01T10:00:00Z',
    paperSize: 'a4-portrait', pageCount: 1, pdfBytes,
  };
  vi.stubGlobal('chrome', { runtime: { getManifest: () => ({ version: '9.4.1' }) } });
  return sendPdfToPrintPilot(payload);
}

afterEach(() => { vi.unstubAllGlobals(); });

describe('desktop handoff', () => {
  it('accepts a confirmed job and reports the installed version', async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json({ ok: true, jobId: 'pp-ext-123' }));
    vi.stubGlobal('fetch', fetch);
    expect(await send()).toEqual({ ok: true, jobId: 'pp-ext-123' });
    expect(fetch.mock.calls[0][1].headers['X-PrintPilot-Client-Version']).toBe('9.4.1');
  });

  it.each(['{}', 'null', '{"ok":true}', '{"ok":true,"jobId":" "}', '{"jobId":"1"}', 'invalid'])(
    'never acknowledges or automatically retries %s', async (body) => {
      const fetch = vi.fn().mockResolvedValue(new Response(body));
      vi.stubGlobal('fetch', fetch);
      expect(await send()).toMatchObject({ ok: false, errorCode: 'UNCONFIRMED' });
      expect(fetch).toHaveBeenCalledOnce();
    },
  );

  it('reports timeout without claiming the app was closed', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new DOMException('Timeout', 'TimeoutError')));
    expect((await send()).errorCode).toBe('UNCONFIRMED');
  });

  it('refuses oversized payloads before making a request and distinguishes HTTP 413', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 413 }));
    vi.stubGlobal('fetch', fetch);
    expect((await send(new Uint8Array(MAX_PDF_BYTES + 1))).errorCode).toBe('TOO_LARGE');
    expect(fetch).not.toHaveBeenCalled();
    expect((await send()).errorCode).toBe('TOO_LARGE');
  });

  it('provides all notices for every supported language', () => {
    for (const { code } of SUPPORTED_LANGUAGES) {
      expect(Object.values(handoffMessages(code)).every(message => message.length > 0)).toBe(true);
    }
  });
});

describe('capture memory', () => {
  it('bounds the full-resolution canvas area without changing small images', () => {
    expect(computeScaledDimensions(1920, 1080, { maxPixels: MAX_STITCH_PIXELS }).resized).toBe(false);
    const size = computeScaledDimensions(3840, 90000, { maxPixels: MAX_STITCH_PIXELS });
    expect(size.width * size.height).toBeLessThanOrEqual(MAX_STITCH_PIXELS);
  });

  it('reads narrow bands and discards the old one across chunk boundaries', () => {
    const read = vi.fn((_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }));
    const canvas = { getContext: () => ({ getImageData: read }) } as unknown as HTMLCanvasElement;
    const rows = createPixelRows([
      { startY: 0, height: MAX_CHUNK_HEIGHT_PX, canvas },
      { startY: MAX_CHUNK_HEIGHT_PX, height: 3, canvas },
    ], 2000, MAX_CHUNK_HEIGHT_PX + 3);
    rows.getRow(0);
    rows.getRow(1);
    expect(read).toHaveBeenCalledOnce();
    rows.getRow(MAX_CHUNK_HEIGHT_PX + 2);
    expect(read).toHaveBeenLastCalledWith(0, 0, 2000, 3);
    rows.getRow(0);
    expect(read).toHaveBeenCalledTimes(3);
    expect(read.mock.calls[0][3]).toBeLessThanOrEqual(32);
  });
});
