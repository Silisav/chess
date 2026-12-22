import { useState } from 'react';
import { opposite } from '../game';
import { type MessageKey, useI18n } from '../i18n';
import { act, type Match, useOnline } from '../remote';
import { isWaitingFor, type Profile, sideOf } from '../store';
import { Avatar } from './Avatar';
import { Icon } from './Icon';
import { problemKey } from './problemKey';

interface MatchListProps {
  profile: Profile;
  matches: readonly Match[];
  onOpen: (matchId: string) => void;
}

/** Invitations and open games with people on other devices. Whoever has to act comes first. */
export function MatchList({ profile, matches, onOpen }: MatchListProps) {
  const { t } = useI18n();
  const online = useOnline();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<MessageKey>();

  const shown = matches
    .flatMap((match) => {
      const side = sideOf(match, profile.id);
      if (!side || match.state === 'over') return [];
      const invited = match.invitedBy === side;
      // Someone who said no does not need to be reminded.
      if (match.state === 'declined' && !invited) return [];
      const waiting = isWaitingFor(match, profile.id);
      return [{ match, invited, waiting, opponent: match[opposite(side)] }];
    })
    .sort((a, b) => Number(b.waiting) - Number(a.waiting) || b.match.updatedAt - a.match.updatedAt);
  if (shown.length === 0) return null;

  async function send(match: Match, type: 'accept' | 'decline' | 'cancel') {
    setBusy(true);
    setProblem(undefined);
    try {
      await act(match.id, profile.id, { type });
      if (type === 'accept') onOpen(match.id);
    } catch (error) {
      setProblem(problemKey(error));
    }
    setBusy(false);
  }

  return (
    <section className="matches" aria-label={t('home.family')}>
      {shown.map(({ match, invited, waiting, opponent: { name, avatar } }) => {
        if (match.state === 'playing') {
          return (
            <button
              key={match.id}
              type="button"
              className={waiting ? 'button-primary home-continue' : 'home-continue'}
              onClick={() => onOpen(match.id)}
            >
              <Avatar name={avatar} />
              <span>
                <strong>{waiting ? t('match.yourTurn') : t('match.waiting', { name })}</strong>
                {waiting && <small>{name}</small>}
              </span>
            </button>
          );
        }
        if (!invited) {
          return (
            <div key={match.id} className="invitation" data-waiting>
              <Avatar name={avatar} />
              <strong>{t('match.wants', { name })}</strong>
              <div className="dialog-buttons">
                <button
                  type="button"
                  className="button-primary"
                  disabled={busy || !online}
                  onClick={() => void send(match, 'accept')}
                >
                  {t('match.play')}
                </button>
                <button
                  type="button"
                  disabled={busy || !online}
                  onClick={() => void send(match, 'decline')}
                >
                  {t('match.notNow')}
                </button>
              </div>
            </div>
          );
        }
        return (
          <div key={match.id} className="invitation">
            <Avatar name={avatar} />
            <span>
              {t(match.state === 'declined' ? 'match.declined' : 'match.asked', { name })}
            </span>
            <button
              type="button"
              className="icon-button"
              aria-label={
                match.state === 'declined' ? t('action.close') : t('match.takeBack', { name })
              }
              disabled={busy || !online}
              onClick={() => void send(match, 'cancel')}
            >
              <Icon name="close" />
            </button>
          </div>
        );
      })}
      <p className="form-problem" role="alert">
        {problem && t(problem)}
      </p>
    </section>
  );
}
