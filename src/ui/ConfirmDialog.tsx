import type { ReactNode } from 'react';
import { useI18n } from '../i18n';
import { Dialog } from './Dialog';

interface ConfirmDialogProps {
  title: string;
  children: ReactNode;
  onYes: () => void;
  onNo: () => void;
}

/** Asks before something that cannot be undone. "No" is the button that stands out. */
export function ConfirmDialog({ title, children, onYes, onNo }: ConfirmDialogProps) {
  const { t } = useI18n();
  return (
    <Dialog title={title} onClose={onNo}>
      <p>{children}</p>
      <div className="dialog-buttons">
        <button type="button" className="button-primary" onClick={onNo}>
          {t('dialog.no')}
        </button>
        <button type="button" onClick={onYes}>
          {t('dialog.yes')}
        </button>
      </div>
    </Dialog>
  );
}
