import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const extensionUrl = 'chrome-extension://test-extension/';
let consent: boolean | undefined;
const fetchReport = vi.fn().mockResolvedValue({ status: 200 });

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  consent = undefined;
  vi.stubGlobal('fetch', fetchReport);
  vi.stubGlobal('chrome', {
    runtime: { getURL: () => extensionUrl, getManifest: () => ({ version: '1.2.3' }) },
    storage: { local: { get: async (key: string) => ({ [key]: consent }) } },
  });
});

afterEach(() => vi.unstubAllGlobals());

describe('Sentry error reporting', () => {
  it('requires opt-in and stops sending after consent is revoked', async () => {
    const { sendErrorDiagnostic } = await import('../src/shared/error-reporting');
    await sendErrorDiagnostic({ operation: 'capture.save', type: 'Error' });
    expect(fetchReport).not.toHaveBeenCalled();

    consent = true;
    await sendErrorDiagnostic({ operation: 'capture.save', type: 'Error' });
    expect(fetchReport).toHaveBeenCalledOnce();

    consent = false;
    await sendErrorDiagnostic({ operation: 'capture.prepare', type: 'Error' });
    expect(fetchReport).toHaveBeenCalledOnce();
  });

  it('sends only fixed diagnostic fields and the extension code location', async () => {
    consent = true;
    const { makeDiagnostic, sendErrorDiagnostic } = await import('../src/shared/error-reporting');
    const privateUrl = 'https://example.test/private?token=secret';
    const failure = new TypeError('invoice.pdf at ' + privateUrl);
    failure.stack = [
      failure.toString(),
      '    at download (' + privateUrl + ':1:1)',
      '    at exportPdf (' + extensionUrl + 'assets/viewer.js:52:7)',
    ].join('\n');

    const diagnostic = makeDiagnostic('export.pdf', failure);
    await sendErrorDiagnostic({ ...diagnostic, title: 'Invoice', document: 'Bank account', url: privateUrl });
    const [endpoint, request] = fetchReport.mock.calls[0];
    const body = String(request.body);
    const [header, item, payload] = body.split('\n').map((line) => JSON.parse(line));
    expect(endpoint).toMatch(/^https:\/\/.+\.sentry\.io\/api\/\d+\/envelope\/$/);
    expect(request.credentials).toBe('omit');
    expect(header.event_id).toBe(payload.event_id);
    expect(item.type).toBe('event');
    expect(payload.release).toBe('printpilot-browser-extension@1.2.3');
    expect(payload.tags).toEqual({ component: 'browser-extension', operation: 'export.pdf' });
    expect(payload.exception.values[0]).toMatchObject({
      type: 'TypeError',
      stacktrace: { frames: [{ filename: 'app:///assets/viewer.js', lineno: 52, colno: 7 }] },
    });
    expect(body).not.toMatch(/secret|invoice\.pdf|example\.test|Invoice|Bank account|test-extension/);
  });

  it('rejects unknown operations and suppresses repeated reports', async () => {
    consent = true;
    const { sendErrorDiagnostic } = await import('../src/shared/error-reporting');
    await sendErrorDiagnostic({ operation: 'https://example.test', type: 'Error' });
    const failure = { operation: 'capture.scroll', type: 'Error' };
    await Promise.all([sendErrorDiagnostic(failure), sendErrorDiagnostic(failure)]);
    expect(fetchReport).toHaveBeenCalledOnce();
  });
});
