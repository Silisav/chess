import { useState } from 'react';
import { useI18n } from '../i18n';
import { applyUpdate, showInstallPrompt, usePwa } from '../pwa';
import { Dialog } from './Dialog';
import { Icon } from './Icon';

/**
 * Offers to install the app or update it. Only shown between games, because updating
 * reloads the page.
 */
export function Notices({ beforeFirstPlayer = false }: { beforeFirstPlayer?: boolean }) {
  const { t } = useI18n();
  const { install, updateReady } = usePwa();
  const [guideOpen, setGuideOpen] = useState(false);
  return (
    <>
      {updateReady && (
        <div className="notice" role="status">
          <span>{t('update.available')}</span>
          <button type="button" className="button-primary" onClick={() => void applyUpdate()}>
            {t('update.apply')}
          </button>
        </div>
      )}
      {install && (
        <div className="notice">
          <button
            type="button"
            onClick={() => (install === 'prompt' ? void showInstallPrompt() : setGuideOpen(true))}
          >
            <Icon name="install" />
            {t('install.button')}
          </button>
          {/* On Apple devices the installed app cannot see players made in the browser. */}
          {install === 'apple' && beforeFirstPlayer && <span>{t('install.first')}</span>}
        </div>
      )}
      {guideOpen && (
        <Dialog title={t('install.button')} onClose={() => setGuideOpen(false)}>
          <ol className="steps">
            <li>
              <Icon name="share" />
              {t('install.share')}
            </li>
            <li>
              <Icon name="addToHome" />
              {t('install.add')}
            </li>
            <li>
              <img src="/icon.svg" alt="" width="32" height="32" />
              {t('install.open')}
            </li>
          </ol>
          <button type="button" className="button-primary" onClick={() => setGuideOpen(false)}>
            {t('action.close')}
          </button>
        </Dialog>
      )}
    </>
  );
}
