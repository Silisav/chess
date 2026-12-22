import { useState } from 'react';
import { type Color, opposite } from '../game';
import { useI18n } from '../i18n';
import { AVATARS } from '../profiles/avatars';
import { createGame, type Profile } from '../store';
import { Choice } from './Choice';
import { Dialog } from './Dialog';
import { useStart } from './useStart';

/** Who plays each colour. An empty text is a guest. */
type Players = Record<Color, string>;

interface NewGameDialogProps {
  profile: Profile;
  profiles: readonly Profile[];
  /** The players of the last game, who now swap colours. */
  previous?: { whiteProfileId: string | null; blackProfileId: string | null };
  onStart: (gameId: string) => void;
  onClose: () => void;
}

export function NewGameDialog({
  profile,
  profiles,
  previous,
  onStart,
  onClose,
}: NewGameDialogProps) {
  const { t } = useI18n();
  const [players, setPlayers] = useState<Players>(() => {
    if (previous) {
      return { white: previous.blackProfileId ?? '', black: previous.whiteProfileId ?? '' };
    }
    const others = profiles.filter(({ id }) => id !== profile.id);
    return { white: profile.id, black: others.length === 1 ? (others[0]?.id ?? '') : '' };
  });

  function choose(color: Color, id: string) {
    const other = opposite(color);
    setPlayers((current) => ({
      ...current,
      [color]: id,
      // Nobody can play themselves, so picking someone twice swaps the colours.
      [other]: id && current[other] === id ? current[color] : current[other],
    }));
  }

  const { failed, start } = useStart(async () => {
    const game = await createGame({
      startedBy: profile.id,
      whiteProfileId: players.white || null,
      blackProfileId: players.black || null,
    });
    onStart(game.id);
  });

  const options = [
    ...profiles.map(({ id, name, avatar }) => ({ value: id, label: `${AVATARS[avatar]} ${name}` })),
    { value: '', label: `🙂 ${t('player.guest')}` },
  ];

  return (
    <Dialog title={t('home.together')} onClose={onClose}>
      {(['white', 'black'] as const).map((color) => (
        <Choice
          key={color}
          label={t(`color.${color}`)}
          icon={color}
          options={options}
          value={players[color]}
          onChange={(id) => choose(color, id)}
        />
      ))}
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
