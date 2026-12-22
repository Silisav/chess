import { useI18n } from '../i18n';
import { BOARD_VIEWS, boardViewSetting, THEMES, themeSetting, useSetting } from '../settings';
import { Choice } from './Choice';
import { Dialog } from './Dialog';

export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const theme = useSetting(themeSetting);
  const boardView = useSetting(boardViewSetting);
  return (
    <Dialog title={t('action.settings')} onClose={onClose}>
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
      <details className="about">
        <summary>{t('about.title')}</summary>
        <p>{t('about.licence')}</p>
        <p>{t('about.board')}</p>
        <p>{t('about.pieces')}</p>
        <p>
          <a href="https://github.com/Silisav/chess">{t('about.source')}</a>
          {' · '}
          <a href="/licences.txt">{t('about.licences')}</a>
        </p>
      </details>
      <button type="button" className="button-primary" onClick={onClose}>
        {t('action.close')}
      </button>
    </Dialog>
  );
}
