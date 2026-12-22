import { type FormEvent, useId, useState } from 'react';
import { type MessageKey, useI18n } from '../i18n';
import { CODE_LENGTH, joinFamily, type Problem, RemoteError, type SamePlayer } from '../remote';
import { combineProfiles, type Profile } from '../store';
import { Avatar } from './Avatar';
import { Dialog } from './Dialog';
import { replaceWith } from './navigation';

/** What to tell someone when the server could not do what they asked. */
export function problemKey(error: unknown): MessageKey {
  const problem: Problem = error instanceof RemoteError ? error.problem : 'offline';
  return problem === 'removed' ? 'family.removed' : `problem.${problem}`;
}

function Person({ label, profile }: { label: string; profile: Profile }) {
  return (
    <div>
      <small>{label}</small>
      <Avatar name={profile.avatar} />
      <strong>{profile.name}</strong>
    </div>
  );
}

interface JoinFamilyDialogProps {
  /** Who is playing, if anyone. */
  profileId?: string | undefined;
  onClose: () => void;
}

/** Adds this device to a family, and asks about players who seem to be there already. */
export function JoinFamilyDialog({ profileId, onClose }: JoinFamilyDialogProps) {
  const { t } = useI18n();
  const id = useId();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<MessageKey>();
  const [pairs, setPairs] = useState<readonly SamePlayer[]>([]);
  /** The pairs that are one person. */
  const [same, setSame] = useState<readonly SamePlayer[]>([]);
  const digits = code.replace(/\D/g, '');
  const [pair, ...others] = pairs;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || digits.length !== CODE_LENGTH) return;
    setBusy(true);
    setProblem(undefined);
    try {
      const found = await joinFamily(digits);
      if (found.length > 0) setPairs(found);
      else onClose();
    } catch (error) {
      setProblem(problemKey(error));
    }
    setBusy(false);
  }

  async function answer(yes: boolean) {
    if (!pair) return;
    const joined = yes ? [...same, pair] : same;
    setSame(joined);
    if (others.length > 0) {
      setPairs(others);
      return;
    }
    // Only after the last answer, because this screen may belong to one of the players.
    onClose();
    const now = joined.find(({ here }) => here.id === profileId);
    if (now) replaceWith({ profileId: now.family.id });
    for (const { here, family } of joined) await combineProfiles(here.id, family.id);
  }

  if (pair) {
    return (
      <Dialog key={pair.here.id} title={t('family.same')} onClose={() => void answer(false)}>
        <div className="same-player">
          <Person label={t('family.sameHere')} profile={pair.here} />
          <Person label={t('family.sameFamily')} profile={pair.family} />
        </div>
        <p>{t('family.sameHelp')}</p>
        <div className="dialog-buttons">
          <button type="button" className="button-primary" onClick={() => void answer(true)}>
            {t('dialog.yes')}
          </button>
          <button type="button" onClick={() => void answer(false)}>
            {t('dialog.no')}
          </button>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog title={t('family.join')} onClose={onClose}>
      <form className="profile-form" onSubmit={(event) => void submit(event)}>
        <div className="field">
          <label htmlFor={id}>{t('family.code')}</label>
          <input
            id={id}
            className="code-input"
            value={code}
            inputMode="numeric"
            autoComplete="off"
            placeholder="0000 0000 0000"
            maxLength={24}
            aria-describedby={`${id}-problem`}
            onChange={(event) => {
              setCode(event.target.value);
              setProblem(undefined);
            }}
          />
        </div>
        <p id={`${id}-problem`} className="form-problem" role="alert">
          {problem && t(problem)}
        </p>
        <button
          type="submit"
          className="button-primary"
          disabled={busy || digits.length !== CODE_LENGTH}
        >
          {t('family.enter')}
        </button>
        <p className="family-note">{t('family.privacy')}</p>
      </form>
    </Dialog>
  );
}
