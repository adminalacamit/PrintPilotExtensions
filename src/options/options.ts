import '../styles/theme.css';
import { resolveLanguage, t, type ResolvedLanguage } from '../shared/i18n';
import { PAPER_SIZES, type PaperSizeId, type PdfMarginPreset } from '../shared/paper-sizes';
import {
  checkPrintPilotHealth,
  GITHUB_REPO_URL,
  PRINTPILOT_PRODUCT_URL,
} from '../shared/printpilot-bridge';
import { loadSettings, saveSettings, type ExtensionSettings, type UiLanguage } from '../shared/settings';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const paperSizeSelect = $<HTMLSelectElement>('paperSizeSelect');
const marginsSelect = $<HTMLSelectElement>('marginsSelect');
const smartSplitToggle = $<HTMLInputElement>('smartSplitToggle');
const urlDateToggle = $<HTMLInputElement>('urlDateToggle');
const pageNumbersToggle = $<HTMLInputElement>('pageNumbersToggle');
const autoSendToggle = $<HTMLInputElement>('autoSendToggle');
const bridgeUrlInput = $<HTMLInputElement>('bridgeUrlInput');
const testBridgeBtn = $<HTMLButtonElement>('testBridgeBtn');
const bridgeStatusDot = $<HTMLSpanElement>('bridgeStatusDot');
const bridgeStatusText = $<HTMLDivElement>('bridgeStatusText');
const jpegQualityRange = $<HTMLInputElement>('jpegQualityRange');
const jpegQualityVal = $<HTMLSpanElement>('jpegQualityVal');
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
      const name = lang === 'tr' ? spec.labelTr : spec.labelEn;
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

function applyTranslations(): void {
  document.documentElement.lang = lang;
  document.title = `${t(lang, 'optionsTitle')} — ${t(lang, 'appName')}`;

  $('optionsTitle').textContent = `${t(lang, 'appName')} — ${t(lang, 'optionsTitle')}`;
  $('optionsSubtitle').textContent = t(lang, 'optionsSubtitle');
  savedIndicator.textContent = t(lang, 'optionsSaved');

  $('pdfHeading').textContent = t(lang, 'optionsPdfHeading');
  $('pdfDesc').textContent = t(lang, 'optionsPdfDesc');
  $('paperSizeLabel').textContent = t(lang, 'optionsPaperSize');
  $('paperSizeDesc').textContent = t(lang, 'optionsPaperSizeDesc');
  $('marginsLabel').textContent = t(lang, 'optionsMargins');
  $('marginsDesc').textContent = t(lang, 'optionsMarginsDesc');
  $('smartSplitLabel').textContent = t(lang, 'optionsSmartSplit');
  $('smartSplitDesc').textContent = t(lang, 'optionsSmartSplitDesc');
  $('freeBadge1').textContent = t(lang, 'optionsFreeBadge');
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
  $('jpegQualityLabel').textContent = t(lang, 'optionsJpegQuality');
  $('jpegQualityDesc').textContent = t(lang, 'optionsJpegQualityDesc');

  $('captureHeading').textContent = t(lang, 'optionsCaptureHeading');
  $('delayLabel').textContent = t(lang, 'optionsCaptureDelay');
  $('delayDesc').textContent = t(lang, 'optionsCaptureDelayDesc');
  $('langLabel').textContent = t(lang, 'optionsLanguage');
  $('langDesc').textContent = t(lang, 'optionsLanguageDesc');
  $('langOptAuto').textContent = t(lang, 'optionsLangAuto');

  const ghLink = $<HTMLAnchorElement>('githubLink');
  ghLink.href = GITHUB_REPO_URL;
  ghLink.textContent = t(lang, 'optionsFooterOpenSource');

  const ppLink = $<HTMLAnchorElement>('printPilotLink');
  ppLink.href = PRINTPILOT_PRODUCT_URL;
  ppLink.textContent = t(lang, 'optionsGetPrintPilot');

  populatePaperSizeSelect(currentSettings.paperSize);
  populateMarginsSelect(currentSettings.pdfMargins);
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
  paperSizeSelect.addEventListener('change', () => {
    void updateSetting({ paperSize: paperSizeSelect.value as PaperSizeId });
  });

  marginsSelect.addEventListener('change', () => {
    void updateSetting({ pdfMargins: marginsSelect.value as PdfMarginPreset });
  });

  smartSplitToggle.addEventListener('change', () => {
    void updateSetting({ smartPageSplitting: smartSplitToggle.checked });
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

  jpegQualityRange.addEventListener('input', () => {
    jpegQualityVal.textContent = `${jpegQualityRange.value}%`;
  });
  jpegQualityRange.addEventListener('change', () => {
    void updateSetting({ jpegQuality: Number(jpegQualityRange.value) / 100 });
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
  urlDateToggle.checked = currentSettings.includeUrlAndDate;
  pageNumbersToggle.checked = currentSettings.includePageNumbers;
  autoSendToggle.checked = currentSettings.autoSendToPrintPilot;
  bridgeUrlInput.value = currentSettings.printPilotBridgeUrl;

  const qPct = Math.round(currentSettings.jpegQuality * 100);
  jpegQualityRange.value = String(qPct);
  jpegQualityVal.textContent = `${qPct}%`;

  delayRange.value = String(currentSettings.captureDelayMs);
  delayVal.textContent = `${currentSettings.captureDelayMs} ms`;
  langSelect.value = currentSettings.language;

  applyTranslations();
  bindEvents();
  await refreshBridgeHealth();
}

void init();
