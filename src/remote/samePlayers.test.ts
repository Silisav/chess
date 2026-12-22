import { expect, it } from 'vitest';
import type { Profile } from '../store';
import { findSamePlayers } from './samePlayers';

const player = (id: string, name: string) => ({ id, name }) as Profile;

it('finds players with the same name, whatever the capitals and accents', () => {
  const here = [player('1', 'Λέο'), player('2', 'Anna'), player('3', 'Nikos')];
  const family = [...here, player('4', 'ΛΕΟ'), player('5', 'anna'), player('6', 'Maria')];
  const pairs = findSamePlayers(here, family);
  expect(pairs.map((pair) => [pair.here.id, pair.family.id])).toEqual([
    ['1', '4'],
    ['2', '5'],
  ]);
});

it('never offers one family player for two on this device', () => {
  const here = [player('1', 'Leo'), player('2', 'Leo')];
  expect(findSamePlayers(here, [...here, player('3', 'Leo')])).toHaveLength(1);
  expect(findSamePlayers(here, here)).toEqual([]);
});
