import { useMemo, useSyncExternalStore } from 'react';
import type { ProfileDetails } from './profiles';
import { watched } from './saving';

/** A change that is shown already, while it is still being saved. */
type Change = { id: string } & (
  | { kind: 'changed'; details: Partial<ProfileDetails> }
  | { kind: 'deleted' }
);

/** What is saved reaches the screen a moment after saving. Until then the old value would flash. */
const SETTLE_MS = 300;

let pending: readonly Change[] = [];
const listeners = new Set<() => void>();

function show(next: readonly Change[]) {
  pending = next;
  for (const listener of listeners) listener();
}

/** Shows a change at once, and takes it back when it could not be saved. */
export function showWhile(change: Change, work: Promise<unknown>) {
  show([...pending, change]);
  const end = () => show(pending.filter((one) => one !== change));
  watched(work, { failure: true }).then(() => setTimeout(end, SETTLE_MS), end);
}

/** Players or games as they will be once everything is saved. */
export function withPending<T extends { id: string }>(
  items: readonly T[],
  changes: readonly Change[],
): T[] {
  if (changes.length === 0) return [...items];
  return items
    .filter(({ id }) => !changes.some((one) => one.kind === 'deleted' && one.id === id))
    .map((item) => {
      const own = changes.filter(({ id }) => id === item.id);
      const details = own.map((one) => (one.kind === 'changed' ? one.details : {}));
      return own.length > 0 ? Object.assign({}, item, ...details) : item;
    });
}

export function usePending<T extends { id: string }>(items: readonly T[] | undefined) {
  const changes = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => pending,
  );
  return useMemo(() => items && withPending(items, changes), [items, changes]);
}
