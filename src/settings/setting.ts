import { useSyncExternalStore } from 'react';

/** A choice remembered on this device. These move into each profile in phase 2. */
export interface Setting<T extends string> {
  get: () => T;
  set: (value: T) => void;
  subscribe: (listener: () => void) => () => void;
}

export function createSetting<T extends string>(
  name: string,
  allowed: readonly T[],
  initial: () => T,
): Setting<T> {
  const key = `chess.${name}`;
  const listeners = new Set<() => void>();
  let current: T | undefined;

  function load(): T {
    try {
      const saved = localStorage.getItem(key);
      const match = allowed.find((value) => value === saved);
      if (match) return match;
    } catch {
      // Storage can be blocked. The default still works.
    }
    return initial();
  }

  return {
    get() {
      current ??= load();
      return current;
    },
    set(value) {
      current = value;
      try {
        localStorage.setItem(key, value);
      } catch {
        // Still change it for this visit, even if it cannot be saved.
      }
      for (const listener of listeners) listener();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export function useSetting<T extends string>(setting: Setting<T>): T {
  return useSyncExternalStore(setting.subscribe, setting.get);
}
