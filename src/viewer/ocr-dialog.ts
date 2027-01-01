import { reportPageError } from '../shared/error-reporting';
import { SUPPORTED_LANGUAGES, t, type ResolvedLanguage } from '../shared/i18n';
import { OcrDownloadError, recognizeCapture } from '../shared/ocr';
import { ocrLanguage } from '../shared/ocr-languages';
import { ocrMessages } from '../shared/ocr-messages';
import type { StitchedCapture } from '../shared/stitcher';

const LANGUAGE_KEY = 'printpilot_ocr_language';
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const dialog = $<HTMLDialogElement>('ocrDialog');
const languageSelect = $<HTMLSelectElement>('ocrLanguage');
const status = $<HTMLParagraphElement>('ocrStatus');
const textArea = $<HTMLTextAreaElement>('ocrText');
const copyTextBtn = $<HTMLButtonElement>('ocrCopyBtn');

let uiLang: ResolvedLanguage = 'en';
let capture: StitchedCapture | null = null;
let run: AbortController | null = null;

export function setupOcrDialog(lang: ResolvedLanguage): void {
  uiLang = lang;
  const m = ocrMessages(lang);
  $('ocrTitle').textContent = m.title;
  $('ocrLanguageLabel').textContent = m.language;
  $('ocrNote').textContent = m.note;
  textArea.setAttribute('aria-label', m.title);
  copyTextBtn.textContent = t(lang, 'viewerCopyImage');
  $('ocrCloseBtn').textContent = t(lang, 'modalClose');
  languageSelect.replaceChildren(
    ...SUPPORTED_LANGUAGES.map((l) => new Option(l.nativeName, l.code)),
  );

  languageSelect.addEventListener('change', () => {
    void chrome.storage.local.set({ [LANGUAGE_KEY]: languageSelect.value });
    void start();
  });
  copyTextBtn.addEventListener('click', () => void copyText());
  textArea.addEventListener('input', () => {
    copyTextBtn.disabled = !textArea.value.trim();
  });
  $('ocrCloseBtn').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    run?.abort();
    textArea.value = '';
    capture = null;
  });
}

export async function openOcrDialog(active: StitchedCapture): Promise<void> {
  capture = active;
  const stored = (await chrome.storage.local.get(LANGUAGE_KEY))[LANGUAGE_KEY];
  languageSelect.value = SUPPORTED_LANGUAGES.some((l) => l.code === stored) ? (stored as string) : uiLang;
  if (!dialog.open) dialog.showModal();
  await start();
}

async function copyText(): Promise<void> {
  try {
    await navigator.clipboard.writeText(textArea.value);
    status.textContent = t(uiLang, 'viewerCopied');
  } catch {
    // The window lost focus while reading. The text stays selected for a manual copy.
    textArea.select();
  }
}

async function start(): Promise<void> {
  if (!capture) return;
  run?.abort();
  const current = new AbortController();
  run = current;
  const m = ocrMessages(uiLang);
  const lang = languageSelect.value as ResolvedLanguage;
  textArea.value = '';
  textArea.disabled = true;
  copyTextBtn.disabled = true;
  status.textContent = m.reading.replace('{percent}', '0');

  try {
    const text = await recognizeCapture(capture, lang, current.signal, (progress) => {
      if (run !== current) return;
      status.textContent = progress.stage === 'download'
        ? m.downloading.replace('{mb}', (ocrLanguage(lang).bytes / 1_000_000).toLocaleString(uiLang.replace('_', '-'), { maximumFractionDigits: 1 }))
        : m.reading.replace('{percent}', String(progress.percent));
    });
    if (run !== current || current.signal.aborted) return;
    textArea.disabled = false;
    textArea.value = text;
    copyTextBtn.disabled = !text;
    status.textContent = text ? '' : m.empty;
    if (text) await copyText();
  } catch (error) {
    if (current.signal.aborted) return;
    status.textContent = error instanceof OcrDownloadError ? m.downloadFailed : m.failed;
    if (!(error instanceof OcrDownloadError)) reportPageError('export.text', error);
  }
}
