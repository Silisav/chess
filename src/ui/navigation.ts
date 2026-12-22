import { useSyncExternalStore } from 'react';
import type { PuzzleSet } from '../puzzles';

/**
 * Where the player is: choosing who plays (nothing set), at home (a profile), in a game,
 * at the puzzles, or at their own progress.
 * It lives in the browser history, so the Back button works and a reload stays in place.
 */
export interface Place {
  profileId?: string;
  gameId?: string;
  /** Looking back at that game instead of playing it. */
  review?: boolean;
  /** The page with stars and results. */
  progress?: boolean;
  /** The list of themes, or puzzles from one of them. */
  puzzles?: 'themes' | PuzzleSet;
}

interface Entry extends Place {
  /** How many of our own entries are behind this one. */
  depth: number;
  /**
   * An extra step above the same screen, made when a window opens. Back then only closes
   * the window. It is left over once the window is closed in another way.
   */
  window?: boolean;
}

const read = (): Entry | null => history.state as Entry | null;

let current = read();
const listeners = new Set<() => void>();
/** How to close each open window, the latest last. */
const windows: (() => void)[] = [];

function update() {
  current = read();
  for (const listener of listeners) listener();
}

addEventListener('popstate', () => {
  const left = current;
  const under = read();
  if (left?.window && under?.depth === left.depth - 1) {
    // The screen may have changed since its window opened, such as to a new game.
    history.replaceState({ ...left, depth: under.depth, window: false }, '');
    const close = windows.at(-1);
    // Nothing to close, so this Back is meant for the screen.
    if (!close && under.depth > 0) {
      current = read();
      history.back();
      return;
    }
    if (windows.length > 1) history.pushState(left, '');
    update();
    close?.();
    return;
  }
  update();
});

/** Lets Back close a window. Call the result when the window has closed. */
export function openWindow(close: () => void): () => void {
  windows.push(close);
  if (current && !current.window) {
    history.pushState({ ...current, depth: current.depth + 1, window: true }, '');
    current = read();
  }
  return () => {
    windows.splice(windows.indexOf(close), 1);
  };
}

/** Opens a screen that Back returns from. */
export function goTo(place: Place) {
  if (current?.window) history.replaceState({ ...place, depth: current.depth }, '');
  else history.pushState({ ...place, depth: (current?.depth ?? 0) + 1 }, '');
  update();
}

/** Changes the current screen without adding a step to go back through. */
export function replaceWith(place: Place) {
  const { depth = 0, window = false } = current ?? {};
  history.replaceState({ ...place, depth, window }, '');
  update();
}

/** Returns to the screen that led here, or opens it if the app started on this one. */
export function goBack(fallback: Place) {
  const steps = current?.window ? 2 : 1;
  if (current && current.depth >= steps) history.go(-steps);
  else replaceWith(fallback);
}

/** Null when the app has just been started. */
export function usePlace(): Place | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => current,
  );
}
