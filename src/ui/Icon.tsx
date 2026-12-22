const PATHS = {
  undo: 'M9 7 4 12l5 5M4 12h10a6 6 0 0 1 0 12h-2',
  newGame: 'M14 5v18M5 14h18',
  language:
    'M14 4a10 10 0 1 0 0 20 10 10 0 0 0 0-20ZM4 14h20M14 4c-7 6-7 14 0 20M14 4c7 6 7 14 0 20',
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
