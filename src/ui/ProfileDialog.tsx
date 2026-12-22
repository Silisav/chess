import { type FormEvent, useId, useState } from 'react';
import { useI18n } from '../i18n';
import { AVATAR_NAMES, AVATARS, type AvatarName } from '../profiles/avatars';
import { Dialog } from './Dialog';

interface ProfileDialogProps {
  title: string;
  initial?: { name: string; avatar: AvatarName };
  onSave: (details: { name: string; avatar: AvatarName }) => void;
  onDelete?: () => void;
  onClose: () => void;
}

export function ProfileDialog({ title, initial, onSave, onDelete, onClose }: ProfileDialogProps) {
  const { t } = useI18n();
  const [name, setName] = useState(initial?.name ?? '');
  const [avatar, setAvatar] = useState<AvatarName>(initial?.avatar ?? 'fox');
  const nameId = useId();
  const trimmed = name.trim();

  function submit(event: FormEvent) {
    event.preventDefault();
    if (trimmed) onSave({ name: trimmed, avatar });
  }

  return (
    <Dialog title={title} onClose={onClose}>
      <form className="profile-form" onSubmit={submit}>
        <label htmlFor={nameId}>{t('profile.name')}</label>
        <input
          id={nameId}
          value={name}
          maxLength={16}
          autoComplete="off"
          autoCapitalize="words"
          spellCheck={false}
          onChange={(event) => setName(event.target.value)}
        />
        <fieldset className="choice" aria-label={t('profile.avatar')}>
          <h3>{t('profile.avatar')}</h3>
          <div className="avatars">
            {AVATAR_NAMES.map((option) => (
              <button
                key={option}
                type="button"
                aria-label={t(`avatar.${option}`)}
                aria-pressed={option === avatar}
                onClick={() => setAvatar(option)}
              >
                {AVATARS[option]}
              </button>
            ))}
          </div>
        </fieldset>
        <button type="submit" className="button-primary" disabled={!trimmed}>
          {t('profile.save')}
        </button>
        {onDelete && (
          <button type="button" className="button-quiet" onClick={onDelete}>
            {t('profile.delete')}
          </button>
        )}
      </form>
    </Dialog>
  );
}
