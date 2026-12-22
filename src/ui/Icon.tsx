const PATHS = {
  undo: 'M9 7 4 12l5 5M4 12h10a6 6 0 0 1 0 12h-2',
  newGame: 'M14 5v18M5 14h18',
  home: 'M4 14 14 5l10 9M7 12v11h14V12',
  players:
    'M10 13a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM3 23c0-5 3-7 7-7s7 2 7 7M19 6a4 4 0 0 1 0 7M21 16c3 1 4 3 4 7',
  edit: 'm5 23 1-5L19 5l4 4L10 22ZM16 8l4 4',
  install: 'M14 4v13M8 12l6 6 6-6M5 23h18',
  share: 'M14 17V4M9 8l5-5 5 5M9 12H6v12h16V12h-3',
  addToHome:
    'M8 4h12a4 4 0 0 1 4 4v12a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4ZM14 9v10M9 14h10',
  hint: 'M10 20c0-3-4-5-4-10a8 8 0 0 1 16 0c0 5-4 7-4 10ZM11 24h6',
  review: 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM18 18l6 6M9 12l2 3 4-6',
  close: 'M6 6l16 16M22 6 6 22',
  back: 'M17 5l-9 9 9 9',
  forward: 'M11 5l9 9-9 9',
  lock: 'M7 13h14v10H7ZM10 13V9a4 4 0 0 1 8 0v4',
  streak: 'M14 4c1 5 7 7 7 13a7 7 0 0 1-14 0c0-3 2-4 2-7 2 1 3 2 3 4 2-2 3-6 2-10Z',
  themes: 'M5 5h7v7H5ZM16 5h7v7h-7ZM5 16h7v7H5ZM16 16h7v7h-7Z',
  settings: 'M4 8h9M19 8h5M4 20h5M15 20h9M16 5v6M12 17v6',
} as const;

/** Simple line icons drawn for this app. */
export function Icon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg className="icon" viewBox="0 0 28 28" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
