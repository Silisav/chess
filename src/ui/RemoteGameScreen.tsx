import { useMemo, useState } from 'react';
import { Board } from '../board';
import {
  type Color,
  type GameState,
  opposite,
  type PromotionRole,
  GameSession as Session,
  type Square,
} from '../game';
import { useI18n } from '../i18n';
import { describeMove, describeStatus } from '../i18n/describe';
import { act, type Match, mayOfferDraw, type Reaction, RemoteError, useOnline } from '../remote';
import { useAid } from '../settings';
import { openMatch, type Profile, sideOf, toGame, useGames } from '../store';
import { ChallengeDialog } from './ChallengeDialog';
import { ConfirmDialog } from './ConfirmDialog';
import { Icon } from './Icon';
import { Message } from './Message';
import { MoveList } from './MoveList';
import { PlayerBar } from './PlayerBar';
import { PromotionDialog } from './PromotionDialog';
import { ReactionDialog } from './ReactionDialog';
import { ResultDialog } from './ResultDialog';
import { Screen } from './Screen';
import { TopBar } from './TopBar';
import { useBoardMoves } from './useBoardMoves';
import { useResult } from './useResult';

/** A move that is on this board only, until the player is sure and the server has it. */
interface Draft {
  /** The position it was made in. Once that changes, the draft is over. */
  state: GameState;
  preview: GameState;
  move: string;
  to: Square;
  /** When it was made, because a double tap is not an answer. */
  at: number;
  sending: boolean;
  failed: boolean;
}

const DOUBLE_TAP_MS = 400;

interface RemoteGameScreenProps {
  match: Match;
  profile: Profile;
  profiles: readonly Profile[];
  onHome: () => void;
  onReview: () => void;
  /** After inviting the same player again. */
  onInvited: (matchId: string) => void;
}

/** A game against someone on another device. The server has the last word on every move. */
export function RemoteGameScreen(props: RemoteGameScreenProps) {
  const { match, profile, profiles, onHome, onReview, onInvited } = props;
  const { t } = useI18n();
  const online = useOnline();
  // Only what changes the position may redraw the board, and not a reaction, for example.
  const played = `${match.moves.length} ${match.result}`;
  // biome-ignore lint/correctness/useExhaustiveDependencies: moves are only ever added
  const session = useMemo(() => openMatch(match), [match.id, played]);
  const state = session.getState();
  const side: Color = sideOf(match, profile.id) ?? 'white';
  const other = opposite(side);
  const opponent = match[other];
  const playing = match.state === 'playing';

  const [anyDraft, setDraft] = useState<Draft>();
  const draft = anyDraft?.state === state ? anyDraft : undefined;
  const asking = draft !== undefined && !draft.sending;
  const [picked, setPicked] = useState<Square>();
  const [open, setOpen] = useState<'react' | 'draw' | 'resign' | 'newGame'>();
  const close = () => setOpen(undefined);
  const [resultVisible, dismissResult] = useResult(state);
  const games = useGames(profile.id) ?? [];
  const reviewOn = useAid('review') && !playing && state.moves.length > 0;

  function propose(from: Square, to: Square, promotion?: PromotionRole): boolean {
    const next = Session.fromUci(match.moves);
    if (!next.move(from, to, promotion)) return false;
    const move = next.toUci().at(-1) ?? '';
    setDraft({
      state,
      preview: next.getState(),
      move,
      to,
      at: performance.now(),
      sending: false,
      failed: false,
    });
    setPicked(undefined);
    return true;
  }
  const moves = useBoardMoves(session, propose);

  function takeBack(instead?: Square) {
    setDraft(undefined);
    setPicked(instead);
  }

  /** The same piece again means yes. Another one is the piece to move instead. */
  function answer(tapped: Square) {
    if (!draft || performance.now() - draft.at < DOUBLE_TAP_MS) return;
    if (tapped !== draft.to) takeBack(tapped);
    else if (online) void send();
  }

  async function send() {
    if (!draft) return;
    setDraft({ ...draft, sending: true, failed: false });
    try {
      const { length: number } = match.moves;
      await act(match.id, profile.id, { type: 'move', move: draft.move, number });
    } catch (error) {
      const changed = error instanceof RemoteError && error.problem === 'changed';
      setDraft(changed ? undefined : { ...draft, sending: false, failed: true });
    }
  }

  /** Everything but a move. When it does not work, the screen shows how things are anyway. */
  function say(action: Exclude<Parameters<typeof act>[2], { type: 'move' }>) {
    close();
    act(match.id, profile.id, action).catch(() => {});
  }

  const shown = draft?.preview ?? state;
  const last = state.moves.at(-1);
  const offered = playing && !asking && match.drawOffer === other;
  const offeredText = t('match.drawOffered', { name: opponent.name });
  const confirmText = t(draft?.failed ? 'match.notSent' : 'match.confirm');
  const reactionOf = (color: Color): Reaction | undefined => {
    const reaction = match.reactions[color];
    // It is about the last move, so it goes away as the game goes on.
    return reaction && match.moves.length - reaction.ply < 2 ? reaction.emoji : undefined;
  };
  const statusOf = () => {
    if (!playing) return undefined;
    if (match.drawOffer === side) return t('match.drawSent');
    return shown.turn === side && !shown.check ? t('match.yourTurn') : undefined;
  };
  const reaction = reactionOf(other);
  const news = asking
    ? confirmText
    : offered
      ? offeredText
      : playing && !online
        ? t('match.offline')
        : undefined;
  const spoken = [
    news,
    !asking && last && `${describeMove(t, last)}. ${describeStatus(t, state)}`,
    reaction && `${opponent.name}: ${reaction}`,
  ].filter(Boolean);

  const answers = (
    <>
      <button
        type="button"
        className="button-primary button-with-icon"
        disabled={!online}
        onClick={() => void send()}
      >
        <Icon name="check" />
        {t('match.send')}
      </button>
      <button type="button" onClick={() => takeBack()}>
        {t('warning.takeBack')}
      </button>
    </>
  );

  return (
    <Screen className="game" data-sending={draft?.sending ?? false}>
      <h1 className="visually-hidden">{t('app.title')}</h1>
      <TopBar profile={profile} onBack={onHome}>
        {/* It is not their turn until the move is sent. */}
        <PlayerBar
          color={other}
          player={opponent}
          state={asking ? undefined : shown}
          reaction={reaction}
        />
      </TopBar>
      <Board
        state={shown}
        orientation={side}
        facing={false}
        locked={!playing || !online || draft !== undefined || state.turn !== side}
        revision={moves.revision}
        onMove={moves.onMove}
        question={asking ? { square: draft.to, onAnswer: answer } : undefined}
        picked={picked}
      />
      {asking && !draft.failed ? (
        <div className="player confirm">{answers}</div>
      ) : news ? (
        <Message color={side} tone={draft?.failed ? 'wrong' : offered ? 'play' : undefined}>
          {news}
        </Message>
      ) : (
        <PlayerBar
          color={side}
          player={match[side]}
          state={shown}
          status={statusOf()}
          reaction={reactionOf(side)}
        />
      )}
      {draft?.failed && !draft.sending && <div className="next-step next-step-pair">{answers}</div>}
      {offered && (
        <div className="next-step next-step-pair">
          <button type="button" disabled={!online} onClick={() => say({ type: 'acceptDraw' })}>
            {t('dialog.yes')}
          </button>
          <button type="button" disabled={!online} onClick={() => say({ type: 'declineDraw' })}>
            {t('dialog.no')}
          </button>
        </div>
      )}
      {!draft?.failed && !offered && <MoveList moves={state.moves} />}
      <div className="actions">
        <button type="button" disabled={!online} onClick={() => setOpen('react')}>
          <Icon name="react" />
          {t('match.react')}
        </button>
        {playing && (
          <>
            <button
              type="button"
              disabled={!online || match.drawOffer !== null || !mayOfferDraw(match, side)}
              onClick={() => setOpen('draw')}
            >
              <Icon name="draw" />
              {t('match.draw')}
            </button>
            <button type="button" disabled={!online} onClick={() => setOpen('resign')}>
              <Icon name="resign" />
              {t('match.resign')}
            </button>
          </>
        )}
        {reviewOn && (
          <button type="button" onClick={onReview}>
            <Icon name="review" />
            {t('action.review')}
          </button>
        )}
        {!playing && (
          <button type="button" disabled={!online} onClick={() => setOpen('newGame')}>
            <Icon name="newGame" />
            {t('action.newGame')}
          </button>
        )}
      </div>
      <p className="visually-hidden" aria-live="polite" data-testid="announcement">
        {spoken.join(' ')}
      </p>

      {moves.promoting && (
        <PromotionDialog
          color={side}
          upsideDown={false}
          onChoose={moves.finishPromotion}
          onCancel={() => moves.finishPromotion()}
        />
      )}
      {open === 'react' && (
        <ReactionDialog onChoose={(emoji) => say({ type: 'react', emoji })} onClose={close} />
      )}
      {open === 'draw' && playing && (
        <ConfirmDialog
          title={t('match.drawQuestion')}
          onNo={close}
          onYes={() => say({ type: 'offerDraw' })}
        >
          {t('match.drawHelp', { name: opponent.name })}
        </ConfirmDialog>
      )}
      {open === 'resign' && playing && (
        <ConfirmDialog
          title={t('match.resignQuestion')}
          onNo={close}
          onYes={() => say({ type: 'resign' })}
        >
          {t('match.resignHelp', { name: opponent.name })}
        </ConfirmDialog>
      )}
      {open === 'newGame' && (
        <ChallengeDialog
          profile={profile}
          profiles={profiles}
          previous={{ opponentId: opponent.id, color: other }}
          onSent={onInvited}
          onClose={close}
        />
      )}
      {resultVisible && !open && (
        <ResultDialog
          state={state}
          game={toGame(match)}
          otherGames={games}
          players={match}
          side={side}
          onReview={reviewOn ? onReview : undefined}
          onNewGame={() => setOpen('newGame')}
          onClose={dismissResult}
        />
      )}
    </Screen>
  );
}
