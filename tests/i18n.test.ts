import { describe, expect, it as test } from 'vitest';
import { BODIES } from '../src/core/bodies';
import { SATELLITES } from '../src/core/satellites';
import { COMETS } from '../src/core/comets';
import {
  it as baseIt,
  type FullLocaleData,
  type LocaleCode,
  type StringKey,
} from '../src/i18n/base';
import {
  LOCALES,
  LOCALE_STORAGE_KEY,
  bodyName,
  description,
  formatDateHud,
  formatNumber,
  getLocale,
  getLocaleMeta,
  initI18n,
  isRtl,
  resolveLocale,
  setLocale,
  t,
  tf,
} from '../src/i18n';

const LOADERS: Record<Exclude<LocaleCode, 'it'>, () => Promise<{ default: FullLocaleData }>> = {
  en: () => import('../src/locales/en'),
  es: () => import('../src/locales/es'),
  fr: () => import('../src/locales/fr'),
  de: () => import('../src/locales/de'),
  pt: () => import('../src/locales/pt'),
  nl: () => import('../src/locales/nl'),
  pl: () => import('../src/locales/pl'),
  ru: () => import('../src/locales/ru'),
  'zh-Hans': () => import('../src/locales/zh-Hans'),
  ja: () => import('../src/locales/ja'),
  ko: () => import('../src/locales/ko'),
  ar: () => import('../src/locales/ar'),
  sv: () => import('../src/locales/sv'),
  tr: () => import('../src/locales/tr'),
};

const baseKeys = Object.keys(baseIt) as StringKey[];
const placeholders = (s: string): string[] =>
  [...s.matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map((m) => m[1]).sort();

const expectedNames = BODIES.map((b) => b.id);
const expectedDescriptions = [
  ...BODIES.map((b) => b.id),
  ...SATELLITES.map((s) => s.id),
  ...COMETS.map((c) => c.id),
];

describe('i18n: catalogo e locale', () => {
  test('15 locale unici con metadati coerenti', () => {
    expect(LOCALES).toHaveLength(15);
    expect(new Set(LOCALES.map((l) => l.code)).size).toBe(15);
    expect(LOCALES[0].code).toBe('it');
    for (const loc of LOCALES) {
      expect(loc.nativeName.trim().length).toBeGreaterThan(0);
      expect(loc.dir).toBe(loc.code === 'ar' ? 'rtl' : 'ltr');
    }
    expect(LOCALE_STORAGE_KEY).toBe('planetarium.locale');
  });

  test('risolve codici browser, alias e fallback', () => {
    expect(resolveLocale(null)).toBe('it');
    expect(resolveLocale(undefined)).toBe('it');
    expect(resolveLocale('')).toBe('it');
    expect(resolveLocale('sconosciuto')).toBe('it');
    expect(resolveLocale('it')).toBe('it');
    expect(resolveLocale('EN')).toBe('en');
    expect(resolveLocale('en-US')).toBe('en');
    expect(resolveLocale('pt-BR')).toBe('pt');
    expect(resolveLocale('fr_CA')).toBe('fr');
    expect(resolveLocale('ar-EG')).toBe('ar');
    expect(resolveLocale('zh')).toBe('zh-Hans');
    expect(resolveLocale('zh-CN')).toBe('zh-Hans');
    expect(resolveLocale('zh-TW')).toBe('zh-Hans');
    expect(resolveLocale('zh-Hant')).toBe('zh-Hans');
    expect(resolveLocale('zh-Hans')).toBe('zh-Hans');
  });

  test('locale di default italiano in ambiente senza browser', async () => {
    expect(await initI18n()).toBe('it');
    expect(getLocale()).toBe('it');
    expect(getLocaleMeta().dir).toBe('ltr');
    expect(isRtl()).toBe(false);
    expect(t('appSubtitle')).toBe(baseIt.appSubtitle);
    expect(tf('loadingTextures', { done: 2, total: 5 })).toContain('2/5');
    expect(formatNumber(12345.5)).toBe('12.345,5');
    expect(formatDateHud(new Date('2026-12-25T12:00:00Z'))).toContain('UTC');
  });

  test('ogni locale copre tutte le stringhe UI senza perdere segnaposto', async () => {
    expect(baseKeys.length).toBeGreaterThan(120);
    const expected = new Set(baseKeys);

    for (const [code, load] of Object.entries(LOADERS) as [
      Exclude<LocaleCode, 'it'>,
      () => Promise<{ default: FullLocaleData }>,
    ][]) {
      const mod = await load();
      const data = mod.default;
      expect(data, code).toBeTruthy();

      const keys = Object.keys(data.strings);
      expect(keys.sort(), `${code}: chiavi mancanti`).toEqual([...expected].sort());

      for (const key of baseKeys) {
        const value = data.strings[key];
        expect(typeof value, `${code}.${key}`).toBe('string');
        expect(value.trim().length, `${code}.${key} vuota`).toBeGreaterThan(0);
        expect(placeholders(value), `${code}.${key}: segnaposto`).toEqual(
          placeholders(baseIt[key]),
        );
      }

      expect(data.strings.appSubtitle, `${code}: appSubtitle non tradotto`).not.toBe(
        baseIt.appSubtitle,
      );
    }
  });

  test('ogni locale copre nomi dei 43 corpi e descrizioni di 61 oggetti', async () => {
    expect(expectedNames).toHaveLength(43);
    expect(expectedDescriptions).toHaveLength(61);

    for (const [code, load] of Object.entries(LOADERS) as [
      Exclude<LocaleCode, 'it'>,
      () => Promise<{ default: FullLocaleData }>,
    ][]) {
      const { strings, names, descriptions } = (await load()).default;
      expect(Object.keys(strings).length).toBe(baseKeys.length);

      for (const id of expectedNames) {
        expect(typeof names[id], `${code}: nome mancante ${id}`).toBe('string');
        expect(names[id].trim().length, `${code}: nome vuoto ${id}`).toBeGreaterThan(0);
      }
      expect(Object.keys(names).sort(), `${code}: nomi extra`).toEqual(
        [...expectedNames].sort(),
      );

      for (const id of expectedDescriptions) {
        expect(typeof descriptions[id], `${code}: descrizione mancante ${id}`).toBe(
          'string',
        );
        expect(
          descriptions[id].trim().length,
          `${code}: descrizione vuota ${id}`,
        ).toBeGreaterThan(0);
      }
      expect(Object.keys(descriptions).sort(), `${code}: descrizioni extra`).toEqual(
        [...expectedDescriptions].sort(),
      );
    }
  });

  test('caricamento dinamico, formatter Intl, RTL e fallback', async () => {
    expect(await setLocale('en')).toBe('en');
    expect(getLocale()).toBe('en');
    expect(t('appSubtitle')).toBe('Solar System in real time');
    expect(bodyName('earth', 'Terra')).toBe('Earth');
    expect(description('sat-iss', '')).toContain('International Space Station');
    expect(formatNumber(1234.5)).toBe('1,234.5');
    expect(isRtl()).toBe(false);
    expect(bodyName('id-inesistente', 'Fallback')).toBe('Fallback');
    expect(description('id-inesistente', 'Fallback')).toBe('Fallback');

    expect(await setLocale('ar')).toBe('ar');
    expect(getLocaleMeta()).toMatchObject({ code: 'ar', dir: 'rtl' });
    expect(isRtl()).toBe(true);
    expect(t('appSubtitle')).not.toBe('Sistema Solare in tempo reale');
    expect(bodyName('sun', 'Sole')).not.toBe('Sole');

    expect(await setLocale('it')).toBe('it');
    expect(isRtl()).toBe(false);
    expect(bodyName('earth', 'Terra')).toBe('Terra');
    expect(formatNumber(12345.5)).toBe('12.345,5');
  });
});
