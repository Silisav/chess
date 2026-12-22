import { useState } from 'react';
import { type Color, opposite } from '../game';
import { useI18n } from '../i18n';
import { OPPONENT_LEVELS, type OpponentLevel, opponentName } from '../opponents';
import { strongestOpen } from '../progress';
import { useAid } from '../settings';
import { computerColor, countWins, createGame, type SavedGame } from '../store';
import { Choice } from './Choice';
import { Dialog } from './Dialog';
import { Icon } from './Icon';
import { OpponentPicture } from './OpponentPicture';
import { useStart } from './useStart';

interface OpponentDialogProps {
  profileId: string;
  /** The player's games, latest first. */
  games: readonly SavedGame[];
  onStart: (gameId: string) => void;
  onClose: () => void;
}

/** Offers the last opponent again, with the colours swapped. */
export function OpponentDialog({ profileId, games, onStart, onClose }: OpponentDialogProps) {
  const { t } = useI18n();
  const [last] = useState(() => games.find(({ mode }) => mode === 'computer'));
  const [level, setLevel] = useState((last?.opponentLevel ?? 1) as OpponentLevel);
  const [color, setColor] = useState<Color>((last && computerColor(last)) ?? 'white');
  const wins = countWins(games);
  const unlocking = useAid('unlocking');
  const open = unlocking ? strongestOpen(games) : OPPONENT_LEVELS.length;

  const { failed, start } = useStart(async () => {
    const players = { [color]: profileId, [opposite(color)]: null } as Record<Color, string | null>;
    const game = await createGame({
      startedBy: profileId,
      whiteProfileId: players.white,
      blackProfileId: players.black,
      opponentLevel: level,
    });
    onStart(game.id);
  });

  return (
    <Dialog title={t('opponent.choose')} onClose={onClose}>
      <fieldset className="opponents" aria-label={t('opponent.choose')}>
        {OPPONENT_LEVELS.map((option) => {
          const name = opponentName(t, option);
          const count = wins.get(option) ?? 0;
          const label = t('opponent.label', { name, level: String(option) });
          if (option > open) {
            return (
              <button
                key={option}
                type="button"
                disabled
                aria-label={t('opponent.locked', { opponent: label })}
              >
                <OpponentPicture level={option} />
                <span>{name}</span>
                <Icon name="lock" />
              </button>
            );
          }
          return (
            <button
              key={option}
              type="button"
              aria-pressed={option === level}
              aria-label={
                count > 0 ? t('opponent.wins', { opponent: label, count: String(count) }) : label
              }
              onClick={() => setLevel(option)}
            >
              <OpponentPicture level={option} />
              <span>{name}</span>
              {count > 0 && <span className="opponent-wins">★ {count}</span>}
            </button>
          );
        })}
      </fieldset>
      <p className="opponent-level">
        {t('opponent.level', { level: String(level) })}
        {open < OPPONENT_LEVELS.length && (
          <span className="opponent-hint">{t('opponent.unlockHint')}</span>
        )}
      </p>
      <Choice
        label={t('opponent.yourColor')}
        options={(['white', 'black'] as const).map((value) => ({
          value,
          label: t(`color.${value}`),
        }))}
        value={color}
        onChange={setColor}
      />
      <div className="dialog-action">
        <p className="form-problem" role="alert">
          {failed && t('problem.notSaved')}
        </p>
        <button type="button" className="button-primary" onClick={start}>
          {t('newGame.start')}
        </button>
      </div>
    </Dialog>
  );
}
