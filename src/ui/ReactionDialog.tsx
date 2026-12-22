import { useI18n } from '../i18n';
import { REACTIONS, type Reaction } from '../remote';
import { Dialog } from './Dialog';

interface ReactionDialogProps {
  onChoose: (emoji: Reaction) => void;
  onClose: () => void;
}

/** The only things that can be said during a game with someone else. */
export function ReactionDialog({ onChoose, onClose }: ReactionDialogProps) {
  const { t } = useI18n();
  return (
    <Dialog title={t('match.react')} onClose={onClose}>
      <div className="reactions">
        {REACTIONS.map((emoji) => (
          <button key={emoji} type="button" onClick={() => onChoose(emoji)}>
            {emoji}
          </button>
        ))}
      </div>
    </Dialog>
  );
}
