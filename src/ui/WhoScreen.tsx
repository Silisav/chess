import { useState } from 'react';
import { useI18n } from '../i18n';
import { createProfile, keepStorage, type Profile, useAwaited, useFamilyLink } from '../store';
import { AddPlayerDialog } from './AddPlayerDialog';
import { Avatar } from './Avatar';
import { Dialog } from './Dialog';
import { Icon } from './Icon';
import { JoinFamilyDialog } from './JoinFamilyDialog';
import { LanguageChoice } from './LanguageChoice';
import { Notices } from './Notices';
import { goTo } from './navigation';
import { ParentsSection } from './ParentsSection';
import { currentPreferences } from './preferences';

export function WhoScreen({ profiles }: { profiles: readonly Profile[] }) {
  const { t } = useI18n();
  const [adding, setAdding] = useState(false);
  const [joining, setJoining] = useState(false);
  const [parentsOpen, setParentsOpen] = useState(false);
  const link = useFamilyLink();
  const awaited = useAwaited(profiles);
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
      {!empty && (
        <header className="top-bar">
          <button type="button" className="icon-button" onClick={() => setParentsOpen(true)}>
            <Icon name="parents" />
            {t('settings.parents')}
          </button>
        </header>
      )}
      <h1>{t(empty ? 'who.welcome' : 'who.title')}</h1>
      {empty && <Notices beforeFirstPlayer />}
      <div className="players">
        {profiles.map((profile) => (
          <button key={profile.id} type="button" onClick={() => goTo({ profileId: profile.id })}>
            <Avatar name={profile.avatar} />
            <span className="player-name">{profile.name}</span>
            {awaited.has(profile.id) && <small className="badge">{t('who.awaited')}</small>}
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
      <LanguageChoice />
      {!empty && <Notices />}
      {parentsOpen && (
        <Dialog
          title={t('settings.parents')}
          className="settings"
          onClose={() => setParentsOpen(false)}
        >
          <ParentsSection />
        </Dialog>
      )}
      {joining && <JoinFamilyDialog onClose={() => setJoining(false)} />}
      {adding && (
        <AddPlayerDialog onAdd={(details) => void add(details)} onClose={() => setAdding(false)} />
      )}
    </main>
  );
}
