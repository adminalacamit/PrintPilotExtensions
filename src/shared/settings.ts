import type { PaperSizeId, PdfMarginPreset } from './paper-sizes';

export type ImageExportFormat = 'png' | 'jpeg';
export type UiLanguage = 'auto' | 'en' | 'tr';

export interface ExtensionSettings {
  paperSize: PaperSizeId;
  pdfMargins: PdfMarginPreset;
  smartPageSplitting: boolean;
  includeUrlAndDate: boolean;
  includePageNumbers: boolean;
  imageFormat: ImageExportFormat;
  jpegQuality: number;
  autoSendToPrintPilot: boolean;
  printPilotBridgeUrl: string;
  captureDelayMs: number;
  language: UiLanguage;
}

export const DEFAULT_BRIDGE_URL = 'http://127.0.0.1:47891';

export const DEFAULT_SETTINGS: ExtensionSettings = {
  paperSize: 'a4-portrait',
  pdfMargins: 'small',
  smartPageSplitting: true,
  includeUrlAndDate: false,
  includePageNumbers: true,
  imageFormat: 'png',
  jpegQuality: 0.92,
  autoSendToPrintPilot: false,
  printPilotBridgeUrl: DEFAULT_BRIDGE_URL,
  captureDelayMs: 550,
  language: 'auto',
};

const STORAGE_KEY = 'printpilot_capture_settings_v1';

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

export async function loadSettings(): Promise<ExtensionSettings> {
  if (typeof chrome === 'undefined' || !chrome.storage?.sync) {
    return { ...DEFAULT_SETTINGS };
  }
  try {
    const result = await chrome.storage.sync.get(STORAGE_KEY);
    const stored = (result[STORAGE_KEY] ?? {}) as Partial<ExtensionSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...stored,
      printPilotBridgeUrl: sanitizeBridgeUrl(
        stored.printPilotBridgeUrl ?? DEFAULT_BRIDGE_URL,
      ),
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
    printPilotBridgeUrl: sanitizeBridgeUrl(
      partial.printPilotBridgeUrl ?? current.printPilotBridgeUrl,
    ),
  };
  if (typeof chrome !== 'undefined' && chrome.storage?.sync) {
    await chrome.storage.sync.set({ [STORAGE_KEY]: next });
  }
  return next;
}
