import { describe, expect, it } from 'vitest';
import type { Data } from '../src/remote/protocol';
import { equal, resolve } from './resolve';

const NOW = 1_000_000;
const seen = (data: Data | null) => ({ data, seen: true });
const unseen = (data: Data | null) => ({ data, seen: false });

describe('players changed on two devices', () => {
  const anna = { id: 'a', name: 'Anna', locale: 'it', updatedAt: 1 };

  it('keep both changes when they are about different things', () => {
    const renamed = { ...anna, name: 'Άννα', changedAt: { name: 20 }, updatedAt: 20 };
    const greek = { ...anna, locale: 'el', changedAt: { locale: 10 }, updatedAt: 10 };
    const both = { name: 'Άννα', locale: 'el', updatedAt: 20 };
    expect(resolve('profile', unseen(renamed), greek, NOW)).toMatchObject(both);
    expect(resolve('profile', unseen(greek), renamed, NOW)).toMatchObject(both);
  });

  it('keep the latest change to the same thing, whichever arrives first', () => {
    const early = { ...anna, name: 'Anna B', changedAt: { name: 10 } };
    const late = { ...anna, name: 'Anna C', changedAt: { name: 20 } };
    expect(resolve('profile', unseen(early), late, NOW)).toMatchObject({ name: 'Anna C' });
    expect(resolve('profile', unseen(late), early, NOW)).toMatchObject({ name: 'Anna C' });
  });

  it('do not let a clock that is ahead win for ever', () => {
    const ahead = { ...anna, name: 'Ahead', changedAt: { name: NOW * 5 } };
    const merged = resolve('profile', unseen(anna), ahead, NOW);
    const next = { ...anna, name: 'Next', changedAt: { name: NOW + 10 } };
    expect(resolve('profile', unseen(merged), next, NOW + 20)).toMatchObject({ name: 'Next' });
  });

  it('stay deleted', () => {
    expect(resolve('profile', seen(null), anna, NOW)).toBeNull();
    expect(resolve('profile', unseen(anna), null, NOW)).toBeNull();
  });
});

describe('games', () => {
  const open = { id: 'g', result: '*', updatedAt: 50 };
  const over = { id: 'g', result: '1-0', updatedAt: 40 };

  it('go on, or go back a move, on a device that is up to date', () => {
    expect(resolve('game', seen(over), open, NOW)).toBe(open);
    expect(resolve('game', seen(over), null, NOW)).toBeNull();
  });

  it('keep a result when an older copy is played on elsewhere', () => {
    expect(resolve('game', unseen(over), open, NOW)).toBe(over);
    expect(resolve('game', unseen(open), over, NOW)).toBe(over);
  });

  it('keep the latest of two unfinished copies', () => {
    const later = { ...open, updatedAt: 60 };
    expect(resolve('game', unseen(open), later, NOW)).toBe(later);
    expect(resolve('game', unseen(later), open, NOW)).toBe(later);
  });

  it('stay deleted unless they were finished elsewhere', () => {
    expect(resolve('game', unseen(null), open, NOW)).toBeNull();
    expect(resolve('game', unseen(null), over, NOW)).toBe(over);
    expect(resolve('game', unseen(over), null, NOW)).toBe(over);
  });
});

it('keeps a puzzle solved once it is solved', () => {
  const solved = { id: 'p', solved: true };
  const wrong = { id: 'p', solved: false };
  expect(resolve('attempt', unseen(solved), wrong, NOW)).toBe(solved);
  expect(resolve('attempt', unseen(wrong), solved, NOW)).toBe(solved);
});

it('compares contents, not the order of the fields', () => {
  expect(equal({ id: 'a', x: 1 }, { x: 1, id: 'a' })).toBe(true);
  expect(equal({ id: 'a', x: 1 }, { id: 'a' })).toBe(false);
  expect(equal(null, null)).toBe(true);
  expect(equal(null, { id: 'a' })).toBe(false);
});
