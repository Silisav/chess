import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { themeSetting, useSetting } from '../settings';

const COLORS = ['#e4572e', '#ffc53d', '#2a9d8f', '#3d6be0', '#c04ac9'];
const PIECES = 36;
/** The last piece has landed by then. */
const OVER_MS = 3500;

const between = (low: number, high: number) => low + Math.random() * (high - low);

const newPieces = () =>
  Array.from({ length: PIECES }, (_, id) => ({
    id,
    style: {
      '--color': COLORS[id % COLORS.length],
      '--from': `${((id + Math.random()) / PIECES) * 100}vw`,
      '--drift': `${between(-12, 12)}vw`,
      '--spin': `${between(-720, 720)}deg`,
      '--delay': `${between(0, 500)}ms`,
      '--time': `${between(1700, 2900)}ms`,
    } as CSSProperties,
  }));

/** Falls once over the whole screen. Only in the playful look, and never with less motion. */
export function Confetti() {
  const ref = useRef<HTMLDivElement>(null);
  const [pieces] = useState(newPieces);
  const [over, setOver] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  const playful = useSetting(themeSetting) === 'playful';

  // An open window covers everything else, except what opens after it in this way.
  useLayoutEffect(() => {
    if (!over && playful) ref.current?.showPopover?.();
  }, [over, playful]);
  useEffect(() => {
    const timer = setTimeout(() => setOver(true), OVER_MS);
    return () => clearTimeout(timer);
  }, []);

  if (over || !playful) return null;
  return (
    <div ref={ref} className="confetti" popover="manual" aria-hidden="true">
      {pieces.map(({ id, style }) => (
        <i key={id} style={style} />
      ))}
    </div>
  );
}
