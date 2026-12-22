import { describe, expect, it } from 'vitest';
import { DEFAULT_LOCALE, messages, t, translate } from './index';

describe('i18n', () => {
  it('uses Greek by default', () => {
    expect(DEFAULT_LOCALE).toBe('el');
    expect(t('app.title')).toBe('Σκάκι');
  });

  it('can translate to English', () => {
    expect(translate('en', 'app.title')).toBe('Chess');
  });

  it('has the same keys, all filled in, in every language', () => {
    const expected = Object.keys(messages.el).sort();
    for (const [locale, table] of Object.entries(messages)) {
      expect(Object.keys(table).sort(), locale).toEqual(expected);
      for (const [key, text] of Object.entries(table)) {
        expect(text.trim(), `${locale}: ${key}`).not.toBe('');
      }
    }
  });
});
