import { describe, expect, it } from 'vitest';
import { LOCALES, messages, pickLocale, translate } from './index';

describe('translations', () => {
  it('translates into each language', () => {
    expect(translate('el', 'app.title')).toBe('Σκάκι');
    expect(translate('it', 'app.title')).toBe('Scacchi');
    expect(translate('en', 'app.title')).toBe('Chess');
  });

  it('has the same keys, all filled in, in every language', () => {
    expect(LOCALES.map(({ code }) => code).sort()).toEqual(Object.keys(messages).sort());
    const expected = Object.keys(messages.el).sort();
    for (const [locale, table] of Object.entries(messages)) {
      expect(Object.keys(table).sort(), locale).toEqual(expected);
      for (const [key, text] of Object.entries(table)) {
        expect(text.trim(), `${locale}: ${key}`).not.toBe('');
      }
    }
  });
});

describe('pickLocale', () => {
  it('prefers the saved choice over the device language', () => {
    expect(pickLocale('it', ['el-GR'])).toBe('it');
    expect(pickLocale('en', ['el-GR'])).toBe('en');
  });

  it('uses the first Greek or Italian device language', () => {
    expect(pickLocale(null, ['it-IT', 'el-GR'])).toBe('it');
    expect(pickLocale(null, ['en-GB', 'it'])).toBe('it');
  });

  it('falls back to Greek, including on English devices and bad saved values', () => {
    expect(pickLocale(null, ['en-US'])).toBe('el');
    expect(pickLocale('xx', [])).toBe('el');
  });
});
