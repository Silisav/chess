import { useI18n } from '../i18n';
import { LanguageSwitcher } from './LanguageSwitcher';

export function App() {
  const { t } = useI18n();
  return (
    <main className="placeholder">
      <div className="placeholder-board" data-testid="board" aria-hidden="true" />
      <div className="placeholder-text">
        <h1>{t('app.title')}</h1>
        <p>{t('app.tagline')}</p>
        <p className="placeholder-soon">{t('app.comingSoon')}</p>
        <LanguageSwitcher />
      </div>
    </main>
  );
}
