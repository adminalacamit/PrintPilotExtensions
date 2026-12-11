import { describe, expect, it } from 'vitest';
import {
  buildCaptureFilename,
  buildDownloadPath,
  sanitizeDownloadDirectory,
} from '../src/shared/filename';

describe('filename & download directory helpers', () => {
  it('sanitizes valid directory names and nested subdirectories', () => {
    expect(sanitizeDownloadDirectory('screencaptures')).toBe('screencaptures');
    expect(sanitizeDownloadDirectory('PrintPilot/2026_reports/sub-dir')).toBe(
      'PrintPilot/2026_reports/sub-dir',
    );
    expect(sanitizeDownloadDirectory('\\PrintPilot\\captures\\')).toBe('PrintPilot/captures');
  });

  it('strips invalid characters, path traversal segments, and extra slashes', () => {
    expect(sanitizeDownloadDirectory('../../../etc/passwd')).toBe('etc/passwd');
    expect(sanitizeDownloadDirectory('my folder: *?"<>| / sub//dir')).toBe('myfolder/sub/dir');
    expect(sanitizeDownloadDirectory('   ///   ')).toBe('');
    expect(sanitizeDownloadDirectory('')).toBe('');
  });

  it('builds relative download paths with optional subdirectory', () => {
    expect(buildDownloadPath('example-20261211-1200.pdf', '')).toBe('example-20261211-1200.pdf');
    expect(buildDownloadPath('example-20261211-1200.pdf', 'screencaptures')).toBe(
      'screencaptures/example-20261211-1200.pdf',
    );
    expect(buildDownloadPath('example-20261211-1200.png', '/PrintPilot/web/')).toBe(
      'PrintPilot/web/example-20261211-1200.png',
    );
  });

  it('builds sanitized capture filenames from URL and timestamp', () => {
    const name = buildCaptureFilename(
      'https://www.example.com/docs/page',
      'Docs Page',
      '2026-12-11T09:05:00.000Z',
      'pdf',
    );
    expect(name).toMatch(/^example-com-\d{8}-\d{4}\.pdf$/);

    const localName = buildCaptureFilename(
      'file:///C:/Users/Test/Fatura_2026-118.html',
      'Fatura 2026-118',
      '2026-12-11T09:05:00.000Z',
      'pdf',
    );
    expect(localName).toMatch(/^fatura-2026-118-\d{8}-\d{4}\.pdf$/);
  });
});
