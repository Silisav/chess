import { useEffect, useState, useSyncExternalStore } from 'react';
import { Board, PieceIcon } from '../board';
import {
  type Color,
  GameSession,
  type GameState,
  opposite,
  type PromotionRole,
  type Square,
} from '../game';
import { LOCALES, useI18n } from '../i18n';
import { describeMove, describeStatus } from '../i18n/describe';
import { boardViewSetting, useSetting } from '../settings';
import { Dialog } from './Dialog';
import { Icon } from './Icon';
import { LanguageDialog } from './LanguageDialog';
import { MoveList } from './MoveList';
import { PlayerBar } from './PlayerBar';
import { PromotionDialog } from './PromotionDialog';
import { SettingsDialog } from './SettingsDialog';

/** Leaves time to see the move before the board turns or the result covers it. */
const AFTER_MOVE_MS = 700;

/** Which colour sits at the bottom. */
function useOrientation(state: GameState): Color {
  const turning = useSetting(boardViewSetting) === 'turning';
  const [turned, setTurned] = useState<Color>(state.turn);
  useEffect(() => {
    if (state.status.kind !== 'playing') return;
    const timer = setTimeout(() => setTurned(state.turn), AFTER_MOVE_MS);
    return () => clearTimeout(timer);
  }, [state]);
  return turning ? turned : 'white';
}

/** True shortly after the game ends, until dismissed or the position changes. */
function useResult(state: GameState): [visible: boolean, dismiss: () => void] {
  const [shownFor, setShownFor] = useState<GameState>();
  useEffect(() => {
    if (state.status.kind === 'playing') return;
    const timer = setTimeout(() => setShownFor(state), AFTER_MOVE_MS);
    return () => clearTimeout(timer);
  }, [state]);
  return [shownFor === state, () => setShownFor(undefined)];
}

/** Two people playing on one device. */
export function GameScreen() {
  const { locale, t } = useI18n();
  const [session] = useState(() => new GameSession());
  const state = useSyncExternalStore(session.subscribe, session.getState);
  const facing = useSetting(boardViewSetting) === 'facing';
  const orientation = useOrientation(state);
  const [resultVisible, dismissResult] = useResult(state);
  const [promotion, setPromotion] = useState<{ from: Square; to: Square }>();
  const [revision, setRevision] = useState(0);
  const [open, setOpen] = useState<'newGame' | 'language' | 'settings'>();
  const close = () => setOpen(undefined);

  function play(from: Square, to: Square) {
    if (session.needsPromotion(from, to)) setPromotion({ from, to });
    else if (!session.move(from, to)) setRevision((value) => value + 1);
  }

  function finishPromotion(role?: PromotionRole) {
    if (promotion && role) session.move(promotion.from, promotion.to, role);
    else setRevision((value) => value + 1);
    setPromotion(undefined);
  }

  function restart() {
    session.restart();
    close();
  }

  const last = state.moves.at(-1);
  const { status } = state;

  return (
    <main className="game">
      <h1 className="visually-hidden">{t('app.title')}</h1>
      <PlayerBar color={opposite(orientation)} state={state} upsideDown={facing} />
      <Board
        state={state}
        orientation={orientation}
        facing={facing}
        revision={revision}
        onMove={play}
      />
      <PlayerBar color={orientation} state={state} />
      <MoveList moves={state.moves} />
      <div className="actions">
        <button type="button" disabled={!last} onClick={() => session.undo()}>
          <Icon name="undo" />
          {t('action.undo')}
        </button>
        <button type="button" disabled={!last} onClick={() => setOpen('newGame')}>
          <Icon name="newGame" />
          {t('action.newGame')}
        </button>
        <button type="button" onClick={() => setOpen('language')}>
          <Icon name="language" />
          {LOCALES.find(({ code }) => code === locale)?.name}
          <span className="visually-hidden">, {t('language.label')}</span>
        </button>
        <button type="button" onClick={() => setOpen('settings')}>
          <Icon name="settings" />
          {t('action.settings')}
        </button>
      </div>
      <p className="visually-hidden" aria-live="polite" data-testid="announcement">
        {last && `${describeMove(t, last)}. ${describeStatus(t, state)}`}
      </p>

      {promotion && (
        <PromotionDialog
          color={state.turn}
          upsideDown={facing && state.turn === 'black'}
          onChoose={finishPromotion}
          onCancel={() => finishPromotion()}
        />
      )}
      {open === 'newGame' && (
        <Dialog title={t('newGame.question')} onClose={close}>
          <div className="dialog-buttons">
            <button type="button" className="button-primary" onClick={restart}>
              {t('newGame.yes')}
            </button>
            <button type="button" onClick={close}>
              {t('newGame.no')}
            </button>
          </div>
        </Dialog>
      )}
      {open === 'language' && <LanguageDialog onClose={close} />}
      {open === 'settings' && <SettingsDialog onClose={close} />}
      {resultVisible && status.kind !== 'playing' && !open && (
        <Dialog
          title={t(status.kind === 'draw' ? 'result.draw' : `result.${status.winner}`)}
          onClose={dismissResult}
          className="result"
        >
          <div className="result-pieces">
            {(status.kind === 'draw' ? (['white', 'black'] as const) : [status.winner]).map(
              (color) => (
                <PieceIcon key={color} color={color} piece="king" />
              ),
            )}
          </div>
          <p>{t(status.kind === 'draw' ? `result.${status.reason}` : 'result.checkmate')}</p>
          <div className="dialog-buttons">
            <button type="button" className="button-primary" onClick={restart}>
              {t('action.newGame')}
            </button>
            <button type="button" onClick={dismissResult}>
              {t('action.close')}
            </button>
          </div>
        </Dialog>
      )}
    </main>
  );
}
