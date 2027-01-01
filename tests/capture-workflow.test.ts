import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackgroundMessage, CaptureMode, CaptureProgress, CaptureRecord } from '../src/shared/capture-types';

const database = vi.hoisted(() => ({
  saveCaptureRecord: vi.fn(async (_record: CaptureRecord) => {}),
  deleteCaptureRecord: vi.fn(async (_id: string) => {}),
}));
vi.mock('../src/shared/capture-db', () => database);
vi.mock('../src/shared/settings', () => ({
  loadSettings: async () => ({ captureDelayMs: 550, autoDownload: true, downloadDirectory: '' }),
}));
vi.mock('../src/shared/printpilot-bridge', () => ({ isWindowsPlatform: () => true }));
vi.mock('../src/shared/pdf-direct', () => ({}));

function event<T extends unknown[]>() {
  const listeners = new Set<(...args: T) => void>();
  return {
    addListener(listener: (...args: T) => void) { listeners.add(listener); },
    removeListener(listener: (...args: T) => void) { listeners.delete(listener); },
    emit(...args: T) {
      for (const listener of listeners) listener(...args);
    },
  };
}

async function setup(pageHeight = 600) {
  const tab = { id: 3, windowId: 4, index: 0, url: 'https://example.test/page', title: 'Test page' };
  const progress: CaptureProgress[] = [];
  const runtimeMessage = event<[BackgroundMessage, undefined, (response: unknown) => void]>();
  const onActivated = event<[chrome.tabs.TabActiveInfo]>();
  const onUpdated = event<[number, chrome.tabs.TabChangeInfo]>();
  const createTab = vi.fn(async (_options: chrome.tabs.CreateProperties) => tab);
  const download = vi.fn().mockResolvedValue(8);
  const search = vi.fn().mockResolvedValue([{ state: 'complete' }]);
  const captureVisibleTab = vi.fn().mockResolvedValue('data:image/png;base64,AAAA');
  const executeScript = vi.fn().mockResolvedValue([]);
  const metrics = {
    totalWidthCss: 800,
    totalHeightCss: pageHeight,
    viewportWidthCss: 800,
    viewportHeightCss: 600,
    devicePixelRatio: 1,
    title: tab.title,
    url: tab.url,
  };
  const sendToTab = vi.fn(async (_tabId: number, message: { type: string }) => {
    if (message.type === 'PP_PREPARE') return { ok: true, metrics };
    // Stays at scrollY=0 even if the page is taller than one viewport.
    return { ok: true, actualScrollX: 0, actualScrollY: 0, totalHeightCss: pageHeight };
  });

  vi.stubGlobal('chrome', {
    runtime: {
      onMessage: runtimeMessage,
      getURL: (path: string) => 'chrome-extension://test/' + path,
      sendMessage: vi.fn(async (message: { type: string; progress?: CaptureProgress }) => {
        if (message.progress) progress.push(message.progress);
        if (message.type === 'OFFSCREEN_EXPORT_CAPTURE') {
          return { ok: true, blobUrl: 'blob:example', filename: 'example.png' };
        }
        return undefined;
      }),
    },
    action: { setBadgeText: vi.fn().mockResolvedValue(undefined) },
    scripting: { executeScript },
    tabs: {
      get: vi.fn().mockResolvedValue(tab),
      query: vi.fn().mockResolvedValue([tab]),
      sendMessage: sendToTab,
      create: createTab,
      captureVisibleTab,
      onActivated,
      onUpdated,
    },
    downloads: { download, search },
    offscreen: {
      Reason: { BLOBS: 'BLOBS' },
      createDocument: vi.fn().mockResolvedValue(undefined),
      closeDocument: vi.fn().mockResolvedValue(undefined),
    },
  });
  await import('../src/background/service-worker');
  return {
    progress, createTab, download, search, captureVisibleTab, executeScript, onActivated, sendToTab, tab,
    start(mode: CaptureMode = 'full', delaySeconds = 0) {
      const message = { type: 'START_CAPTURE', tabId: tab.id, mode, delaySeconds } as const;
      runtimeMessage.emit(message, undefined, vi.fn());
    },
  };
}

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('capture workflow', () => {
  it('aborts a countdown when the user switches tabs and clears the badge', async () => {
    const browser = await setup();
    browser.start('visible', 3);
    await vi.advanceTimersByTimeAsync(1500);
    expect(browser.progress.at(-1)?.remainingSeconds).toBe(2);
    browser.onActivated.emit({ windowId: browser.tab.windowId, tabId: 99 });
    await vi.runAllTimersAsync();
    expect(chrome.action.setBadgeText).toHaveBeenLastCalledWith({ tabId: 3, text: '' });
    expect(browser.progress.at(-1)?.phase).toBe('error');
    expect(browser.captureVisibleTab).not.toHaveBeenCalled();
  });

  it('waits before activating element selection and respects Esc', async () => {
    const browser = await setup();
    browser.executeScript.mockResolvedValueOnce([{ result: null }]);
    browser.start('element', 3);
    await vi.advanceTimersByTimeAsync(2999);
    expect(browser.executeScript).not.toHaveBeenCalled();
    await vi.runAllTimersAsync();
    expect(browser.executeScript).toHaveBeenCalledWith(expect.objectContaining({
      args: [expect.any(String), true],
    }));
    expect(browser.progress.at(-1)?.phase).toBe('cancelled');
    expect(browser.captureVisibleTab).not.toHaveBeenCalled();
  });

  it('captures the visible area as one tile without touching page scroll', async () => {
    const browser = await setup(2000);
    const close = vi.fn();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(new Blob())));
    vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue({ width: 1200, height: 900, close }));
    browser.start('visible');
    await vi.runAllTimersAsync();

    // The only script in the page reads its language. The capture script, which scrolls, is not loaded.
    expect(browser.executeScript).toHaveBeenCalledOnce();
    expect(browser.executeScript).toHaveBeenCalledWith({ target: { tabId: expect.any(Number) }, func: expect.any(Function) });
    expect(browser.sendToTab).not.toHaveBeenCalled();
    expect(browser.captureVisibleTab).toHaveBeenCalledOnce();
    expect(database.saveCaptureRecord).toHaveBeenCalledWith(expect.objectContaining({
      mode: 'visible',
      totalWidthCss: 1200,
      totalHeightCss: 900,
      tiles: [{ scrollX: 0, scrollY: 0, dataUrl: 'data:image/png;base64,AAAA' }],
    }));
    expect(close).toHaveBeenCalledOnce();
  }, 10_000);

  it('discards a cancelled region selection before capturing or persisting pixels', async () => {
    const browser = await setup();
    browser.executeScript.mockResolvedValueOnce([{ result: null }]);
    browser.start('region');
    await vi.runAllTimersAsync();

    expect(browser.executeScript).toHaveBeenCalledOnce();
    expect(browser.captureVisibleTab).not.toHaveBeenCalled();
    expect(database.saveCaptureRecord).not.toHaveBeenCalled();
    expect(browser.progress.at(-1)?.phase).toBe('cancelled');
  });

  it('keeps the record and opens manual export when a download is interrupted', async () => {
    const browser = await setup();
    browser.search
      .mockResolvedValueOnce([{ state: 'in_progress' }])
      .mockResolvedValueOnce([{ state: 'interrupted' }]);
    browser.start();
    await vi.runAllTimersAsync();

    expect(database.saveCaptureRecord).toHaveBeenCalledOnce();
    expect(database.deleteCaptureRecord).not.toHaveBeenCalled();
    expect(browser.createTab.mock.calls[0]?.[0].url).toContain('downloadFailed=1');
    expect(browser.progress.at(-1)?.autoDownloaded).toBeUndefined();
  });

  it('deletes the record only after the download reaches complete', async () => {
    const browser = await setup();
    browser.search.mockResolvedValueOnce([{ state: 'in_progress' }]);
    browser.start();
    await vi.advanceTimersByTimeAsync(300);

    expect(browser.search).toHaveBeenCalledOnce();
    expect(database.deleteCaptureRecord).not.toHaveBeenCalled();
    await vi.runAllTimersAsync();
    expect(database.deleteCaptureRecord).toHaveBeenCalledOnce();
    expect(browser.progress.at(-1)?.autoDownloaded).toBe(true);
  });

  it('preserves and labels a partial capture without triggering automatic download', async () => {
    const browser = await setup(2000);
    browser.start();
    await vi.runAllTimersAsync();

    expect(database.saveCaptureRecord).toHaveBeenCalledWith(expect.objectContaining({
      totalHeightCss: 600,
      partialPageHeightCss: 2000,
    }));
    expect(browser.download).not.toHaveBeenCalled();
    expect(browser.createTab).toHaveBeenCalledOnce();
  });

  it('discards screenshots if the window switches away and back during capture', async () => {
    const browser = await setup();
    browser.captureVisibleTab.mockImplementationOnce(async () => {
      browser.onActivated.emit({ windowId: browser.tab.windowId, tabId: 99 });
      browser.onActivated.emit({ windowId: browser.tab.windowId, tabId: browser.tab.id });
      return 'data:image/png;base64,AAAA';
    });
    browser.start();
    await vi.runAllTimersAsync();

    expect(database.saveCaptureRecord).not.toHaveBeenCalled();
    expect(browser.createTab).not.toHaveBeenCalled();
    expect(browser.progress.at(-1)).toMatchObject({ phase: 'error', error: 'CAPTURE_TAB_CHANGED' });
    expect(browser.sendToTab).toHaveBeenCalledWith(browser.tab.id, { type: 'PP_CLEANUP' }, { frameId: 0 });
  });
});

it.each(['full', 'visible', 'region', 'element'] as const)('gates Windows PDF tabs before %s capture', async (mode) => {
  const browser = await setup();
  browser.tab.url = 'https://example.test/document.PDF#page=2';
  browser.start(mode);
  await vi.runAllTimersAsync();
  expect(browser.progress.at(-1)).toMatchObject({
    error: 'PDF_VIEWER_TAB', pdfUrl: browser.tab.url, pdfDownloadable: true,
  });
  expect(browser.executeScript).not.toHaveBeenCalled();
  expect(browser.captureVisibleTab).not.toHaveBeenCalled();
});
