import { saveCaptureRecord } from '../shared/capture-db';
import type {
  BackgroundMessage,
  CaptureProgress,
  CaptureRecord,
  CaptureTile,
} from '../shared/capture-types';
import { loadSettings } from '../shared/settings';

const MAX_CAPTURE_HEIGHT_CSS = 45000;
const MIN_CAPTURE_INTERVAL_MS = 520; // Safely below Chrome's captureVisibleTab rate limit

let activeCaptureCancelled = false;
let isCapturing = false;
let currentProgress: CaptureProgress = {
  phase: 'idle',
  current: 0,
  total: 0,
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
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
  };
}

interface ScrollResponse {
  ok: boolean;
  actualScrollX: number;
  actualScrollY: number;
  totalHeightCss: number;
}

async function runFullPageCapture(tabId: number): Promise<void> {
  if (isCapturing) return;
  isCapturing = true;
  activeCaptureCancelled = false;

  const settings = await loadSettings();
  const settleDelayMs = Math.max(MIN_CAPTURE_INTERVAL_MS, settings.captureDelayMs);

  let injected = false;

  try {
    const tab = await chrome.tabs.get(tabId);
    if (isRestrictedUrl(tab.url)) {
      throw new Error('RESTRICTED_URL');
    }

    broadcastProgress({ phase: 'preparing', current: 0, total: 1 });

    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['content/capture-content.js'],
    });
    injected = true;

    const prep = (await chrome.tabs.sendMessage(tabId, {
      type: 'PP_PREPARE',
    })) as PrepareResponse;

    if (!prep?.ok || !prep.metrics) {
      throw new Error('Failed to measure page dimensions.');
    }

    const { metrics } = prep;
    const viewportHeight = Math.max(100, metrics.viewportHeightCss);
    let totalHeight = Math.min(MAX_CAPTURE_HEIGHT_CSS, Math.max(viewportHeight, metrics.totalHeightCss));

    // Calculate initial scroll stops
    const tiles: CaptureTile[] = [];
    let nextY = 0;
    let frameIndex = 0;
    let lastCaptureTime = 0;

    while (true) {
      if (activeCaptureCancelled) {
        broadcastProgress({ phase: 'cancelled', current: frameIndex, total: frameIndex });
        return;
      }

      const estimatedTotal = Math.max(1, Math.ceil(totalHeight / viewportHeight));
      broadcastProgress({
        phase: 'capturing',
        current: frameIndex + 1,
        total: estimatedTotal,
      });

      const scrollRes = (await chrome.tabs.sendMessage(tabId, {
        type: 'PP_SCROLL_TO',
        y: nextY,
        hideFixed: frameIndex > 0,
      })) as ScrollResponse;

      if (!scrollRes?.ok) {
        throw new Error('Failed while scrolling page.');
      }

      // Update totalHeight conservatively if lazy content expanded the page slightly
      totalHeight = Math.min(
        MAX_CAPTURE_HEIGHT_CSS,
        Math.max(totalHeight, scrollRes.totalHeightCss),
      );

      // Respect Chrome captureVisibleTab rate limit & let lazy images paint
      const elapsed = Date.now() - lastCaptureTime;
      const waitMs = Math.max(160, settleDelayMs - elapsed);
      await sleep(waitMs);

      if (activeCaptureCancelled) {
        broadcastProgress({ phase: 'cancelled', current: frameIndex, total: estimatedTotal });
        return;
      }

      const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, {
        format: 'png',
      });
      lastCaptureTime = Date.now();

      tiles.push({
        scrollX: scrollRes.actualScrollX,
        scrollY: scrollRes.actualScrollY,
        dataUrl,
      });

      frameIndex++;

      const coveredBottom = scrollRes.actualScrollY + viewportHeight;
      if (coveredBottom >= totalHeight - 2 || frameIndex >= 80) {
        break;
      }

      const proposedNextY = Math.min(
        scrollRes.actualScrollY + viewportHeight,
        Math.max(0, totalHeight - viewportHeight),
      );

      // Guard against pages where scroll position cannot advance further
      if (proposedNextY <= scrollRes.actualScrollY + 1) {
        break;
      }

      nextY = proposedNextY;
    }

    // Determine exact stitched height from last tile bottom
    const lastTile = tiles[tiles.length - 1];
    const finalHeightCss = Math.max(
      viewportHeight,
      Math.min(totalHeight, (lastTile?.scrollY ?? 0) + viewportHeight),
    );

    broadcastProgress({ phase: 'saving', current: tiles.length, total: tiles.length });

    const captureId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const record: CaptureRecord = {
      id: captureId,
      url: metrics.url || tab.url || '',
      title: metrics.title || tab.title || 'Web Page',
      capturedAtIso: new Date().toISOString(),
      totalWidthCss: metrics.viewportWidthCss,
      totalHeightCss: finalHeightCss,
      viewportWidthCss: metrics.viewportWidthCss,
      viewportHeightCss: viewportHeight,
      devicePixelRatio: metrics.devicePixelRatio,
      tiles,
    };

    await saveCaptureRecord(record);

    const viewerUrl = chrome.runtime.getURL(`src/viewer/viewer.html?id=${encodeURIComponent(captureId)}`);
    await chrome.tabs.create({ url: viewerUrl, index: tab.index + 1 });

    broadcastProgress({
      phase: 'done',
      current: tiles.length,
      total: tiles.length,
      captureId,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    broadcastProgress({
      phase: 'error',
      current: 0,
      total: 0,
      error: message,
    });
  } finally {
    if (injected) {
      chrome.tabs.sendMessage(tabId, { type: 'PP_CLEANUP' }).catch(() => {});
    }
    isCapturing = false;
  }
}

chrome.runtime.onMessage.addListener((message: BackgroundMessage, _sender, sendResponse) => {
  if (!message || typeof message !== 'object') return false;

  if (message.type === 'START_CAPTURE') {
    runFullPageCapture(message.tabId);
    sendResponse({ ok: true });
    return false;
  }

  if (message.type === 'CANCEL_CAPTURE') {
    activeCaptureCancelled = true;
    sendResponse({ ok: true });
    return false;
  }

  if (message.type === 'GET_CAPTURE_PROGRESS') {
    sendResponse({ progress: currentProgress, isCapturing });
    return false;
  }

  return false;
});
