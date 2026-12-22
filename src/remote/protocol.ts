/** What the app and its server say to each other. Both sides use this file. */

export const KINDS = ['profile', 'game', 'attempt'] as const;
export type Kind = (typeof KINDS)[number];

/** A stored player, game or puzzle attempt. The server only looks at a few fields. */
export type Data = Record<string, unknown> & { id: string };

/** Something changed on a device. */
export interface Change {
  kind: Kind;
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
