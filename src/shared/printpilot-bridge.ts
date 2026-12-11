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
  errorCode?: 'NOT_RUNNING' | 'REJECTED' | 'NETWORK_ERROR';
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
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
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
          'X-PrintPilot-Client-Version': '1.0.0',
        },
        body: form,
      },
      10000,
    );

    if (!res.ok) {
      let errText = `HTTP ${res.status}`;
      try {
        const body = (await res.json()) as { error?: string };
        if (body.error) errText = body.error;
      } catch {
        // ignore JSON parse error
      }
      return {
        ok: false,
        errorCode: 'REJECTED',
        message: errText,
      };
    }

    const data = (await res.json()) as { ok?: boolean; jobId?: string };
    return {
      ok: data.ok !== false,
      jobId: data.jobId,
    };
  } catch {
    return {
      ok: false,
      errorCode: 'NOT_RUNNING',
      message: 'PrintPilot local bridge is unreachable.',
    };
  }
}
