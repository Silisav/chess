import { useState } from 'react';
import { useI18n } from '../i18n';
import { createProfile, keepStorage, type Profile, useFamilyLink } from '../store';
import { AddPlayerDialog } from './AddPlayerDialog';
import { Avatar } from './Avatar';
import { Icon } from './Icon';
import { JoinFamilyDialog } from './JoinFamilyDialog';
import { LanguageChoice } from './LanguageChoice';
import { Notices } from './Notices';
import { goTo } from './navigation';
import { currentPreferences } from './preferences';

export function WhoScreen({ profiles }: { profiles: readonly Profile[] }) {
  const { t } = useI18n();
  const [adding, setAdding] = useState(false);
  const [joining, setJoining] = useState(false);
  const link = useFamilyLink();
  const empty = profiles.length === 0;
  // Someone with players joins from the settings, where a parent has to answer first.
  const canJoin = (empty && link === null) || link?.removed;

  async function add(details: Pick<Profile, 'name' | 'avatar'>) {
    const profile = await createProfile({
      ...details,
      ...currentPreferences(),
    });
    void keepStorage();
    setAdding(false);
    goTo({ profileId: profile.id });
  }

  return (
    <main className="page who">
      <h1>{t(empty ? 'who.welcome' : 'who.title')}</h1>
      {empty && <Notices beforeFirstPlayer />}
      <div className="players">
        {profiles.map((profile) => (
          <button key={profile.id} type="button" onClick={() => goTo({ profileId: profile.id })}>
            <Avatar name={profile.avatar} />
            <span className="player-name">{profile.name}</span>
          </button>
        ))}
        <button type="button" onClick={() => setAdding(true)}>
          <span className="avatar">
            <Icon name="newGame" />
          </span>
          {t('who.add')}
        </button>
      </div>
      {link?.removed && <p className="notice">{t('family.removed')}</p>}
      {canJoin && (
        <button type="button" onClick={() => setJoining(true)}>
          {t('family.join')}
        </button>
      )}
      <LanguageChoice note={t('language.device')} />
      {!empty && <Notices />}
      {joining && <JoinFamilyDialog onClose={() => setJoining(false)} />}
      {adding && (
        <AddPlayerDialog onAdd={(details) => void add(details)} onClose={() => setAdding(false)} />
      )}
    </main>
  );
}
