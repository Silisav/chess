import { type ReactNode, useEffect } from 'react';
import { Board, type BoardArrow } from '../board';
import type { Color, GameSession, GameState, PromotionRole, Square } from '../game';
import { useI18n } from '../i18n';
import { play } from '../sound';
import type { Profile } from '../store';
import { Confetti } from './Confetti';
import { Message } from './Message';
import { PromotionDialog } from './PromotionDialog';
import { Screen } from './Screen';
import { TopBar } from './TopBar';
import { useBoardMoves } from './useBoardMoves';

/**
 * `watch`: the opponent is about to move. `play`: the player's turn. `wrong`: their move
 * and the reply to it are on the board. `solved` or `shown`: it is over.
 */
export type ExercisePhase = 'watch' | 'play' | 'wrong' | 'solved' | 'shown';

const TONES = { play: 'play', wrong: 'wrong', solved: 'right' } as const;

interface ExerciseScreenProps {
  /** For tests: which puzzle or move this is. */
  id: string;
  profile: Profile;
  title: string;
  picture?: ReactNode;
  name: string;
  status: ReactNode;
  session: GameSession;
  state: GameState;
  color: Color;
  phase: ExercisePhase;
  message: string;
  /** What screen readers say before the message. */
  spoken?: string | undefined;
  stars?: number;
  arrow?: BoardArrow | undefined;
  nextLabel: string;
  onAnswer: (from: Square, to: Square, promotion?: PromotionRole) => boolean;
  onShow: () => void;
  onTryAgain: () => void;
  onNext: () => void;
  onBack: () => void;
  children?: ReactNode;
}

/** One position with a move to find: a puzzle, or a mistake from the player's own game. */
export function ExerciseScreen(props: ExerciseScreenProps) {
  const { session, state, color, phase, message, spoken } = props;
  const { t } = useI18n();
  const moves = useBoardMoves(session, props.onAnswer);
  useEffect(() => {
    if (phase === 'solved') play('right');
    if (phase === 'wrong') play('wrong');
  }, [phase]);
  return (
    <Screen className="game" data-puzzle={props.id} data-phase={phase}>
      <h1 className="visually-hidden">{props.title}</h1>
      <TopBar profile={props.profile} onBack={props.onBack}>
        <div className="player">
          {props.picture}
          <span className="player-name">{props.name}</span>
          <span className="player-status">{props.status}</span>
        </div>
      </TopBar>
      <Board
        state={state}
        orientation={color}
        facing={false}
        locked={phase !== 'play'}
        revision={moves.revision}
        arrow={props.arrow}
        onMove={moves.onMove}
      />
      <Message
        color={color}
        tone={phase in TONES ? TONES[phase as keyof typeof TONES] : undefined}
        stars={props.stars ?? 0}
      >
        {message}
      </Message>
      <div className="next-step">
        {(phase === 'watch' || phase === 'play') && (
          <button type="button" disabled={phase === 'watch'} onClick={props.onShow}>
            {t('puzzles.showSolution')}
          </button>
        )}
        {phase === 'wrong' && (
          <button type="button" className="button-primary" onClick={props.onTryAgain}>
            {t('puzzles.tryAgain')}
          </button>
        )}
        {(phase === 'solved' || phase === 'shown') && (
          <button type="button" className="button-primary" onClick={props.onNext}>
            {props.nextLabel}
          </button>
        )}
      </div>
      <p className="visually-hidden" aria-live="polite" data-testid="announcement">
        {spoken && `${spoken}. `}
        {message}
      </p>
      {phase === 'solved' && <Confetti />}
      {props.children}
      {moves.promoting && (
        <PromotionDialog
          color={color}
          upsideDown={false}
          onChoose={moves.finishPromotion}
          onCancel={() => moves.finishPromotion()}
        />
      )}
    </Screen>
  );
}
