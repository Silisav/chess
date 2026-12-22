/** What the app and its server say to each other. Both sides use this file. */

import type { Color, DrawReason, GameResult } from '../game/types';
import type { AvatarName } from '../profiles/avatars';

/** What a device may change by itself. */
export const KINDS = ['profile', 'game', 'attempt'] as const;
/** What only the server changes: games between devices, and linked households. */
export const SERVER_KINDS = ['match', 'household'] as const;
export type SentKind = (typeof KINDS)[number];
export type Kind = SentKind | (typeof SERVER_KINDS)[number];

/** Anything that is stored. The server only looks at a few fields. */
export type Data = Record<string, unknown> & { id: string };

/** Something changed on a device. */
export interface Change {
  kind: SentKind;
  id: string;
  /** Which version the device started from. 0 when it has never seen one. */
  base: number;
  /** Null when it was deleted. */
  data: Data | null;
}

/** The version the family has now. */
export interface Version {
  kind: Kind;
  id: string;
  seq: number;
  data: Data | null;
}

export interface SyncRequest {
  /** The latest version this device has received. */
  cursor: number;
  changes: Change[];
  /** Versions of the app from before remote games do not send this and cannot store them. */
  matches?: boolean;
}

export interface SyncResponse {
  cursor: number;
  /** There is more to receive, so ask again. */
  more: boolean;
  /** Changes that were stored exactly as they were sent. */
  accepted: { kind: Kind; id: string; seq: number }[];
  /** What this device does not have yet, including the outcome of any conflicts. */
  changes: Version[];
}

/** What a device needs to be part of a family. */
export interface Membership {
  family: string;
  /** This device's own key. The server keeps only a fingerprint of it. */
  token: string;
  /** What a parent types on another device to add it. */
  code: string;
}

/** Only digits, because they are the same on a Greek and an Italian keyboard. */
export const CODE_LENGTH = 12;

export const MAX_CHANGES = 100;
export const MAX_BODY = 1_000_000;

/** Someone to play with, as the other side sees them. */
export interface Person {
  id: string;
  name: string;
  avatar: AvatarName;
}

/** The players of a family that is linked to this one. */
export interface Household {
  id: string;
  players: Person[];
}

export interface MatchPlayer extends Person {
  /** Whether this player belongs to the family that is looking. */
  ours: boolean;
}

/** The only things that can be said during a game. */
export const REACTIONS = ['👍', '👏', '😀', '😮', '🤔', '❤️'] as const;
export type Reaction = (typeof REACTIONS)[number];

/** A game between two devices, as one family sees it. The server holds the real one. */
export interface Match {
  id: string;
  /** Goes up with every change, so that an older picture never replaces a newer one. */
  version: number;
  white: MatchPlayer;
  black: MatchPlayer;
  /** The household of the other player. Null when both are in one family. */
  household: string | null;
  invitedBy: Color;
  state: 'invited' | 'declined' | 'playing' | 'over';
  /** In the engine's notation, with the time of each. */
  moves: string[];
  times: number[];
  result: GameResult;
  reason: 'checkmate' | 'resigned' | DrawReason | null;
  /** Who offers a draw, until the other one answers or moves. */
  drawOffer: Color | null;
  /** After how many moves each side last offered one. */
  offered: Partial<Record<Color, number>>;
  /** The last reaction of each side, and how many moves had been played. */
  reactions: Partial<Record<Color, { emoji: Reaction; ply: number }>>;
  createdAt: number;
  updatedAt: number;
}

export const turnOf = ({ moves }: Pick<Match, 'moves'>): Color =>
  moves.length % 2 === 0 ? 'white' : 'black';

/** Once for every two moves, or someone could keep asking. */
export const mayOfferDraw = ({ moves, offered }: Pick<Match, 'moves' | 'offered'>, side: Color) =>
  moves.length - (offered[side] ?? -2) >= 2;

export type MatchAction =
  /** `number` is how many moves were played before this one. */
  | { type: 'move'; move: string; number: number }
  | { type: 'react'; emoji: Reaction }
  | {
      type:
        | 'accept'
        | 'decline'
        /** Takes back an invitation, or puts away one that was declined. */
        | 'cancel'
        | 'resign'
        | 'offerDraw'
        | 'acceptDraw'
        | 'declineDraw';
    };

export interface ChallengeRequest {
  profile: string;
  /** Null for someone in the same family. */
  household: string | null;
  opponent: string;
  /** The colour of the one who invites. */
  color: Color;
}

export interface MatchRequest {
  /** Who acts. It has to be a player of the family that asks. */
  profile: string;
  action: MatchAction;
}

/** What the server sends over the live connection. The device then asks what is new. */
export const NEWS = 'news';
export const LIVE_PROTOCOL = 'chess';
/** How long a code to link two households can be used, once. */
export const INVITE_DAYS = 7;
