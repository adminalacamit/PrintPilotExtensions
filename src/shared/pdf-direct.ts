import { PDFDocument } from 'pdf-lib';

import { MAX_PDF_BYTES } from './image-limits';
export const MAX_DIRECT_PDF_BYTES = MAX_PDF_BYTES;

type PdfFetchResult =
  | { bytes: Uint8Array }
  | { base64: string }
  | { error: 'FETCH_FAILED' | 'TOO_LARGE' };

/** This function is also serialized by executeScript, so it uses only browser globals. */
export async function fetchOriginalPdf(
  url: string,
  maxBytes: number,
  encodeBase64: boolean,
): Promise<PdfFetchResult> {
  try {
    const response = await fetch(url, {
      credentials: encodeBase64 ? 'include' : 'same-origin',
      signal: AbortSignal.timeout(25_000),
    });
    if ((!response.ok && !url.startsWith('file://')) || !response.body) {
      return { error: 'FETCH_FAILED' };
    }
    if (Number(response.headers.get('Content-Length')) > maxBytes) {
      await response.body.cancel();
      return { error: 'TOO_LARGE' };
    }

    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let length = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        length += value.byteLength;
        if (length > maxBytes) {
          await reader.cancel();
          return { error: 'TOO_LARGE' };
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }

    const bytes = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    if (!encodeBase64) return { bytes };

    // Injection results must be JSON-serializable. Encode in small blocks to bound stack usage.
    const parts: string[] = [];
    const blockSize = 24_576; // Multiple of three, so padding is only added to the last block.
    for (let i = 0; i < bytes.length; i += blockSize) {
      parts.push(btoa(String.fromCharCode(...bytes.subarray(i, i + blockSize))));
    }
    return { base64: parts.join('') };
  } catch {
    return { error: 'FETCH_FAILED' };
  }
}

export async function readPdfPageCount(bytes: Uint8Array): Promise<number> {
  // Counting the unencrypted page tree does not require modifying the original bytes.
  const document = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  const count = document.getPageCount();
  if (count < 1) throw new Error('The PDF has no pages.');
  return count;
}

/**
 * Verifies that the buffer starts with the "%PDF-" magic signature and is within size limits.
 */
export function isValidPdfBytes(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 5 || bytes.byteLength > MAX_DIRECT_PDF_BYTES) {
    return false;
  }
  return (
    bytes[0] === 0x25 && // %
    bytes[1] === 0x50 && // P
    bytes[2] === 0x44 && // D
    bytes[3] === 0x46 && // F
    bytes[4] === 0x2d // -
  );
}

/**
 * Extracts a clean ".pdf" filename from a PDF tab URL or document title.
 */
export function extractPdfFilename(url: string, title?: string): string {
  let candidate = '';
  try {
    const parsed = new URL(url);
    const leaf = decodeURIComponent(parsed.pathname.split('/').pop() || '').trim();
    if (leaf && /\.pdf$/i.test(leaf)) {
      candidate = leaf;
    } else if (leaf) {
      candidate = `${leaf}.pdf`;
    }
  } catch {
    candidate = '';
  }

  if (!candidate && title) {
    const trimmed = title.trim();
    if (trimmed) {
      candidate = /\.pdf$/i.test(trimmed) ? trimmed : `${trimmed}.pdf`;
    }
  }

  const sanitized = candidate
    .replace(/[\\/:*?"<>|\x00-\x1f]/g, '_')
    .replace(/\s+/g, ' ')
    .trim();

  if (!sanitized || sanitized === '.pdf') {
    return 'document.pdf';
  }
  return sanitized.length > 120 ? `${sanitized.slice(0, 116)}.pdf` : sanitized;
}

/**
 * Decodes a base64 string into a Uint8Array without relying on Node Buffer.
 */
export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}
