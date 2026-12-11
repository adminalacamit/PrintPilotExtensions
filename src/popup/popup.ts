import '../styles/theme.css';
import type { CaptureProgress, ProgressBroadcast } from '../shared/capture-types';
import { applyDocumentLanguage, resolveLanguage, t, type ResolvedLanguage } from '../shared/i18n';
import { loadSettings } from '../shared/settings';

const brandTitle = document.getElementById('brandTitle') as HTMLDivElement;
const brandSub = document.getElementById('brandSub') as HTMLDivElement;
const optionsBtn = document.getElementById('optionsBtn') as HTMLButtonElement;
const progressView = document.getElementById('progressView') as HTMLDivElement;
const errorView = document.getElementById('errorView') as HTMLDivElement;
const statusText = document.getElementById('statusText') as HTMLSpanElement;
const statusPct = document.getElementById('statusPct') as HTMLSpanElement;
const progressFill = document.getElementById('progressFill') as HTMLDivElement;
const cancelBtn = document.getElementById('cancelBtn') as HTMLButtonElement;
const retryBtn = document.getElementById('retryBtn') as HTMLButtonElement;
const downloadOrigPdfBtn = document.getElementById('downloadOrigPdfBtn') as HTMLButtonElement;
const errorTitle = document.getElementById('errorTitle') as HTMLHeadingElement;
const errorBody = document.getElementById('errorBody') as HTMLParagraphElement;
const autoSendPill = document.getElementById('autoSendPill') as HTMLSpanElement;

let lang: ResolvedLanguage = 'en';
let currentTabId: number | null = null;
let detectedPdfUrl: string | null = null;

function showError(title: string, body: string, allowRetry: boolean, pdfUrl?: string): void {
  progressView.classList.add('hidden');
  errorView.classList.remove('hidden');
  errorTitle.textContent = title;
  errorBody.textContent = body;
  retryBtn.classList.toggle('hidden', !allowRetry);
  detectedPdfUrl = pdfUrl ?? null;
  downloadOrigPdfBtn.classList.toggle('hidden', !detectedPdfUrl);
}

function renderProgress(progress: CaptureProgress): void {
  if (progress.phase === 'error') {
    if (progress.error === 'RESTRICTED_URL') {
      showError(t(lang, 'popupRestrictedTitle'), t(lang, 'popupRestrictedBody'), false);
    } else if (progress.error === 'PDF_VIEWER_TAB') {
      showError(
        t(lang, 'popupPdfTabTitle'),
        t(lang, 'popupPdfTabBody'),
        false,
        progress.pdfUrl,
      );
    } else {
      showError(t(lang, 'popupErrorTitle'), progress.error || 'Unknown error', true);
    }
    return;
  }

  if (progress.phase === 'cancelled') {
    window.close();
    return;
  }

  errorView.classList.add('hidden');
  progressView.classList.remove('hidden');

  if (progress.phase === 'preparing' || progress.phase === 'idle') {
    statusText.textContent = t(lang, 'popupPreparing');
    statusPct.textContent = '5%';
    progressFill.style.width = '5%';
  } else if (progress.phase === 'capturing') {
    const total = Math.max(1, progress.total);
    const pct = Math.min(92, Math.max(10, Math.round((progress.current / total) * 88)));
    statusText.textContent = t(lang, 'popupFrameProgress', {
      current: progress.current,
      total,
    });
    statusPct.textContent = `${pct}%`;
    progressFill.style.width = `${pct}%`;
  } else if (progress.phase === 'saving') {
    statusText.textContent = t(lang, 'popupSaving');
    statusPct.textContent = '96%';
    progressFill.style.width = '96%';
  } else if (progress.phase === 'done') {
    statusText.textContent = progress.autoDownloaded
      ? t(lang, 'popupDoneAutoDownload')
      : t(lang, 'popupDone');
    statusPct.textContent = '100%';
    progressFill.style.width = '100%';
    setTimeout(() => window.close(), progress.autoDownloaded ? 700 : 350);
  }
}

async function startCaptureOnActiveTab(): Promise<void> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) {
    showError(t(lang, 'popupErrorTitle'), 'No active tab found.', false);
    return;
  }
  currentTabId = tab.id;
  renderProgress({ phase: 'preparing', current: 0, total: 1 });
  await chrome.runtime.sendMessage({ type: 'START_CAPTURE', tabId: tab.id });
}

chrome.runtime.onMessage.addListener((message: ProgressBroadcast) => {
  if (message?.type === 'CAPTURE_PROGRESS') {
    renderProgress(message.progress);
  }
});

optionsBtn.addEventListener('click', () => {
  chrome.runtime.openOptionsPage();
});

cancelBtn.addEventListener('click', async () => {
  await chrome.runtime.sendMessage({ type: 'CANCEL_CAPTURE' });
  window.close();
});

downloadOrigPdfBtn.addEventListener('click', async () => {
  if (!detectedPdfUrl) return;
  try {
    await chrome.downloads.download({ url: detectedPdfUrl, saveAs: false });
    window.close();
  } catch {
    // ignore
  }
});

retryBtn.addEventListener('click', () => {
  if (currentTabId !== null) {
    renderProgress({ phase: 'preparing', current: 0, total: 1 });
    chrome.runtime.sendMessage({ type: 'START_CAPTURE', tabId: currentTabId });
  } else {
    void startCaptureOnActiveTab();
  }
});

async function init(): Promise<void> {
  const settings = await loadSettings();
  lang = resolveLanguage(settings.language);
  applyDocumentLanguage(lang);

  brandTitle.textContent = t(lang, 'appName');
  brandSub.textContent = t(lang, 'appSubtitle');
  optionsBtn.textContent = t(lang, 'popupOpenOptions');
  cancelBtn.textContent = t(lang, 'popupCancel');
  retryBtn.textContent = t(lang, 'popupRetry');
  downloadOrigPdfBtn.textContent = t(lang, 'popupPdfTabDownload');

  if (settings.autoDownload) {
    const fmtLabel =
      settings.autoDownloadFormat === 'pdf'
        ? 'PDF'
        : settings.imageFormat === 'jpeg'
          ? 'JPG'
          : 'PNG';
    autoSendPill.textContent = t(lang, 'popupAutoDownloadOn', { format: fmtLabel });
    autoSendPill.classList.add('on');
  } else {
    autoSendPill.textContent = settings.autoSendToPrintPilot
      ? t(lang, 'popupAutoSendOn')
      : t(lang, 'popupAutoSendOff');
    autoSendPill.classList.toggle('on', settings.autoSendToPrintPilot);
  }

  // Check if a capture is already running; if not, start immediately
  const state = (await chrome.runtime.sendMessage({
    type: 'GET_CAPTURE_PROGRESS',
  })) as { progress: CaptureProgress; isCapturing: boolean };

  if (state?.isCapturing) {
    renderProgress(state.progress);
  } else {
    await startCaptureOnActiveTab();
  }
}

void init();
