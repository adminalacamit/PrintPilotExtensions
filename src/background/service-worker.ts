import { isDownloadableHttpUrl, isPdfUrl } from '../shared/pdf-gate';
import { selectRegion, type ViewportRegion } from '../content/select-region';
import { deleteCaptureRecord, saveCaptureRecord } from '../shared/capture-db';
import type {
  BackgroundMessage,
  CaptureMode,
  CaptureProgress,
  CaptureRecord,
  CaptureTile,
  FrameClipRect,
} from '../shared/capture-types';
import { narrowClipToContent } from '../shared/clip-narrow';
import { waitForDownload } from '../shared/download';
import { makeDiagnostic, sendErrorDiagnostic } from '../shared/error-reporting';
import { buildDownloadPath } from '../shared/filename';
import { selectCaptureFrame, type FrameProbeResult } from '../shared/frame-selector';
import { resolveLanguage, t } from '../shared/i18n';
import {
  base64ToBytes,
  extractPdfFilename,
  fetchOriginalPdf,
  isValidPdfBytes,
  MAX_DIRECT_PDF_BYTES,
  readPdfPageCount,
} from '../shared/pdf-direct';
import {
  checkPrintPilotHealth,
  isWindowsPlatform,
  sendPdfToPrintPilot,
} from '../shared/printpilot-bridge';
import { loadSettings, type ExtensionSettings } from '../shared/settings';
import { registerUninstallFeedbackUrl } from '../shared/uninstall-url';

const MAX_CAPTURE_HEIGHT_CSS = 45000;
const MAX_CAPTURE_FRAMES = 80;
const MIN_CAPTURE_INTERVAL_MS = 520; // Safely below Chrome's captureVisibleTab rate limit
const OFFSCREEN_DOCUMENT_PATH = 'src/offscreen/offscreen.html';

let activeCaptureCancelled = false;
let isCapturing = false;
let lastCaptureTime = 0;
let regionTabId: number | undefined;
let currentRequest: { tabId: number; mode: CaptureMode; copyText: boolean } | undefined;
let currentProgress: CaptureProgress = {
  phase: 'idle',
  current: 0,
  total: 0,
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function reportWorkerError(operation: Parameters<typeof makeDiagnostic>[0], error: unknown): void {
  void sendErrorDiagnostic(makeDiagnostic(operation, error));
}

if (typeof self !== 'undefined') {
  self.addEventListener('error', (event) => reportWorkerError('worker.unhandled', event.error));
  self.addEventListener('unhandledrejection', (event) => reportWorkerError('worker.unhandled', event.reason));
}

if (typeof chrome !== 'undefined' && chrome.runtime) {
  chrome.runtime.onInstalled?.addListener(() => {
    registerUninstallFeedbackUrl();
  });
  chrome.runtime.onStartup?.addListener(() => {
    registerUninstallFeedbackUrl();
  });
  registerUninstallFeedbackUrl();
}

function broadcastProgress(progress: CaptureProgress): void {
  currentProgress = progress;
  chrome.runtime.sendMessage({ type: 'CAPTURE_PROGRESS', progress }).catch(() => {
    // Popup might be closed while capture continues in background; safe to ignore
  });
}

function isRestrictedUrl(url: string | undefined): boolean {
  if (!url) return true;
  return (
    url.startsWith('chrome://') ||
    url.startsWith('edge://') ||
    url.startsWith('about:') ||
    url.startsWith('chrome-extension://') ||
    url.startsWith('extension://') ||
    url.startsWith('https://chromewebstore.google.com') ||
    url.startsWith('https://chrome.google.com/webstore') ||
    url.startsWith('https://microsoftedge.microsoft.com/addons')
  );
}

export interface DirectPdfSendResult {
  ok: boolean;
  filename?: string;
  errorCode?: 'AUTO_SEND_DISABLED' | 'NOT_RUNNING' | 'FILE_ACCESS_REQUIRED' | 'FETCH_FAILED' | 'NOT_A_PDF' | 'TOO_LARGE' | 'REJECTED' | 'NETWORK_ERROR' | 'UNCONFIRMED';
  message?: string;
}

async function readOriginalPdfBytes(
  tabId: number,
  pdfUrl: string,
): Promise<{ bytes?: Uint8Array; errorCode?: DirectPdfSendResult['errorCode'] }> {
  // Strategy 1: Fetch from inside the active tab's own origin (preserves session cookies, no host permissions needed)
  if (isDownloadableHttpUrl(pdfUrl)) {
    try {
      const results = await chrome.scripting.executeScript({
        target: { tabId },
        func: fetchOriginalPdf,
        args: [pdfUrl, MAX_DIRECT_PDF_BYTES, true],
      });

      const first = results[0]?.result;
      if (first && 'base64' in first && typeof first.base64 === 'string') {
        const bytes = base64ToBytes(first.base64);
        if (isValidPdfBytes(bytes)) {
          return { bytes };
        }
        return { errorCode: 'NOT_A_PDF' };
      }
      if (first && 'error' in first && first.error === 'TOO_LARGE') {
        return { errorCode: 'TOO_LARGE' };
      }
    } catch {
      // Fall through to Strategy 2
    }
  }

  // Strategy 2: Direct fetch from service worker (works for file:// when "Allow access to file URLs" is enabled, or CORS-open URLs)
  const local = await fetchOriginalPdf(pdfUrl, MAX_DIRECT_PDF_BYTES, false);
  if ('bytes' in local) {
    return isValidPdfBytes(local.bytes) ? { bytes: local.bytes } : { errorCode: 'NOT_A_PDF' };
  }
  if ('error' in local && local.error === 'TOO_LARGE') {
    return { errorCode: 'TOO_LARGE' };
  }
  return { errorCode: pdfUrl.startsWith('file://') ? 'FILE_ACCESS_REQUIRED' : 'FETCH_FAILED' };
}

async function handleSendOriginalPdfToPrintPilot(
  tabId: number,
  pdfUrl: string,
): Promise<DirectPdfSendResult> {
  const tab = await chrome.tabs.get(tabId);
  if (tab.url !== pdfUrl || isRestrictedUrl(pdfUrl)) {
    return { ok: false, errorCode: 'FETCH_FAILED' };
  }
  const settings = await loadSettings();
  if (!settings.autoSendToPrintPilot) return { ok: false, errorCode: 'AUTO_SEND_DISABLED' };
  const health = await checkPrintPilotHealth(settings.printPilotBridgeUrl);
  if (!health.connected) {
    return { ok: false, errorCode: 'NOT_RUNNING' };
  }

  const readRes = await readOriginalPdfBytes(tabId, pdfUrl);
  if (!readRes.bytes) {
    if (readRes.errorCode === 'FETCH_FAILED') reportWorkerError('bridge.original_pdf', new Error());
    return { ok: false, errorCode: readRes.errorCode ?? 'FETCH_FAILED' };
  }

  let pageCount: number;
  try {
    pageCount = await readPdfPageCount(readRes.bytes);
  } catch {
    return { ok: false, errorCode: 'NOT_A_PDF' };
  }
  if ((await chrome.tabs.get(tabId)).url !== pdfUrl) {
    return { ok: false, errorCode: 'FETCH_FAILED' };
  }

  const title = tab.title || '';
  const filename = extractPdfFilename(pdfUrl, title);
  const sendRes = await sendPdfToPrintPilot(
    {
      pdfBytes: readRes.bytes,
      filename,
      title: title || filename.replace(/\.pdf$/i, ''),
      sourceUrl: pdfUrl,
      capturedAtIso: new Date().toISOString(),
      paperSize: settings.paperSize,
      pageCount,
    },
    settings.printPilotBridgeUrl,
  );
  if (sendRes.errorCode === 'REJECTED' || sendRes.errorCode === 'UNCONFIRMED') {
    reportWorkerError('bridge.original_pdf', new Error());
  }

  return {
    ok: sendRes.ok,
    filename,
    errorCode: sendRes.errorCode,
    message: sendRes.message,
  };
}

interface PrepareResponse {
  ok: boolean;
  metrics: {
    totalWidthCss: number;
    totalHeightCss: number;
    viewportWidthCss: number;
    viewportHeightCss: number;
    devicePixelRatio: number;
    title: string;
    url: string;
    isPdfViewer?: boolean;
    /** Set when the page scrolls an inner container instead of the window. */
    scrollerClip?: FrameClipRect;
  };
}

interface ScrollResponse {
  ok: boolean;
  actualScrollX: number;
  actualScrollY: number;
  totalHeightCss: number;
  /** Horizontal extent of visible content when an inner scroll container is captured. */
  contentBounds?: { leftCss: number; rightCss: number } | null;
}

interface FrameRectResponse {
  ok: boolean;
  clip: FrameClipRect | null;
}

interface OffscreenExportResponse {
  ok: boolean;
  blobUrl?: string;
  filename?: string;
  error?: string;
}

async function hasIframeHostPermission(): Promise<boolean> {
  if (!chrome.permissions?.contains) return false;
  try {
    return await chrome.permissions.contains({ origins: ['<all_urls>'] });
  } catch {
    return false;
  }
}

async function ensureOffscreenDocument(): Promise<void> {
  if (!chrome.offscreen?.createDocument) {
    throw new Error('Offscreen API unavailable.');
  }

  if (typeof chrome.runtime.getContexts === 'function') {
    const existing = await chrome.runtime.getContexts({
      contextTypes: [chrome.runtime.ContextType.OFFSCREEN_DOCUMENT],
      documentUrls: [chrome.runtime.getURL(OFFSCREEN_DOCUMENT_PATH)],
    });
    if (existing.length > 0) return;
  }

  try {
    await chrome.offscreen.createDocument({
      url: OFFSCREEN_DOCUMENT_PATH,
      reasons: [chrome.offscreen.Reason.BLOBS],
      justification: 'Stitch full-page capture and create blob URL for auto-download.',
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (!/already exists|single offscreen/i.test(msg)) {
      throw err;
    }
  }
}

async function performOffscreenAutoDownload(
  captureId: string,
  settings: ExtensionSettings,
): Promise<{ filename: string }> {
  await ensureOffscreenDocument();

  try {
    const res = (await chrome.runtime.sendMessage({
      type: 'OFFSCREEN_EXPORT_CAPTURE',
      captureId,
    })) as OffscreenExportResponse;
    if (!res?.ok || !res.blobUrl || !res.filename) {
      throw new Error(res?.error || 'Offscreen export failed.');
    }

    const downloadId = await chrome.downloads.download({
      url: res.blobUrl,
      filename: buildDownloadPath(res.filename, settings.downloadDirectory),
      // Auto-download intentionally disables Save As to prevent browser dialog errors
      saveAs: false,
      conflictAction: 'uniquify',
    });
    await waitForDownload(downloadId);
    await deleteCaptureRecord(captureId).catch(() => {});
    return { filename: res.filename };
  } finally {
    await chrome.offscreen.closeDocument().catch(() => {});
  }
}

async function probeScrollableFrames(tabId: number): Promise<FrameProbeResult[]> {
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      func: () => {
        const docEl = document.documentElement;
        const body = document.body;
        const totalWidthCss = Math.max(
          docEl?.scrollWidth ?? 0,
          body?.scrollWidth ?? 0,
          docEl?.clientWidth ?? 0,
          window.innerWidth,
        );
        const totalHeightCss = Math.max(
          docEl?.scrollHeight ?? 0,
          body?.scrollHeight ?? 0,
          docEl?.offsetHeight ?? 0,
          body?.offsetHeight ?? 0,
          window.innerHeight,
        );
        return {
          isTop: window === window.top,
          url: location.href,
          totalWidthCss,
          totalHeightCss,
          viewportWidthCss: window.innerWidth,
          viewportHeightCss: window.innerHeight,
        };
      },
    });

    return results
      .filter((r) => r.result !== undefined && r.result !== null)
      .map((r) => ({
        frameId: r.frameId,
        ...r.result!,
      }));
  } catch {
    return [];
  }
}

async function viewportRecord(
  tab: chrome.tabs.Tab,
  mode: Exclude<CaptureMode, 'full'>,
  dataUrl: string,
  region: ViewportRegion | null,
): Promise<CaptureRecord> {
  const bitmap = await createImageBitmap(await (await fetch(dataUrl)).blob());
  let width = bitmap.width;
  let height = bitmap.height;
  try {
    if (region) {
      const scaleX = width / region.viewportWidth;
      const scaleY = height / region.viewportHeight;
      const left = Math.round(region.x * scaleX);
      const top = Math.round(region.y * scaleY);
      width = Math.round((region.x + region.width) * scaleX) - left;
      height = Math.round((region.y + region.height) * scaleY) - top;
      const canvas = new OffscreenCanvas(width, height);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Failed to crop the captured region.');
      ctx.drawImage(bitmap, left, top, width, height, 0, 0, width, height);
      const blob = await canvas.convertToBlob({ type: 'image/png' });
      dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
      });
    }
  } finally {
    bitmap.close();
  }

  return {
    id: crypto.randomUUID(),
    mode,
    url: tab.url || '',
    title: tab.title || 'Web Page',
    capturedAtIso: new Date().toISOString(),
    totalWidthCss: width,
    totalHeightCss: height,
    viewportWidthCss: width,
    viewportHeightCss: height,
    devicePixelRatio: 1,
    tiles: [{ scrollX: 0, scrollY: 0, dataUrl }],
  };
}

/** The language of the page's own text, else the one the page declares. Both stay in the browser. */
async function detectPageLanguage(tabId: number): Promise<string | undefined> {
  try {
    const [page] = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => ({
        declared: document.documentElement?.lang ?? '',
        sample: (document.body?.innerText ?? '').slice(0, 2000),
      }),
    });
    if (!page?.result) return undefined;
    const { declared, sample } = page.result;
    const detected = await chrome.i18n.detectLanguage(sample);
    return (detected.isReliable && detected.languages[0]?.language) || declared || undefined;
  } catch {
    return undefined;
  }
}

async function runCapture(tabId: number, mode: CaptureMode, delaySeconds = 0, copyText = false): Promise<void> {
  if (isCapturing) return;
  isCapturing = true;
  activeCaptureCancelled = false;
  currentRequest = { tabId, mode, copyText };

  let injected = false;
  let targetFrameId = 0;
  let tabUrlForError: string | undefined;
  let stopWatchingTab: (() => void) | undefined;
  let operation: Parameters<typeof makeDiagnostic>[0] = 'capture.prepare';

  async function restorePage(): Promise<void> {
    stopWatchingTab?.();
    stopWatchingTab = undefined;
    if (!injected) return;
    injected = false;
    await chrome.tabs.sendMessage(tabId, { type: 'PP_CLEANUP' }, { frameId: targetFrameId }).catch(() => {});
  }

  async function saveAndOpen(record: CaptureRecord, settings: ExtensionSettings, tab: chrome.tabs.Tab): Promise<void> {
    const { id: captureId, tiles, partialPageHeightCss, totalHeightCss } = record;
    const count = { current: tiles.length, total: tiles.length };
    broadcastProgress({ phase: 'saving', ...count });
    operation = 'capture.save';
    record.recent = !tab.incognito;
    record.pageLanguage = await detectPageLanguage(tabId);
    await saveCaptureRecord(record);

    let downloadFailed = false;
    if (settings.autoDownload && !partialPageHeightCss && !copyText) {
      try {
        const { filename } = await performOffscreenAutoDownload(captureId, settings);
        broadcastProgress({
          phase: 'done', ...count, captureId, autoDownloaded: true, downloadedFilename: filename,
        });
        return;
      } catch (error) {
        reportWorkerError('export.automatic', error);
        downloadFailed = true;
      }
    }

    const viewerUrl = chrome.runtime.getURL(
      `src/viewer/viewer.html?id=${encodeURIComponent(captureId)}${downloadFailed ? '&downloadFailed=1' : ''}${copyText ? '&copyText=1' : ''}`,
    );
    operation = 'capture.preview';
    await chrome.tabs.create({ url: viewerUrl, windowId: tab.windowId, index: tab.index + 1 });
    broadcastProgress({
      phase: 'done', ...count, captureId,
      partialHeightCss: partialPageHeightCss
        ? { captured: Math.round(totalHeightCss), total: Math.round(partialPageHeightCss) }
        : undefined,
    });
  }

  try {
    broadcastProgress({ phase: 'preparing', current: 0, total: 1 });
    const settings = await loadSettings();
    const settleDelayMs = Math.max(MIN_CAPTURE_INTERVAL_MS, settings.captureDelayMs);
    const tab = await chrome.tabs.get(tabId);
    tabUrlForError = tab.url;
    if (!tab.url) {
      // Chrome hides the address of file:// tabs (e.g. local PDFs) until file access is allowed.
      throw new Error('URL_UNREADABLE');
    }
    if (isRestrictedUrl(tab.url)) {
      throw new Error('RESTRICTED_URL');
    }

    // Reading text needs only the picture on screen, and a scanned PDF is a main use of it.
    if (isPdfUrl(tab.url) && !copyText && (mode === 'full' || isWindowsPlatform())) {
      if (settings.autoSendToPrintPilot && isWindowsPlatform() && tab.url) {
        const directRes = await handleSendOriginalPdfToPrintPilot(tabId, tab.url);
        if (directRes.errorCode === 'UNCONFIRMED' || directRes.errorCode === 'TOO_LARGE') {
          throw new Error(directRes.errorCode);
        }
        if (directRes.ok) {
          broadcastProgress({
            phase: 'done',
            current: 1,
            total: 1,
            autoSentPdf: true,
          });
          return;
        }
      }
      throw new Error('PDF_VIEWER_TAB');
    }

    let tabChanged = false;
    const onActivated = (info: chrome.tabs.TabActiveInfo) => {
      if (info.windowId === tab.windowId && info.tabId !== tabId) {
        tabChanged = true;
        if (regionTabId === tabId) {
          void chrome.tabs.sendMessage(tabId, { type: 'PP_CANCEL_REGION' }, { frameId: 0 }).catch(() => {});
        }
      }
    };
    const onUpdated = (updatedId: number, change: chrome.tabs.TabChangeInfo) => {
      if (updatedId === tabId && (change.url !== undefined || change.status === 'loading')) {
        tabChanged = true;
      }
    };
    chrome.tabs.onActivated.addListener(onActivated);
    chrome.tabs.onUpdated.addListener(onUpdated);
    stopWatchingTab = () => {
      chrome.tabs.onActivated.removeListener(onActivated);
      chrome.tabs.onUpdated.removeListener(onUpdated);
    };

    async function assertTargetTab(): Promise<void> {
      const [active] = await chrome.tabs.query({ windowId: tab.windowId, active: true });
      if (tabChanged || active?.id !== tabId || active.url !== tab.url) {
        throw new Error('CAPTURE_TAB_CHANGED');
      }
    }

    await assertTargetTab();

    if ([3, 5, 10].includes(delaySeconds)) {
      try {
        for (let remaining = delaySeconds; remaining > 0; remaining--) {
          broadcastProgress({ phase: 'preparing', current: 0, total: 1, remainingSeconds: remaining });
          await chrome.action.setBadgeText({ tabId, text: String(remaining) });
          await sleep(1000);
          if (activeCaptureCancelled) {
            broadcastProgress({ phase: 'cancelled', current: 0, total: 1 });
            return;
          }
          await assertTargetTab();
        }
      } finally {
        await chrome.action.setBadgeText({ tabId, text: '' }).catch(() => {});
      }
    }

    if (mode !== 'full') {
      let region: ViewportRegion | null = null;
      if (mode === 'region' || mode === 'element') {
        regionTabId = tabId;
        try {
          const [selection] = await chrome.scripting.executeScript({
            target: { tabId },
            func: selectRegion,
            args: [
              t(resolveLanguage(settings.language), mode === 'element' ? 'popupElementHint' : 'popupRegionHint'),
              mode === 'element',
            ],
          });
          region = selection?.result ?? null;
        } finally {
          regionTabId = undefined;
        }
        await assertTargetTab();
        if (!region) {
          broadcastProgress({ phase: 'cancelled', current: 0, total: 1 });
          return;
        }
        // Allow the browser to paint the page after removing the selection overlay.
        await sleep(100);
      }
      await sleep(Math.max(0, MIN_CAPTURE_INTERVAL_MS - (Date.now() - lastCaptureTime)));
      await assertTargetTab();
      if (activeCaptureCancelled) {
        broadcastProgress({ phase: 'cancelled', current: 0, total: 1 });
        return;
      }

      operation = 'capture.screenshot';
      const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
      lastCaptureTime = Date.now();
      await assertTargetTab();
      const record = await viewportRecord(tab, mode, dataUrl, region);
      await assertTargetTab();
      if (activeCaptureCancelled) {
        broadcastProgress({ phase: 'cancelled', current: 0, total: 1 });
        return;
      }
      await restorePage();
      await saveAndOpen(record, settings, tab);
      return;
    }

    const useAllFrames = settings.enableIframeScrolling && (await hasIframeHostPermission());
    let frameClip: FrameClipRect | undefined;

    await chrome.scripting.executeScript({
      target: useAllFrames ? { tabId, allFrames: true } : { tabId },
      files: ['content/capture-content.js'],
    });
    injected = true;

    if (useAllFrames) {
      const probes = await probeScrollableFrames(tabId);
      const chosen = selectCaptureFrame(probes);
      if (chosen && chosen.frameId !== 0) {
        try {
          const rectRes = (await chrome.tabs.sendMessage(
            tabId,
            {
              type: 'PP_FIND_FRAME_RECT',
              viewportWidthCss: chosen.viewportWidthCss,
              viewportHeightCss: chosen.viewportHeightCss,
              frameUrl: chosen.url,
            },
            { frameId: 0 },
          )) as FrameRectResponse;
          if (rectRes?.ok && rectRes.clip) {
            frameClip = rectRes.clip;
            targetFrameId = chosen.frameId;
          }
        } catch {
          // Capture the top document if the selected frame cannot be located in the viewport.
        }
      }
    }

    const prep = (await chrome.tabs.sendMessage(
      tabId,
      { type: 'PP_PREPARE' },
      { frameId: targetFrameId },
    )) as PrepareResponse;

    if (!prep?.ok || !prep.metrics) {
      throw new Error('Failed to measure page dimensions.');
    }

    if (prep.metrics.isPdfViewer) {
      if (settings.autoSendToPrintPilot && isWindowsPlatform() && tab.url) {
        const directRes = await handleSendOriginalPdfToPrintPilot(tabId, tab.url);
        if (directRes.errorCode === 'UNCONFIRMED' || directRes.errorCode === 'TOO_LARGE') {
          throw new Error(directRes.errorCode);
        }
        if (directRes.ok) {
          broadcastProgress({
            phase: 'done',
            current: 1,
            total: 1,
            autoSentPdf: true,
          });
          return;
        }
      }
      throw new Error('PDF_VIEWER_TAB');
    }

    const { metrics } = prep;
    // Page scrolls an inner container (e.g. chat apps): crop tiles to that container.
    const scrollerMode = !frameClip && targetFrameId === 0 && Boolean(metrics.scrollerClip);
    if (scrollerMode && metrics.scrollerClip) {
      frameClip = metrics.scrollerClip;
    }
    let contentLeft = Infinity;
    let contentRight = -Infinity;
    const viewportHeight = Math.max(100, frameClip ? frameClip.heightCss : metrics.viewportHeightCss);
    let pageHeight = Math.max(viewportHeight, metrics.totalHeightCss);
    let totalHeight = Math.min(MAX_CAPTURE_HEIGHT_CSS, pageHeight);

    // Calculate initial scroll stops
    const tiles: CaptureTile[] = [];
    let nextY = 0;
    let frameIndex = 0;

    while (true) {
      if (activeCaptureCancelled) {
        broadcastProgress({ phase: 'cancelled', current: frameIndex, total: frameIndex });
        return;
      }
      await assertTargetTab();

      const estimatedTotal = Math.max(1, Math.ceil(totalHeight / viewportHeight));
      broadcastProgress({
        phase: 'capturing',
        current: frameIndex + 1,
        total: estimatedTotal,
      });

      operation = 'capture.scroll';
      const scrollRes = (await chrome.tabs.sendMessage(
        tabId,
        {
          type: 'PP_SCROLL_TO',
          y: nextY,
          // In scroll-container mode overlays (title bar, floating buttons) would repeat in every tile.
          hideFixed: frameIndex > 0 || scrollerMode,
        },
        { frameId: targetFrameId },
      )) as ScrollResponse;

      if (!scrollRes?.ok) {
        throw new Error('Failed while scrolling page.');
      }

      pageHeight = Math.max(viewportHeight, scrollRes.totalHeightCss);
      totalHeight = Math.min(MAX_CAPTURE_HEIGHT_CSS, pageHeight);

      // Respect Chrome captureVisibleTab rate limit & let lazy images paint
      const elapsed = Date.now() - lastCaptureTime;
      const waitMs = Math.max(160, settleDelayMs - elapsed);
      await sleep(waitMs);

      if (activeCaptureCancelled) {
        broadcastProgress({ phase: 'cancelled', current: frameIndex, total: estimatedTotal });
        return;
      }

      // Re-read exact scroll position AFTER settle delay so tiles are never misaligned
      let actualScrollX = scrollRes.actualScrollX;
      let actualScrollY = scrollRes.actualScrollY;
      try {
        const settled = (await chrome.tabs.sendMessage(
          tabId,
          { type: 'PP_GET_SCROLL' },
          { frameId: targetFrameId },
        )) as ScrollResponse;
        if (settled?.ok) {
          actualScrollX = settled.actualScrollX;
          actualScrollY = settled.actualScrollY;
          pageHeight = Math.max(viewportHeight, settled.totalHeightCss);
          totalHeight = Math.min(MAX_CAPTURE_HEIGHT_CSS, pageHeight);
          if (settled.contentBounds) {
            contentLeft = Math.min(contentLeft, settled.contentBounds.leftCss);
            contentRight = Math.max(contentRight, settled.contentBounds.rightCss);
          }
        }
      } catch {
        // Keep scrollRes coordinates if frame did not respond
      }

      // Stop at the last contiguous tile if scrolling stalls or jumps past uncaptured content.
      const previousTile = tiles[tiles.length - 1];
      if (previousTile && (
        actualScrollY <= previousTile.scrollY + 1 ||
        actualScrollY > previousTile.scrollY + viewportHeight + 1
      )) {
        break;
      }
      if (!previousTile && actualScrollY > 1) {
        throw new Error('CAPTURE_SCROLL_START');
      }

      await assertTargetTab();
      operation = 'capture.screenshot';
      const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, {
        format: 'png',
      });
      lastCaptureTime = Date.now();
      await assertTargetTab();

      tiles.push({
        scrollX: actualScrollX,
        scrollY: actualScrollY,
        dataUrl,
      });

      frameIndex++;

      const coveredBottom = actualScrollY + viewportHeight;
      if (coveredBottom >= totalHeight - 2 || frameIndex >= MAX_CAPTURE_FRAMES) {
        break;
      }

      const proposedNextY = Math.min(
        actualScrollY + viewportHeight,
        Math.max(0, totalHeight - viewportHeight),
      );

      // Guard against pages where scroll position cannot advance further
      if (proposedNextY <= actualScrollY + 1) {
        break;
      }

      nextY = proposedNextY;
    }

    await assertTargetTab();
    await restorePage();
    if (activeCaptureCancelled) {
      broadcastProgress({ phase: 'cancelled', current: tiles.length, total: tiles.length });
      return;
    }

    // Wide panes often center a narrow column: crop empty side margins to the measured content.
    if (scrollerMode && frameClip) {
      frameClip = narrowClipToContent(frameClip, contentLeft, contentRight);
    }

    // Determine exact stitched height from last tile bottom
    const lastTile = tiles[tiles.length - 1];
    const finalHeightCss = Math.max(
      viewportHeight,
      Math.min(totalHeight, (lastTile?.scrollY ?? 0) + viewportHeight),
    );
    const partial = finalHeightCss < pageHeight - 2;

    const captureId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const record: CaptureRecord = {
      id: captureId,
      url: targetFrameId === 0 ? metrics.url || tab.url || '' : tab.url || metrics.url || '',
      title: targetFrameId === 0 ? metrics.title || tab.title || 'Web Page' : tab.title || metrics.title || 'Web Page',
      capturedAtIso: new Date().toISOString(),
      totalWidthCss: frameClip ? frameClip.widthCss : metrics.viewportWidthCss,
      totalHeightCss: finalHeightCss,
      partialPageHeightCss: partial ? pageHeight : undefined,
      viewportWidthCss: frameClip ? frameClip.widthCss : metrics.viewportWidthCss,
      viewportHeightCss: viewportHeight,
      devicePixelRatio: metrics.devicePixelRatio,
      tiles,
      frameClip,
    };

    await saveAndOpen(record, settings, tab);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const isPdfErr = ['PDF_VIEWER_TAB', 'UNCONFIRMED', 'TOO_LARGE'].includes(message);
    if (!isPdfErr && message !== 'RESTRICTED_URL' && message !== 'URL_UNREADABLE' && message !== 'CAPTURE_TAB_CHANGED') {
      reportWorkerError(operation, err);
    }
    broadcastProgress({
      phase: 'error',
      current: 0,
      total: 0,
      error: message,
      pdfUrl: isPdfErr ? tabUrlForError : undefined,
      pdfDownloadable: isPdfErr && isDownloadableHttpUrl(tabUrlForError),
    });
  } finally {
    await restorePage();
    isCapturing = false;
  }
}

chrome.runtime.onMessage.addListener((message: BackgroundMessage, sender, sendResponse) => {
  if (!message || typeof message !== 'object') return false;

  if (message.type === 'REPORT_APP_ERROR') {
    const senderUrl = sender.url?.split(/[?#]/, 1)[0];
    if (sender.id !== chrome.runtime.id || ![
      'src/popup/popup.html', 'src/viewer/viewer.html', 'src/options/options.html',
    ].some((path) => chrome.runtime.getURL(path) === senderUrl)) return false;
    void sendErrorDiagnostic(message.diagnostic).then(() => sendResponse({ ok: true }));
    return true;
  }

  if (message.type === 'START_CAPTURE') {
    void runCapture(message.tabId, message.mode ?? 'full', message.delaySeconds, message.copyText === true);
    sendResponse({ ok: true });
    return false;
  }

  if (message.type === 'CANCEL_CAPTURE') {
    activeCaptureCancelled = true;
    if (regionTabId !== undefined) {
      void chrome.tabs.sendMessage(regionTabId, { type: 'PP_CANCEL_REGION' }, { frameId: 0 }).catch(() => {});
    }
    sendResponse({ ok: true });
    return false;
  }

  if (message.type === 'GET_CAPTURE_PROGRESS') {
    sendResponse({ progress: currentProgress, isCapturing, request: currentRequest });
    return false;
  }

  if (message.type === 'SEND_ORIGINAL_PDF_TO_PRINTPILOT') {
    handleSendOriginalPdfToPrintPilot(message.tabId, message.pdfUrl)
      .then((res) => sendResponse(res))
      .catch((err) => {
        reportWorkerError('bridge.original_pdf', err);
        sendResponse({
          ok: false,
          errorCode: 'NETWORK_ERROR',
          message: err instanceof Error ? err.message : String(err),
        });
      });
    return true;
  }

  return false;
});
