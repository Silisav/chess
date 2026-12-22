import Dexie, { type EntityTable } from 'dexie';
import type { GameResult } from '../game';
import type { AvatarName } from '../profiles/avatars';
import type { PuzzleTheme } from '../puzzles';
import type { Household, Match, Membership, SentKind } from '../remote/protocol';
import { AID_DEFAULTS, type Aid, type BoardView, type Switch, type Theme } from '../settings';

/** What each player likes. It follows them, unlike the language, which belongs to the device. */
export interface Preferences extends Record<Aid, Switch> {
  theme: Theme;
  boardView: BoardView;
  /** Players from before there were sounds do not have this yet, and hear them. */
  sound: Switch;
}

export interface Profile extends Preferences {
  id: string;
  name: string;
  avatar: AvatarName;
  createdAt: number;
  updatedAt: number;
  /** When each choice was last changed, so that two devices can change different ones. */
  changedAt?: Record<string, number>;
}

export interface SavedGame {
  id: string;
  /** Two people on one device, one against the computer, or two people on two devices. */
  mode: 'local' | 'computer' | 'remote';
  /** The game this one was made from. Only in remote games, which are stored as matches. */
  match?: Match;
  /** From 1 to 8. Only in games against the computer. */
  opponentLevel?: number;
  /** Who plays each colour. Null is the computer, or a guest without a profile. */
  whiteProfileId: string | null;
  blackProfileId: string | null;
  /** Everyone whose list this game belongs in: the players and whoever started it. */
  profileIds: string[];
  pgn: string;
  moveCount: number;
  result: GameResult;
  startedAt: number;
  updatedAt: number;
  finishedAt: number | null;
}

/** One player's go at one puzzle. Ratings and totals are worked out from these. */
export interface PuzzleAttempt {
  id: string;
  profileId: string;
  puzzleId: string;
  theme: PuzzleTheme;
  puzzleRating: number;
  /** Whether the player found the whole solution, even after mistakes. */
  solved: boolean;
  mistakes: number;
  attemptedAt: number;
}

/** The family this device belongs to. There is at most one. */
export interface FamilyLink extends Membership {
  id: 'family';
  /** The latest version received from the server. */
  cursor: number;
  /** When everything here was last shared, or null when that has not happened yet. */
  syncedAt: number | null;
  /** The server no longer knows this device: the family has a new code or was deleted. */
  removed?: boolean;
}

/** Something that still has to be sent to the rest of the family. */
export interface Unsent {
  key: string;
  kind: SentKind;
  id: string;
  /** Different for every change, to notice one made while an earlier one is being sent. */
  stamp: string;
}

/** Which version of a player, game or attempt this device started from. */
export interface Revision {
  key: string;
  seq: number;
}

/**
 * Everything is kept on the device. Ids are random and unique everywhere, so games made
 * offline on two devices can later be combined without one replacing the other.
 */
export class Database extends Dexie {
  profiles!: EntityTable<Profile, 'id'>;
  games!: EntityTable<SavedGame, 'id'>;
  puzzleAttempts!: EntityTable<PuzzleAttempt, 'id'>;
  family!: EntityTable<FamilyLink, 'id'>;
  unsent!: EntityTable<Unsent, 'key'>;
  revisions!: EntityTable<Revision, 'key'>;
  /** Remote games and linked households, as the server last described them. */
  matches!: EntityTable<Match, 'id'>;
  households!: EntityTable<Household, 'id'>;

  constructor(name = 'chess') {
    super(name);
    // Only indexed fields are listed. Never change a version that has shipped: add another.
    this.version(1).stores({
      profiles: 'id, createdAt',
      games: 'id, *profileIds',
    });
    this.version(2).stores({ puzzleAttempts: 'id, profileId' });
    this.version(3).upgrade((transaction) =>
      transaction
        .table<Profile>('profiles')
        .toCollection()
        .modify((profile) => {
          Object.assign(profile, { ...AID_DEFAULTS, ...profile });
        }),
    );
    this.version(4).stores({ family: 'id', unsent: 'key', revisions: 'key' });
    this.version(5)
      .stores({ matches: 'id', households: 'id' })
      // Asks for everything again, in case a remote game came by before there was a place for it.
      .upgrade((transaction) => transaction.table('family').toCollection().modify({ cursor: 0 }));
  }
}

export const database = new Database();
