export const UNINSTALL_FEEDBACK_BASE_URL =
  'https://alacam.it/products/printpilot-capture/uninstall';

export function detectBrowserForUninstall(userAgent?: string): 'edge' | 'opera' | 'chrome' {
  const ua = userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  if (/Edg\//i.test(ua)) return 'edge';
  if (/OPR\//i.test(ua)) return 'opera';
  return 'chrome';
}

export function normalizeUninstallLang(rawLang?: string): string {
  const cleaned = (rawLang ?? '').trim().toLowerCase().replace('_', '-');
  if (!cleaned) return 'en';
  const primary = cleaned.split('-')[0] ?? 'en';
  return /^[a-z]{2,3}$/.test(primary) ? primary : 'en';
}

export interface UninstallUrlOptions {
  version?: string;
  browser?: string;
  lang?: string;
}

/**
 * Builds the privacy-first uninstall feedback URL.
 * Intentionally sends ONLY non-PII metadata (extension version, browser family, UI language) —
 * never visited URLs, screenshots, or user identifiers.
 */
export function buildUninstallFeedbackUrl(options: UninstallUrlOptions = {}): string {
  const url = new URL(UNINSTALL_FEEDBACK_BASE_URL);
  const version = options.version?.trim().slice(0, 32);
  if (version) {
    url.searchParams.set('v', version);
  }
  const browser = (options.browser ?? detectBrowserForUninstall()).trim().slice(0, 24);
  if (browser) {
    url.searchParams.set('browser', browser);
  }
  const lang = normalizeUninstallLang(options.lang);
  url.searchParams.set('lang', lang);
  return url.toString();
}

export function registerUninstallFeedbackUrl(): void {
  if (typeof chrome === 'undefined' || !chrome.runtime?.setUninstallURL) return;
  try {
    const version = chrome.runtime.getManifest?.()?.version;
    const rawLang =
      chrome.i18n?.getUILanguage?.() ??
      (typeof navigator !== 'undefined' ? navigator.language : 'en');
    const url = buildUninstallFeedbackUrl({
      version,
      browser: detectBrowserForUninstall(),
      lang: rawLang,
    });
    const result = chrome.runtime.setUninstallURL(url) as unknown;
    if (result && typeof (result as Promise<unknown>).catch === 'function') {
      (result as Promise<unknown>).catch(() => {
        // Non-fatal if browser rejects setUninstallURL during teardown
      });
    }
  } catch {
    // Non-fatal in test or restricted environments
  }
}
