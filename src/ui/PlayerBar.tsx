import { PieceIcon } from '../board';
import type { Color, GameState } from '../game';
import { useI18n } from '../i18n';

interface PlayerBarProps {
  color: Color;
  state: GameState;
  /** Turn the bar round so a player sitting opposite can read it. */
  upsideDown?: boolean;
}

/** Shows who plays from this side of the board and whether it is their turn. */
export function PlayerBar({ color, state, upsideDown = false }: PlayerBarProps) {
  const { t } = useI18n();
  const active = state.status.kind === 'playing' && state.turn === color;
  return (
    <div
      className={upsideDown ? 'player player-upside-down' : 'player'}
      data-active={active}
      data-testid={`player-${color}`}
    >
      <PieceIcon color={color} piece="king" />
      <span>{active ? t(`turn.${color}`) : t(`color.${color}`)}</span>
      {active && state.check && <strong className="player-check">{t('turn.check')}</strong>}
    </div>
  );
}
