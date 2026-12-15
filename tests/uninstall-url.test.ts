import { describe, expect, it, vi } from 'vitest';
import {
  buildUninstallFeedbackUrl,
  detectBrowserForUninstall,
  normalizeUninstallLang,
  registerUninstallFeedbackUrl,
  UNINSTALL_FEEDBACK_BASE_URL,
} from '../src/shared/uninstall-url';

describe('uninstall feedback URL', () => {
  it('detects Edge, Opera, and Chrome user agents', () => {
    expect(detectBrowserForUninstall('Mozilla/5.0 Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0')).toBe('edge');
    expect(detectBrowserForUninstall('Mozilla/5.0 Chrome/130.0.0.0 Safari/537.36 OPR/114.0.0.0')).toBe('opera');
    expect(detectBrowserForUninstall('Mozilla/5.0 Chrome/130.0.0.0 Safari/537.36')).toBe('chrome');
  });

  it('normalizes language tags to primary locale codes', () => {
    expect(normalizeUninstallLang('tr-TR')).toBe('tr');
    expect(normalizeUninstallLang('en_US')).toBe('en');
    expect(normalizeUninstallLang('')).toBe('en');
    expect(normalizeUninstallLang('invalid-locale-tag')).toBe('en');
  });

  it('builds a privacy-first URL containing only version, browser, and language', () => {
    const built = buildUninstallFeedbackUrl({
      version: '1.1.0',
      browser: 'edge',
      lang: 'tr-TR',
    });
    const parsed = new URL(built);
    expect(`${parsed.origin}${parsed.pathname}`).toBe(UNINSTALL_FEEDBACK_BASE_URL);
    expect(parsed.searchParams.get('v')).toBe('1.1.0');
    expect(parsed.searchParams.get('browser')).toBe('edge');
    expect(parsed.searchParams.get('lang')).toBe('tr');
    expect(Array.from(parsed.searchParams.keys()).sort()).toEqual(['browser', 'lang', 'v']);
  });

  it('registers the uninstall URL via chrome.runtime.setUninstallURL', () => {
    const setUninstallURL = vi.fn<(url: string) => Promise<void>>(() => Promise.resolve());
    const prevChrome = globalThis.chrome;
    (globalThis as unknown as { chrome: unknown }).chrome = {
      runtime: {
        getManifest: () => ({ version: '1.1.0' }),
        setUninstallURL,
      },
      i18n: {
        getUILanguage: () => 'tr-TR',
      },
    };
    try {
      registerUninstallFeedbackUrl();
      expect(setUninstallURL).toHaveBeenCalledTimes(1);
      const calledUrl = String(setUninstallURL.mock.calls[0]?.[0] ?? '');
      expect(calledUrl).toContain(UNINSTALL_FEEDBACK_BASE_URL);
      expect(calledUrl).toContain('v=1.1.0');
      expect(calledUrl).toContain('lang=tr');
    } finally {
      (globalThis as unknown as { chrome: unknown }).chrome = prevChrome;
    }
  });
});
