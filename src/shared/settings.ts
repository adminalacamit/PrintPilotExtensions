import { sanitizeDownloadDirectory } from './filename';
import { isSupportedLanguage, type UiLanguage } from './i18n';
import type { PaperSizeId, PdfMarginPreset } from './paper-sizes';

export type ImageExportFormat = 'png' | 'jpeg';
export type AutoDownloadFormat = 'image' | 'pdf';
export type { UiLanguage };

export interface ExtensionSettings {
  paperSize: PaperSizeId;
  pdfMargins: PdfMarginPreset;
  smartPageSplitting: boolean;
  trimSideMargins: boolean;
  includeUrlAndDate: boolean;
  includePageNumbers: boolean;
  imageFormat: ImageExportFormat;
  jpegQuality: number;
  downloadDirectory: string;
  saveAsDialog: boolean;
  autoDownload: boolean;
  autoDownloadFormat: AutoDownloadFormat;
  fitClipboardToGoogleDocs: boolean;
  enableIframeScrolling: boolean;
  autoSendToPrintPilot: boolean;
  printPilotBridgeUrl: string;
  captureDelayMs: number;
  language: UiLanguage;
}

export const DEFAULT_BRIDGE_URL = 'http://127.0.0.1:5077';
const LEGACY_DEFAULT_BRIDGE_URL = 'http://127.0.0.1:47891';

export const DEFAULT_SETTINGS: ExtensionSettings = {
  paperSize: 'a4-portrait',
  pdfMargins: 'small',
  smartPageSplitting: true,
  trimSideMargins: true,
  includeUrlAndDate: false,
  includePageNumbers: true,
  imageFormat: 'png',
  jpegQuality: 0.92,
  downloadDirectory: '',
  saveAsDialog: false,
  autoDownload: false,
  autoDownloadFormat: 'image',
  fitClipboardToGoogleDocs: true,
  enableIframeScrolling: false,
  autoSendToPrintPilot: false,
  printPilotBridgeUrl: DEFAULT_BRIDGE_URL,
  captureDelayMs: 550,
  language: 'auto',
};

const STORAGE_KEY = 'printpilot_capture_settings_v1';
const AUTO_SEND_PREFERENCE_KEY = 'printpilot_auto_send_preference';

export function sanitizeBridgeUrl(url: string): string {
  const trimmed = url.trim().replace(/\/+$/, '');
  if (!trimmed) return DEFAULT_BRIDGE_URL;
  try {
    const parsed = new URL(trimmed);
    const isLoopback =
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === 'localhost' ||
      parsed.hostname === '[::1]';
    if (!isLoopback || (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')) {
      return DEFAULT_BRIDGE_URL;
    }
    return `${parsed.protocol}//${parsed.host}`;
  } catch {
    return DEFAULT_BRIDGE_URL;
  }
}

function normalizeImageFormat(val: unknown): ImageExportFormat {
  return val === 'jpeg' ? 'jpeg' : 'png';
}

function normalizeAutoDownloadFormat(val: unknown): AutoDownloadFormat {
  return val === 'pdf' ? 'pdf' : 'image';
}

function normalizeLanguage(val: unknown): UiLanguage {
  if (val === 'auto') return 'auto';
  return isSupportedLanguage(val) ? val : 'auto';
}

export async function loadSettings(): Promise<ExtensionSettings> {
  if (typeof chrome === 'undefined' || !chrome.storage?.sync) {
    return { ...DEFAULT_SETTINGS };
  }
  try {
    const result = await chrome.storage.sync.get([STORAGE_KEY, AUTO_SEND_PREFERENCE_KEY]);
    const stored = (result[STORAGE_KEY] ?? {}) as Partial<ExtensionSettings> & {
      bridgePortMigrated?: boolean;
    };
    const { bridgePortMigrated, ...savedSettings } = stored;
    const bridgeUrl = sanitizeBridgeUrl(stored.printPilotBridgeUrl ?? DEFAULT_BRIDGE_URL);
    const autoSendPreference = result[AUTO_SEND_PREFERENCE_KEY];
    const usesDefaultBridge = bridgeUrl === DEFAULT_BRIDGE_URL || bridgeUrl === LEGACY_DEFAULT_BRIDGE_URL;
    return {
      ...DEFAULT_SETTINGS,
      ...savedSettings,
      // Older builds saved the previous default even when the user never touched the toggle.
      autoSendToPrintPilot: typeof autoSendPreference === 'boolean'
        ? autoSendPreference
        : !usesDefaultBridge && typeof stored.autoSendToPrintPilot === 'boolean'
          ? stored.autoSendToPrintPilot
          : DEFAULT_SETTINGS.autoSendToPrintPilot,
      imageFormat: normalizeImageFormat(stored.imageFormat),
      autoDownloadFormat: normalizeAutoDownloadFormat(stored.autoDownloadFormat),
      downloadDirectory: sanitizeDownloadDirectory(
        typeof stored.downloadDirectory === 'string' ? stored.downloadDirectory : '',
      ),
      saveAsDialog: Boolean(stored.saveAsDialog ?? DEFAULT_SETTINGS.saveAsDialog),
      autoDownload: Boolean(stored.autoDownload ?? DEFAULT_SETTINGS.autoDownload),
      fitClipboardToGoogleDocs: Boolean(
        stored.fitClipboardToGoogleDocs ?? DEFAULT_SETTINGS.fitClipboardToGoogleDocs,
      ),
      trimSideMargins: Boolean(
        stored.trimSideMargins ?? DEFAULT_SETTINGS.trimSideMargins,
      ),
      enableIframeScrolling: Boolean(
        stored.enableIframeScrolling ?? DEFAULT_SETTINGS.enableIframeScrolling,
      ),
      language: normalizeLanguage(stored.language),
      printPilotBridgeUrl: !bridgePortMigrated && bridgeUrl === LEGACY_DEFAULT_BRIDGE_URL
        ? DEFAULT_BRIDGE_URL
        : bridgeUrl,
      captureDelayMs: Math.min(2000, Math.max(250, Number(stored.captureDelayMs ?? DEFAULT_SETTINGS.captureDelayMs))),
      jpegQuality: Math.min(1, Math.max(0.5, Number(stored.jpegQuality ?? DEFAULT_SETTINGS.jpegQuality))),
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export async function saveSettings(
  partial: Partial<ExtensionSettings>,
): Promise<ExtensionSettings> {
  const current = await loadSettings();
  const next: ExtensionSettings = {
    ...current,
    ...partial,
    imageFormat: normalizeImageFormat(partial.imageFormat ?? current.imageFormat),
    autoDownloadFormat: normalizeAutoDownloadFormat(
      partial.autoDownloadFormat ?? current.autoDownloadFormat,
    ),
    downloadDirectory: sanitizeDownloadDirectory(
      partial.downloadDirectory ?? current.downloadDirectory,
    ),
    language: normalizeLanguage(partial.language ?? current.language),
    printPilotBridgeUrl: sanitizeBridgeUrl(
      partial.printPilotBridgeUrl ?? current.printPilotBridgeUrl,
    ),
  };
  if (typeof chrome !== 'undefined' && chrome.storage?.sync) {
    const update: Record<string, unknown> = { [STORAGE_KEY]: { ...next, bridgePortMigrated: true } };
    if (typeof partial.autoSendToPrintPilot === 'boolean') {
      update[AUTO_SEND_PREFERENCE_KEY] = partial.autoSendToPrintPilot;
    }
    await chrome.storage.sync.set(update);
  }
  return next;
}
