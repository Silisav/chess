import { DurableObject } from 'cloudflare:workers';
import type { Color } from '../src/game/types';
import type { MatchAction } from '../src/remote/protocol';
import type { Env } from './env';
import { act, resign, type Seat, sideOf, type Table, viewFor } from './rules';
import { totals } from './totals';

/** How soon to try again when a family could not be told. */
const RETRY_MS = 30_000;
/** Reactions are for fun, not for filling the other screen. */
const BETWEEN_REACTIONS_MS = 1500;

interface Stored {
  /** Null when the invitation was taken back. */
  table: Table | null;
  id: string;
  /** Families that have not heard about the last change yet. */
  untold: string[];
  /** One of the families was deleted, so nothing stays here once the other one knows. */
  forgotten?: boolean;
}

/** One game between two devices. It decides alone what is allowed, one request at a time. */
export class RemoteGame extends DurableObject<Env> {
  private readonly lastReaction: Partial<Record<Color, number>> = {};

  private stored() {
    return this.ctx.storage.kv.get<Stored>('game');
  }

  async start(details: {
    id: string;
    white: Seat;
    black: Seat;
    invitedBy: Color;
    household: string | null;
  }) {
    const now = Date.now();
    await this.save(details.id, {
      ...details,
      version: 1,
      state: 'invited',
      moves: [],
      times: [],
      result: '*',
      reason: null,
      drawOffer: null,
      reactions: {},
      offered: {},
      createdAt: now,
      updatedAt: now,
    });
  }

  /** Does what a player asks, if the rules allow it. */
  async act(
    family: string,
    profile: string,
    action: MatchAction,
  ): Promise<'done' | 'gone' | 'stale' | 'refused'> {
    const table = this.stored()?.table;
    if (!table) return 'gone';
    const side = sideOf(table, family, profile);
    // Nobody outside the game learns whether it exists.
    if (!side) return 'gone';
    const now = Date.now();
    if (action.type === 'react') {
      if (now - (this.lastReaction[side] ?? 0) < BETWEEN_REACTIONS_MS) return 'refused';
      this.lastReaction[side] = now;
    }
    const outcome = act(table, side, action, now);
    if (outcome === 'stale' || outcome === 'refused') return outcome;
    if (outcome === 'gone') await this.save(table.id, null, table);
    else if (outcome !== table) {
      // A reaction does not make a game more recent.
      await this.change(table, outcome, action.type === 'react' ? table.updatedAt : now);
      if (table.state === 'invited' && outcome.state === 'playing') {
        this.ctx.waitUntil(
          totals(this.env)
            .gameStarted()
            .catch(() => {}),
        );
      }
    }
    return 'done';
  }

  /** A player or a whole family is gone, or no longer linked. */
  async leave(family: string, profile?: string) {
    const table = this.stored()?.table;
    if (!table || table.state === 'over') return;
    const side = (['white', 'black'] as const).find(
      (color) =>
        table[color].family === family && (profile === undefined || table[color].id === profile),
    );
    if (!side) return;
    if (table.state === 'playing') await this.change(table, resign(table, side), Date.now());
    else await this.save(table.id, null, table);
  }

  /** A family is deleted, and what it played with it. */
  async forget(family: string) {
    await this.leave(family);
    const stored = this.stored();
    if (!stored) return;
    this.ctx.storage.kv.put('game', { ...stored, forgotten: true });
    if (stored.untold.length === 0) await this.ctx.storage.deleteAll();
  }

  private change(before: Table, after: Table, updatedAt: number) {
    return this.save(before.id, { ...after, version: before.version + 1, updatedAt });
  }

  private async save(id: string, table: Table | null, players = table) {
    const untold = [...new Set([players?.white.family, players?.black.family])];
    const stored: Stored = { id, table, untold: untold.filter((name) => name !== undefined) };
    if (this.stored()?.forgotten) stored.forgotten = true;
    this.ctx.storage.kv.put('game', stored);
    await this.tell(stored);
  }

  /** Brings the news to both families, and tries again later if one cannot be reached. */
  private async tell({ id, table, untold }: Stored) {
    const told = await Promise.allSettled(
      untold.map((name) =>
        this.env.FAMILY.get(this.env.FAMILY.idFromName(name)).deliver(
          id,
          table && viewFor(table, name),
        ),
      ),
    );
    const failed = untold.filter((_, index) => told[index]?.status === 'rejected');
    const latest = this.stored();
    // The game may have gone on in the meantime. That change is told separately.
    if (!latest || latest.table?.version !== table?.version) return;
    this.ctx.storage.kv.put('game', { ...latest, untold: failed });
    if (failed.length > 0) await this.ctx.storage.setAlarm(Date.now() + RETRY_MS);
    else if (!table || latest.forgotten) await this.ctx.storage.deleteAll();
  }

  override async alarm() {
    const stored = this.stored();
    if (stored && stored.untold.length > 0) await this.tell(stored);
  }
}
