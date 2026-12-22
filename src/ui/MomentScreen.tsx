import { useState, useSyncExternalStore } from 'react';
import type { Moment } from '../coach';
import { GameSession, type PromotionRole, type Square } from '../game';
import { type MessageKey, useI18n } from '../i18n';
import { describeMove } from '../i18n/describe';
import { type ExercisePhase, ExerciseScreen } from './ExerciseScreen';
import { Icon } from './Icon';
import { useOpponentReply } from './useOpponentReply';

const MESSAGES: Record<ExercisePhase, MessageKey> = {
  watch: 'review.find',
  play: 'review.find',
  wrong: 'puzzles.wrong',
  solved: 'puzzles.solved',
  shown: 'puzzles.shown',
};

interface MomentScreenProps {
  /** The whole game, in the engine's notation. */
  moves: readonly string[];
  moment: Moment;
  /** Such as "Move 12". */
  name: string;
  /** Such as "1 / 3". */
  position: string;
  onSolved: () => void;
  onNext: () => void;
  onClose: () => void;
}

/** One mistake from the player's own game. An arrow shows it until they try another move. */
export function MomentScreen(props: MomentScreenProps) {
  const { moves, moment, name, position, onSolved, onNext, onClose } = props;
  const { t } = useI18n();
  const [session] = useState(() => GameSession.fromUci(moves.slice(0, moment.ply)));
  const state = useSyncExternalStore(session.subscribe, session.getState);
  const [phase, setPhase] = useState<ExercisePhase>('play');
  const [mistake] = useState(
    () => GameSession.fromUci(moves.slice(0, moment.ply + 1)).getState().moves[moment.ply],
  );
  useOpponentReply(session, state, phase === 'wrong' && state.turn !== moment.color);

  function answer(from: Square, to: Square, promotion?: PromotionRole): boolean {
    if (!session.move(from, to, promotion)) return false;
    const move = session.toUci().at(-1) ?? '';
    // There can be more than one checkmate, and every one of them is right.
    const right = moment.accepted.includes(move) || session.getState().status.kind === 'checkmate';
    setPhase(right ? 'solved' : 'wrong');
    if (right) onSolved();
    return true;
  }

  function takeBack() {
    while (session.getState().moves.length > moment.ply) session.undo();
    setPhase('play');
  }

  const last = state.moves.at(-1);
  const spoken =
    phase === 'play'
      ? mistake && t('review.played', { move: describeMove(t, mistake) })
      : last && describeMove(t, last);

  return (
    <ExerciseScreen
      id={`move-${moment.ply}`}
      title={t('review.title')}
      picture={<Icon name="review" />}
      name={name}
      status={position}
      session={session}
      state={state}
      color={moment.color}
      phase={phase}
      message={t(MESSAGES[phase])}
      spoken={spoken}
      arrow={phase === 'play' && mistake ? { ...mistake, kind: 'played' } : undefined}
      nextLabel={t('review.next')}
      onAnswer={answer}
      onShow={() => {
        session.moveUci(moment.best);
        setPhase('shown');
      }}
      onTryAgain={takeBack}
      onNext={onNext}
      actions={
        <button type="button" onClick={onClose}>
          <Icon name="close" />
          {t('action.close')}
        </button>
      }
    />
  );
}
