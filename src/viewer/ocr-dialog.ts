import { reportPageError } from '../shared/error-reporting';
import { SUPPORTED_LANGUAGES, t, type ResolvedLanguage } from '../shared/i18n';
import { OcrDownloadError, recognizeCapture } from '../shared/ocr';
import { ocrLanguage, toOcrLanguage } from '../shared/ocr-languages';
import { ocrMessages } from '../shared/ocr-messages';
import type { StitchedCapture } from '../shared/stitcher';

const AUTO = 'auto';
/** Below this (0 to 100) the result is mostly nonsense, as with a script the chosen language does not know. */
const LOW_CONFIDENCE = 65;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const dialog = $<HTMLDialogElement>('ocrDialog');
const languageSelect = $<HTMLSelectElement>('ocrLanguage');
const status = $<HTMLParagraphElement>('ocrStatus');
const textArea = $<HTMLTextAreaElement>('ocrText');
const copyTextBtn = $<HTMLButtonElement>('ocrCopyBtn');

let uiLang: ResolvedLanguage = 'en';
let firstGuess: ResolvedLanguage = 'en';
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
    new Option(m.auto, AUTO),
    ...SUPPORTED_LANGUAGES.map((l) => new Option(l.nativeName, l.code)),
  );

  languageSelect.addEventListener('change', () => {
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

export async function openOcrDialog(active: StitchedCapture, pageLanguage?: string): Promise<void> {
  capture = active;
  firstGuess = toOcrLanguage(pageLanguage) ?? uiLang;
  languageSelect.value = AUTO;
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
  const auto = languageSelect.value === AUTO;
  const lang = auto ? firstGuess : (languageSelect.value as ResolvedLanguage);
  languageSelect.options[0].text = m.auto;
  textArea.value = '';
  textArea.disabled = true;
  copyTextBtn.disabled = true;
  status.textContent = m.reading.replace('{percent}', '0');

  try {
    const { text, language, confidence } = await recognizeCapture(capture, lang, auto, current.signal, (progress) => {
      if (run !== current) return;
      status.textContent = progress.stage === 'download'
        ? m.downloading.replace('{mb}', (ocrLanguage(progress.language).bytes / 1_000_000).toLocaleString(uiLang.replace('_', '-'), { maximumFractionDigits: 1 }))
        : m.reading.replace('{percent}', String(progress.percent));
    });
    if (run !== current || current.signal.aborted) return;
    textArea.disabled = false;
    textArea.value = text;
    copyTextBtn.disabled = !text;
    if (auto && text) {
      const name = SUPPORTED_LANGUAGES.find((l) => l.code === language)?.nativeName;
      languageSelect.options[0].text = `${m.auto} (${name})`;
    }
    status.textContent = text ? '' : m.empty;
    if (text) await copyText();
    if (text && confidence < LOW_CONFIDENCE) status.textContent = m.unsure;
  } catch (error) {
    if (current.signal.aborted) return;
    status.textContent = error instanceof OcrDownloadError ? m.downloadFailed : m.failed;
    if (!(error instanceof OcrDownloadError)) reportPageError('export.text', error);
  }
}
