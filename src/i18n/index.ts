import { useSyncExternalStore } from 'react';
import el from './el.json';
import en from './en.json';
import it from './it.json';

export type MessageKey = keyof typeof el;
export type Locale = 'el' | 'it' | 'en';
type Values = Record<string, string | number>;

/** Every language, in the order shown to users, named in that language. */
export const LOCALES: readonly { code: Locale; name: string }[] = [
  { code: 'el', name: 'Ελληνικά' },
  { code: 'it', name: 'Italiano' },
  { code: 'en', name: 'English' },
];

export const DEFAULT_LOCALE: Locale = 'el';

// Typed so that a key missing from any language fails the type check.
export const messages: Record<Locale, Record<MessageKey, string>> = { el, it, en };

/** Looks up a message and fills in `{name}` placeholders. */
export function translate(locale: Locale, key: MessageKey, values: Values = {}): string {
  return messages[locale][key].replace(/\{(\w+)\}/g, (placeholder, name: string) =>
    String(values[name] ?? placeholder),
  );
}

/**
 * Picks the starting language: the saved choice, else the device's language if it is
 * Greek or Italian, else Greek. English is only used when someone chooses it, because
 * many devices are set to English even when the child using them does not read it.
 */
export function pickLocale(saved: string | null, deviceLanguages: readonly string[]): Locale {
  const chosen = LOCALES.find(({ code }) => code === saved);
  if (chosen) return chosen.code;
  for (const language of deviceLanguages) {
    const base = language.toLowerCase().split('-')[0];
    if (base === 'el' || base === 'it') return base;
  }
  return DEFAULT_LOCALE;
}

// One choice per device for now. It moves into each profile in phase 2.
const STORAGE_KEY = 'chess.locale';
const listeners = new Set<() => void>();
let current: Locale = DEFAULT_LOCALE;

function apply(locale: Locale) {
  current = locale;
  document.documentElement.lang = locale;
  document.title = translate(locale, 'app.title');
  for (const listener of listeners) listener();
}

/** Call once before the first render. */
export function initLocale() {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(STORAGE_KEY);
  } catch {
    // Storage can be blocked; fall back to the device language.
  }
  apply(pickLocale(saved, navigator.languages));
}

export function setLocale(locale: Locale) {
  try {
    localStorage.setItem(STORAGE_KEY, locale);
  } catch {
    // Still switch for this visit even if the choice cannot be saved.
  }
  apply(locale);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The current language and its `t` function. Re-renders when the language changes. */
export function useI18n() {
  const locale = useSyncExternalStore(subscribe, () => current);
  return { locale, t: (key: MessageKey, values?: Values) => translate(locale, key, values) };
}
