import { useState } from 'react';
import { type MessageKey, useI18n } from '../i18n';
import {
  type Household,
  INVITE_DAYS,
  inviteHousehold,
  linkHousehold,
  unlinkHousehold,
} from '../remote';
import { useHouseholds } from '../store';
import { Avatar } from './Avatar';
import { CodeForm } from './CodeForm';
import { ConfirmDialog } from './ConfirmDialog';
import { Dialog } from './Dialog';
import { FamilyCode } from './FamilyCode';
import { Icon } from './Icon';
import { problemKey } from './problemKey';

/** Other families whose players can be invited to a game. */
export function HouseholdSection() {
  const { t } = useI18n();
  const households = useHouseholds() ?? [];
  const [code, setCode] = useState<string>();
  const [accepting, setAccepting] = useState(false);
  const [removing, setRemoving] = useState<Household>();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<MessageKey>();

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

  const namesOf = ({ players }: Household) =>
    players.map(({ name }) => name).join(', ') || t('household.empty');

  return (
    <section className="family" aria-label={t('household.title')}>
      <h3>{t('household.title')}</h3>
      <p className="family-note">{t('household.intro')}</p>
      {households.map((household) => (
        <div key={household.id} className="invitation">
          <Avatar name={household.players[0]?.avatar ?? null} />
          <span>{namesOf(household)}</span>
          <button
            type="button"
            className="icon-button"
            aria-label={t('household.remove', { names: namesOf(household) })}
            disabled={busy}
            onClick={() => setRemoving(household)}
          >
            <Icon name="trash" />
          </button>
        </div>
      ))}
      {code && (
        <>
          <FamilyCode label={t('household.code')} code={code} />
          <p className="family-note">{t('household.codeHelp', { days: INVITE_DAYS })}</p>
        </>
      )}
      <div className="family-buttons">
        <button
          type="button"
          disabled={busy}
          onClick={() => void run(async () => setCode(await inviteHousehold()))}
        >
          {t('household.invite')}
        </button>
        <button type="button" disabled={busy} onClick={() => setAccepting(true)}>
          {t('household.accept')}
        </button>
      </div>
      <p className="form-problem" role="alert">
        {problem && t(problem)}
      </p>
      {accepting && (
        <Dialog title={t('household.accept')} onClose={() => setAccepting(false)}>
          <CodeForm
            label={t('household.code')}
            action={t('household.link')}
            onSubmit={async (digits) => {
              await linkHousehold(digits);
              setAccepting(false);
            }}
          />
          <p className="family-note">{t('household.intro')}</p>
        </Dialog>
      )}
      {removing && (
        <ConfirmDialog
          title={t('household.removeQuestion')}
          onNo={() => setRemoving(undefined)}
          onYes={() => {
            setRemoving(undefined);
            void run(async () => {
              await unlinkHousehold(removing.id);
            });
          }}
        >
          {t('household.removeWarning', { names: namesOf(removing) })}
        </ConfirmDialog>
      )}
    </section>
  );
}
