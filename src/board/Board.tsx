import { Chessground } from '@lichess-org/chessground';
import type { Api } from '@lichess-org/chessground/api';
import type { Config } from '@lichess-org/chessground/config';
import type { Key } from '@lichess-org/chessground/types';
import {
  type KeyboardEvent,
  type PointerEvent,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import type { Color, GameState, Square } from '../game';
import { useI18n } from '../i18n';
import { describeSquare } from '../i18n/describe';
import { useMoveSounds } from '../sound';
import '@lichess-org/chessground/assets/chessground.base.css';
import './pieces/pieces.css';
import './board.css';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

/** Every square in reading order, as white sees the board. */
const SQUARES: readonly Square[] = RANKS.flatMap((rank) =>
  FILES.map((file): Square => `${file}${rank}`),
);

const ARROWS: Record<string, readonly [column: number, row: number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

const brush = (key: string, color: string) => ({ key, color, opacity: 0.85, lineWidth: 12 });
/** The library's names, with colours that stand out on both boards. */
const BRUSHES = {
  green: brush('g', '#17683a'),
  red: brush('r', '#c4161c'),
  blue: brush('b', '#1d3fbb'),
  yellow: brush('y', '#8a4b00'),
};

function boardConfig(state: GameState, orientation: Color, locked: boolean): Config {
  const last = state.moves.at(-1);
  return {
    fen: state.fen,
    orientation,
    turnColor: state.turn,
    check: state.check ? state.turn : false,
    lastMove: last ? [last.from, last.to] : [],
    animation: { enabled: !matchMedia('(prefers-reduced-motion: reduce)').matches },
    movable: {
      ...(!locked && { color: state.turn }),
      dests: new Map(locked ? [] : [...state.destinations].map(([from, to]) => [from, [...to]])),
    },
  };
}

/** `danger` is what the opponent could do, `hint` a good move, and `played` a past mistake. */
export interface BoardArrow {
  from: Square;
  to: Square;
  kind: 'danger' | 'hint' | 'played';
}

const ARROW_BRUSHES = { danger: 'red', hint: 'blue', played: 'yellow' } as const;

const CHECK_MARK = `<circle cx="80" cy="20" r="18" fill="#17683a" stroke="#fff" stroke-width="4"/>
  <path d="M71 21l6 6 12-13" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`;

interface BoardProps {
  state: GameState;
  orientation: Color;
  /** Draw the top player's pieces upside down, for two people facing each other. */
  facing: boolean;
  /** Nobody can move, because the computer is thinking. */
  locked: boolean;
  /** Change this to put the pieces back when a move was started but not played. */
  revision: number;
  /** The piece to move, as a hint. */
  marked?: Square | undefined;
  /** Pieces that the opponent attacks. */
  attacked?: readonly Square[] | undefined;
  arrow?: BoardArrow | undefined;
  /** A move that waits for a yes, which is another tap on the piece. Any other tap is a no. */
  question?: { square: Square; onAnswer: (tapped: Square) => void } | undefined;
  /** The piece to select as soon as someone can move. */
  picked?: Square | undefined;
  onMove: (from: Square, to: Square) => void;
}

/**
 * The board library draws the pieces and handles touch and mouse. It has no keyboard or
 * screen-reader support, so a layer of 64 invisible buttons lies on top. The buttons let
 * taps and clicks through and drive the same selection, so both ways of playing agree.
 */
export function Board(props: BoardProps) {
  const { state, orientation, facing, locked, revision, marked, attacked, arrow, onMove } = props;
  const { question, picked } = props;
  const { t } = useI18n();
  useMoveSounds(state);
  const boardRef = useRef<HTMLDivElement>(null);
  const buttonsRef = useRef<HTMLFieldSetElement>(null);
  const apiRef = useRef<Api>(null);
  const onMoveRef = useRef(onMove);
  const [selected, setSelected] = useState<Square>();
  const [focusSquare, setFocusSquare] = useState<Square>('e2');

  useLayoutEffect(() => {
    onMoveRef.current = onMove;
  }, [onMove]);

  const readSelection = useCallback(() => {
    setSelected(apiRef.current?.state.selected as Square | undefined);
  }, []);

  useLayoutEffect(() => {
    if (!boardRef.current) return;
    const api = Chessground(boardRef.current, {
      ranksPosition: 'left',
      blockTouchScroll: true,
      disableContextMenu: true,
      movable: {
        free: false,
        showDests: true,
        events: { after: (from, to) => onMoveRef.current(from as Square, to as Square) },
      },
      premovable: { enabled: false },
      drawable: { enabled: false, visible: true, brushes: BRUSHES },
      // This fires before the library updates its selection, so read it just after.
      events: { select: () => queueMicrotask(readSelection) },
    });
    apiRef.current = api;
    return () => {
      api.destroy();
      apiRef.current = null;
    };
  }, [readSelection]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new revision must redraw the same state
  useLayoutEffect(() => {
    apiRef.current?.selectSquare(null);
    apiRef.current?.set(boardConfig(state, orientation, locked));
    if (picked && !locked) apiRef.current?.selectSquare(picked as Key);
    readSelection();
  }, [state, orientation, locked, revision, readSelection]);

  // Compared as text, because these are new objects every time.
  const marks = JSON.stringify([
    ...(attacked ?? []).map((square) => [square, 'attacked']),
    ...(marked ? [[marked, 'hint']] : []),
  ]);
  const shapes = JSON.stringify([
    ...(arrow ? [{ orig: arrow.from, dest: arrow.to, brush: ARROW_BRUSHES[arrow.kind] }] : []),
    ...(question ? [{ orig: question.square, customSvg: { html: CHECK_MARK } }] : []),
  ]);
  useLayoutEffect(() => {
    apiRef.current?.set({
      highlight: { custom: new Map(JSON.parse(marks)) },
      drawable: { autoShapes: JSON.parse(shapes) },
    });
  }, [marks, shapes]);

  // Turning the board reorders the buttons, which can drop keyboard focus.
  const focusedRef = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: only needed when the board turns
  useLayoutEffect(() => {
    if (focusedRef.current) focusButton(focusSquare);
  }, [orientation]);

  function focusButton(square: Square) {
    buttonsRef.current?.querySelector<HTMLElement>(`[data-square="${square}"]`)?.focus();
  }

  /** Where a tap began. The tap that makes a move must not answer the question about it. */
  const pressedRef = useRef<Square>(undefined);
  const squareAt = ({ clientX, clientY }: PointerEvent) =>
    apiRef.current?.getKeyAtDomPos([clientX, clientY]) as Square | undefined;

  function activate(square: Square) {
    if (question) {
      question.onAnswer(square);
      return;
    }
    const api = apiRef.current;
    if (!api) return;
    api.selectSquare(square === selected ? null : (square as Key));
    readSelection();
  }

  const squares = orientation === 'white' ? SQUARES : SQUARES.toReversed();

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape' && selected) {
      apiRef.current?.selectSquare(null);
      readSelection();
      return;
    }
    const arrow = ARROWS[event.key];
    if (!arrow) return;
    event.preventDefault();
    const index = squares.indexOf(focusSquare);
    const column = (index % 8) + arrow[0];
    const row = Math.floor(index / 8) + arrow[1];
    const next = squares[row * 8 + column];
    if (column < 0 || column > 7 || !next) return;
    setFocusSquare(next);
    focusButton(next);
  }

  const destinations = selected ? state.destinations.get(selected) : undefined;

  return (
    <div
      className={facing ? 'board board-facing' : 'board'}
      data-testid="board"
      data-orientation={orientation}
      onPointerDown={(event) => {
        pressedRef.current = question && squareAt(event);
      }}
      onPointerUp={(event) => {
        const pressed = pressedRef.current;
        if (question && pressed && pressed === squareAt(event)) question.onAnswer(pressed);
        setTimeout(readSelection);
      }}
    >
      <div ref={boardRef} className="board-pieces" aria-hidden="true" />
      <fieldset
        ref={buttonsRef}
        className="board-buttons"
        aria-label={t('board.label')}
        onKeyDown={onKeyDown}
        onFocus={() => {
          focusedRef.current = true;
        }}
        onBlur={(event) => {
          // Focus is lost to nothing when the board turns; only count real departures.
          if (event.relatedTarget) focusedRef.current = false;
        }}
      >
        {squares.map((square) => (
          <button
            key={square}
            type="button"
            data-square={square}
            tabIndex={square === focusSquare ? 0 : -1}
            aria-pressed={square === selected}
            aria-label={describeSquare(
              t,
              square,
              state.pieces.get(square),
              destinations?.includes(square) ?? false,
              attacked?.includes(square) ?? false,
            )}
            onFocus={() => setFocusSquare(square)}
            onClick={() => activate(square)}
          />
        ))}
      </fieldset>
    </div>
  );
}
