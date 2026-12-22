import { PieceIcon } from '../board';
import type { Color, Role } from '../game';
import type { PuzzleSet } from '../puzzles';

type Place = readonly [column: number, row: number];

interface Diagram {
  pieces?: readonly (readonly [color: Color, role: Role, place: Place])[];
  arrows?: readonly (readonly [from: Place, to: Place])[];
  text?: string;
}

/** The idea of each theme on nine squares, for those who do not know its name. */
const DIAGRAMS: Record<PuzzleSet, Diagram> = {
  mateIn1: {
    pieces: [
      ['black', 'king', [1, 0]],
      ['white', 'queen', [1, 1]],
      ['white', 'pawn', [0, 2]],
    ],
    text: '1',
  },
  mateIn2: {
    pieces: [
      ['black', 'king', [1, 0]],
      ['white', 'rook', [0, 1]],
      ['white', 'rook', [1, 2]],
    ],
    text: '2',
  },
  backRankMate: {
    pieces: [
      ['white', 'rook', [0, 0]],
      ['black', 'king', [2, 0]],
      ['black', 'pawn', [1, 1]],
      ['black', 'pawn', [2, 1]],
    ],
    arrows: [
      [
        [0, 0],
        [2, 0],
      ],
    ],
  },
  fork: {
    pieces: [
      ['white', 'knight', [1, 2]],
      ['black', 'king', [0, 0]],
      ['black', 'rook', [2, 0]],
    ],
    arrows: [
      [
        [1, 2],
        [0, 0],
      ],
      [
        [1, 2],
        [2, 0],
      ],
    ],
  },
  hangingPiece: {
    pieces: [
      ['white', 'bishop', [0, 2]],
      ['black', 'knight', [2, 0]],
    ],
    arrows: [
      [
        [0, 2],
        [2, 0],
      ],
    ],
  },
  pin: {
    pieces: [
      ['white', 'rook', [0, 1]],
      ['black', 'knight', [1, 1]],
      ['black', 'king', [2, 1]],
    ],
    arrows: [
      [
        [0, 1],
        [2, 1],
      ],
    ],
  },
  skewer: {
    pieces: [
      ['white', 'bishop', [0, 2]],
      ['black', 'king', [1, 1]],
      ['black', 'queen', [2, 0]],
    ],
    arrows: [
      [
        [0, 2],
        [2, 0],
      ],
    ],
  },
  mix: { text: '?' },
};

/** Runs behind the pieces, so that one in between stays visible. */
function Arrow({ from, to }: { from: Place; to: Place }) {
  const [x, y] = [to[0] - from[0], to[1] - from[1]];
  const length = Math.hypot(x, y) - 0.32;
  const angle = (Math.atan2(y, x) * 180) / Math.PI;
  return (
    <path
      transform={`translate(${from[0] + 0.5} ${from[1] + 0.5}) rotate(${angle})`}
      d={`M0.35 0H${length}M${length - 0.25} -0.22L${length} 0L${length - 0.25} 0.22`}
    />
  );
}

/** Decorative: always shown together with the name of the theme. */
export function ThemePicture({ set }: { set: PuzzleSet }) {
  const { pieces = [], arrows = [], text } = DIAGRAMS[set];
  return (
    <span className="theme-picture" data-set={set} aria-hidden="true">
      <svg viewBox="0 0 3 3" aria-hidden="true">
        {arrows.map(([from, to]) => (
          <Arrow key={to.join()} from={from} to={to} />
        ))}
      </svg>
      {pieces.map(([color, role, [column, row]]) => (
        <span key={`${column}${row}`} style={{ gridArea: `${row + 1} / ${column + 1}` }}>
          <PieceIcon color={color} piece={role} />
        </span>
      ))}
      {text && <strong>{text}</strong>}
    </span>
  );
}
