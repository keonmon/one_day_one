import { messages } from './messages';

export const SUPPORTED_LANGUAGES = ['ko', 'en', 'ja', 'es', 'pt-BR'] as const;
export type AppLanguage = typeof SUPPORTED_LANGUAGES[number];
const localeTags: Record<AppLanguage, string> = { ko: 'ko-KR', en: 'en-US', ja: 'ja-JP', es: 'es-419', 'pt-BR': 'pt-BR' };
const translationIndex = { en: 0, ja: 1, es: 2, 'pt-BR': 3 } as const;

let language: AppLanguage = 'en';
const listeners = new Set<() => void>();

export function readLanguagePreference(value: string | undefined): AppLanguage | undefined {
  return SUPPORTED_LANGUAGES.find(item => item === value);
}

export function resolveDeviceLanguage(tag: string | null | undefined): AppLanguage {
  const base = tag?.toLowerCase().split(/[-_]/)[0];
  return base === 'pt' ? 'pt-BR' : readLanguagePreference(base) ?? 'en';
}

export const getLanguage = () => language;
export const getLocale = () => localeTags[language];
export function subscribeLanguage(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function setLanguage(next: AppLanguage) {
  if (language === next) return;
  language = next;
  listeners.forEach(listener => listener());
}

type MessageValue = string | number | boolean | null | undefined;

// {0} inserts an argument. {0|one|other} selects a plural form for that argument.
export function t(source: string, ...values: MessageValue[]): string {
  const pattern = language === 'ko' ? source : messages[source]?.[translationIndex[language]] ?? source;
  return pattern.replace(/\{(\d+)(?:\|([^{}|]*)\|([^{}|]*))?\}/g, (_, index: string, singular?: string, plural?: string) => {
    const value = values[Number(index)];
    if (singular !== undefined) return Number(value) === 1 ? singular : plural ?? '';
    return value == null || typeof value === 'boolean' ? '' : String(value);
  });
}

// ISO keys remain the storage and routing format. Only format dates presented to the user.
export function formatDate(key: string | undefined): string {
  if (!key) return '';
  if (language === 'ko') return key;
  const date = new Date(`${key}T12:00:00Z`);
  if (!Number.isFinite(date.getTime())) return key;
  return new Intl.DateTimeFormat(getLocale(), { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'UTC' }).format(date);
}

export function formatMonth(year: number, month: number) {
  return new Intl.DateTimeFormat(getLocale(), { year: 'numeric', month: 'long', timeZone: 'UTC' })
    .format(new Date(Date.UTC(year, month - 1, 1)));
}

export function formatShortMonth(month: number) {
  return new Intl.DateTimeFormat(getLocale(), { month: 'short', timeZone: 'UTC' })
    .format(new Date(Date.UTC(2000, month - 1, 1)));
}

export function formatWeekday(mondayIndex: number) {
  return new Intl.DateTimeFormat(getLocale(), { weekday: 'short', timeZone: 'UTC' })
    .format(new Date(Date.UTC(2024, 0, 1 + mondayIndex)));
}
