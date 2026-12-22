import { PieceIcon } from '../board';
import { type Color, PROMOTION_ROLES, type PromotionRole } from '../game';
import { useI18n } from '../i18n';
import { Dialog } from './Dialog';

interface PromotionDialogProps {
  color: Color;
  upsideDown: boolean;
  onChoose: (role: PromotionRole) => void;
  onCancel: () => void;
}

export function PromotionDialog({ color, upsideDown, onChoose, onCancel }: PromotionDialogProps) {
  const { t } = useI18n();
  return (
    <Dialog
      title={t('promotion.title')}
      onClose={onCancel}
      className={upsideDown ? 'dialog-upside-down' : ''}
    >
      <div className="promotion">
        {PROMOTION_ROLES.map((role) => (
          <button key={role} type="button" onClick={() => onChoose(role)}>
            <PieceIcon color={color} piece={role} />
            {t(`role.${role}`)}
          </button>
        ))}
      </div>
    </Dialog>
  );
}
