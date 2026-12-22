import type { Data, SentKind } from '../src/remote/protocol';

export interface Current {
  data: Data | null;
  /** The device had already seen this version, so its change follows from it. */
  seen: boolean;
}

/** Not a choice of the player, so these are not merged one by one. */
const FIXED = new Set(['id', 'createdAt', 'updatedAt', 'changedAt']);

const time = (value: unknown) => (typeof value === 'number' ? value : 0);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Two versions with the same contents, whatever the order of their fields. */
export function equal(a: Data | null, b: Data | null): boolean {
  if (!a || !b) return a === b;
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((key) => same(a[key], b[key]));
}

/** Keeps the latest choice for each field, so a new name does not undo a new language. */
function mergeProfiles(current: Data, incoming: Data, now: number): Data {
  const times = (data: Data) => (data.changedAt ?? {}) as Record<string, unknown>;
  // A device whose clock is ahead must not win for ever.
  const changed = (data: Data, key: string) => Math.min(now, time(times(data)[key]));
  const merged: Data = { ...incoming, ...current };
  const changedAt: Record<string, number> = {};
  for (const key of Object.keys(merged)) {
    if (FIXED.has(key)) continue;
    const newer = !(key in current) || changed(incoming, key) > changed(current, key);
    if (newer && key in incoming) merged[key] = incoming[key];
    const latest = Math.max(changed(incoming, key), changed(current, key));
    if (latest > 0) changedAt[key] = latest;
  }
  merged.updatedAt = Math.max(time(current.updatedAt), time(incoming.updatedAt));
  if (Object.keys(changedAt).length > 0) merged.changedAt = changedAt;
  return merged;
}

/** Which of two versions made apart is worth more. A result is never lost to an older copy. */
function worth(kind: SentKind, data: Data | null): number {
  if (kind === 'game') return !data ? 1 : data.result === '*' ? 0 : 2;
  return !data ? 2 : data.solved === true ? 1 : 0;
}

/** Decides what the family keeps when a device sends a change. */
export function resolve(
  kind: SentKind,
  current: Current | undefined,
  incoming: Data | null,
  now: number,
): Data | null {
  if (!current) return incoming;
  const kept = current.data;
  if (kind === 'profile') return kept && incoming ? mergeProfiles(kept, incoming, now) : null;
  if (current.seen && kept) return incoming;
  const difference = worth(kind, incoming) - worth(kind, kept);
  if (difference !== 0) return difference > 0 ? incoming : kept;
  return time(incoming?.updatedAt) > time(kept?.updatedAt) ? incoming : kept;
}
