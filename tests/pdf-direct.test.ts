import { PDFDocument } from 'pdf-lib';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  base64ToBytes,
  extractPdfFilename,
  fetchOriginalPdf,
  isValidPdfBytes,
  MAX_DIRECT_PDF_BYTES,
  readPdfPageCount,
} from '../src/shared/pdf-direct';

afterEach(() => vi.unstubAllGlobals());

describe('pdf-direct helpers', () => {
  it('validates %PDF- magic header and rejects non-PDF or oversized buffers', () => {
    const valid = new TextEncoder().encode('%PDF-1.7\n...');
    const invalid = new TextEncoder().encode('<html>Not a PDF</html>');
    const tiny = new Uint8Array([0x25, 0x50]);

    expect(isValidPdfBytes(valid)).toBe(true);
    expect(isValidPdfBytes(invalid)).toBe(false);
    expect(isValidPdfBytes(tiny)).toBe(false);
    expect(MAX_DIRECT_PDF_BYTES).toBe(50 * 1024 * 1024);
  });

  it('extracts clean PDF filenames from web URLs, file URLs, and titles', () => {
    expect(extractPdfFilename('https://erp.example.com/invoices/INV-2026-118.pdf?sig=xyz')).toBe(
      'INV-2026-118.pdf',
    );
    expect(extractPdfFilename('file:///C:/Users/Test/Fatura%202026.pdf')).toBe('Fatura 2026.pdf');
    expect(extractPdfFilename('https://erp.example.com/download', 'Fatura 2026-118')).toBe(
      'download.pdf',
    );
    expect(extractPdfFilename('https://erp.example.com/', 'Fatura 2026-118')).toBe(
      'Fatura 2026-118.pdf',
    );
    expect(extractPdfFilename('not-a-url', '')).toBe('document.pdf');
  });

  it('decodes base64 PDF payload accurately back into bytes', () => {
    const original = '%PDF-1.4\nhello';
    const b64 = btoa(original);
    const decoded = base64ToBytes(b64);
    expect(isValidPdfBytes(decoded)).toBe(true);
    expect(new TextDecoder().decode(decoded)).toBe(original);
  });

  it('cancels a response without a content length once it passes the byte limit', async () => {
    const cancel = vi.fn();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array(4));
        controller.enqueue(new Uint8Array(4));
      },
      cancel,
    });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(stream)));

    await expect(fetchOriginalPdf('https://example.test/document.pdf', 6, false))
      .resolves.toEqual({ error: 'TOO_LARGE' });
    expect(cancel).toHaveBeenCalledOnce();
  });

  it('serializes chunked bytes without changing the original PDF or its page count', async () => {
    const doc = await PDFDocument.create();
    doc.addPage();
    doc.addPage();
    const bytes = await doc.save();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(new Uint8Array(bytes))));
    const result = await fetchOriginalPdf('https://example.test/document.pdf', 50_000, true);
    expect(result).toHaveProperty('base64');
    if (!('base64' in result)) throw new Error('Expected a base64 PDF.');

    const decoded = base64ToBytes(result.base64);
    expect(decoded).toEqual(bytes);
    await expect(readPdfPageCount(decoded)).resolves.toBe(2);
  });
});
