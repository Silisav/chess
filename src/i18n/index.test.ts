import { describe, expect, it } from 'vitest';
import { GameSession } from '../game';
import { describeMove, describeSquare, describeStatus } from './describe';
import { deviceLocale, LOCALES, type Locale, messages, type Translate, translate } from './index';

const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();
const translator =
  (locale: Locale): Translate =>
  (key, values) =>
    translate(locale, key, values);

describe('translations', () => {
  it('has the same keys and placeholders, all filled in, in every language', () => {
    expect(LOCALES.map(({ code }) => code).sort()).toEqual(Object.keys(messages).sort());
    for (const [locale, table] of Object.entries(messages)) {
      expect(Object.keys(table), locale).toEqual(Object.keys(messages.el));
      for (const [key, text] of Object.entries(table)) {
        expect(text.trim(), `${locale}: ${key}`).not.toBe('');
        expect(placeholders(text), `${locale}: ${key}`).toEqual(
          placeholders(messages.el[key as keyof typeof messages.el]),
        );
      }
    }
  });
});

describe('deviceLocale', () => {
  it('uses the first Greek or Italian device language', () => {
    expect(deviceLocale(['it-IT', 'el-GR'])).toBe('it');
    expect(deviceLocale(['en-GB', 'it'])).toBe('it');
  });

  it('falls back to Greek, including on English devices', () => {
    expect(deviceLocale(['en-US'])).toBe('el');
    expect(deviceLocale([])).toBe('el');
  });
});

describe('descriptions', () => {
  const session = new GameSession('3r3k/4P3/8/8/8/8/8/4K2R w K - 0 1');
  const start = session.getState();

  it('describes squares', () => {
    const rook = start.pieces.get('d8');
    expect(describeSquare(translator('it'), 'd8', rook, true, false)).toBe(
      'd8, torre, Nero, può andare qui',
    );
    expect(describeSquare(translator('el'), 'e4', undefined, false, false)).toBe('e4, κενό');
    expect(describeSquare(translator('it'), 'd8', rook, false, true)).toBe(
      'd8, torre, Nero, sotto attacco',
    );
  });

  it('describes moves and the state of play', () => {
    session.move('e7', 'd8', 'queen');
    const state = session.getState();
    const [move] = state.moves;
    if (!move) throw new Error('No move was recorded');
    expect(describeMove(translator('it'), move)).toBe(
      'Bianco: pedone, e7 – d8, cattura: torre, diventa: donna',
    );
    expect(describeStatus(translator('el'), state)).toBe('Σαχ! Παίζουν τα μαύρα.');
  });
});
