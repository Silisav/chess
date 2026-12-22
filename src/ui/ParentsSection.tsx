import { useState } from 'react';
import { useI18n } from '../i18n';
import { usePwa } from '../pwa';
import { type Profile, useFamilyLink } from '../store';
import { AidToggle } from './AidToggle';
import { FamilySection } from './FamilySection';
import { HouseholdSection } from './HouseholdSection';
import { ParentCheck } from './ParentCheck';

/** For parents: the family, and one choice for the player whose settings these are. */
export function ParentsSection({ profile }: { profile?: Profile }) {
  const { t } = useI18n();
  const { offlineReady } = usePwa();
  const [passed, setPassed] = useState(false);
  const link = useFamilyLink();
  return (
    <>
      <p className="offline" data-ready={offlineReady}>
        <span aria-hidden="true">{offlineReady ? '✓' : '…'}</span>
        {t(offlineReady ? 'offline.ready' : 'offline.notReady')}
      </p>
      {passed ? (
        <>
          <FamilySection profileId={profile?.id} />
          {link && !link.removed && <HouseholdSection />}
          {profile && (
            <div className="toggles">
              <AidToggle aid="unlocking" />
            </div>
          )}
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
    </>
  );
}
