import '../styles/theme.css';
import {
  ERROR_REPORTING_ENABLED_KEY,
  errorReportingAvailable,
  loadErrorReportingConsent,
  observePageErrors,
} from '../shared/error-reporting';
import {
  applyDocumentLanguage,
  formatPaperSizeName,
  resolveLanguage,
  SUPPORTED_LANGUAGES,
  t,
  type ResolvedLanguage,
} from '../shared/i18n';
import { PAPER_SIZES, type PaperSizeId, type PdfMarginPreset } from '../shared/paper-sizes';
import {
  checkPrintPilotHealth,
  GITHUB_REPO_URL,
  PRINTPILOT_PRODUCT_URL,
} from '../shared/printpilot-bridge';
import {
  loadSettings,
  saveSettings,
  type AutoDownloadFormat,
  type ExtensionSettings,
  type ImageExportFormat,
  type UiLanguage,
} from '../shared/settings';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const paperSizeSelect = $<HTMLSelectElement>('paperSizeSelect');
const marginsSelect = $<HTMLSelectElement>('marginsSelect');
const smartSplitToggle = $<HTMLInputElement>('smartSplitToggle');
const trimSidesToggle = $<HTMLInputElement>('trimSidesToggle');
const urlDateToggle = $<HTMLInputElement>('urlDateToggle');
const pageNumbersToggle = $<HTMLInputElement>('pageNumbersToggle');
const autoSendToggle = $<HTMLInputElement>('autoSendToggle');
const errorReportingToggle = $<HTMLInputElement>('errorReportingToggle');
const bridgeUrlInput = $<HTMLInputElement>('bridgeUrlInput');
const testBridgeBtn = $<HTMLButtonElement>('testBridgeBtn');
const bridgeStatusDot = $<HTMLSpanElement>('bridgeStatusDot');
const bridgeStatusText = $<HTMLDivElement>('bridgeStatusText');
const fmtPngBtn = $<HTMLButtonElement>('fmtPngBtn');
const fmtJpgBtn = $<HTMLButtonElement>('fmtJpgBtn');
const jpegQualityRange = $<HTMLInputElement>('jpegQualityRange');
const jpegQualityVal = $<HTMLSpanElement>('jpegQualityVal');
const downloadDirInput = $<HTMLInputElement>('downloadDirInput');
const saveAsRow = $<HTMLDivElement>('saveAsRow');
const saveAsToggle = $<HTMLInputElement>('saveAsToggle');
const saveAsAutoNote = $<HTMLDivElement>('saveAsAutoNote');
const autoDownloadToggle = $<HTMLInputElement>('autoDownloadToggle');
const autoDownloadFormatRow = $<HTMLDivElement>('autoDownloadFormatRow');
const autoDownloadFormatSelect = $<HTMLSelectElement>('autoDownloadFormatSelect');
const googleDocsLimitToggle = $<HTMLInputElement>('googleDocsLimitToggle');
const iframeScrollToggle = $<HTMLInputElement>('iframeScrollToggle');
const iframePermNote = $<HTMLDivElement>('iframePermNote');
const delayRange = $<HTMLInputElement>('delayRange');
const delayVal = $<HTMLSpanElement>('delayVal');
const langSelect = $<HTMLSelectElement>('langSelect');
const savedIndicator = $<HTMLSpanElement>('savedIndicator');

let currentSettings: ExtensionSettings;
let lang: ResolvedLanguage = 'en';
let saveTimer: number | null = null;

function flashSaved(): void {
  savedIndicator.classList.add('visible');
  if (saveTimer) window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    savedIndicator.classList.remove('visible');
  }, 1500);
}

function populatePaperSizeSelect(selected: PaperSizeId): void {
  paperSizeSelect.innerHTML = '';

  const groups: Array<{ key: 'common' | 'iso' | 'us' | 'continuous'; label: string }> = [
    { key: 'common', label: t(lang, 'optionsPaperGroupCommon') },
    { key: 'iso', label: t(lang, 'optionsPaperGroupIso') },
    { key: 'us', label: t(lang, 'optionsPaperGroupUs') },
    { key: 'continuous', label: t(lang, 'optionsPaperGroupContinuous') },
  ];

  for (const grp of groups) {
    const optgroup = document.createElement('optgroup');
    optgroup.label = grp.label;
    for (const spec of PAPER_SIZES.filter((p) => p.group === grp.key)) {
      const opt = document.createElement('option');
      opt.value = spec.id;
      const name = formatPaperSizeName(spec, lang);
      opt.textContent =
        spec.group === 'continuous' ? name : `${name} (${spec.dimensionsLabel})`;
      if (spec.id === selected) opt.selected = true;
      optgroup.appendChild(opt);
    }
    paperSizeSelect.appendChild(optgroup);
  }
}

function populateMarginsSelect(selected: PdfMarginPreset): void {
  marginsSelect.innerHTML = '';
  const items: Array<{ value: PdfMarginPreset; label: string }> = [
    { value: 'none', label: t(lang, 'optionsMarginNone') },
    { value: 'small', label: t(lang, 'optionsMarginSmall') },
    { value: 'normal', label: t(lang, 'optionsMarginNormal') },
  ];
  for (const item of items) {
    const opt = document.createElement('option');
    opt.value = item.value;
    opt.textContent = item.label;
    if (item.value === selected) opt.selected = true;
    marginsSelect.appendChild(opt);
  }
}

function populateAutoDownloadFormatSelect(selected: AutoDownloadFormat): void {
  autoDownloadFormatSelect.innerHTML = '';
  const imgLabel = currentSettings.imageFormat === 'jpeg' ? 'JPG' : 'PNG';
  const items: Array<{ value: AutoDownloadFormat; label: string }> = [
    { value: 'image', label: t(lang, 'optionsAutoDownloadFormatImage', { format: imgLabel }) },
    { value: 'pdf', label: t(lang, 'optionsAutoDownloadFormatPdf') },
  ];
  for (const item of items) {
    const opt = document.createElement('option');
    opt.value = item.value;
    opt.textContent = item.label;
    if (item.value === selected) opt.selected = true;
    autoDownloadFormatSelect.appendChild(opt);
  }
}

function syncFormatButtons(): void {
  fmtPngBtn.classList.toggle('active', currentSettings.imageFormat === 'png');
  fmtJpgBtn.classList.toggle('active', currentSettings.imageFormat === 'jpeg');
  fmtPngBtn.setAttribute('aria-pressed', String(currentSettings.imageFormat === 'png'));
  fmtJpgBtn.setAttribute('aria-pressed', String(currentSettings.imageFormat === 'jpeg'));
}

function syncDependentControls(): void {
  const autoDl = currentSettings.autoDownload;
  saveAsToggle.disabled = autoDl;
  saveAsRow.classList.toggle('disabled', autoDl);
  saveAsAutoNote.classList.toggle('hidden', !autoDl);

  autoDownloadFormatSelect.disabled = !autoDl;
  autoDownloadFormatRow.classList.toggle('disabled', !autoDl);
}

function populateLanguageSelect(selected: UiLanguage): void {
  langSelect.innerHTML = '';
  const autoOpt = document.createElement('option');
  autoOpt.value = 'auto';
  autoOpt.id = 'langOptAuto';
  autoOpt.textContent = t(lang, 'optionsLangAuto');
  if (selected === 'auto') autoOpt.selected = true;
  langSelect.appendChild(autoOpt);

  for (const item of SUPPORTED_LANGUAGES) {
    const opt = document.createElement('option');
    opt.value = item.code;
    opt.textContent = item.nativeName;
    if (selected === item.code) opt.selected = true;
    langSelect.appendChild(opt);
  }
}

function applyTranslations(): void {
  applyDocumentLanguage(lang);
  document.title = `${t(lang, 'optionsTitle')} — ${t(lang, 'appName')}`;

  $('optionsTitle').textContent = `${t(lang, 'appName')} — ${t(lang, 'optionsTitle')}`;
  $('optionsSubtitle').textContent = t(lang, 'optionsSubtitle');
  $('versionLabel').textContent = `v${chrome.runtime.getManifest().version}`;
  savedIndicator.textContent = t(lang, 'optionsSaved');
  $('errorReportingHeading').textContent = t(lang, 'optionsErrorReportingHeading');
  $('errorReportingLabel').textContent = t(lang, 'optionsErrorReporting');
  $('errorReportingDesc').textContent = t(lang, 'optionsErrorReportingDesc');

  $('pdfHeading').textContent = t(lang, 'optionsPdfHeading');
  $('pdfDesc').textContent = t(lang, 'optionsPdfDesc');
  $('paperSizeLabel').textContent = t(lang, 'optionsPaperSize');
  $('paperSizeDesc').textContent = t(lang, 'optionsPaperSizeDesc');
  $('marginsLabel').textContent = t(lang, 'optionsMargins');
  $('marginsDesc').textContent = t(lang, 'optionsMarginsDesc');
  $('smartSplitLabel').textContent = t(lang, 'optionsSmartSplit');
  $('smartSplitDesc').textContent = t(lang, 'optionsSmartSplitDesc');
  $('freeBadge1').textContent = t(lang, 'optionsFreeBadge');
  $('trimSidesLabel').textContent = t(lang, 'optionsTrimSideMargins');
  $('trimSidesDesc').textContent = t(lang, 'optionsTrimSideMarginsDesc');
  $('freeBadge3').textContent = t(lang, 'optionsFreeBadge');
  $('urlDateLabel').textContent = t(lang, 'optionsUrlDate');
  $('urlDateDesc').textContent = t(lang, 'optionsUrlDateDesc');
  $('freeBadge2').textContent = t(lang, 'optionsFreeBadge');
  $('pageNumbersLabel').textContent = t(lang, 'optionsPageNumbers');
  $('pageNumbersDesc').textContent = t(lang, 'optionsPageNumbersDesc');

  $('ppHeading').textContent = t(lang, 'optionsPrintPilotHeading');
  $('ppDesc').textContent = t(lang, 'optionsPrintPilotDesc');
  $('autoSendLabel').textContent = t(lang, 'optionsAutoSend');
  $('autoSendDesc').textContent = t(lang, 'optionsAutoSendDesc');
  $('bridgeStatusLabel').textContent = t(lang, 'optionsBridgeStatus');
  testBridgeBtn.textContent = t(lang, 'optionsBridgeTest');
  $('bridgeUrlLabel').textContent = t(lang, 'optionsBridgeUrl');
  $('bridgeUrlDesc').textContent = t(lang, 'optionsBridgeUrlDesc');

  $('imageHeading').textContent = t(lang, 'optionsImageHeading');
  $('imageDesc').textContent = t(lang, 'optionsImageDesc');
  $('imageFormatLabel').textContent = t(lang, 'optionsImageFormat');
  $('imageFormatDesc').textContent = t(lang, 'optionsImageFormatDesc');
  $('jpegQualityLabel').textContent = t(lang, 'optionsJpegQuality');
  $('jpegQualityDesc').textContent = t(lang, 'optionsJpegQualityDesc');

  $('downloadsHeading').textContent = t(lang, 'optionsDownloadsHeading');
  $('downloadsDesc').textContent = t(lang, 'optionsDownloadsDesc');
  $('downloadDirLabel').textContent = t(lang, 'optionsDownloadDir');
  $('downloadDirDesc').textContent = t(lang, 'optionsDownloadDirDesc');
  downloadDirInput.placeholder = t(lang, 'optionsDownloadDirPlaceholder');
  $('saveAsLabel').textContent = t(lang, 'optionsSaveAs');
  $('saveAsDesc').textContent = t(lang, 'optionsSaveAsDesc');
  saveAsAutoNote.textContent = t(lang, 'optionsSaveAsAutoNote');
  $('autoDownloadLabel').textContent = t(lang, 'optionsAutoDownload');
  $('autoDownloadDesc').textContent = t(lang, 'optionsAutoDownloadDesc');
  $('autoDownloadFormatLabel').textContent = t(lang, 'optionsAutoDownloadFormat');
  $('autoDownloadFormatDesc').textContent = t(lang, 'optionsAutoDownloadFormatDesc');
  $('googleDocsLimitLabel').textContent = t(lang, 'optionsGoogleDocsLimit');
  $('googleDocsLimitDesc').textContent = t(lang, 'optionsGoogleDocsLimitDesc');

  $('captureHeading').textContent = t(lang, 'optionsCaptureHeading');
  $('iframeScrollLabel').textContent = t(lang, 'optionsIframeScroll');
  $('iframeScrollDesc').textContent = t(lang, 'optionsIframeScrollDesc');
  iframePermNote.textContent = t(lang, 'optionsIframePermDenied');
  $('delayLabel').textContent = t(lang, 'optionsCaptureDelay');
  $('delayDesc').textContent = t(lang, 'optionsCaptureDelayDesc');
  $('langLabel').textContent = t(lang, 'optionsLanguage');
  $('langDesc').textContent = t(lang, 'optionsLanguageDesc');
  populateLanguageSelect(currentSettings.language);

  const ghLink = $<HTMLAnchorElement>('githubLink');
  ghLink.href = GITHUB_REPO_URL;
  ghLink.textContent = t(lang, 'optionsFooterOpenSource');

  const ppLink = $<HTMLAnchorElement>('printPilotLink');
  ppLink.href = PRINTPILOT_PRODUCT_URL;
  ppLink.textContent = t(lang, 'optionsGetPrintPilot');

  populatePaperSizeSelect(currentSettings.paperSize);
  populateMarginsSelect(currentSettings.pdfMargins);
  populateAutoDownloadFormatSelect(currentSettings.autoDownloadFormat);
  syncFormatButtons();
  syncDependentControls();
}

async function refreshBridgeHealth(): Promise<void> {
  testBridgeBtn.disabled = true;
  bridgeStatusText.textContent = t(lang, 'optionsBridgeChecking');
  bridgeStatusDot.className = 'status-dot';

  const health = await checkPrintPilotHealth(currentSettings.printPilotBridgeUrl);
  if (health.connected) {
    bridgeStatusDot.className = 'status-dot connected';
    bridgeStatusText.textContent = t(lang, 'optionsBridgeConnected', {
      version: health.version ?? '1.0',
    });
  } else {
    bridgeStatusDot.className = 'status-dot disconnected';
    bridgeStatusText.textContent = t(lang, 'optionsBridgeDisconnected', {
      url: health.url,
    });
  }
  testBridgeBtn.disabled = false;
}

async function updateSetting(partial: Partial<ExtensionSettings>): Promise<void> {
  currentSettings = await saveSettings(partial);
  flashSaved();
}

function bindEvents(): void {
  errorReportingToggle.addEventListener('change', async () => {
    const enabled = errorReportingToggle.checked;
    errorReportingToggle.disabled = true;
    try {
      await chrome.storage.local.set({ [ERROR_REPORTING_ENABLED_KEY]: enabled });
    } catch (error) {
      errorReportingToggle.checked = !enabled;
      throw error;
    } finally {
      errorReportingToggle.disabled = false;
    }
  });

  paperSizeSelect.addEventListener('change', () => {
    void updateSetting({ paperSize: paperSizeSelect.value as PaperSizeId });
  });

  marginsSelect.addEventListener('change', () => {
    void updateSetting({ pdfMargins: marginsSelect.value as PdfMarginPreset });
  });

  smartSplitToggle.addEventListener('change', () => {
    void updateSetting({ smartPageSplitting: smartSplitToggle.checked });
  });

  trimSidesToggle.addEventListener('change', () => {
    void updateSetting({ trimSideMargins: trimSidesToggle.checked });
  });

  urlDateToggle.addEventListener('change', () => {
    void updateSetting({ includeUrlAndDate: urlDateToggle.checked });
  });

  pageNumbersToggle.addEventListener('change', () => {
    void updateSetting({ includePageNumbers: pageNumbersToggle.checked });
  });

  autoSendToggle.addEventListener('change', () => {
    void updateSetting({ autoSendToPrintPilot: autoSendToggle.checked });
  });

  bridgeUrlInput.addEventListener('change', async () => {
    await updateSetting({ printPilotBridgeUrl: bridgeUrlInput.value });
    bridgeUrlInput.value = currentSettings.printPilotBridgeUrl;
    await refreshBridgeHealth();
  });

  testBridgeBtn.addEventListener('click', () => {
    void refreshBridgeHealth();
  });

  const selectImageFormat = async (fmt: ImageExportFormat) => {
    await updateSetting({ imageFormat: fmt });
    syncFormatButtons();
    populateAutoDownloadFormatSelect(currentSettings.autoDownloadFormat);
  };

  fmtPngBtn.addEventListener('click', () => {
    void selectImageFormat('png');
  });
  fmtJpgBtn.addEventListener('click', () => {
    void selectImageFormat('jpeg');
  });

  jpegQualityRange.addEventListener('input', () => {
    jpegQualityVal.textContent = `${jpegQualityRange.value}%`;
  });
  jpegQualityRange.addEventListener('change', () => {
    void updateSetting({ jpegQuality: Number(jpegQualityRange.value) / 100 });
  });

  downloadDirInput.addEventListener('change', async () => {
    await updateSetting({ downloadDirectory: downloadDirInput.value });
    downloadDirInput.value = currentSettings.downloadDirectory;
  });

  saveAsToggle.addEventListener('change', () => {
    void updateSetting({ saveAsDialog: saveAsToggle.checked });
  });

  autoDownloadToggle.addEventListener('change', async () => {
    await updateSetting({ autoDownload: autoDownloadToggle.checked });
    syncDependentControls();
  });

  autoDownloadFormatSelect.addEventListener('change', () => {
    void updateSetting({
      autoDownloadFormat: autoDownloadFormatSelect.value as AutoDownloadFormat,
    });
  });

  googleDocsLimitToggle.addEventListener('change', () => {
    void updateSetting({ fitClipboardToGoogleDocs: googleDocsLimitToggle.checked });
  });

  iframeScrollToggle.addEventListener('change', async () => {
    iframePermNote.classList.add('hidden');
    if (iframeScrollToggle.checked) {
      let granted = false;
      try {
        if (chrome?.permissions?.request) {
          granted = await chrome.permissions.request({ origins: ['<all_urls>'] });
        }
      } catch {
        granted = false;
      }
      if (!granted) {
        iframeScrollToggle.checked = false;
        iframePermNote.classList.remove('hidden');
        await updateSetting({ enableIframeScrolling: false });
        return;
      }
      await updateSetting({ enableIframeScrolling: true });
    } else {
      await updateSetting({ enableIframeScrolling: false });
      try {
        if (chrome?.permissions?.remove) {
          await chrome.permissions.remove({ origins: ['<all_urls>'] });
        }
      } catch {
        // Ignore if already revoked
      }
    }
  });

  delayRange.addEventListener('input', () => {
    delayVal.textContent = `${delayRange.value} ms`;
  });
  delayRange.addEventListener('change', () => {
    void updateSetting({ captureDelayMs: Number(delayRange.value) });
  });

  langSelect.addEventListener('change', async () => {
    await updateSetting({ language: langSelect.value as UiLanguage });
    lang = resolveLanguage(currentSettings.language);
    applyTranslations();
    await refreshBridgeHealth();
  });
}

async function init(): Promise<void> {
  currentSettings = await loadSettings();
  lang = resolveLanguage(currentSettings.language);

  smartSplitToggle.checked = currentSettings.smartPageSplitting;
  trimSidesToggle.checked = currentSettings.trimSideMargins;
  urlDateToggle.checked = currentSettings.includeUrlAndDate;
  pageNumbersToggle.checked = currentSettings.includePageNumbers;
  autoSendToggle.checked = currentSettings.autoSendToPrintPilot;
  if (errorReportingAvailable) {
    errorReportingToggle.checked = await loadErrorReportingConsent().catch(() => false);
    $('errorReportingSection').classList.remove('hidden');
  }
  bridgeUrlInput.value = currentSettings.printPilotBridgeUrl;

  const qPct = Math.round(currentSettings.jpegQuality * 100);
  jpegQualityRange.value = String(qPct);
  jpegQualityVal.textContent = `${qPct}%`;

  downloadDirInput.value = currentSettings.downloadDirectory;
  saveAsToggle.checked = currentSettings.saveAsDialog;
  autoDownloadToggle.checked = currentSettings.autoDownload;
  googleDocsLimitToggle.checked = currentSettings.fitClipboardToGoogleDocs;

  let hasIframePerm = false;
  try {
    if (typeof chrome !== 'undefined' && chrome.permissions?.contains) {
      hasIframePerm = await chrome.permissions.contains({ origins: ['<all_urls>'] });
    }
  } catch {
    hasIframePerm = false;
  }
  if (currentSettings.enableIframeScrolling && !hasIframePerm) {
    currentSettings = await saveSettings({ enableIframeScrolling: false });
  }
  iframeScrollToggle.checked = currentSettings.enableIframeScrolling && hasIframePerm;

  delayRange.value = String(currentSettings.captureDelayMs);
  delayVal.textContent = `${currentSettings.captureDelayMs} ms`;
  langSelect.value = currentSettings.language;

  applyTranslations();
  bindEvents();
  await refreshBridgeHealth();
}

observePageErrors('options');
void init();
