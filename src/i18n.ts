// Internazionalizzazione: italiano incorporato, altri locale in chunk separati.
// Il locale attivo viene scelto da ?lang=..., localStorage; italiano di default.

import { it, type LocaleCode, type LocaleData, type LocaleMeta, type StringKey } from './i18n/base';

export type { LocaleCode, LocaleData, FullLocaleData, LocaleMeta, StringKey, StringTable } from './i18n/base';
export { it } from './i18n/base';

export const LOCALES: LocaleMeta[] = [
  { code: 'it', nativeName: 'Italiano', dir: 'ltr' },
  { code: 'en', nativeName: 'English', dir: 'ltr' },
  { code: 'es', nativeName: 'Español', dir: 'ltr' },
  { code: 'fr', nativeName: 'Français', dir: 'ltr' },
  { code: 'de', nativeName: 'Deutsch', dir: 'ltr' },
  { code: 'pt', nativeName: 'Português', dir: 'ltr' },
  { code: 'nl', nativeName: 'Nederlands', dir: 'ltr' },
  { code: 'pl', nativeName: 'Polski', dir: 'ltr' },
  { code: 'ru', nativeName: 'Русский', dir: 'ltr' },
  { code: 'zh-Hans', nativeName: '简体中文', dir: 'ltr' },
  { code: 'ja', nativeName: '日本語', dir: 'ltr' },
  { code: 'ko', nativeName: '한국어', dir: 'ltr' },
  { code: 'ar', nativeName: 'العربية', dir: 'rtl' },
  { code: 'sv', nativeName: 'Svenska', dir: 'ltr' },
  { code: 'tr', nativeName: 'Türkçe', dir: 'ltr' },
];

export const LOCALE_STORAGE_KEY = 'planetarium.locale';

const LOADERS: Record<LocaleCode, () => Promise<LocaleData>> = {
  it: async () => ({ strings: it }),
  en: () => import('./locales/en').then((m) => m.default),
  es: () => import('./locales/es').then((m) => m.default),
  fr: () => import('./locales/fr').then((m) => m.default),
  de: () => import('./locales/de').then((m) => m.default),
  pt: () => import('./locales/pt').then((m) => m.default),
  nl: () => import('./locales/nl').then((m) => m.default),
  pl: () => import('./locales/pl').then((m) => m.default),
  ru: () => import('./locales/ru').then((m) => m.default),
  'zh-Hans': () => import('./locales/zh-Hans').then((m) => m.default),
  ja: () => import('./locales/ja').then((m) => m.default),
  ko: () => import('./locales/ko').then((m) => m.default),
  ar: () => import('./locales/ar').then((m) => m.default),
  sv: () => import('./locales/sv').then((m) => m.default),
  tr: () => import('./locales/tr').then((m) => m.default),
};

let currentCode: LocaleCode = 'it';
let currentMeta: LocaleMeta = LOCALES[0];
let strings = it as Record<StringKey, string>;
let names: Record<string, string> = {};
let descriptions: Record<string, string> = {};
let numFmt = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 2, useGrouping: true });
let intFmt = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 0, useGrouping: true });
let sigFmt = new Intl.NumberFormat('it-IT', { maximumSignificantDigits: 3, useGrouping: true });
let sciFmt = new Intl.NumberFormat('it-IT', { maximumSignificantDigits: 2, notation: 'scientific' });
let dateHudFmt = new Intl.DateTimeFormat('it-IT', {
  weekday: 'short',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  timeZone: 'UTC',
});
let dateEventFmt = new Intl.DateTimeFormat('it-IT', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'UTC',
});
let dateDayFmt = new Intl.DateTimeFormat('it-IT', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

function rebuildFormatters(): void {
  const loc = currentCode;
  numFmt = new Intl.NumberFormat(loc, { maximumFractionDigits: 2, useGrouping: true });
  intFmt = new Intl.NumberFormat(loc, { maximumFractionDigits: 0, useGrouping: true });
  sigFmt = new Intl.NumberFormat(loc, { maximumSignificantDigits: 3, useGrouping: true });
  sciFmt = new Intl.NumberFormat(loc, { maximumSignificantDigits: 2, notation: 'scientific' });
  dateHudFmt = new Intl.DateTimeFormat(loc, {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    timeZone: 'UTC',
  });
  dateEventFmt = new Intl.DateTimeFormat(loc, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
  });
  dateDayFmt = new Intl.DateTimeFormat(loc, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/** Normalizza codici browser/ISO (es. zh-CN -> zh-Hans, pt-BR -> pt). */
export function resolveLocale(raw: string | null | undefined): LocaleCode {
  if (!raw) return 'it';
  const lower = raw.trim().toLowerCase().replace('_', '-');
  if (lower === 'zh' || lower.startsWith('zh-')) {
    if (lower.includes('tw') || lower.includes('hk') || lower.includes('hant')) return 'zh-Hans';
    return 'zh-Hans';
  }
  const base = lower.split('-')[0];
  const exact = LOCALES.find((l) => l.code.toLowerCase() === lower);
  if (exact) return exact.code;
  const byBase = LOCALES.find((l) => l.code.toLowerCase() === base);
  return byBase ? byBase.code : 'it';
}

function preferredLocaleCode(): LocaleCode {
  try {
    const p = new URLSearchParams(location.search).get('lang');
    if (p) return resolveLocale(p);
    const stored = localStorage.getItem(LOCALE_STORAGE_KEY);
    if (stored) return resolveLocale(stored);
  } catch {
    /* storage non disponibile */
  }
  return 'it';
}

async function load(code: LocaleCode): Promise<void> {
  const data = await LOADERS[code]();
  currentCode = code;
  currentMeta = LOCALES.find((l) => l.code === code) ?? LOCALES[0];
  strings = { ...it, ...data.strings };
  names = data.names ?? {};
  descriptions = data.descriptions ?? {};
  rebuildFormatters();
  if (typeof document !== 'undefined') {
    document.documentElement.lang = code;
    document.documentElement.dir = currentMeta.dir;
    document.title = strings.pageTitle;
  }
}

/** Carica il locale preferito prima di costruire la UI. */
export async function initI18n(): Promise<LocaleCode> {
  const code = preferredLocaleCode();
  try {
    await load(code);
  } catch {
    // Un chunk locale non disponibile non deve impedire l'avvio: resta l'italiano.
    await load('it');
  }
  return currentCode;
}

/** Cambia locale senza ricaricare (la UI completa si aggiorna al reload). */
export async function setLocale(code: string): Promise<LocaleCode> {
  const resolved = resolveLocale(code);
  await load(resolved);
  return resolved;
}

export function getLocale(): LocaleCode {
  return currentCode;
}

export function getLocaleMeta(): LocaleMeta {
  return currentMeta;
}

export function isRtl(): boolean {
  return currentMeta.dir === 'rtl';
}

export function t(k: StringKey): string {
  return strings[k] ?? it[k];
}

/** Interpola segnaposto {nome} nella stringa localizzata. */
export function tf(k: StringKey, vars: Record<string, string | number>): string {
  let out = t(k);
  for (const [key, value] of Object.entries(vars)) {
    out = out.replaceAll(`{${key}}`, String(value));
  }
  return out;
}

/** Nome localizzato di un corpo naturale, con fallback al catalogo italiano. */
export function bodyName(id: string, fallback: string): string {
  return names[id] ?? fallback;
}

/** Descrizione localizzata di corpo/satellite/cometa, con fallback italiano. */
export function description(id: string, fallback: string): string {
  return descriptions[id] ?? fallback;
}

export const formatNumber = (v: number): string => numFmt.format(v);
export const formatInt = (v: number): string => intFmt.format(v);
export const formatSig = (v: number): string => sigFmt.format(v);
export const formatSci = (v: number): string => sciFmt.format(v);
export const formatValue = (v: number): string => (Math.abs(v) < 1 && v !== 0 ? sigFmt : numFmt).format(v);
export const formatDateHud = (d: Date): string => `${dateHudFmt.format(d)} UTC`;
export const formatDateEvent = (d: Date): string => `${dateEventFmt.format(d)} UTC`;
export const formatDateDay = (d: Date): string => dateDayFmt.format(d);
