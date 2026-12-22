import { DurableObject } from 'cloudflare:workers';
import type { Env } from './env';

const DAY_MS = 24 * 60 * 60 * 1000;
const today = () => Math.floor(Date.now() / DAY_MS);

export interface Counts {
  families: number;
  newFamilies: number;
  activeWeek: number;
  activeMonth: number;
  games: number;
  gamesWeek: number;
  gamesMonth: number;
}

/**
 * How much the app is used, for its owner. There is only one of these. It knows no names, codes
 * or moves: only an unreadable mark for each family with the last day it was here, and how many
 * games between devices started on each day.
 */
export class Totals extends DurableObject<Env> {
  private readonly sql = this.ctx.storage.sql;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS families (
        mark TEXT PRIMARY KEY, first INTEGER NOT NULL, last INTEGER NOT NULL
      ) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS games (day INTEGER PRIMARY KEY, count INTEGER NOT NULL);
    `);
  }

  seen(mark: string) {
    this.sql.exec(
      `INSERT INTO families (mark, first, last) VALUES (?1, ?2, ?2)
       ON CONFLICT (mark) DO UPDATE SET last = ?2 WHERE last <> ?2`,
      mark,
      today(),
    );
  }

  gone(mark: string) {
    this.sql.exec('DELETE FROM families WHERE mark = ?', mark);
  }

  gameStarted() {
    this.sql.exec(
      `INSERT INTO games (day, count) VALUES (?, 1)
       ON CONFLICT (day) DO UPDATE SET count = count + 1`,
      today(),
    );
  }

  read(): Counts {
    const [week, month] = [today() - 7, today() - 30];
    const families = this.sql
      .exec<{ families: number; newFamilies: number; activeWeek: number; activeMonth: number }>(
        `SELECT count(*) families, count(*) FILTER (WHERE first > ?2) newFamilies,
         count(*) FILTER (WHERE last > ?1) activeWeek, count(*) FILTER (WHERE last > ?2) activeMonth
         FROM families`,
        week,
        month,
      )
      .one();
    const games = this.sql
      .exec<{ games: number; gamesWeek: number; gamesMonth: number }>(
        `SELECT coalesce(sum(count), 0) games,
         coalesce(sum(count) FILTER (WHERE day > ?1), 0) gamesWeek,
         coalesce(sum(count) FILTER (WHERE day > ?2), 0) gamesMonth FROM games`,
        week,
        month,
      )
      .one();
    return { ...families, ...games };
  }
}

export const totals = (env: Env) => env.TOTALS.get(env.TOTALS.idFromName('all'));
