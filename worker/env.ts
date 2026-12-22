import type { Family, FamilyCode } from './family';
import type { RemoteGame } from './remoteGame';
import type { Totals } from './totals';

export interface Env {
  FAMILY: DurableObjectNamespace<Family>;
  FAMILY_CODE: DurableObjectNamespace<FamilyCode>;
  REMOTE_GAME: DurableObjectNamespace<RemoteGame>;
  TOTALS: DurableObjectNamespace<Totals>;
  /** Opens the page with totals. A secret in the Cloudflare dashboard, never in the code. */
  STATS_KEY?: string;
  /** Slows down anyone who tries codes one after another. */
  JOIN_LIMIT: RateLimit;
}
