import '../styles/theme.css';
import { handoffMessages } from '../shared/handoff-messages';
import { ocrMessages } from '../shared/ocr-messages';
import { listRecentCaptures, deleteCaptureRecord } from '../shared/capture-db';

const timer = document.getElementById('timer') as HTMLSelectElement;
const recent = document.getElementById('recent') as HTMLDetailsElement;
const recentList = document.getElementById('recentList')!;

async function refreshRecent(): Promise<void> {
  try {
    const items = await listRecentCaptures();
    recentList.replaceChildren();
    if (!items.length) recentList.textContent = '—';
    for (const item of items) {
      const row = document.createElement('div');
      row.className = 'recent-row';
      const link = document.createElement('a');
      link.href = chrome.runtime.getURL('src/viewer/viewer.html?recent=1&id=' + encodeURIComponent(item.id));
      link.target = '_blank';
      link.rel = 'noopener';
      link.textContent = item.title || t(lang, 'appName');
      const date = document.createElement('small');
      date.textContent = new Date(item.capturedAtIso).toLocaleString();
      link.append(date);
      const remove = document.createElement('button');
      remove.className = 'btn';
      remove.textContent = t(lang, 'viewerDelete');
      remove.onclick = async () => {
        if (!confirm(remove.textContent + ' · ' + date.textContent + '?')) return;
        try {
          await deleteCaptureRecord(item.id);
          await refreshRecent();
        } catch {
          recentList.textContent = t(lang, 'viewerExportFailed');
        }
      };
      row.append(link, remove);
      recentList.append(row);
    }
  } catch {
    recentList.textContent = t(lang, 'viewerExportFailed');
  }
}

recent.ontoggle = () => {
  if (recent.open) void refreshRecent();
};
import { observePageErrors, reportPageError } from '../shared/error-reporting';
import type { CaptureMode, CaptureProgress, ProgressBroadcast } from '../shared/capture-types';
import { applyDocumentLanguage, resolveLanguage, t, type ResolvedLanguage } from '../shared/i18n';
import { checkPrintPilotHealth, isWindowsPlatform, PRINTPILOT_PRODUCT_URL } from '../shared/printpilot-bridge';
import { isPdfUrl, isDownloadableHttpUrl, pdfAction } from '../shared/pdf-gate';
import { loadSettings, saveSettings, type ExtensionSettings } from '../shared/settings';

const brandTitle = document.getElementById('brandTitle') as HTMLDivElement;
const brandSub = document.getElementById('brandSub') as HTMLDivElement;
const optionsBtn = document.getElementById('optionsBtn') as HTMLButtonElement;
const reportProblemLink = document.getElementById('reportProblemLink') as HTMLAnchorElement;
const captureView = document.getElementById('captureView') as HTMLDivElement;
const captureButtons = Array.from(captureView.querySelectorAll<HTMLButtonElement>('[data-capture-mode]'));
const progressView = document.getElementById('progressView') as HTMLDivElement;
const errorView = document.getElementById('errorView') as HTMLDivElement;
const statusText = document.getElementById('statusText') as HTMLSpanElement;
const statusPct = document.getElementById('statusPct') as HTMLSpanElement;
const progressFill = document.getElementById('progressFill') as HTMLDivElement;
const cancelBtn = document.getElementById('cancelBtn') as HTMLButtonElement;
const retryBtn = document.getElementById('retryBtn') as HTMLButtonElement;
const backBtn = document.getElementById('backBtn') as HTMLButtonElement;
const sendOrigPdfBtn = document.getElementById('sendOrigPdfBtn') as HTMLButtonElement;
const downloadOrigPdfBtn = document.getElementById('downloadOrigPdfBtn') as HTMLButtonElement;
const errorTitle = document.getElementById('errorTitle') as HTMLHeadingElement;
const errorBody = document.getElementById('errorBody') as HTMLParagraphElement;
const errorNote = document.getElementById('errorNote') as HTMLParagraphElement;
const autoSendPill = document.getElementById('autoSendPill') as HTMLSpanElement;

let lang: ResolvedLanguage = 'en';
let currentTabId: number | null = null;
let currentMode: CaptureMode = 'full';
let currentCopyText = false;
function updatePill(settings: ExtensionSettings): void {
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
}

let action: ReturnType<typeof pdfAction> = 'send';
let gateId = 0;
let detectedPdfUrl: string | null = null;

function showError(
  title: string,
  body: string,
  allowRetry: boolean,
  options?: { variant?: 'danger' | 'info' | 'success'; pdfUrl?: string; pdfDownloadable?: boolean; sendImmediately?: boolean },
): void {
  captureView.classList.add('hidden');
  progressView.classList.add('hidden');
  errorView.classList.remove('hidden');
  errorTitle.className = `alert-title${options?.variant && options.variant !== 'danger' ? ` ${options.variant}` : ''}`;
  errorTitle.textContent = title;
  errorBody.textContent = body;
  errorNote.classList.add('hidden');
  errorNote.textContent = '';
  retryBtn.classList.toggle('hidden', !allowRetry);

  detectedPdfUrl = options?.pdfUrl ?? null;
  const canDownload = Boolean(detectedPdfUrl && options?.pdfDownloadable);
  downloadOrigPdfBtn.classList.toggle('hidden', !canDownload);
  sendOrigPdfBtn.classList.add('hidden');
  sendOrigPdfBtn.disabled = false;
  sendOrigPdfBtn.textContent = t(lang, 'popupPdfTabSendPrintPilot');

  backBtn.textContent = t(lang, 'popupCaptureModes');
  downloadOrigPdfBtn.classList.add('btn-primary');
  const id = ++gateId;
  if (detectedPdfUrl && isWindowsPlatform()) {
    void checkPdfAction(id, options?.sendImmediately);
  }
}

async function checkPdfAction(id: number, sendImmediately = false): Promise<void> {
  const settings = await loadSettings();
  const health = await checkPrintPilotHealth(settings.printPilotBridgeUrl);
  if (id !== gateId || !detectedPdfUrl) return;
  action = pdfAction(health.connected, settings.autoSendToPrintPilot);
  if (action === 'install') {
    errorBody.textContent = t(lang, 'popupPdfInstallBody');
    sendOrigPdfBtn.textContent = t(lang, 'popupPdfInstall');
  } else if (action === 'consent') {
    errorBody.textContent = t(lang, 'popupPdfConsentBody');
    sendOrigPdfBtn.textContent = t(lang, 'popupPdfConsent');
    backBtn.textContent = t(lang, 'popupCancel');
  }
  sendOrigPdfBtn.classList.remove('hidden');
  downloadOrigPdfBtn.classList.remove('btn-primary');
  if (sendImmediately && action === 'send') await sendOriginalPdf();
}

let uncertainPdf = false;
function renderProgress(progress: CaptureProgress): void {
  if (progress.phase === 'error') {
    if (progress.error === 'RESTRICTED_URL') {
      showError(t(lang, 'popupRestrictedTitle'), t(lang, 'popupRestrictedBody'), false);
    } else if (progress.error === 'URL_UNREADABLE') {
      showError(t(lang, 'popupErrorTitle'), t(lang, 'popupUrlUnreadableBody'), false);
    } else if (progress.error === 'CAPTURE_TAB_CHANGED') {
      showError(t(lang, 'popupErrorTitle'), t(lang, 'popupCaptureTabChanged'), false);
    } else if (progress.error === 'CAPTURE_SCROLL_START') {
      showError(t(lang, 'popupErrorTitle'), t(lang, 'popupCaptureScrollStart'), true);
    } else if (progress.error === 'UNCONFIRMED' || progress.error === 'TOO_LARGE') {
      uncertainPdf = progress.error === 'UNCONFIRMED';
      const messages = handoffMessages(lang);
      showError(t(lang, 'popupPdfTabTitle'), uncertainPdf ? messages.unknown : messages.large, false, {
        pdfUrl: progress.pdfUrl,
        pdfDownloadable: progress.pdfDownloadable,
      });
    } else if (progress.error === 'PDF_VIEWER_TAB') {
      showError(t(lang, 'popupPdfTabTitle'), t(lang, 'popupPdfTabBody'), false, {
        variant: 'info',
        pdfUrl: progress.pdfUrl,
        pdfDownloadable: progress.pdfDownloadable,
      });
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
  captureView.classList.add('hidden');
  progressView.classList.remove('hidden');

  if (progress.phase === 'preparing' || progress.phase === 'idle') {
    statusText.textContent = progress.remainingSeconds ? t(lang, 'popupTimer') + ' · ' + progress.remainingSeconds + ' s' : t(lang, 'popupPreparing');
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
    statusText.textContent = progress.partialHeightCss
      ? t(lang, 'viewerPartialCapture', progress.partialHeightCss)
      : progress.autoSentPdf
      ? t(lang, 'viewerSentSuccess')
      : progress.autoDownloaded
        ? t(lang, 'popupDoneAutoDownload')
        : t(lang, 'popupDone');
    const percent = progress.partialHeightCss
      ? Math.min(99, Math.round(100 * progress.partialHeightCss.captured / progress.partialHeightCss.total))
      : 100;
    statusPct.textContent = `${percent}%`;
    progressFill.style.width = `${percent}%`;
    setTimeout(
      () => window.close(),
      progress.autoSentPdf ? 900 : progress.autoDownloaded ? 700 : 350,
    );
  }
}

async function startCaptureOnActiveTab(mode: CaptureMode, copyText = false): Promise<void> {
  uncertainPdf = false;
  currentMode = mode;
  currentCopyText = copyText;
  renderProgress({ phase: 'preparing', current: 0, total: 1 });
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id === undefined) throw new Error('No active tab found.');
    currentTabId = tab.id;
    if (!copyText && isWindowsPlatform() && tab.url && /^(https?|file|blob):/.test(tab.url)) {
      // Selection and timer flows close the popup before worker errors arrive.
      const probe = mode !== 'full' || Number(timer.value) > 0;
      const pdf = isPdfUrl(tab.url) || (probe && await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => document.contentType === 'application/pdf' ||
          Boolean(document.querySelector('embed[type="application/pdf"]')),
      }).then(([frame]) => frame?.result).catch(() => false));
      if (pdf) {
        showError(t(lang, 'popupPdfTabTitle'), t(lang, 'popupPdfTabBody'), false, {
          variant: 'info', pdfUrl: tab.url, pdfDownloadable: isDownloadableHttpUrl(tab.url), sendImmediately: true,
        });
        return;
      }
    }
    await chrome.runtime.sendMessage({ type: 'START_CAPTURE', tabId: tab.id, mode, delaySeconds: Number(timer.value), copyText });
    if ((mode === 'region' || mode === 'element' || Number(timer.value)) && errorView.classList.contains('hidden')) window.close();
  } catch (error) {
    reportPageError('popup.unhandled', error);
    showError(t(lang, 'popupErrorTitle'), t(lang, 'viewerExportFailed'), true);
  }
}

function showCaptureModes(): void {
  progressView.classList.add('hidden');
  errorView.classList.add('hidden');
  detectedPdfUrl = null;
  captureView.classList.remove('hidden');
  captureButtons[0]?.focus();
}

backBtn.addEventListener('click', showCaptureModes);
for (const button of captureButtons) {
  button.addEventListener('click', () => {
    void startCaptureOnActiveTab(button.dataset.captureMode as CaptureMode, 'copyText' in button.dataset);
  });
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

sendOrigPdfBtn.addEventListener('click', () => void sendOriginalPdf());

async function sendOriginalPdf(): Promise<void> {
  if (action === 'install') {
    await chrome.tabs.create({ url: PRINTPILOT_PRODUCT_URL });
    return;
  }
  if (!detectedPdfUrl || currentTabId === null) return;
  if (uncertainPdf && !window.confirm(handoffMessages(lang).confirm)) return;
  backBtn.disabled = true;
  sendOrigPdfBtn.disabled = true;
  if (action === 'consent') {
    try {
      updatePill(await saveSettings({ autoSendToPrintPilot: true }));
      action = 'send';
      backBtn.textContent = t(lang, 'popupCaptureModes');
      errorBody.textContent = t(lang, 'popupPdfTabBody');
    } catch (error) {
      reportPageError('popup.unhandled', error);
      errorNote.textContent = t(lang, 'popupPdfTabSendFailed');
      errorNote.classList.remove('hidden');
      backBtn.disabled = sendOrigPdfBtn.disabled = false;
      return;
    }
  }
  sendOrigPdfBtn.textContent = t(lang, 'viewerSendingPrintPilot');
  errorNote.classList.add('hidden');

  try {
    const res = (await chrome.runtime.sendMessage({
      type: 'SEND_ORIGINAL_PDF_TO_PRINTPILOT',
      tabId: currentTabId,
      pdfUrl: detectedPdfUrl,
    })) as { ok?: boolean; errorCode?: string; message?: string };

    if (res?.ok) {
      errorTitle.className = 'alert-title success';
      errorTitle.textContent = t(lang, 'viewerSentSuccess');
      errorBody.textContent = '';
      sendOrigPdfBtn.classList.add('hidden');
      downloadOrigPdfBtn.classList.add('hidden');
      setTimeout(() => window.close(), 900);
      return;
    }

    errorNote.classList.remove('hidden');
    if (res?.errorCode === 'UNCONFIRMED') {
      uncertainPdf = true;
      errorNote.textContent = handoffMessages(lang).unknown;
    } else if (res?.errorCode === 'TOO_LARGE') {
      errorNote.textContent = handoffMessages(lang).large;
    } else if (res?.errorCode === 'FILE_ACCESS_REQUIRED') {
      errorNote.textContent = t(lang, 'popupPdfTabFileAccessNote');
    } else if (res?.errorCode === 'NOT_RUNNING') {
      errorNote.textContent = t(lang, 'modalNotRunningTitle');
    } else {
      errorNote.textContent = res?.message || t(lang, 'popupPdfTabSendFailed');
    }
  } catch (error) {
    reportPageError('bridge.original_pdf', error);
    errorNote.classList.remove('hidden');
    uncertainPdf = true;
    errorNote.textContent = handoffMessages(lang).unknown;
  } finally {
    backBtn.disabled = false;
    sendOrigPdfBtn.disabled = false;
    sendOrigPdfBtn.textContent = t(lang, 'popupPdfTabSendPrintPilot');
  }
}

downloadOrigPdfBtn.addEventListener('click', async () => {
  if (!detectedPdfUrl) return;
  try {
    await chrome.downloads.download({ url: detectedPdfUrl, saveAs: false });
    window.close();
  } catch (error) {
    reportPageError('export.original_pdf', error);
    errorNote.textContent = t(lang, 'viewerExportFailed');
    errorNote.classList.remove('hidden');
  }
});

retryBtn.addEventListener('click', () => {
  void startCaptureOnActiveTab(currentMode, currentCopyText);
});

async function init(): Promise<void> {
  const settings = await loadSettings();
  lang = resolveLanguage(settings.language);
  applyDocumentLanguage(lang);

  brandTitle.textContent = t(lang, 'appName');
  brandSub.textContent = t(lang, 'appSubtitle');
  optionsBtn.textContent = t(lang, 'popupOpenOptions');
  reportProblemLink.textContent = t(lang, 'reportProblem');
  cancelBtn.textContent = t(lang, 'popupCancel');
  retryBtn.textContent = t(lang, 'popupRetry');
  backBtn.textContent = t(lang, 'popupCaptureModes');
  document.getElementById('timerLabel')!.textContent = t(lang, 'popupTimer');
  document.getElementById('recentLabel')!.textContent = t(lang, 'popupRecent');
  const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  recent.hidden = !!activeTab?.incognito;
  const modeLabels = { element: 'popupModeElement', full: 'popupModeFull', visible: 'popupModeVisible', region: 'popupModeRegion' } as const;
  for (const button of captureButtons) {
    button.textContent = 'copyText' in button.dataset
      ? ocrMessages(lang).area
      : t(lang, modeLabels[button.dataset.captureMode as CaptureMode]);
  }
  sendOrigPdfBtn.textContent = t(lang, 'popupPdfTabSendPrintPilot');
  downloadOrigPdfBtn.textContent = t(lang, 'popupPdfTabDownload');

  updatePill(settings);

  // Reconnect to a capture that continued after the popup closed.
  const state = (await chrome.runtime.sendMessage({
    type: 'GET_CAPTURE_PROGRESS',
  })) as {
    progress: CaptureProgress;
    isCapturing: boolean;
    request?: { mode: CaptureMode; tabId: number; copyText: boolean };
  };

  if (state?.isCapturing) {
    currentMode = state.request?.mode ?? 'full';
    currentCopyText = state.request?.copyText ?? false;
    currentTabId = state.request?.tabId ?? null;
    renderProgress(state.progress);
    return;
  }
  if (state?.progress.phase === 'error' && (state.request?.mode === 'region' || state.request?.mode === 'element')) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id === state.request.tabId) {
      currentMode = state.request.mode;
      currentCopyText = state.request.copyText;
      currentTabId = tab.id;
      renderProgress(state.progress);
      return;
    }
  }
  showCaptureModes();
}

observePageErrors('popup');
void init();
