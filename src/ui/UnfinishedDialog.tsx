import { useI18n } from '../i18n';
import { Dialog } from './Dialog';

interface UnfinishedDialogProps {
  /** Who plays in the game that is not over. */
  versus: string;
  onContinue: () => void;
  onNewGame: () => void;
  onClose: () => void;
}

/** Asks before a new game leaves another one unfinished. */
export function UnfinishedDialog(props: UnfinishedDialogProps) {
  const { t } = useI18n();
  return (
    <Dialog title={t('unfinished.title')} onClose={props.onClose}>
      <p>{t('unfinished.saved', { game: props.versus })}</p>
      <div className="dialog-buttons">
        <button type="button" className="button-primary" onClick={props.onContinue}>
          {t('home.continue')}
        </button>
        <button type="button" onClick={props.onNewGame}>
          {t('action.newGame')}
        </button>
      </div>
    </Dialog>
  );
}
