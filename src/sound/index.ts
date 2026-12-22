import { useEffect, useRef } from 'react';
import type { GameState } from '../game';
import { soundSetting, themeSetting } from '../settings';
import { moveSound } from './moves';
import { perform } from './perform';
import { SCORES, type Sound } from './scores';

/** A sound that comes later than this no longer belongs to what is on screen. */
const TOO_LATE_MS = 300;
/** After this long without a sound the speaker is let go, which saves the battery. */
const REST_AFTER_MS = 10_000;

let context: AudioContext | undefined;
let resting: ReturnType<typeof setTimeout> | undefined;

/** Browsers only allow sound after a tap or a key, so everything waits for the first one. */
function wake() {
  if (soundSetting.get() === 'off') return;
  try {
    if (!context) {
      // Plays along with music from other apps, and obeys the silent switch of an iPhone.
      if ('audioSession' in navigator)
        Object.assign(navigator.audioSession as object, { type: 'ambient' });
      context = new AudioContext();
    }
    context.resume().catch(() => {});
    restLater(context);
  } catch {
    // This device cannot make sounds. Nothing in the app needs them.
  }
}

function restLater(speaker: AudioContext) {
  clearTimeout(resting);
  resting = setTimeout(() => speaker.suspend().catch(() => {}), REST_AFTER_MS);
}

/** Call once at the start. */
export function initSound() {
  for (const type of ['pointerup', 'keydown']) addEventListener(type, wake, { capture: true });
  // In the background no timer may run, so this cannot wait for the pause.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) context?.suspend().catch(() => {});
  });
}

/** Plays a sound, unless the player has switched them off. */
export function play(sound: Sound) {
  const notes = SCORES[themeSetting.get()][sound];
  if (notes.length === 0 || soundSetting.get() === 'off' || document.hidden) return;
  // The tap that switched sounds on came when they were still off.
  if (!context) wake();
  const speaker = context;
  if (!speaker) return;
  const asked = performance.now();
  speaker
    .resume()
    .then(() => {
      if (performance.now() - asked > TOO_LATE_MS) return;
      perform(speaker, notes, speaker.currentTime);
      restLater(speaker);
    })
    .catch(() => {});
}

/** Lets every move on a board be heard. */
export function useMoveSounds(state: GameState) {
  const shown = useRef(state);
  useEffect(() => {
    const sound = moveSound(shown.current, state);
    shown.current = state;
    if (sound) play(sound);
  }, [state]);
}
