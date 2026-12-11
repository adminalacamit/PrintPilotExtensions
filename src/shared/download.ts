import { buildDownloadPath } from './filename';

export interface DownloadOptions {
  directory?: string;
  saveAs?: boolean;
}

function triggerAnchorDownload(url: string, filename: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/** Wait for a terminal download state, including downloads that finish before registration. */
export async function waitForDownload(downloadId: number): Promise<void> {
  const deadline = Date.now() + 120_000;
  while (true) {
    const [item] = await chrome.downloads.search({ id: downloadId });
    if (item?.state === 'complete') return;
    if (!item || item.state === 'interrupted' || Date.now() >= deadline) {
      throw new Error('Download did not complete.');
    }
    // Regular extension API calls also keep the MV3 worker active while waiting.
    await new Promise<void>((resolve) => setTimeout(resolve, 500));
  }
}

/**
 * Waits until a Chrome download finishes or fails, then invokes cleanup.
 * Falls back to a timeout if onChanged is unavailable or never fires.
 */
export function watchDownloadCleanup(
  downloadId: number,
  onFinished: () => void,
  fallbackTimeoutMs = 120_000,
): void {
  let cleaned = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    if (typeof chrome !== 'undefined' && chrome.downloads?.onChanged) {
      chrome.downloads.onChanged.removeListener(onChanged);
    }
    onFinished();
  };

  const onChanged = (delta: chrome.downloads.DownloadDelta) => {
    if (delta.id !== downloadId) return;
    if (delta.state?.current === 'complete' || delta.state?.current === 'interrupted') {
      cleanup();
    }
  };

  if (typeof chrome !== 'undefined' && chrome.downloads?.onChanged) {
    chrome.downloads.onChanged.addListener(onChanged);
  }
  timer = setTimeout(cleanup, fallbackTimeoutMs);
}

/**
 * Downloads a Blob using `chrome.downloads.download` so custom subdirectories
 * under Downloads and the "Save As" dialog setting work reliably.
 */
export async function downloadBlob(
  blob: Blob,
  filename: string,
  options: DownloadOptions = {},
): Promise<{ ok: boolean; cancelled?: boolean }> {
  const url = URL.createObjectURL(blob);
  const targetPath = buildDownloadPath(filename, options.directory);
  const saveAs = Boolean(options.saveAs);

  if (typeof chrome !== 'undefined' && chrome.downloads?.download) {
    try {
      const downloadId = await chrome.downloads.download({
        url,
        filename: targetPath,
        saveAs,
        conflictAction: 'uniquify',
      });
      watchDownloadCleanup(downloadId, () => URL.revokeObjectURL(url));
      return { ok: true };
    } catch (err) {
      URL.revokeObjectURL(url);
      const msg = err instanceof Error ? err.message : String(err);
      if (/cancel/i.test(msg)) {
        return { ok: false, cancelled: true };
      }
      // Fallback to anchor download if downloads API fails unexpectedly
      const fallbackUrl = URL.createObjectURL(blob);
      triggerAnchorDownload(fallbackUrl, filename);
      setTimeout(() => URL.revokeObjectURL(fallbackUrl), 10_000);
      return { ok: true };
    }
  }

  triggerAnchorDownload(url, filename);
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return { ok: true };
}
