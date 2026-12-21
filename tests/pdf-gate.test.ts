import { expect, it } from 'vitest';
import { isPdfUrl, isDownloadableHttpUrl, pdfAction } from '../src/shared/pdf-gate';

it('matches PDF paths independently of query and fragment', () => {
  expect(isPdfUrl('https://example.org/file.PDF?a=b#page=1')).toBe(true);
  expect(isPdfUrl('https://example.org/?name=file.pdf')).toBe(false);
  expect(isPdfUrl(undefined)).toBe(false);
  expect(isDownloadableHttpUrl('file:///file.pdf')).toBe(false);
  expect(isDownloadableHttpUrl('https://example.org/file.pdf')).toBe(true);
});

it.each([
  [false, false, 'install'],
  [false, true, 'install'],
  [true, false, 'consent'],
  [true, true, 'send'],
] as const)('connected %s and auto-send %s gives %s', (connected, autoSend, action) => {
  expect(pdfAction(connected, autoSend)).toBe(action);
});
