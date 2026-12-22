import { useSetting } from '../settings';
import { createSetting } from '../settings/setting';
import el from './el.json';
import en from './en.json';
import it from './it.json';

export type MessageKey = keyof typeof el;
export type Locale = 'el' | 'it' | 'en';
type Values = Record<string, string | number>;
export type Translate = (key: MessageKey, values?: Values) => string;

/** Every language, in the order shown to users, named in that language. */
export const LOCALES: readonly { code: Locale; name: string }[] = [
  { code: 'el', name: 'Ελληνικά' },
  { code: 'it', name: 'Italiano' },
  { code: 'en', name: 'English' },
];

/** How each language writes dates. */
export const DATE_LOCALES = { el: 'el-GR', it: 'it-IT', en: 'en-GB' } as const;

// Typed so that a key missing from any language fails the type check.
export const messages: Record<Locale, Record<MessageKey, string>> = { el, it, en };

/** Looks up a message and fills in `{name}` placeholders. */
export function translate(locale: Locale, key: MessageKey, values: Values = {}): string {
  return messages[locale][key].replace(/\{(\w+)\}/g, (placeholder, name: string) =>
    String(values[name] ?? placeholder),
  );
}

/**
 * The language for a first visit: the device's, if it is Greek or Italian, else Greek.
 * English is only used when someone chooses it, because many devices are set to English
 * even when the child using them does not read it.
 */
export function deviceLocale(languages: readonly string[]): Locale {
  for (const language of languages) {
    const base = language.toLowerCase().split('-')[0];
    if (base === 'el' || base === 'it') return base;
  }
  return 'el';
}

/** One for the whole device. It never follows a player, so no screen can switch it back. */
export const localeSetting = createSetting<Locale>(
  'locale',
  LOCALES.map(({ code }) => code),
  () => deviceLocale(navigator.languages),
);

/** Call once before the first render. */
export function initLocale() {
  const apply = () => {
    const locale = localeSetting.get();
    document.documentElement.lang = locale;
    document.title = translate(locale, 'app.title');
  };
  apply();
  localeSetting.subscribe(apply);
}

/** The current language and its `t` function. Re-renders when the language changes. */
export function useI18n(): { locale: Locale; t: Translate } {
  const locale = useSetting(localeSetting);
  return { locale, t: (key, values) => translate(locale, key, values) };
}
