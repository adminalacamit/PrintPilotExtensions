import type { ResolvedLanguage } from './i18n';
import { ocrLanguage, ocrModelUrl, toOcrLanguage, type OcrLanguage } from './ocr-languages';
import { computePageSlices } from './smart-split';
import type { StitchedCapture } from './stitcher';

const MODEL_CACHE = 'printpilot-ocr-models-v1';
const DOWNLOAD_TIMEOUT_MS = 120_000;
const SLICE_HEIGHT_PX = 2400;

export class OcrDownloadError extends Error {}

export type OcrProgress = { stage: 'download'; language: ResolvedLanguage } | { stage: 'read'; percent: number };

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

const AUTOMATIC_LAYOUT = '3';
const SINGLE_BLOCK = '6';
/** Fewer letters than this are too little to tell a language from. */
const MIN_LETTERS_TO_DETECT = 20;

async function detectTextLanguage(text: string): Promise<ResolvedLanguage | null> {
  if ((text.match(/\p{L}/gu)?.length ?? 0) < MIN_LETTERS_TO_DETECT) return null;
  const result = await chrome.i18n.detectLanguage(text).catch(() => null);
  const detected = toOcrLanguage(result?.languages[0]?.language);
  // Misread letters make a right guess look unreliable. A wrong one is harmless: it is dropped when it reads worse.
  return result?.isReliable || detected !== 'en' ? detected : null;
}

interface Engine {
  read(image: Blob): Promise<{ text: string; confidence: number }>;
  stop(): void;
}

async function startEngine(
  lang: ResolvedLanguage,
  signal: AbortSignal,
  onDownload: () => void,
  onProgress: (fraction: number) => void,
): Promise<Engine> {
  const english = await fetch(chrome.runtime.getURL('ocr/eng.traineddata.gz'), { signal });
  const models = [{ code: 'eng', data: new Uint8Array(await english.arrayBuffer()) }];
  const language = ocrLanguage(lang);
  if (language.model !== 'eng') {
    models.unshift({ code: language.model, data: await loadDownloadedModel(language, signal, onDownload) });
  }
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
      if (m.status === 'recognizing text' && !signal.aborted) onProgress(m.progress);
    },
  });
  const stop = () => void starting.then((worker) => worker.terminate()).catch(() => {});
  try {
    const worker = await Promise.race([starting, failed]);
    const readAs = async (image: Blob, layout: string) => {
      await Promise.race([worker.setParameters({ tessedit_pageseg_mode: layout }), failed]);
      return (await Promise.race([worker.recognize(image), failed])).data;
    };
    return {
      async read(image) {
        // Automatic layout copes with large headings and columns, but can miss a single short line.
        const result = await readAs(image, AUTOMATIC_LAYOUT);
        return result.text.trim() ? result : readAs(image, SINGLE_BLOCK);
      },
      stop,
    };
  } catch (error) {
    stop();
    throw error;
  }
}

/**
 * Reads the text of the capture as it is shown, so redacted and cropped content is never read.
 * With `detect` the given language is only a first guess. As soon as there is enough text to tell its language, that
 * part is read again with the detected language, which is kept only when it reads better.
 */
export async function recognizeCapture(
  capture: StitchedCapture,
  guess: ResolvedLanguage,
  detect: boolean,
  signal: AbortSignal,
  onProgress: (progress: OcrProgress) => void,
): Promise<{ text: string; language: ResolvedLanguage; confidence: number }> {
  const slices = computePageSlices(capture.createRowProvider(), {
    maxSliceHeight: SLICE_HEIGHT_PX,
    smartSplitting: true,
  });
  let done = 0;
  const start = (lang: ResolvedLanguage) => startEngine(
    lang,
    signal,
    () => onProgress({ stage: 'download', language: lang }),
    (fraction) => onProgress({ stage: 'read', percent: Math.floor(((done + fraction) / slices.length) * 100) }),
  );

  let language = guess;
  let engine = await start(language);
  try {
    const parts: string[] = [];
    let letters = 0;
    let weighted = 0;
    for (const slice of slices) {
      signal.throwIfAborted();
      const encoded = await capture.encodeSlice(slice, 'png');
      const image = new Blob([encoded.bytes as Uint8Array<ArrayBuffer>], { type: 'image/png' });
      let result = await engine.read(image);
      const detected = detect ? await detectTextLanguage(result.text) : null;
      if (detected) {
        detect = false;
        if (detected === 'en') {
          // English is part of every engine, so there is nothing to read again.
          language = 'en';
        } else if (detected !== language) {
          const other = await start(detected).catch((error: unknown) => {
            // Without internet the first guess is still better than no text.
            if (error instanceof OcrDownloadError) return null;
            throw error;
          });
          if (other) {
            const better = await other.read(image).catch((error: unknown) => {
              other.stop();
              throw error;
            });
            if (better.confidence > result.confidence) {
              engine.stop();
              engine = other;
              result = better;
              language = detected;
            } else {
              other.stop();
            }
          }
        }
      }
      parts.push(result.text);
      letters += result.text.length;
      weighted += result.text.length * result.confidence;
      done++;
    }
    return { text: joinRecognizedText(parts), language, confidence: letters ? weighted / letters : 0 };
  } finally {
    engine.stop();
  }
}
