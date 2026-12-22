import type { ReactNode } from 'react';
import { PieceIcon } from '../board';
import type { Color } from '../game';
import { useI18n } from '../i18n';

/** Shapes as well as colours tell good news from bad. */
const MARKS = { wrong: '✗', right: '✓' } as const;

interface MessageProps {
  /** The side the player has. */
  color: Color;
  tone?: 'play' | 'wrong' | 'right' | undefined;
  /** Stars that were just earned. */
  stars?: number;
  children: ReactNode;
}

/** A short text to the player, in place of the name under the board. */
export function Message({ color, tone, stars = 0, children }: MessageProps) {
  const { t } = useI18n();
  return (
    <div className="player message" data-tone={tone}>
      <PieceIcon color={color} piece="king" />
      <span className="message-text">{children}</span>
      {stars > 0 && (
        <strong className="message-stars">
          <span aria-hidden="true">+{stars} ★</span>
          <span className="visually-hidden">{t('stars.gained', { count: stars })}</span>
        </strong>
      )}
      {(tone === 'wrong' || tone === 'right') && <strong aria-hidden="true">{MARKS[tone]}</strong>}
    </div>
  );
}
