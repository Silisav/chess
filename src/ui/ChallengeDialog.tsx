import { useState } from 'react';
import type { Color } from '../game';
import { type MessageKey, useI18n } from '../i18n';
import { challenge, type Person } from '../remote';
import { type Profile, useFamilyLink, useHouseholds } from '../store';
import { Avatar } from './Avatar';
import { Choice } from './Choice';
import { Dialog } from './Dialog';
import { problemKey } from './problemKey';
import { WaitingText } from './Waiting';

interface ChallengeDialogProps {
  profile: Profile;
  profiles: readonly Profile[];
  /** Who to suggest: the opponent of the last game, now with the other colour. */
  previous?: { opponentId: string; color: Color };
  /** Gets the game, which may be one that the two had started already. */
  onSent: (matchId: string) => void;
  onClose: () => void;
}

/** Invites someone on another device to a game. */
export function ChallengeDialog(props: ChallengeDialogProps) {
  const { profile, profiles, previous, onSent, onClose } = props;
  const { t } = useI18n();
  const link = useFamilyLink();
  const households = useHouseholds();
  const [chosen, setChosen] = useState(previous?.opponentId);
  const [color, setColor] = useState<Color>(previous?.color ?? 'white');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<MessageKey>();
  if (link === undefined || !households) {
    return (
      <Dialog title={t('match.choose')} onClose={onClose}>
        <WaitingText />
      </Dialog>
    );
  }

  const member = link && !link.removed;
  const people: (Person & { household: string | null })[] = [
    ...profiles.map((person) => ({ ...person, household: null })),
    ...households.flatMap(({ id, players }) =>
      players.map((person) => ({ ...person, household: id })),
    ),
  ].filter(({ id }) => id !== profile.id);
  const opponent =
    people.find(({ id }) => id === chosen) ?? (people.length === 1 ? people[0] : null);

  async function invite() {
    if (!opponent) return;
    setBusy(true);
    setProblem(undefined);
    try {
      const { id, household } = opponent;
      onSent(await challenge({ profile: profile.id, opponent: id, household, color }));
    } catch (error) {
      setProblem(problemKey(error));
      setBusy(false);
    }
  }

  return (
    <Dialog title={t('match.choose')} onClose={onClose}>
      {!member || people.length === 0 ? (
        <p>{t(member ? 'match.nobody' : 'match.needsFamily')}</p>
      ) : (
        <>
          <p>{t('match.help')}</p>
          <fieldset className="opponents people" aria-label={t('match.choose')}>
            {people.map(({ id, name, avatar }) => (
              <button
                key={id}
                type="button"
                aria-pressed={id === opponent?.id}
                onClick={() => setChosen(id)}
              >
                <Avatar name={avatar} />
                <span className="player-name">{name}</span>
              </button>
            ))}
          </fieldset>
          <Choice
            label={t('opponent.yourColor')}
            options={(['white', 'black'] as const).map((value) => ({
              value,
              label: t(`color.${value}`),
            }))}
            value={color}
            onChange={setColor}
          />
          <p className="form-problem" role="alert">
            {problem && t(problem)}
          </p>
          <div className="dialog-action">
            <button
              type="button"
              className="button-primary"
              disabled={!opponent || busy}
              onClick={() => void invite()}
            >
              {t('match.invite')}
            </button>
          </div>
        </>
      )}
    </Dialog>
  );
}
