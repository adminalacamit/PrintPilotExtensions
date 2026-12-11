import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { buildCaptureFilename } from '../src/shared/filename';
import {
  buildPdfDocument,
  calculatePdfGeometry,
  toWinAnsiSafeText,
} from '../src/shared/pdf-generator';
import { sanitizeBridgeUrl } from '../src/shared/settings';
import { createBufferRowProvider } from '../src/shared/smart-split';

// Minimal valid 1x1 white PNG (67 bytes)
const ONE_BY_ONE_PNG_B64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a8b8AAAAASUVORK5CYII=';
const ONE_BY_ONE_PNG = Uint8Array.from(atob(ONE_BY_ONE_PNG_B64), (c) => c.charCodeAt(0));

describe('pdf-generator', () => {
  it('generates a valid multi-page A4 PDF with URL/date header and page numbers', async () => {
    const width = 400;
    const height = 1400;
    const buf = new Uint8ClampedArray(width * height * 4).fill(255);
    const provider = createBufferRowProvider(buf, width, height);

    const result = await buildPdfDocument(
      provider,
      async (slice) => ({
        bytes: ONE_BY_ONE_PNG,
        format: 'png',
        width,
        height: slice.height,
      }),
      {
        title: 'Fatura Özeti — Şirket İşlemleri',
        url: 'https://alacam.it/products/printpilot?lang=tr',
        capturedAtIso: '2026-12-11T10:15:00.000Z',
      },
      {
        paperSize: 'a4-portrait',
        margins: 'small',
        smartPageSplitting: true,
        includeUrlAndDate: true,
        includePageNumbers: true,
      },
    );

    expect(result.pageCount).toBeGreaterThanOrEqual(2);
    // Check PDF magic header %PDF-
    expect(new TextDecoder('ascii').decode(result.bytes.subarray(0, 5))).toBe('%PDF-');

    const loaded = await PDFDocument.load(result.bytes);
    expect(loaded.getPageCount()).toBe(result.pageCount);
    const firstPage = loaded.getPage(0);
    expect(firstPage.getWidth()).toBeCloseTo(595.28, 1);
    expect(firstPage.getHeight()).toBeCloseTo(841.89, 1);
  });

  it('generates a single continuous PDF page in full-image mode', async () => {
    const width = 600;
    const height = 2400;
    const buf = new Uint8ClampedArray(width * height * 4).fill(255);
    const provider = createBufferRowProvider(buf, width, height);

    const result = await buildPdfDocument(
      provider,
      async (slice) => ({
        bytes: ONE_BY_ONE_PNG,
        format: 'png',
        width,
        height: slice.height,
      }),
      {
        title: 'Long Dashboard',
        url: 'https://example.com/dashboard',
        capturedAtIso: '2026-12-11T10:15:00.000Z',
      },
      {
        paperSize: 'full-image',
        margins: 'none',
        smartPageSplitting: true,
        includeUrlAndDate: false,
        includePageNumbers: false,
      },
    );

    expect(result.pageCount).toBe(1);
    const loaded = await PDFDocument.load(result.bytes);
    expect(loaded.getPageCount()).toBe(1);
    expect(loaded.getPage(0).getHeight()).toBeGreaterThan(2000);
  });

  it('encodes a tall continuous PDF in bands while keeping one page', async () => {
    const width = 4000;
    const height = 13_000;
    const encodedSlices: Array<{ startY: number; height: number }> = [];
    const result = await buildPdfDocument(
      { width, height, getRow: () => new Uint8ClampedArray(width * 4) },
      async (slice) => {
        encodedSlices.push(slice);
        return { bytes: ONE_BY_ONE_PNG, format: 'png', width, height: slice.height };
      },
      { title: 'Long page', url: '', capturedAtIso: '2026-12-11T10:15:00.000Z' },
      {
        paperSize: 'full-image',
        margins: 'none',
        smartPageSplitting: false,
        includeUrlAndDate: false,
        includePageNumbers: false,
      },
    );

    expect(result.slices).toEqual([{ startY: 0, height }]);
    expect(encodedSlices).toEqual([
      { startY: 0, height: 4000 },
      { startY: 4000, height: 4000 },
      { startY: 8000, height: 4000 },
      { startY: 12_000, height: 1000 },
    ]);
    expect((await PDFDocument.load(result.bytes)).getPageCount()).toBe(1);
  });

  it('transliterates Turkish and Unicode characters safely for WinAnsi PDF fonts', () => {
    expect(toWinAnsiSafeText('Çağrı Şimşek — Fatura Özeti İĞÜ')).toBe(
      'Cagri Simsek Fatura Ozeti IGU',
    );
  });

  it('calculates landscape geometry wider than portrait geometry', () => {
    const portrait = calculatePdfGeometry(1200, 3000, {
      paperSize: 'letter-portrait',
      margins: 'small',
      smartPageSplitting: true,
      includeUrlAndDate: false,
      includePageNumbers: true,
    });
    const landscape = calculatePdfGeometry(1200, 3000, {
      paperSize: 'letter-landscape',
      margins: 'small',
      smartPageSplitting: true,
      includeUrlAndDate: false,
      includePageNumbers: true,
    });
    expect(landscape.pageWidthPt).toBeGreaterThan(portrait.pageWidthPt);
    expect(landscape.maxSliceHeightPx).toBeLessThan(portrait.maxSliceHeightPx);
  });
});

describe('filename & bridge URL sanitization', () => {
  it('builds clean cross-platform filenames from URLs', () => {
    const name = buildCaptureFilename(
      'https://www.alacam.it/products/printpilot',
      'PrintPilot',
      '2026-12-11T10:15:00.000Z',
      'pdf',
    );
    expect(name).toMatch(/^alacam-it-\d{8}-\d{4}\.pdf$/);
  });

  it('enforces loopback-only bridge URLs to protect local privacy', () => {
    expect(sanitizeBridgeUrl('http://127.0.0.1:47891/')).toBe('http://127.0.0.1:47891');
    expect(sanitizeBridgeUrl('http://localhost:50000')).toBe('http://localhost:50000');
    // Remote hosts must be rejected and reset to default loopback
    expect(sanitizeBridgeUrl('https://evil.example.com')).toBe('http://127.0.0.1:47891');
    expect(sanitizeBridgeUrl('not-a-url')).toBe('http://127.0.0.1:47891');
  });
});
