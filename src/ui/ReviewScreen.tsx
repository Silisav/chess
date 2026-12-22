import { useMemo, useState } from 'react';
import { Board } from '../board';
import { type Color, type GameSession, opposite, GameSession as Session } from '../game';
import { useI18n } from '../i18n';
import { describeMove } from '../i18n/describe';
import type { Profile, SavedGame } from '../store';
import { Icon } from './Icon';
import { Message } from './Message';
import { MomentScreen } from './MomentScreen';
import { MoveList } from './MoveList';
import { PlayerBar } from './PlayerBar';
import { findPlayers } from './players';
import { Screen } from './Screen';
import { TopBar } from './TopBar';
import { useReview } from './useReview';

interface ReviewScreenProps {
  game: SavedGame;
  session: GameSession;
  profile: Profile;
  profiles: readonly Profile[];
  onClose: () => void;
}

/** Goes back through a finished game, with the few moves that could have been better. */
export function ReviewScreen({ game, session, profile, profiles, onClose }: ReviewScreenProps) {
  const { t } = useI18n();
  const [{ moves, result, early, records }] = useState(() => {
    const state = session.getState();
    const { status } = state;
    return {
      moves: session.toUci(),
      result: state.result,
      early: status.kind === 'resigned' || (status.kind === 'draw' && status.reason === 'agreed'),
      records: state.moves,
    };
  });
  // Someone who only watched, such as two guests' host, sees the mistakes of both sides.
  const [colors] = useState<readonly Color[]>(() => {
    if (game.whiteProfileId === profile.id) return ['white'];
    if (game.blackProfileId === profile.id) return ['black'];
    return ['white', 'black'];
  });
  const color = colors[0] ?? 'white';
  const { review, retry } = useReview(moves, result, early, colors);
  const moments = review.kind === 'done' ? review.moments : [];

  const [ply, setPly] = useState(0);
  const [open, setOpen] = useState<number>();
  const [solved, setSolved] = useState<ReadonlySet<number>>(new Set());
  const state = useMemo(() => Session.fromUci(moves.slice(0, ply)).getState(), [moves, ply]);
  const players = findPlayers(game, profiles, t);
  const nameOf = (at: number) => t('review.move', { number: Math.floor(at / 2) + 1 });

  const moment = open === undefined ? undefined : moments[open];
  if (moment && open !== undefined) {
    return (
      <MomentScreen
        key={moment.ply}
        profile={profile}
        moves={moves}
        moment={moment}
        name={nameOf(moment.ply)}
        position={`${open + 1} / ${moments.length}`}
        onSolved={() => setSolved(new Set([...solved, moment.ply]))}
        onNext={() => setOpen(open + 1 < moments.length ? open + 1 : undefined)}
        onClose={() => setOpen(undefined)}
      />
    );
  }

  const allSolved = moments.length > 0 && moments.every((each) => solved.has(each.ply));
  const message = {
    looking: () => t('review.looking', { percent: review.kind === 'looking' ? review.percent : 0 }),
    failed: () => t('review.failed'),
    done: () => {
      if (moments.length === 0) return t('review.none');
      return t(allSolved ? 'puzzles.solved' : 'review.choose');
    },
  }[review.kind]();
  const good = review.kind === 'done' && (moments.length === 0 || allSolved);
  const last = state.moves.at(-1);
  const firstUnsolved = moments.findIndex((each) => !solved.has(each.ply));

  return (
    <Screen className="game" data-ply={ply} data-review={review.kind}>
      <h1 className="visually-hidden">{t('review.title')}</h1>
      <TopBar profile={profile} onBack={onClose}>
        <PlayerBar color={opposite(color)} player={players[opposite(color)]} />
      </TopBar>
      <Board
        state={state}
        orientation={color}
        facing={false}
        locked
        revision={0}
        onMove={() => {}}
      />
      <Message color={color} tone={good ? 'right' : moments.length > 0 ? 'play' : undefined}>
        {message}
      </Message>
      <div className="review-panel">
        <MoveList moves={records} current={ply} marked={new Set(moments.map((each) => each.ply))} />
        {review.kind === 'looking' && (
          <progress value={review.percent} max={100} aria-label={t('review.title')} />
        )}
        {review.kind === 'failed' && (
          <button type="button" className="button-primary" onClick={retry}>
            {t('opponent.retry')}
          </button>
        )}
        {moments.length > 0 && (
          <div className="moments">
            {moments.map((each, index) => {
              const name = nameOf(each.ply);
              const done = solved.has(each.ply);
              return (
                <button
                  key={each.ply}
                  type="button"
                  className={index === firstUnsolved ? 'button-primary' : undefined}
                  aria-label={done ? t('review.solved', { move: name }) : name}
                  onClick={() => setOpen(index)}
                >
                  {name}
                  {done && ' ✓'}
                </button>
              );
            })}
          </div>
        )}
      </div>
      <div className="actions">
        <button type="button" disabled={ply === 0} onClick={() => setPly(ply - 1)}>
          <Icon name="back" />
          {t('review.earlier')}
        </button>
        <button type="button" disabled={ply === moves.length} onClick={() => setPly(ply + 1)}>
          <Icon name="forward" />
          {t('review.later')}
        </button>
      </div>
      <p className="visually-hidden" aria-live="polite" data-testid="announcement">
        {last && describeMove(t, last)}
      </p>
    </Screen>
  );
}
