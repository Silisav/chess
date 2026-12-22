import { useState } from 'react';
import { useI18n } from '../i18n';
import { joinFamily, type SamePlayer } from '../remote';
import { combineProfiles, type Profile } from '../store';
import { Avatar } from './Avatar';
import { CodeForm } from './CodeForm';
import { Dialog } from './Dialog';
import { replaceWith } from './navigation';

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
  const [pairs, setPairs] = useState<readonly SamePlayer[]>([]);
  /** The pairs that are one person. */
  const [same, setSame] = useState<readonly SamePlayer[]>([]);
  const [pair, ...others] = pairs;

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
      <CodeForm
        label={t('family.code')}
        action={t('family.enter')}
        onSubmit={async (code) => {
          const found = await joinFamily(code);
          if (found.length > 0) setPairs(found);
          else onClose();
        }}
      />
      <p className="family-note">{t('family.privacy')}</p>
    </Dialog>
  );
}
