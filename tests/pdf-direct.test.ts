import { describe, expect, it } from 'vitest';
import {
  base64ToBytes,
  extractPdfFilename,
  isValidPdfBytes,
  MAX_DIRECT_PDF_BYTES,
} from '../src/shared/pdf-direct';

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
});
