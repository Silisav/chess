const BULB = 'M10 20c0-3-4-5-4-10a8 8 0 0 1 16 0c0 5-4 7-4 10ZM11 24h6';

const PATHS = {
  check: 'M6 15l5 5L22 8',
  undo: 'M9 7 4 12l5 5M4 12h10a6 6 0 0 1 0 12h-2',
  redo: 'M19 7l5 5-5 5M24 12H14a6 6 0 0 0 0 12h2',
  newGame: 'M14 5v18M5 14h18',
  install: 'M14 4v13M8 12l6 6 6-6M5 23h18',
  share: 'M14 17V4M9 8l5-5 5 5M9 12H6v12h16V12h-3',
  addToHome:
    'M8 4h12a4 4 0 0 1 4 4v12a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4ZM14 9v10M9 14h10',
  hint: BULB,
  review: 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM18 18l6 6M9 12l2 3 4-6',
  close: 'M6 6l16 16M22 6 6 22',
  back: 'M17 5l-9 9 9 9',
  forward: 'M11 5l9 9-9 9',
  lock: 'M7 13h14v10H7ZM10 13V9a4 4 0 0 1 8 0v4',
  streak: 'M14 4c1 5 7 7 7 13a7 7 0 0 1-14 0c0-3 2-4 2-7 2 1 3 2 3 4 2-2 3-6 2-10Z',
  settings:
    'M12.2 6.2L12.5 3.1L15.5 3.1L15.8 6.2L18.2 7.2L20.6 5.2L22.8 7.4L20.8 9.8L21.8 12.2L24.9 12.5L24.9 15.5L21.8 15.8L20.8 18.2L22.8 20.6L20.6 22.8L18.2 20.8L15.8 21.8L15.5 24.9L12.5 24.9L12.2 21.8L9.8 20.8L7.4 22.8L5.2 20.6L7.2 18.2L6.2 15.8L3.1 15.5L3.1 12.5L6.2 12.2L7.2 9.8L5.2 7.4L7.4 5.2L9.8 7.2ZM14 17.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z',
  react: 'M14 24a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM10.5 11v1.5M17.5 11v1.5M9 16.5c2 4 8 4 10 0',
  draw: 'M6 11h16M6 17h16',
  resign: 'M8 24V4h13l-4 5 4 5H8',
  trash: 'M5 8h18M11 8V5h6v3M7 8l1 15h12l1-15M12 12v7M16 12v7',
  player: 'M14 14a5 5 0 1 0 0-10 5 5 0 0 0 0 10ZM5 24c0-5 4-7 9-7s9 2 9 7',
  help: BULB,
  board: 'M5 5h18v18H5ZM14 5v18M5 14h18',
  parents: 'M14 4l9 4v6c0 5-4 8-9 10-5-2-9-5-9-10V8ZM10 14l3 3 5-6',
} as const;

/** Simple line icons drawn for this app. */
export function Icon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg className="icon" viewBox="0 0 28 28" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
