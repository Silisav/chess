import { type FormEvent, useState } from 'react';
import { useI18n } from '../i18n';
import type { AvatarName } from '../profiles/avatars';
import { AvatarChoice } from './AvatarChoice';
import { Dialog } from './Dialog';
import { NameField } from './NameField';

interface AddPlayerDialogProps {
  onAdd: (details: { name: string; avatar: AvatarName }) => void;
  onClose: () => void;
}

export function AddPlayerDialog({ onAdd, onClose }: AddPlayerDialogProps) {
  const { t } = useI18n();
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState<AvatarName>('fox');
  const trimmed = name.trim();

  function submit(event: FormEvent) {
    event.preventDefault();
    if (trimmed) onAdd({ name: trimmed, avatar });
  }

  return (
    <Dialog title={t('who.add')} onClose={onClose}>
      <form className="profile-form" onSubmit={submit}>
        <NameField value={name} onChange={setName} />
        <AvatarChoice value={avatar} onChange={setAvatar} />
        <div className="dialog-action">
          <button type="submit" className="button-primary" disabled={!trimmed}>
            {t('profile.save')}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
