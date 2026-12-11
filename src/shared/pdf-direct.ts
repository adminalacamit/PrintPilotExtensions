export const MAX_DIRECT_PDF_BYTES = 50 * 1024 * 1024; // 50 MB (PrintPilot bridge spec limit)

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
