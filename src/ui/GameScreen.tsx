import { useEffect, useState, useSyncExternalStore } from 'react';
import { Board } from '../board';
import { type Color, type GameSession, type GameState, opposite } from '../game';
import { useI18n } from '../i18n';
import { describeMove, describeStatus } from '../i18n/describe';
import { boardViewSetting, useAid, useSetting } from '../settings';
import { computerColor, type Profile, type SavedGame, saveGame, useGames } from '../store';
import { Icon } from './Icon';
import { Message } from './Message';
import { MoveList } from './MoveList';
import { NewGameDialog } from './NewGameDialog';
import { OpponentDialog } from './OpponentDialog';
import { PlayerBar } from './PlayerBar';
import { PromotionDialog } from './PromotionDialog';
import { findPlayers } from './players';
import { ResultDialog } from './ResultDialog';
import { TopBar } from './TopBar';
import { UnfinishedDialog } from './UnfinishedDialog';
import { useBoardMoves } from './useBoardMoves';
import { useCoach } from './useCoach';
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
  onReview: () => void;
}

/** A game between two people on one device, or against the computer. */
export function GameScreen(props: GameScreenProps) {
  const { game, session, profile, profiles, onHome, onNewGame, onReview } = props;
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
  const { status } = state;
  const playing = status.kind === 'playing';
  // Two people at one board help each other. A hint for one would be unfair to the other.
  const coach = useCoach(session, state, computer !== null && playing && state.turn !== computer);
  const hintsOn = useAid('hints') && computer !== null && playing;
  const reviewOn = useAid('review') && !playing;
  const moves = useBoardMoves(session, coach.play);
  const [open, setOpen] = useState<'newGame' | 'unfinished'>();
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
  function redo() {
    do session.redo();
    while (session.canRedo && session.getState().turn === computer);
  }

  const last = state.moves.at(-1);
  const warningText = coach.warning && t(`warning.${coach.warning.danger.kind}`);
  const { hint } = coach;
  const hinted = hint && state.pieces.get(hint.from);
  const spoken =
    warningText ??
    (hint && hinted
      ? t('hint.piece', { piece: t(`role.${hinted.role}`), square: hint.from }) +
        (hint.showTo ? ` – ${hint.to}` : '')
      : last && `${describeMove(t, last)}. ${describeStatus(t, state)}`);

  return (
    <main className="game">
      <h1 className="visually-hidden">{t('app.title')}</h1>
      <TopBar profile={profile} onBack={onHome}>
        <PlayerBar
          color={opposite(orientation)}
          player={players[opposite(orientation)]}
          state={state}
          upsideDown={facing}
        />
      </TopBar>
      <Board
        state={coach.shown}
        orientation={orientation}
        facing={facing}
        locked={state.turn === computer || coach.considering}
        revision={moves.revision}
        marked={coach.marked}
        attacked={coach.attacked}
        arrow={coach.arrow}
        onMove={moves.onMove}
      />
      {coach.warning ? (
        <Message color={orientation} tone="wrong">
          {warningText}
        </Message>
      ) : (
        <PlayerBar color={orientation} player={players[orientation]} state={state} />
      )}
      {coach.warning ? (
        <div className="next-step next-step-pair">
          <button type="button" className="button-primary" onClick={coach.takeBack}>
            {t('warning.takeBack')}
          </button>
          <button type="button" onClick={coach.warning.play}>
            {t('warning.play')}
          </button>
        </div>
      ) : (
        <div className="history">
          <MoveList moves={state.moves} />
          <button
            type="button"
            className="icon-button"
            aria-label={t('action.undo')}
            disabled={!canUndo}
            onClick={undo}
          >
            <Icon name="undo" />
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label={t('action.redo')}
            disabled={!session.canRedo}
            onClick={redo}
          >
            <Icon name="redo" />
          </button>
        </div>
      )}
      <div className="actions">
        {hintsOn && (
          <button
            type="button"
            disabled={state.turn === computer || coach.considering || coach.thinking}
            onClick={coach.askHint}
          >
            <Icon name="hint" />
            {t('action.hint')}
          </button>
        )}
        {reviewOn && (
          <button type="button" onClick={onReview}>
            <Icon name="review" />
            {t('action.review')}
          </button>
        )}
        <button type="button" onClick={() => setOpen(playing && last ? 'unfinished' : 'newGame')}>
          <Icon name="newGame" />
          {t('action.newGame')}
        </button>
      </div>
      <p className="visually-hidden" aria-live="polite" data-testid="announcement">
        {spoken}
      </p>

      {saveFailed && (
        <p className="game-problem" role="alert">
          {t('game.notSaved')}
        </p>
      )}

      {moves.promoting && (
        <PromotionDialog
          color={state.turn}
          upsideDown={facing && state.turn === 'black'}
          onChoose={moves.finishPromotion}
          onCancel={() => moves.finishPromotion()}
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
      {open === 'unfinished' && (
        <UnfinishedDialog
          versus={t('player.versus', { white: players.white.name, black: players.black.name })}
          onContinue={close}
          onNewGame={() => setOpen('newGame')}
          onClose={close}
        />
      )}
      {resultVisible && !open && (
        <ResultDialog
          state={state}
          game={game}
          otherGames={games.filter(({ id }) => id !== game.id)}
          players={players}
          onReview={reviewOn ? onReview : undefined}
          onNewGame={() => setOpen('newGame')}
          onClose={dismissResult}
        />
      )}
    </main>
  );
}
