import { type ReactNode, useState } from 'react';
import { useI18n } from '../i18n';
import type { Profile } from '../store';
import { Icon } from './Icon';
import { SettingsDialog } from './SettingsDialog';

interface TopBarProps {
  /** Whose settings the button on the right opens. */
  profile: Profile;
  onBack: () => void;
  /** Where Back leads, when that needs saying. */
  backLabel?: string;
  children?: ReactNode;
}

/** The same on every screen of a player: back on the left, settings on the right. */
export function TopBar({ profile, onBack, backLabel, children }: TopBarProps) {
  const { t } = useI18n();
  const [settingsOpen, setSettingsOpen] = useState(false);
  return (
    <header className="top-bar">
      <button
        type="button"
        className="icon-button"
        aria-label={backLabel ? undefined : t('action.back')}
        onClick={onBack}
      >
        <Icon name="back" />
        {backLabel}
      </button>
      {children}
      <button
        type="button"
        className="icon-button"
        aria-label={t('action.settings')}
        onClick={() => setSettingsOpen(true)}
      >
        <Icon name="settings" />
      </button>
      {settingsOpen && <SettingsDialog profile={profile} onClose={() => setSettingsOpen(false)} />}
    </header>
  );
}
