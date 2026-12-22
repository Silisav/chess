import { useState } from 'react';
import { useI18n } from '../i18n';
import {
  AIDS,
  BOARD_VIEWS,
  boardViewSetting,
  soundSetting,
  THEMES,
  themeSetting,
  useSetting,
} from '../settings';
import { play } from '../sound';
import { deleteProfile, type Profile, updateProfile, useFamilyLink } from '../store';
import { AidToggle } from './AidToggle';
import { AvatarChoice } from './AvatarChoice';
import { Choice } from './Choice';
import { ConfirmDialog } from './ConfirmDialog';
import { Dialog } from './Dialog';
import { Icon } from './Icon';
import { LanguageChoice } from './LanguageChoice';
import { NameField } from './NameField';
import { replaceWith } from './navigation';
import { ParentsSection } from './ParentsSection';
import { Toggle } from './Toggle';

const SECTIONS = ['player', 'help', 'board', 'parents'] as const;
type Section = (typeof SECTIONS)[number];

function PlayerSection({ profile }: { profile: Profile }) {
  const { t } = useI18n();
  const [name, setName] = useState(profile.name);
  const [deleting, setDeleting] = useState(false);
  const link = useFamilyLink();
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
      <LanguageChoice />
      <button
        type="button"
        className="button-danger delete-player"
        onClick={() => setDeleting(true)}
      >
        <Icon name="trash" />
        {t('profile.delete')}
      </button>
      {deleting && (
        <ConfirmDialog
          title={t('profile.deleteQuestion', { name: profile.name })}
          parentsOnly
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
      <Toggle
        label={t('settings.sound')}
        on={useSetting(soundSetting) === 'on'}
        onChange={(on) => {
          soundSetting.set(on ? 'on' : 'off');
          // So that they know what they switched on.
          play('move');
        }}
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
