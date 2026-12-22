import type { Profile } from '../store';

/** The same name with or without capitals and accents: "Λέο" and "ΛΕΟ". */
const simple = (name: string) => name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Pairs players who were on this device with players of the same name in the family. */
export function findSamePlayers(before: readonly Profile[], after: readonly Profile[]) {
  const mine = new Set(before.map(({ id }) => id));
  const others = after.filter(({ id }) => !mine.has(id));
  return before.flatMap((here) => {
    const index = others.findIndex(({ name }) => simple(name) === simple(here.name));
    const [family] = index < 0 ? [] : others.splice(index, 1);
    return family ? [{ here, family }] : [];
  });
}
