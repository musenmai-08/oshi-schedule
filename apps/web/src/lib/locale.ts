export type Locale = 'ja' | 'en';

export const LOCALE_COOKIE = 'oshi-locale';

export function isLocale(value: unknown): value is Locale {
  return value === 'ja' || value === 'en';
}

export function resolveLocale(value: string | undefined): Locale {
  return isLocale(value) ? value : 'ja';
}
