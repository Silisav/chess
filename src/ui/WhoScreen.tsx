import { useState } from 'react';
import { localeSetting, useI18n } from '../i18n';
import { boardViewSetting, themeSetting } from '../settings';
import { createProfile, keepStorage, type Profile } from '../store';
import { Avatar } from './Avatar';
import { Icon } from './Icon';
import { LanguageChoice } from './LanguageChoice';
import { Notices } from './Notices';
import { goTo } from './navigation';
import { ProfileDialog } from './ProfileDialog';

export function WhoScreen({ profiles }: { profiles: readonly Profile[] }) {
  const { t } = useI18n();
  const [adding, setAdding] = useState(false);
  const empty = profiles.length === 0;

  async function add(details: Pick<Profile, 'name' | 'avatar'>) {
    const profile = await createProfile({
      ...details,
      locale: localeSetting.get(),
      theme: themeSetting.get(),
      boardView: boardViewSetting.get(),
    });
    void keepStorage();
    setAdding(false);
    goTo({ profileId: profile.id });
  }

  return (
    <main className="page">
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
      <LanguageChoice />
      {!empty && <Notices />}
      {adding && (
        <ProfileDialog
          title={t('who.add')}
          onSave={(details) => void add(details)}
          onClose={() => setAdding(false)}
        />
      )}
    </main>
  );
}
