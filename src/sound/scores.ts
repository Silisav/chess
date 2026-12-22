import type { Theme } from '../settings';

export type Sound = 'move' | 'capture' | 'check' | 'win' | 'end' | 'right' | 'wrong';

/** One part of a sound. All times are in seconds. */
export interface Note {
  at: number;
  length: number;
  /** From 0 to 1. */
  volume: number;
  /** In hertz. For a knock, how bright it is. */
  pitch: number;
  /** Where the pitch slides to. */
  slide?: number;
  /** A knock is a very short noise, like wood on wood. */
  kind: 'soft' | 'bright' | 'knock';
}

const note = (at: number, pitch: number, length: number, volume: number): Note => ({
  at,
  pitch,
  length,
  volume,
  kind: 'bright',
});

/** A light pop, like a cork. */
const pop = (at: number, pitch: number): Note[] => [
  { at, pitch, slide: pitch * 0.5, length: 0.09, volume: 0.5, kind: 'soft' },
  { at, pitch: 2600, length: 0.02, volume: 0.2, kind: 'knock' },
];

/** A wooden piece put down on a wooden board. */
const wood = (at: number, volume: number): Note[] => [
  { at, pitch: 1500, length: 0.045, volume, kind: 'knock' },
  { at, pitch: 420, slide: 300, length: 0.07, volume: volume * 0.5, kind: 'soft' },
];

const [C5, E5, G5, C6, E6] = [523, 659, 784, 1047, 1319];

const PLAYFUL: Record<Sound, readonly Note[]> = {
  move: pop(0, 620),
  capture: [...pop(0, 760), ...pop(0.09, 480)],
  check: [...pop(0, 620), note(0.1, G5, 0.12, 0.2), note(0.2, C6, 0.2, 0.2)],
  // These come with a move, so they wait until its own sound is over.
  right: [note(0.15, C5, 0.12, 0.2), note(0.25, E5, 0.12, 0.2), note(0.35, G5, 0.3, 0.22)],
  // Low and soft. It says "look again", not "bad".
  wrong: [{ at: 0.15, pitch: 392, slide: 311, length: 0.3, volume: 0.3, kind: 'soft' }],
  win: [
    note(0, C5, 0.14, 0.2),
    note(0.14, E5, 0.14, 0.2),
    note(0.28, G5, 0.14, 0.2),
    note(0.42, C6, 0.2, 0.22),
    note(0.6, G5, 0.12, 0.18),
    note(0.72, C6, 0.6, 0.22),
    note(0.72, E6, 0.6, 0.14),
  ],
  end: [
    { at: 0, pitch: G5, length: 0.25, volume: 0.25, kind: 'soft' },
    { at: 0.2, pitch: E5, length: 0.25, volume: 0.25, kind: 'soft' },
    { at: 0.4, pitch: C5, length: 0.5, volume: 0.25, kind: 'soft' },
  ],
};

const FINISHED: readonly Note[] = [
  { at: 0, pitch: C5, length: 0.5, volume: 0.15, kind: 'soft' },
  { at: 0, pitch: G5, length: 0.5, volume: 0.1, kind: 'soft' },
];

/** Only what helps to follow the game. Nothing is celebrated, and nothing is judged. */
const CLASSIC: Record<Sound, readonly Note[]> = {
  move: wood(0, 0.45),
  capture: [...wood(0, 0.5), ...wood(0.07, 0.35)],
  check: [
    ...wood(0, 0.45),
    { at: 0.09, pitch: 880, length: 0.18, volume: 0.15, kind: 'soft' as const },
  ],
  right: [],
  wrong: [],
  win: FINISHED,
  end: FINISHED,
};

export const SCORES: Record<Theme, Record<Sound, readonly Note[]>> = {
  playful: PLAYFUL,
  classic: CLASSIC,
};
