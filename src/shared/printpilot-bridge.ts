import { MAX_PDF_BYTES } from './image-limits';
import type { PaperSizeId } from './paper-sizes';
import { DEFAULT_BRIDGE_URL, sanitizeBridgeUrl } from './settings';

export const PRINTPILOT_PRODUCT_URL =
  'https://alacam.it/products/printpilot?utm_source=chrome_extension&utm_medium=fullpage_capture&utm_campaign=send_cta';

export const GITHUB_REPO_URL = 'https://github.com/adminalacamit/PrintPilotExtensions';

export interface BridgeHealthResponse {
  connected: boolean;
  version?: string;
  bridgeVersion?: string;
  url: string;
}

export interface SendToPrintPilotPayload {
  pdfBytes: Uint8Array;
  filename: string;
  title: string;
  sourceUrl: string;
  capturedAtIso: string;
  paperSize: PaperSizeId;
  pageCount: number;
}

export interface SendToPrintPilotResult {
  ok: boolean;
  jobId?: string;
  errorCode?: 'TOO_LARGE' | 'REJECTED' | 'UNCONFIRMED';
  message?: string;
}

export function isWindowsPlatform(): boolean {
  if (typeof navigator === 'undefined') return true;
  const uaData = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData;
  const platform = (uaData?.platform || navigator.platform || navigator.userAgent || '').toLowerCase();
  return platform.includes('win');
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  return fetch(url, {
    ...init,
    credentials: 'omit',
    redirect: 'error',
    signal: AbortSignal.timeout(timeoutMs),
  });
}

/**
 * Checks whether PrintPilot Desktop's local loopback bridge is listening.
 */
export async function checkPrintPilotHealth(
  bridgeUrl = DEFAULT_BRIDGE_URL,
  timeoutMs = 1200,
): Promise<BridgeHealthResponse> {
  const safeBase = sanitizeBridgeUrl(bridgeUrl);
  try {
    const res = await fetchWithTimeout(
      `${safeBase}/api/v1/health`,
      {
        method: 'GET',
        headers: {
          'X-PrintPilot-Source': 'chrome-extension',
        },
      },
      timeoutMs,
    );

    if (!res.ok) {
      return { connected: false, url: safeBase };
    }

    const data = (await res.json()) as {
      app?: string;
      version?: string;
      bridgeVersion?: string;
      ready?: boolean;
    };

    if (data.app !== 'PrintPilot' || data.ready === false) {
      return { connected: false, url: safeBase };
    }

    return {
      connected: true,
      version: data.version ?? '1.0',
      bridgeVersion: data.bridgeVersion ?? '1',
      url: safeBase,
    };
  } catch {
    return { connected: false, url: safeBase };
  }
}

/**
 * Sends the generated PDF directly to PrintPilot Desktop so it opens the Send window
 * with the PDF already attached.
 */
export async function sendPdfToPrintPilot(
  payload: SendToPrintPilotPayload,
  bridgeUrl = DEFAULT_BRIDGE_URL,
): Promise<SendToPrintPilotResult> {
  const safeBase = sanitizeBridgeUrl(bridgeUrl);

  if (payload.pdfBytes.byteLength > MAX_PDF_BYTES) return { ok: false, errorCode: 'TOO_LARGE' };
  const form = new FormData();
  const pdfCopy = new Uint8Array(payload.pdfBytes.byteLength);
  pdfCopy.set(payload.pdfBytes);
  const pdfBlob = new Blob([pdfCopy.buffer], { type: 'application/pdf' });
  form.append('file', pdfBlob, payload.filename);
  form.append('title', payload.title);
  form.append('sourceUrl', payload.sourceUrl);
  form.append('capturedAt', payload.capturedAtIso);
  form.append('paperSize', payload.paperSize);
  form.append('pageCount', String(payload.pageCount));

  try {
    const res = await fetchWithTimeout(
      `${safeBase}/api/v1/compose`,
      {
        method: 'POST',
        headers: {
          'X-PrintPilot-Source': 'chrome-extension',
          'X-PrintPilot-Client-Version': chrome.runtime.getManifest().version,
        },
        body: form,
      },
      30000,
    );
    if (res.status === 413) return { ok: false, errorCode: 'TOO_LARGE' };
    if (!res.ok) return { ok: false, errorCode: res.status >= 500 ? 'UNCONFIRMED' : 'REJECTED' };

    const data = (await res.json()) as { ok?: unknown; jobId?: unknown } | null;
    if (data?.ok === true && typeof data.jobId === 'string' &&
        /^[a-z0-9][a-z0-9_-]{0,127}$/i.test(data.jobId)) {
      return { ok: true, jobId: data.jobId };
    }
  } catch {
    // The desktop may have accepted a job before the request timed out.
  }
  return { ok: false, errorCode: 'UNCONFIRMED' };
}
