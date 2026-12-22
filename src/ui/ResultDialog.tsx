import { PieceIcon } from '../board';
import type { GameState } from '../game';
import { useI18n } from '../i18n';
import { OPPONENT_LEVELS, type OpponentLevel, opponentName } from '../opponents';
import { STARS_FOR_A_WIN, strongestOpen } from '../progress';
import { useAid } from '../settings';
import { computerColor, type SavedGame } from '../store';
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
  /** Missing when the player does not want reviews. */
  onReview?: (() => void) | undefined;
  onNewGame: () => void;
  onClose: () => void;
}

/** Announces how a game ended and what the player gained. */
export function ResultDialog(props: ResultDialogProps) {
  const { state, game, otherGames, players, onReview, onNewGame, onClose } = props;
  const { t } = useI18n();
  const unlocking = useAid('unlocking');
  const { status } = state;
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
        {(status.kind === 'draw' ? (['white', 'black'] as const) : [status.winner]).map((color) => (
          <PieceIcon key={color} color={color} piece="king" />
        ))}
      </div>
      <p>
        {status.kind === 'draw'
          ? t(`result.${status.reason}`)
          : `${t('result.checkmate')}. ${t(`result.${status.winner}`)}`}
      </p>
      {beaten && (
        <p className="result-stars">
          <span aria-hidden="true">{'★'.repeat(STARS_FOR_A_WIN)}</span>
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
      <div className="dialog-buttons">
        <button type="button" className="button-primary" onClick={onNewGame}>
          {t('action.newGame')}
        </button>
        <button type="button" onClick={onClose}>
          {t('action.close')}
        </button>
      </div>
    </Dialog>
  );
}
