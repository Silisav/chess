import { useEffect, useState } from 'react';
import { useI18n } from '../i18n';
import type { Profile } from '../store';
import { TopBar } from './TopBar';

/** Normally everything is there within this time, and a message would only flash by. */
const SHORT_MS = 400;

export function useAfter(ms: number) {
  const [after, setAfter] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setAfter(true), ms);
    return () => clearTimeout(timer);
  }, [ms]);
  return after;
}

/** In place of what is still being loaded. */
export function WaitingText() {
  const { t } = useI18n();
  return useAfter(SHORT_MS) ? (
    <p className="waiting" role="status">
      {t('waiting')}
    </p>
  ) : null;
}

/** In place of a player's screen, with the way back that it would have. */
export function Waiting({ profile, onBack }: { profile: Profile; onBack: () => void }) {
  const { t } = useI18n();
  if (!useAfter(SHORT_MS)) return null;
  return (
    <main className="page">
      <TopBar profile={profile} onBack={onBack}>
        <h1 className="visually-hidden">{t('app.title')}</h1>
      </TopBar>
      <p className="waiting" role="status">
        {t('waiting')}
      </p>
    </main>
  );
}
