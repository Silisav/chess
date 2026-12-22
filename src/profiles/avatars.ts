/**
 * The pictures players choose from. Only the name is saved, so the artwork can change
 * later. These are drawn by the device itself, so they need no files and work offline.
 */
export const AVATARS = {
  fox: '🦊',
  panda: '🐼',
  lion: '🦁',
  frog: '🐸',
  octopus: '🐙',
  unicorn: '🦄',
  tiger: '🐯',
  koala: '🐨',
  rabbit: '🐰',
  turtle: '🐢',
  owl: '🦉',
  dolphin: '🐬',
} as const;

export type AvatarName = keyof typeof AVATARS;
export const AVATAR_NAMES = Object.keys(AVATARS) as AvatarName[];
