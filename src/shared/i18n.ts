import { AR } from './locales/ar';
import { BG } from './locales/bg';
import { CS } from './locales/cs';
import { DE } from './locales/de';
import { EN, type I18nKey } from './locales/en';
import { ES } from './locales/es';
import { FR } from './locales/fr';
import { IT } from './locales/it';
import { JA } from './locales/ja';
import { KO } from './locales/ko';
import { NL } from './locales/nl';
import { PL } from './locales/pl';
import { PT_BR } from './locales/pt-br';
import { RO } from './locales/ro';
import { RU } from './locales/ru';
import { SV } from './locales/sv';
import { TR } from './locales/tr';
import { UK } from './locales/uk';
import { ZH_CN } from './locales/zh-cn';
import type { PaperSizeSpec } from './paper-sizes';

export type { I18nKey };

export const SUPPORTED_LANGUAGES = [
  { code: 'en', nativeName: 'English', rtl: false },
  { code: 'tr', nativeName: 'Türkçe', rtl: false },
  { code: 'de', nativeName: 'Deutsch', rtl: false },
  { code: 'fr', nativeName: 'Français', rtl: false },
  { code: 'es', nativeName: 'Español', rtl: false },
  { code: 'pt_BR', nativeName: 'Português (Brasil)', rtl: false },
  { code: 'it', nativeName: 'Italiano', rtl: false },
  { code: 'nl', nativeName: 'Nederlands', rtl: false },
  { code: 'pl', nativeName: 'Polski', rtl: false },
  { code: 'ro', nativeName: 'Română', rtl: false },
  { code: 'bg', nativeName: 'Български', rtl: false },
  { code: 'cs', nativeName: 'Čeština', rtl: false },
  { code: 'sv', nativeName: 'Svenska', rtl: false },
  { code: 'ja', nativeName: '日本語', rtl: false },
  { code: 'ar', nativeName: 'العربية', rtl: true },
  { code: 'ru', nativeName: 'Русский', rtl: false },
  { code: 'uk', nativeName: 'Українська', rtl: false },
  { code: 'zh_CN', nativeName: '简体中文', rtl: false },
  { code: 'ko', nativeName: '한국어', rtl: false },
] as const;

export type ResolvedLanguage = (typeof SUPPORTED_LANGUAGES)[number]['code'];
export type UiLanguage = 'auto' | ResolvedLanguage;

export const DICT: Record<ResolvedLanguage, Record<I18nKey, string>> = {
  en: EN,
  tr: TR,
  de: DE,
  fr: FR,
  es: ES,
  pt_BR: PT_BR,
  it: IT,
  nl: NL,
  pl: PL,
  ro: RO,
  bg: BG,
  cs: CS,
  sv: SV,
  ja: JA,
  ar: AR,
  ru: RU,
  uk: UK,
  zh_CN: ZH_CN,
  ko: KO,
};

const SUPPORTED_SET = new Set<string>(SUPPORTED_LANGUAGES.map((l) => l.code));

export function isSupportedLanguage(code: unknown): code is ResolvedLanguage {
  return typeof code === 'string' && SUPPORTED_SET.has(code);
}

export function isRtlLanguage(lang: ResolvedLanguage): boolean {
  return lang === 'ar';
}

export function resolveLanguage(
  pref: UiLanguage | string,
  browserLang?: string,
): ResolvedLanguage {
  if (pref !== 'auto' && isSupportedLanguage(pref)) {
    return pref;
  }

  const raw = (
    browserLang ??
    (typeof navigator !== 'undefined' && navigator.language ? navigator.language : 'en')
  ).toLowerCase();

  const normalized = raw.replace(/-/g, '_');
  if (normalized.startsWith('pt')) return 'pt_BR';
  if (normalized.startsWith('zh')) return 'zh_CN';

  const base = normalized.split('_')[0];
  if (isSupportedLanguage(base)) {
    return base;
  }
  return 'en';
}

export function applyDocumentLanguage(lang: ResolvedLanguage): void {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = lang.replace('_', '-');
  document.documentElement.dir = isRtlLanguage(lang) ? 'rtl' : 'ltr';
}

export function t(
  lang: ResolvedLanguage,
  key: I18nKey,
  vars?: Record<string, string | number>,
): string {
  let text = DICT[lang]?.[key] ?? EN[key];
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      text = text.replaceAll(`{${k}}`, String(v));
    }
  }
  return text;
}

/**
 * Formats a PaperSizeSpec label localized for any of the 15 supported languages.
 */
export function formatPaperSizeName(spec: PaperSizeSpec, lang: ResolvedLanguage): string {
  if (spec.id === 'full-image') {
    return t(lang, 'paperFullImage');
  }
  if (spec.id.endsWith('-portrait')) {
    const base = spec.labelEn.replace(/\s+portrait$/i, '');
    return `${base} ${t(lang, 'paperOrientationPortrait')}`;
  }
  if (spec.id.endsWith('-landscape')) {
    const base = spec.labelEn.replace(/\s+landscape$/i, '');
    return `${base} ${t(lang, 'paperOrientationLandscape')}`;
  }
  return spec.labelEn;
}
