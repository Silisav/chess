import el from './el.json';
import en from './en.json';

export type MessageKey = keyof typeof el;
export type Locale = 'el' | 'en';

export const DEFAULT_LOCALE: Locale = 'el';

// Typed so that a key missing from any language fails the type check.
export const messages: Record<Locale, Record<MessageKey, string>> = { el, en };

/** Looks up a message and fills in `{name}` placeholders. */
export function translate(
  locale: Locale,
  key: MessageKey,
  values: Record<string, string | number> = {},
): string {
  return messages[locale][key].replace(/\{(\w+)\}/g, (placeholder, name: string) =>
    String(values[name] ?? placeholder),
  );
}

/** Looks up a message in the app's language. */
export function t(key: MessageKey, values?: Record<string, string | number>): string {
  return translate(DEFAULT_LOCALE, key, values);
}
