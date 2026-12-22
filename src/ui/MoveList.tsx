import { useEffect, useRef } from 'react';
import { PieceIcon } from '../board';
import type { MoveRecord } from '../game';
import { useI18n } from '../i18n';
import { describeMove } from '../i18n/describe';

/**
 * A move in notation, with pictures in place of piece letters. The letters differ between
 * Greek, Italian and English; the pictures and square names do not.
 */
function Move({ move, current, marked }: { move: MoveRecord; current: boolean; marked: boolean }) {
  const { t } = useI18n();
  const [main = '', promotion] = move.san.replace(/^[KQRBN]/, '').split('=');
  const suffix = promotion?.replace(/^[QRBN]/, '');
  return (
    <span className="move" data-current={current} data-marked={marked}>
      <span aria-hidden="true">
        {move.role !== 'pawn' && !move.castle && <PieceIcon color={move.color} piece={move.role} />}
        {main}
        {move.promotion && (
          <>
            =<PieceIcon color={move.color} piece={move.promotion} />
            {suffix}
          </>
        )}
      </span>
      <span className="visually-hidden">{describeMove(t, move)}</span>
    </span>
  );
}

interface MoveListProps {
  moves: readonly MoveRecord[];
  /** When looking back: how many of the moves are on the board. */
  current?: number;
  /** Moves worth a second look, by how many were played before them. */
  marked?: ReadonlySet<number>;
}

export function MoveList({ moves, current, marked }: MoveListProps) {
  const { t } = useI18n();
  const ref = useRef<HTMLElement>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll to the newest move
  useEffect(() => {
    const list = ref.current;
    if (!list) return;
    const shown = list.querySelector<HTMLElement>('[data-current="true"]');
    const middle = shown ? shown.offsetTop - list.clientHeight / 2 : 0;
    list.scrollTo({ top: current === undefined ? list.scrollHeight : middle });
  }, [moves, current]);

  const turns: MoveRecord[][] = [];
  for (let i = 0; i < moves.length; i += 2) turns.push(moves.slice(i, i + 2));

  return (
    // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling area must be reachable by keyboard
    <section ref={ref} className="moves" aria-label={t('moves.label')} tabIndex={0}>
      {moves.length === 0 && <p className="moves-empty">{t('moves.empty')}</p>}
      <ol>
        {turns.map((turn, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a turn is identified by its number
          <li key={index}>
            {turn.map((move, side) => (
              <Move
                key={move.color}
                move={move}
                current={index * 2 + side + 1 === current}
                marked={marked?.has(index * 2 + side) ?? false}
              />
            ))}
          </li>
        ))}
      </ol>
    </section>
  );
}
