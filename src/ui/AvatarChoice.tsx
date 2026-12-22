import { useI18n } from '../i18n';
import { AVATAR_NAMES, AVATARS, type AvatarName } from '../profiles/avatars';

interface AvatarChoiceProps {
  value: AvatarName;
  onChange: (value: AvatarName) => void;
}

export function AvatarChoice({ value, onChange }: AvatarChoiceProps) {
  const { t } = useI18n();
  return (
    <fieldset className="choice" aria-label={t('profile.avatar')}>
      <p className="choice-label" aria-hidden="true">
        {t('profile.avatar')}
      </p>
      <div className="avatars">
        {AVATAR_NAMES.map((option) => (
          <button
            key={option}
            type="button"
            aria-label={t(`avatar.${option}`)}
            aria-pressed={option === value}
            onClick={() => onChange(option)}
          >
            {AVATARS[option]}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
