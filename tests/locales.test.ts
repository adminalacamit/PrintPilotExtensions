import { describe, expect, it } from 'vitest';
import manifest from '../public/manifest.json';
import arMessages from '../public/_locales/ar/messages.json';
import bgMessages from '../public/_locales/bg/messages.json';
import csMessages from '../public/_locales/cs/messages.json';
import deMessages from '../public/_locales/de/messages.json';
import enMessages from '../public/_locales/en/messages.json';
import esMessages from '../public/_locales/es/messages.json';
import frMessages from '../public/_locales/fr/messages.json';
import itMessages from '../public/_locales/it/messages.json';
import jaMessages from '../public/_locales/ja/messages.json';
import koMessages from '../public/_locales/ko/messages.json';
import nlMessages from '../public/_locales/nl/messages.json';
import plMessages from '../public/_locales/pl/messages.json';
import ptBrMessages from '../public/_locales/pt_BR/messages.json';
import roMessages from '../public/_locales/ro/messages.json';
import ruMessages from '../public/_locales/ru/messages.json';
import svMessages from '../public/_locales/sv/messages.json';
import trMessages from '../public/_locales/tr/messages.json';
import ukMessages from '../public/_locales/uk/messages.json';
import zhCnMessages from '../public/_locales/zh_CN/messages.json';
import {
  DICT,
  formatPaperSizeName,
  isRtlLanguage,
  resolveLanguage,
  SUPPORTED_LANGUAGES,
  type I18nKey,
  type ResolvedLanguage,
} from '../src/shared/i18n';
import { getPaperSizeSpec } from '../src/shared/paper-sizes';

type StoreMessages = Record<string, { message: string }>;

const STORE_LOCALES: Record<ResolvedLanguage, StoreMessages> = {
  en: enMessages,
  tr: trMessages,
  de: deMessages,
  fr: frMessages,
  es: esMessages,
  pt_BR: ptBrMessages,
  it: itMessages,
  nl: nlMessages,
  pl: plMessages,
  ro: roMessages,
  bg: bgMessages,
  cs: csMessages,
  sv: svMessages,
  ja: jaMessages,
  ar: arMessages,
  ru: ruMessages,
  uk: ukMessages,
  zh_CN: zhCnMessages,
  ko: koMessages,
};

function extractPlaceholders(str: string): string[] {
  return Array.from(str.matchAll(/\{([a-zA-Z0-9_]+)\}/g))
    .map((m) => m[1])
    .sort();
}

describe('19-language localization & store manifest validation', () => {
  it('supports all 13 PrintPilot app languages plus Japanese, Arabic, and 4 bonus languages', () => {
    const codes = SUPPORTED_LANGUAGES.map((l) => l.code);
    expect(codes).toHaveLength(19);
    expect(codes).toEqual([
      'en',
      'tr',
      'de',
      'fr',
      'es',
      'pt_BR',
      'it',
      'nl',
      'pl',
      'ro',
      'bg',
      'cs',
      'sv',
      'ja',
      'ar',
      'ru',
      'uk',
      'zh_CN',
      'ko',
    ]);
  });

  it('keeps manifest short_name within Chrome recommended 12-char limit', () => {
    expect(manifest.short_name.length).toBeLessThanOrEqual(12);
    expect(manifest.name).toBe('__MSG_extName__');
    expect(manifest.description).toBe('__MSG_extDescription__');
  });

  it('has valid Chrome/Edge _locales messages.json within store length limits for all 15 languages', () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      const json = STORE_LOCALES[lang.code];
      expect(json.extName?.message, `${lang.code} extName`).toBeTruthy();
      expect(json.extDescription?.message, `${lang.code} extDescription`).toBeTruthy();
      expect(json.actionTitle?.message, `${lang.code} actionTitle`).toBeTruthy();
      expect(json.shortcutCapture?.message, `${lang.code} shortcutCapture`).toBeTruthy();

      expect(
        json.extName.message.length,
        `${lang.code} extName exceeds 75 chars: "${json.extName.message}"`,
      ).toBeLessThanOrEqual(75);
      expect(
        json.extDescription.message.length,
        `${lang.code} extDescription exceeds 132 chars: "${json.extDescription.message}"`,
      ).toBeLessThanOrEqual(132);
    }
  });

  it('has complete non-empty UI translations and matching placeholders across all 15 languages', () => {
    const enDict = DICT.en;
    const keys = Object.keys(enDict) as I18nKey[];

    for (const lang of SUPPORTED_LANGUAGES) {
      const dict = DICT[lang.code];
      for (const key of keys) {
        const val = dict[key];
        expect(val, `${lang.code}.${key} missing`).toBeTruthy();
        expect(extractPlaceholders(val), `${lang.code}.${key} placeholder mismatch`).toEqual(
          extractPlaceholders(enDict[key]),
        );
      }
    }
  });

  it('resolves browser locales accurately and identifies Arabic as RTL', () => {
    expect(resolveLanguage('auto', 'tr-TR')).toBe('tr');
    expect(resolveLanguage('auto', 'pt-PT')).toBe('pt_BR');
    expect(resolveLanguage('auto', 'pt-BR')).toBe('pt_BR');
    expect(resolveLanguage('auto', 'zh-Hans-CN')).toBe('zh_CN');
    expect(resolveLanguage('auto', 'ja-JP')).toBe('ja');
    expect(resolveLanguage('auto', 'ar-SA')).toBe('ar');
    expect(resolveLanguage('auto', 'ro-RO')).toBe('ro');
    expect(resolveLanguage('auto', 'bg-BG')).toBe('bg');
    expect(resolveLanguage('auto', 'cs-CZ')).toBe('cs');
    expect(resolveLanguage('auto', 'sv-SE')).toBe('sv');
    expect(resolveLanguage('auto', 'fi-FI')).toBe('en');
    expect(resolveLanguage('ja', 'en-US')).toBe('ja');

    expect(isRtlLanguage('ar')).toBe(true);
    expect(isRtlLanguage('ja')).toBe(false);
    expect(isRtlLanguage('en')).toBe(false);
  });

  it('localizes paper size orientation labels across languages', () => {
    const a4p = getPaperSizeSpec('a4-portrait');
    const a4l = getPaperSizeSpec('a4-landscape');
    const full = getPaperSizeSpec('full-image');

    expect(formatPaperSizeName(a4p, 'tr')).toBe('A4 dikey');
    expect(formatPaperSizeName(a4l, 'ja')).toBe('A4 横向き');
    expect(formatPaperSizeName(a4p, 'ar')).toBe('A4 عمودي');
    expect(formatPaperSizeName(full, 'de')).toContain('PDF');
  });
});
