import { AVATARS, type AvatarName } from '../profiles/avatars';

/** Decorative: always shown beside the player's name. */
export function Avatar({ name }: { name: AvatarName | null }) {
  return (
    <span className="avatar" aria-hidden="true">
      {name ? AVATARS[name] : '🙂'}
    </span>
  );
}
