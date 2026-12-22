import { useSyncExternalStore } from 'react';

/**
 * A choice such as the look. While someone is playing it follows their profile;
 * otherwise it is the device's own, used on the "Who is playing?" screen. */
export interface Setting<T extends string> {
  get: () => T;
  /** Changes it for whoever is playing, or for the device when nobody is. */
  set: (value: T) => void;
  /**
   * Follows a profile, or starts from the default when it has no choice yet.
   * `save` is called when the player changes the choice.
   */
  follow: (value: T | undefined, save: (value: T) => void) => void;
  /** Goes back to the device's own choice. */
  unfollow: () => void;
  subscribe: (listener: () => void) => () => void;
}

export function createSetting<T extends string>(
  name: string,
  allowed: readonly T[],
  initial: () => T,
): Setting<T> {
  const key = `chess.${name}`;
  const listeners = new Set<() => void>();
  let device: T | undefined;
  let player: { value: T; save: (value: T) => void } | undefined;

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

  function notify() {
    for (const listener of listeners) listener();
  }

  return {
    get() {
      if (player) return player.value;
      device ??= load();
      return device;
    },
    set(value) {
      if (player) {
        player.value = value;
        player.save(value);
      } else {
        device = value;
        try {
          localStorage.setItem(key, value);
        } catch {
          // Still change it for this visit, even if it cannot be saved.
        }
      }
      notify();
    },
    follow(value, save) {
      player = { value: allowed.find((one) => one === value) ?? initial(), save };
      notify();
    },
    unfollow() {
      player = undefined;
      notify();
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
