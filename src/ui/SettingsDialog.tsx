import { useState } from 'react';
import { useI18n } from '../i18n';
import { usePwa } from '../pwa';
import {
  AIDS,
  type Aid,
  aidSettings,
  BOARD_VIEWS,
  boardViewSetting,
  THEMES,
  themeSetting,
  useAid,
  useSetting,
} from '../settings';
import { deleteProfile, type Profile, updateProfile, useFamilyLink } from '../store';
import { AvatarChoice } from './AvatarChoice';
import { Choice } from './Choice';
import { ConfirmDialog } from './ConfirmDialog';
import { Dialog } from './Dialog';
import { FamilySection } from './FamilySection';
import { Icon } from './Icon';
import { LanguageChoice } from './LanguageChoice';
import { NameField } from './NameField';
import { replaceWith } from './navigation';
import { ParentCheck } from './ParentCheck';
import { Toggle } from './Toggle';

const SECTIONS = ['player', 'help', 'board', 'parents'] as const;
type Section = (typeof SECTIONS)[number];

function AidToggle({ aid }: { aid: Aid }) {
  const { t } = useI18n();
  return (
    <Toggle
      label={t(`aid.${aid}`)}
      on={useAid(aid)}
      onChange={(on) => aidSettings[aid].set(on ? 'on' : 'off')}
    />
  );
}

function PlayerSection({ profile }: { profile: Profile }) {
  const { t } = useI18n();
  const [name, setName] = useState(profile.name);
  return (
    <>
      <NameField
        value={name}
        onChange={(value) => {
          setName(value);
          if (value.trim()) void updateProfile(profile.id, { name: value.trim() });
        }}
        // A player always has a name, so an empty one is not saved.
        onBlur={() => setName(name.trim() || profile.name)}
      />
      <AvatarChoice
        value={profile.avatar}
        onChange={(avatar) => void updateProfile(profile.id, { avatar })}
      />
      <LanguageChoice note={t('language.player', { name: profile.name })} />
    </>
  );
}

function BoardSection() {
  const { t } = useI18n();
  return (
    <>
      <Choice
        label={t('settings.theme')}
        options={THEMES.map((value) => ({ value, label: t(`theme.${value}`) }))}
        value={useSetting(themeSetting)}
        onChange={themeSetting.set}
      />
      <Choice
        label={t('settings.boardView')}
        options={BOARD_VIEWS.map((value) => ({ value, label: t(`boardView.${value}`) }))}
        value={useSetting(boardViewSetting)}
        onChange={boardViewSetting.set}
      />
    </>
  );
}

function ParentsSection({ profile }: { profile: Profile }) {
  const { t } = useI18n();
  const { offlineReady } = usePwa();
  const [passed, setPassed] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const link = useFamilyLink();
  return (
    <>
      <p className="offline" data-ready={offlineReady}>
        <span aria-hidden="true">{offlineReady ? '✓' : '…'}</span>
        {t(offlineReady ? 'offline.ready' : 'offline.notReady')}
      </p>
      {passed ? (
        <>
          <FamilySection profileId={profile.id} />
          <div className="toggles">
            <AidToggle aid="unlocking" />
            <button type="button" className="button-danger" onClick={() => setDeleting(true)}>
              {t('profile.delete')}
            </button>
          </div>
        </>
      ) : (
        <ParentCheck onPass={() => setPassed(true)} />
      )}
      <details className="about">
        <summary>{t('about.title')}</summary>
        <p>{t('about.licence')}</p>
        <p>{t('about.board')}</p>
        <p>{t('about.pieces')}</p>
        <p>{t('about.engine')}</p>
        <p>{t('about.puzzles')}</p>
        <p>
          <a href="https://github.com/Silisav/chess">{t('about.source')}</a>
          {' · '}
          <a href="/licences.txt">{t('about.licences')}</a>
          {' · '}
          <a href="/engine/NOTICE.txt">{t('about.engineLicence')}</a>
        </p>
      </details>
      {deleting && (
        <ConfirmDialog
          title={t('profile.deleteQuestion', { name: profile.name })}
          onNo={() => setDeleting(false)}
          onYes={() => {
            replaceWith({});
            void deleteProfile(profile.id);
          }}
        >
          {t('profile.deleteWarning')}
          {link && !link.removed && ` ${t('family.deletePlayer')}`}
        </ConfirmDialog>
      )}
    </>
  );
}

/** Everything about one player. Each choice is saved at once. */
export function SettingsDialog({ profile, onClose }: { profile: Profile; onClose: () => void }) {
  const { t } = useI18n();
  const [section, setSection] = useState<Section>('player');
  return (
    <Dialog title={t('action.settings')} onClose={onClose} className="settings">
      <div className="sections">
        {SECTIONS.map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={name === section}
            onClick={() => setSection(name)}
          >
            <Icon name={name} />
            {t(`settings.${name}`)}
          </button>
        ))}
      </div>
      {section === 'player' && <PlayerSection profile={profile} />}
      {section === 'help' && (
        <div className="toggles">
          {AIDS.filter((aid) => aid !== 'unlocking').map((aid) => (
            <AidToggle key={aid} aid={aid} />
          ))}
        </div>
      )}
      {section === 'board' && <BoardSection />}
      {section === 'parents' && <ParentsSection profile={profile} />}
    </Dialog>
  );
}
