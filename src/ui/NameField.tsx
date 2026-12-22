import { useId } from 'react';
import { useI18n } from '../i18n';

interface NameFieldProps {
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
}

export function NameField({ value, onChange, onBlur }: NameFieldProps) {
  const { t } = useI18n();
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{t('profile.name')}</label>
      <input
        id={id}
        value={value}
        maxLength={16}
        autoComplete="off"
        autoCapitalize="words"
        spellCheck={false}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
      />
    </div>
  );
}
