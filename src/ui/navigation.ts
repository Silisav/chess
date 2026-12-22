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
  /** How many of our own screens are behind this one. */
  depth: number;
}

const read = (): Entry | null => history.state as Entry | null;

let current = read();
const listeners = new Set<() => void>();

function update() {
  current = read();
  for (const listener of listeners) listener();
}

addEventListener('popstate', update);

/** Opens a screen that Back returns from. */
export function goTo(place: Place) {
  history.pushState({ ...place, depth: (current?.depth ?? 0) + 1 }, '');
  update();
}

/** Changes the current screen without adding a step to go back through. */
export function replaceWith(place: Place) {
  history.replaceState({ ...place, depth: current?.depth ?? 0 }, '');
  update();
}

/** Returns to the screen that led here, or opens it if the app started on this one. */
export function goBack(fallback: Place) {
  if (current && current.depth > 0) history.back();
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
