import { type ReactNode, useState } from 'react';
import { useI18n } from '../i18n';
import { Dialog } from './Dialog';
import { ParentCheck } from './ParentCheck';

interface ConfirmDialogProps {
  title: string;
  children: ReactNode;
  /** A parent has to answer first. */
  parentsOnly?: boolean;
  onYes: () => void;
  onNo: () => void;
}

/** Asks before something that cannot be undone. "No" is the button that stands out. */
export function ConfirmDialog({
  title,
  children,
  parentsOnly = false,
  onYes,
  onNo,
}: ConfirmDialogProps) {
  const { t } = useI18n();
  const [locked, setLocked] = useState(parentsOnly);
  return (
    <Dialog title={title} onClose={onNo}>
      <p>{children}</p>
      {locked ? (
        <ParentCheck onPass={() => setLocked(false)} />
      ) : (
        <div className="dialog-buttons">
          <button type="button" className="button-primary" onClick={onNo}>
            {t('dialog.no')}
          </button>
          <button type="button" onClick={onYes}>
            {t('dialog.yes')}
          </button>
        </div>
      )}
    </Dialog>
  );
}
