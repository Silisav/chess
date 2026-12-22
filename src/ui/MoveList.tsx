import { useEffect, useRef } from 'react';
import { PieceIcon } from '../board';
import type { MoveRecord } from '../game';
import { useI18n } from '../i18n';
import { describeMove } from '../i18n/describe';

/**
 * A move in notation, with pictures in place of piece letters. The letters differ between
 * Greek, Italian and English; the pictures and square names do not.
 */
function Move({ move }: { move: MoveRecord }) {
  const { t } = useI18n();
  const [main = '', promotion] = move.san.replace(/^[KQRBN]/, '').split('=');
  const suffix = promotion?.replace(/^[QRBN]/, '');
  return (
    <span className="move">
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

export function MoveList({ moves }: { moves: readonly MoveRecord[] }) {
  const { t } = useI18n();
  const ref = useRef<HTMLElement>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll to the newest move
  useEffect(() => {
    ref.current?.scrollTo({ top: ref.current.scrollHeight });
  }, [moves]);

  const turns: MoveRecord[][] = [];
  for (let i = 0; i < moves.length; i += 2) turns.push(moves.slice(i, i + 2));

  return (
    // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling area must be reachable by keyboard
    <section ref={ref} className="moves" aria-label={t('moves.label')} tabIndex={0}>
      <ol>
        {turns.map((turn, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a turn is identified by its number
          <li key={index}>
            {turn.map((move) => (
              <Move key={move.color} move={move} />
            ))}
          </li>
        ))}
      </ol>
    </section>
  );
}
