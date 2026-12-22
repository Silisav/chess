import { useLayoutEffect, useRef } from 'react';
import { useI18n } from '../i18n';
import { useSaving } from '../store';

/** Says when something takes long to save, or was not saved, on top of whatever is open. */
export function SavingNote() {
  const { t } = useI18n();
  const ref = useRef<HTMLParagraphElement>(null);
  const saving = useSaving();

  // An open window covers everything else, except what opens after it in this way.
  useLayoutEffect(() => {
    if (saving) ref.current?.showPopover?.();
  }, [saving]);

  if (!saving) return null;
  return (
    <p ref={ref} key={saving} className="saving-note" popover="manual" role="alert">
      {t(saving === 'slow' ? 'saving.slow' : 'problem.notSaved')}
    </p>
  );
}
