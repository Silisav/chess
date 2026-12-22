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
import { Choice } from './Choice';
import { Dialog } from './Dialog';
import { LanguageChoice } from './LanguageChoice';
import { Toggle } from './Toggle';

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

export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const theme = useSetting(themeSetting);
  const boardView = useSetting(boardViewSetting);
  const { offlineReady } = usePwa();
  return (
    <Dialog title={t('action.settings')} onClose={onClose}>
      <LanguageChoice />
      <Choice
        label={t('settings.theme')}
        options={THEMES.map((value) => ({ value, label: t(`theme.${value}`) }))}
        value={theme}
        onChange={themeSetting.set}
      />
      <Choice
        label={t('settings.boardView')}
        options={BOARD_VIEWS.map((value) => ({ value, label: t(`boardView.${value}`) }))}
        value={boardView}
        onChange={boardViewSetting.set}
      />
      <fieldset className="choice toggles" aria-label={t('settings.aids')}>
        <h3>{t('settings.aids')}</h3>
        {AIDS.map((aid) => (
          <AidToggle key={aid} aid={aid} />
        ))}
      </fieldset>
      <p className="offline" data-ready={offlineReady}>
        <span aria-hidden="true">{offlineReady ? '✓' : '…'}</span>
        {t(offlineReady ? 'offline.ready' : 'offline.notReady')}
      </p>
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
      <button type="button" className="button-primary" onClick={onClose}>
        {t('action.close')}
      </button>
    </Dialog>
  );
}
