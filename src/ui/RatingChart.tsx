import { type PointerEvent, useState } from 'react';
import { useI18n } from '../i18n';

/** Drawn in these units and stretched to fit. Lines keep their width. */
const WIDTH = 100;
const HEIGHT = 40;

/** Round numbers a little beyond the lowest and highest rating. */
function scale(history: readonly number[]) {
  const low = Math.floor(Math.min(...history) / 100) * 100;
  const high = Math.max(low + 100, Math.ceil(Math.max(...history) / 100) * 100);
  const step = Math.ceil((high - low) / 400) * 100;
  const lines = Array.from(
    { length: Math.floor((high - low) / step) + 1 },
    (_, i) => low + i * step,
  );
  return { low, high, lines };
}

interface RatingChartProps {
  /** The rating at the start and after every puzzle. */
  history: readonly number[];
  /** When the first and the last puzzle were tried. */
  dates: readonly [first: string, last: string];
}

/** How the puzzle rating changed. Point at the line to read a value. */
export function RatingChart({ history, dates }: RatingChartProps) {
  const { t } = useI18n();
  const [pointed, setPointed] = useState<number>();
  const end = history.length - 1;
  const at = pointed ?? end;
  const { low, high, lines } = scale(history);
  const x = (index: number) => (index / end) * WIDTH;
  const y = (rating: number) => HEIGHT - ((rating - low) / (high - low)) * HEIGHT;
  const value = history[at] ?? 0;

  function point(event: PointerEvent) {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const share = Math.min(1, Math.max(0, (event.clientX - left) / width));
    setPointed(Math.round(share * end));
  }

  return (
    <figure className="chart">
      <figcaption>
        {pointed === undefined || pointed === 0
          ? t('puzzles.rating', { rating: value })
          : t('progress.ratingAt', { number: pointed, rating: value })}
      </figcaption>
      <div className="chart-area">
        {lines.map((rating) => (
          <span
            key={rating}
            className="chart-line"
            style={{ top: `${(y(rating) / HEIGHT) * 100}%` }}
          >
            {rating}
          </span>
        ))}
        <div
          className="chart-plot"
          role="img"
          aria-label={t('progress.ratingRange', {
            from: history[0] ?? 0,
            to: history[end] ?? 0,
            count: end,
          })}
          onPointerDown={point}
          onPointerMove={point}
          onPointerLeave={() => setPointed(undefined)}
        >
          <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
            <polyline points={history.map((rating, i) => `${x(i)},${y(rating)}`).join(' ')} />
          </svg>
          <span
            className="chart-dot"
            style={{ left: `${x(at)}%`, top: `${(y(value) / HEIGHT) * 100}%` }}
          />
        </div>
      </div>
      <div className="chart-dates">
        <span>{dates[0]}</span>
        {dates[1] !== dates[0] && <span>{dates[1]}</span>}
      </div>
    </figure>
  );
}
