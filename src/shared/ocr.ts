import type { ResolvedLanguage } from './i18n';
import { ocrLanguage, ocrModelUrl, type OcrLanguage } from './ocr-languages';
import { computePageSlices } from './smart-split';
import type { StitchedCapture } from './stitcher';

const MODEL_CACHE = 'printpilot-ocr-models-v1';
const DOWNLOAD_TIMEOUT_MS = 120_000;
const SLICE_HEIGHT_PX = 2400;

export class OcrDownloadError extends Error {}

export type OcrProgress = { stage: 'download' } | { stage: 'read'; percent: number };

async function matches(bytes: ArrayBuffer, sha256: string): Promise<boolean> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('') === sha256;
}

/** Returns a model from the browser cache, or downloads it. Bytes that fail the checksum are never used or kept. */
export async function loadDownloadedModel(
  language: OcrLanguage,
  signal: AbortSignal,
  onDownload: () => void,
): Promise<Uint8Array<ArrayBuffer>> {
  const url = ocrModelUrl(language.model);
  const cache = await caches.open(MODEL_CACHE).catch(() => null);
  const cached = await cache?.match(url).catch(() => undefined);
  if (cached) {
    const bytes = await cached.arrayBuffer();
    if (await matches(bytes, language.sha256)) return new Uint8Array(bytes);
  }

  onDownload();
  let bytes: ArrayBuffer;
  try {
    const response = await fetch(url, {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.any([signal, AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS)]),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    bytes = await response.arrayBuffer();
  } catch (error) {
    signal.throwIfAborted();
    throw new OcrDownloadError(String(error));
  }
  if (!(await matches(bytes, language.sha256))) throw new OcrDownloadError('Checksum mismatch');
  // A full disk must not stop the recognition itself.
  await cache?.put(url, new Response(bytes.slice(0))).catch(() => {});
  return new Uint8Array(bytes);
}

const CJK = '[\\u3000-\\u30ff\\u3400-\\u9fff\\uff00-\\uffef]';
const CJK_GAP = new RegExp(`(?<=${CJK})[ \\t]+(?=${CJK})`, 'g');

/** Joins the parts of a page. Tesseract puts a space between Japanese characters, which is never wanted. */
export function joinRecognizedText(parts: string[]): string {
  return parts
    .map((part) => part.replace(CJK_GAP, '').trim())
    .filter(Boolean)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n');
}

/** Reads the text of the capture as it is shown, so redacted and cropped content is never read. */
export async function recognizeCapture(
  capture: StitchedCapture,
  lang: ResolvedLanguage,
  signal: AbortSignal,
  onProgress: (progress: OcrProgress) => void,
): Promise<string> {
  const english = await fetch(chrome.runtime.getURL('ocr/eng.traineddata.gz'), { signal });
  const models = [{ code: 'eng', data: new Uint8Array(await english.arrayBuffer()) }];
  const language = ocrLanguage(lang);
  if (language.model !== 'eng') {
    const data = await loadDownloadedModel(language, signal, () => onProgress({ stage: 'download' }));
    models.unshift({ code: language.model, data });
  }
  signal.throwIfAborted();
  onProgress({ stage: 'read', percent: 0 });

  const slices = computePageSlices(capture.createRowProvider(), {
    maxSliceHeight: SLICE_HEIGHT_PX,
    smartSplitting: true,
  });
  let done = 0;
  const { default: Tesseract } = await import('tesseract.js/dist/tesseract.esm.min.js');
  // Terminating the worker leaves its pending call unanswered, and a failed start is only reported to errorHandler,
  // so both have to reject by themselves.
  let fail!: (reason: unknown) => void;
  const failed = new Promise<never>((_, reject) => { fail = reject; });
  failed.catch(() => {});
  signal.throwIfAborted();
  signal.addEventListener('abort', () => fail(signal.reason), { once: true });
  const starting = Tesseract.createWorker(models, 1, {
    workerPath: chrome.runtime.getURL('ocr/worker.min.js'),
    corePath: chrome.runtime.getURL('ocr/tesseract-core-simd-lstm.wasm.js'),
    workerBlobURL: false,
    cacheMethod: 'none',
    errorHandler: (error) => fail(new Error(String(error))),
    logger: (m) => {
      if (m.status === 'recognizing text' && !signal.aborted) {
        onProgress({ stage: 'read', percent: Math.floor(((done + m.progress) / slices.length) * 100) });
      }
    },
  });
  try {
    const worker = await Promise.race([starting, failed]);
    const parts: string[] = [];
    for (const slice of slices) {
      signal.throwIfAborted();
      const image = await capture.encodeSlice(slice, 'png');
      const blob = new Blob([image.bytes as Uint8Array<ArrayBuffer>], { type: 'image/png' });
      const result = await Promise.race([worker.recognize(blob), failed]);
      parts.push(result.data.text);
      done++;
    }
    return joinRecognizedText(parts);
  } finally {
    void starting.then((worker) => worker.terminate()).catch(() => {});
  }
}
