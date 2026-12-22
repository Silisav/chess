import { useSyncExternalStore } from 'react';

/** Saving normally takes a few milliseconds. After this long, someone wonders what is going on. */
const SLOW_MS = 1500;
/** How long it is shown that something was not saved. */
const FAILED_MS = 8000;

type Saving = 'slow' | 'failed' | null;

let state: Saving = null;
const listeners = new Set<() => void>();
const slow = new Set<object>();
let forget: ReturnType<typeof setTimeout> | undefined;

function show(next: Saving) {
  state = next;
  for (const listener of listeners) listener();
}

/**
 * Keeps an eye on something that is being saved, so that the app can say when it takes long.
 * Another open copy of the app can hold it up. `failure` also reports when it does not work.
 */
export function watched<T>(work: Promise<T>, { failure = false } = {}): Promise<T> {
  const id = {};
  const timer = setTimeout(() => {
    slow.add(id);
    show('slow');
  }, SLOW_MS);
  const end = () => {
    clearTimeout(timer);
    if (slow.delete(id) && slow.size === 0 && state === 'slow') show(null);
  };
  work.then(end, () => {
    end();
    if (!failure) return;
    show('failed');
    clearTimeout(forget);
    forget = setTimeout(() => show(slow.size > 0 ? 'slow' : null), FAILED_MS);
  });
  return work;
}

export const useSaving = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => state,
  );
