import { useEffect } from 'react';
import { PieceIcon } from '../board';
import type { Color, GameState } from '../game';
import { useI18n } from '../i18n';
import { OPPONENT_LEVELS, type OpponentLevel, opponentName } from '../opponents';
import { STARS_FOR_A_WIN, strongestOpen } from '../progress';
import { useAid } from '../settings';
import { play } from '../sound';
import { computerColor, type SavedGame } from '../store';
import { Confetti } from './Confetti';
import { Dialog } from './Dialog';
import { Icon } from './Icon';
import { OpponentPicture } from './OpponentPicture';
import type { Player } from './players';

interface ResultDialogProps {
  state: GameState;
  game: SavedGame;
  /** The player's other games, to see whether this one opened a new opponent. */
  otherGames: readonly SavedGame[];
  players: Record<'white' | 'black', Player>;
  /** Whose device this is, when the other player is somewhere else or the computer. */
  side?: Color | undefined;
  /** Missing when the player does not want reviews. */
  onReview?: (() => void) | undefined;
  onNewGame: () => void;
  onClose: () => void;
}

/** Announces how a game ended and what the player gained. */
export function ResultDialog(props: ResultDialogProps) {
  const { state, game, otherGames, players, side, onReview, onNewGame, onClose } = props;
  const { t } = useI18n();
  const unlocking = useAid('unlocking');
  const { status } = state;
  const winner = 'winner' in status ? status.winner : undefined;
  // Two people at one board celebrate together, whoever won.
  const won = winner !== undefined && (!side || side === winner);
  useEffect(() => play(won ? 'win' : 'end'), [won]);
  if (status.kind === 'playing') return null;

  const computer = computerColor(game);
  const beaten =
    computer && status.kind === 'checkmate' && status.winner !== computer
      ? game.opponentLevel
      : undefined;
  const next = OPPONENT_LEVELS.find((level) => level === (beaten ?? 0) + 1);
  const opened: OpponentLevel | undefined =
    unlocking && beaten && next && strongestOpen(otherGames) < next ? next : undefined;

  return (
    <>
      <Dialog
        title={
          status.kind === 'draw'
            ? t('result.draw')
            : t('result.player', { name: players[status.winner].name })
        }
        onClose={onClose}
        className="result"
      >
        <div className="result-pieces">
          {(status.kind === 'draw' ? (['white', 'black'] as const) : [status.winner]).map(
            (color) => (
              <PieceIcon key={color} color={color} piece="king" />
            ),
          )}
        </div>
        <p>
          {status.kind === 'draw'
            ? t(`result.${status.reason}`)
            : `${t(`result.${status.kind}`)}. ${t(`result.${status.winner}`)}`}
        </p>
        {beaten && (
          <p className="result-stars">
            <span aria-hidden="true">
              {Array.from({ length: STARS_FOR_A_WIN }, (_, index) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: they are all the same
                <span key={index}>★</span>
              ))}
            </span>
            <span className="visually-hidden">{t('stars.gained', { count: STARS_FOR_A_WIN })}</span>
          </p>
        )}
        {opened && (
          <p className="result-opened">
            <OpponentPicture level={opened} />
            <strong>{t('opponent.unlocked', { name: opponentName(t, opened) })}</strong>
          </p>
        )}
        {onReview && (
          <button type="button" className="button-with-icon" onClick={onReview}>
            <Icon name="review" />
            {t('review.title')}
          </button>
        )}
        <button type="button" className="button-primary" onClick={onNewGame}>
          {t('action.newGame')}
        </button>
      </Dialog>
      {won && <Confetti />}
    </>
  );
}
