import { useEffect, useState, useSyncExternalStore } from 'react';
import { Board, PieceIcon } from '../board';
import {
  type Color,
  type GameSession,
  type GameState,
  opposite,
  type PromotionRole,
  type Square,
} from '../game';
import { useI18n } from '../i18n';
import { describeMove, describeStatus } from '../i18n/describe';
import { boardViewSetting, useSetting } from '../settings';
import { computerColor, type Profile, type SavedGame, saveGame, useGames } from '../store';
import { Dialog } from './Dialog';
import { Icon } from './Icon';
import { MoveList } from './MoveList';
import { NewGameDialog } from './NewGameDialog';
import { OpponentDialog } from './OpponentDialog';
import { PlayerBar } from './PlayerBar';
import { PromotionDialog } from './PromotionDialog';
import { findPlayers } from './players';
import { SettingsDialog } from './SettingsDialog';
import { useComputerPlayer } from './useComputerPlayer';

/** Leaves time to see the move before the board turns or the result covers it. */
const AFTER_MOVE_MS = 700;

/** Which colour sits at the bottom. Against the computer, that is always the player. */
function useOrientation(state: GameState, computer: Color | null): Color {
  const turning = useSetting(boardViewSetting) === 'turning';
  const [turned, setTurned] = useState<Color>(state.turn);
  useEffect(() => {
    if (state.status.kind !== 'playing') return;
    const timer = setTimeout(() => setTurned(state.turn), AFTER_MOVE_MS);
    return () => clearTimeout(timer);
  }, [state]);
  if (computer) return opposite(computer);
  return turning ? turned : 'white';
}

/**
 * True shortly after the game ends, until dismissed or the position changes. Opening a
 * game that had already finished does not announce it again.
 */
function useResult(state: GameState): [visible: boolean, dismiss: () => void] {
  const [opened] = useState(state);
  const [shownFor, setShownFor] = useState<GameState>();
  useEffect(() => {
    if (state.status.kind === 'playing' || state === opened) return;
    const timer = setTimeout(() => setShownFor(state), AFTER_MOVE_MS);
    return () => clearTimeout(timer);
  }, [state, opened]);
  return [shownFor === state, () => setShownFor(undefined)];
}

interface GameScreenProps {
  game: SavedGame;
  session: GameSession;
  profile: Profile;
  profiles: readonly Profile[];
  onHome: () => void;
  onNewGame: (gameId: string) => void;
}

/** A game between two people on one device, or against the computer. */
export function GameScreen(props: GameScreenProps) {
  const { game, session, profile, profiles, onHome, onNewGame } = props;
  const { t } = useI18n();
  const state = useSyncExternalStore(session.subscribe, session.getState);
  const computer = computerColor(game);
  const facing = useSetting(boardViewSetting) === 'facing' && !computer;
  const orientation = useOrientation(state, computer);
  const opponent = useComputerPlayer(session, state, {
    color: computer,
    level: game.opponentLevel ?? 1,
  });
  const games = useGames(profile.id) ?? [];
  const [resultVisible, dismissResult] = useResult(state);
  const [promotion, setPromotion] = useState<{ from: Square; to: Square }>();
  const [revision, setRevision] = useState(0);
  const [open, setOpen] = useState<'newGame' | 'settings'>();
  const close = () => setOpen(undefined);
  const [saveFailed, setSaveFailed] = useState(false);
  const players = findPlayers(game, profiles, t);

  useEffect(
    () =>
      session.subscribe(() => {
        saveGame(game.id, session).then(
          () => setSaveFailed(false),
          () => setSaveFailed(true),
        );
      }),
    [session, game.id],
  );

  // Against the computer, its reply goes too, so that it is the player's turn again.
  const canUndo = state.moves.some(({ color }) => color !== computer);
  function undo() {
    do session.undo();
    while (session.getState().turn === computer);
  }

  function play(from: Square, to: Square) {
    if (session.needsPromotion(from, to)) setPromotion({ from, to });
    else if (!session.move(from, to)) setRevision((value) => value + 1);
  }

  function finishPromotion(role?: PromotionRole) {
    if (promotion && role) session.move(promotion.from, promotion.to, role);
    else setRevision((value) => value + 1);
    setPromotion(undefined);
  }

  const last = state.moves.at(-1);
  const { status } = state;

  return (
    <main className="game">
      <h1 className="visually-hidden">{t('app.title')}</h1>
      <PlayerBar
        color={opposite(orientation)}
        player={players[opposite(orientation)]}
        state={state}
        upsideDown={facing}
      />
      <Board
        state={state}
        orientation={orientation}
        facing={facing}
        locked={state.turn === computer}
        revision={revision}
        onMove={play}
      />
      <PlayerBar color={orientation} player={players[orientation]} state={state} />
      <MoveList moves={state.moves} />
      <div className="actions">
        <button type="button" disabled={!canUndo} onClick={undo}>
          <Icon name="undo" />
          {t('action.undo')}
        </button>
        <button type="button" onClick={() => setOpen('newGame')}>
          <Icon name="newGame" />
          {t('action.newGame')}
        </button>
        <button type="button" onClick={onHome}>
          <Icon name="home" />
          {t('action.home')}
        </button>
        <button type="button" onClick={() => setOpen('settings')}>
          <Icon name="settings" />
          {t('action.settings')}
        </button>
      </div>
      <p className="visually-hidden" aria-live="polite" data-testid="announcement">
        {last && `${describeMove(t, last)}. ${describeStatus(t, state)}`}
      </p>

      {saveFailed && (
        <p className="game-problem" role="alert">
          {t('game.notSaved')}
        </p>
      )}

      {promotion && (
        <PromotionDialog
          color={state.turn}
          upsideDown={facing && state.turn === 'black'}
          onChoose={finishPromotion}
          onCancel={() => finishPromotion()}
        />
      )}
      {opponent.failed && (
        <div className="game-problem" role="alert">
          {t('opponent.failed')}
          <button type="button" onClick={opponent.retry}>
            {t('opponent.retry')}
          </button>
        </div>
      )}

      {open === 'newGame' && computer && (
        <OpponentDialog profileId={profile.id} games={games} onStart={onNewGame} onClose={close} />
      )}
      {open === 'newGame' && !computer && (
        <NewGameDialog
          profile={profile}
          profiles={profiles}
          previous={game}
          onStart={onNewGame}
          onClose={close}
        />
      )}
      {open === 'settings' && <SettingsDialog onClose={close} />}
      {resultVisible && status.kind !== 'playing' && !open && (
        <Dialog
          title={
            status.kind === 'draw'
              ? t('result.draw')
              : t('result.player', { name: players[status.winner].name })
          }
          onClose={dismissResult}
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
              : `${t('result.checkmate')}. ${t(`result.${status.winner}`)}`}
          </p>
          <div className="dialog-buttons">
            <button type="button" className="button-primary" onClick={() => setOpen('newGame')}>
              {t('action.newGame')}
            </button>
            <button type="button" onClick={dismissResult}>
              {t('action.close')}
            </button>
          </div>
        </Dialog>
      )}
    </main>
  );
}
