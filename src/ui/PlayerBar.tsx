import { PieceIcon } from '../board';
import type { Color, GameState } from '../game';
import { useI18n } from '../i18n';
import { Avatar } from './Avatar';
import type { Player } from './players';

interface PlayerBarProps {
  color: Color;
  player: Player;
  state: GameState;
  /** Turn the bar round so a player sitting opposite can read it. */
  upsideDown?: boolean;
}

/** Shows who plays from this side of the board and whether it is their turn. */
export function PlayerBar({ color, player, state, upsideDown = false }: PlayerBarProps) {
  const { t } = useI18n();
  const active = state.status.kind === 'playing' && state.turn === color;
  return (
    <div
      className={upsideDown ? 'player player-upside-down' : 'player'}
      data-active={active}
      data-testid={`player-${color}`}
    >
      <PieceIcon color={color} piece="king" />
      <Avatar name={player.avatar} />
      <span className="player-name">{player.name}</span>
      {active && !state.check && <span className="player-status">{t(`turn.${color}`)}</span>}
      {active && state.check && (
        <strong className="player-status player-check">{t('turn.check')}</strong>
      )}
    </div>
  );
}
