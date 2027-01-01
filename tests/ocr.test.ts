import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SUPPORTED_LANGUAGES } from '../src/shared/i18n';
import { joinRecognizedText, loadDownloadedModel, OcrDownloadError } from '../src/shared/ocr';
import { OCR_LANGUAGES, ocrModelUrl, toOcrLanguage } from '../src/shared/ocr-languages';
import { ocrMessages } from '../src/shared/ocr-messages';

const good = new TextEncoder().encode('model data');
const language = {
  code: 'de' as const, model: 'deu', bytes: good.length,
  sha256: '6dbdb6a147ad4d808455652bf5a10120161678395f6bfbd21eb6fe4e731aceeb',
};
let stored: Map<string, Response>;
const fetchModel = vi.fn();

beforeEach(() => {
  stored = new Map();
  fetchModel.mockReset();
  vi.stubGlobal('fetch', fetchModel);
  vi.stubGlobal('caches', {
    open: async () => ({
      match: async (url: string) => stored.get(url)?.clone(),
      put: async (url: string, response: Response) => void stored.set(url, response),
    }),
  });
});
afterEach(() => vi.unstubAllGlobals());

const load = (signal = new AbortController().signal, onDownload = () => {}) =>
  loadDownloadedModel(language, signal, onDownload);

describe('text recognition', () => {
  it('has a model and complete messages for every interface language', () => {
    expect(OCR_LANGUAGES.map((l) => l.code).sort()).toEqual(SUPPORTED_LANGUAGES.map((l) => l.code).sort());
    for (const { code } of SUPPORTED_LANGUAGES) {
      const m = ocrMessages(code);
      expect(Object.values(m).every(Boolean)).toBe(true);
      expect(m.reading).toContain('{percent}');
      expect(m.downloading).toContain('{mb}');
    }
  });

  it('maps browser language codes to the supported languages', () => {
    expect(['en-US', 'pt', 'pt-PT', 'tr', 'JA'].map(toOcrLanguage)).toEqual(['en', 'pt_BR', 'pt_BR', 'tr', 'ja']);
    expect(['und', '', undefined, 'zh-CN', 'fil'].map(toOcrLanguage)).toEqual([null, null, null, null, null]);
  });

  it('downloads a model once and then uses the stored copy', async () => {
    fetchModel.mockImplementation(async () => new Response(good));
    const onDownload = vi.fn();
    expect(await load(undefined, onDownload)).toEqual(good);
    expect(await load(undefined, onDownload)).toEqual(good);
    expect(fetchModel).toHaveBeenCalledOnce();
    expect(onDownload).toHaveBeenCalledOnce();
    expect(fetchModel.mock.calls[0][0]).toBe(ocrModelUrl('deu'));
    expect(fetchModel.mock.calls[0][1]).toMatchObject({ credentials: 'omit', referrerPolicy: 'no-referrer' });
  });

  it('refuses and does not store a model with the wrong checksum', async () => {
    fetchModel.mockImplementation(async () => new Response('something else'));
    await expect(load()).rejects.toBeInstanceOf(OcrDownloadError);
    expect(stored.size).toBe(0);
  });

  it('downloads again when the stored copy is damaged', async () => {
    stored.set(ocrModelUrl('deu'), new Response('damaged'));
    fetchModel.mockImplementation(async () => new Response(good));
    expect(await load()).toEqual(good);
  });

  it('reports being offline as a download problem, but a cancel as a cancel', async () => {
    fetchModel.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(load()).rejects.toBeInstanceOf(OcrDownloadError);
    const controller = new AbortController();
    controller.abort();
    await expect(load(controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('joins parts and removes the spaces between Japanese characters only', () => {
    expect(joinRecognizedText(['Eins zwei\n', '  ', 'drei\n\n\n\nvier'])).toBe('Eins zwei\ndrei\n\nvier');
    expect(joinRecognizedText(['請 求 書 を 送信 PDF file'])).toBe('請求書を送信 PDF file');
  });
});
