import { useEffect, useState } from 'react';
import { type MessageKey, useI18n } from '../i18n';
import {
  createFamily,
  deleteFamily,
  leaveFamily,
  renewCode,
  sync,
  useSyncProblem,
} from '../remote';
import { useFamilyLink, useUnsentCount } from '../store';
import { ConfirmDialog } from './ConfirmDialog';
import { JoinFamilyDialog, problemKey } from './JoinFamilyDialog';

/** What a parent can do with the family, each after a question. */
const ACTIONS = {
  newCode: renewCode,
  leave: leaveFamily,
  delete: deleteFamily,
} as const;
type Action = keyof typeof ACTIONS;

/** Easier to read aloud and to copy than twelve digits in a row. */
const inGroups = (code: string) => code.match(/\d{1,4}/g)?.join(' ') ?? code;

function SyncStatus({ syncedAt }: { syncedAt: number | null }) {
  const { t } = useI18n();
  const problem = useSyncProblem();
  const unsent = useUnsentCount();
  const done = !problem && syncedAt !== null && unsent === 0;
  return (
    <p className="offline" data-ready={done} role="status">
      <span aria-hidden="true">{done ? '✓' : '…'}</span>
      {t(done ? 'family.shared' : problem ? 'family.waiting' : 'family.sharing')}
    </p>
  );
}

/** Shares the players on this device with the family's other devices. */
export function FamilySection({ profileId }: { profileId?: string | undefined }) {
  const { t } = useI18n();
  const link = useFamilyLink();
  const [joining, setJoining] = useState(false);
  const [asking, setAsking] = useState<Action>();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<MessageKey>();

  useEffect(() => void sync(), []);

  async function run(task: () => Promise<void>) {
    setBusy(true);
    setProblem(undefined);
    try {
      await task();
    } catch (error) {
      setProblem(problemKey(error));
    }
    setBusy(false);
  }

  if (link === undefined) return null;
  const member = link && !link.removed;
  return (
    <section className="family" aria-label={t('family.title')}>
      <h3>{t('family.title')}</h3>
      {member ? (
        <>
          <SyncStatus syncedAt={link.syncedAt} />
          <p className="family-code">
            <span>{t('family.code')}</span>
            <strong>{inGroups(link.code)}</strong>
          </p>
          <p className="family-note">{t('family.codeHelp')}</p>
          <div className="family-buttons">
            {(Object.keys(ACTIONS) as Action[]).map((action) => (
              <button
                key={action}
                type="button"
                className={action === 'delete' ? 'button-danger' : ''}
                disabled={busy}
                onClick={() => setAsking(action)}
              >
                {t(`family.${action}`)}
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <p>{t(link ? 'family.removed' : 'family.intro')}</p>
          <div className="family-buttons">
            <button
              type="button"
              className={link ? '' : 'button-primary'}
              disabled={busy}
              onClick={() => void run(createFamily)}
            >
              {t('family.create')}
            </button>
            <button
              type="button"
              className={link ? 'button-primary' : ''}
              disabled={busy}
              onClick={() => setJoining(true)}
            >
              {t('family.join')}
            </button>
          </div>
          <p className="family-note">{t('family.privacy')}</p>
        </>
      )}
      <p className="form-problem" role="alert">
        {problem && t(problem)}
      </p>
      {joining && <JoinFamilyDialog profileId={profileId} onClose={() => setJoining(false)} />}
      {asking && (
        <ConfirmDialog
          title={t(`family.${asking}Question`)}
          onNo={() => setAsking(undefined)}
          onYes={() => {
            setAsking(undefined);
            void run(ACTIONS[asking]);
          }}
        >
          {t(`family.${asking}Warning`)}
        </ConfirmDialog>
      )}
    </section>
  );
}
