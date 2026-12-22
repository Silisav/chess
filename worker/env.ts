import type { Family, FamilyCode } from './family';
import type { RemoteGame } from './remoteGame';

export interface Env {
  FAMILY: DurableObjectNamespace<Family>;
  FAMILY_CODE: DurableObjectNamespace<FamilyCode>;
  REMOTE_GAME: DurableObjectNamespace<RemoteGame>;
  /** Slows down anyone who tries codes one after another. */
  JOIN_LIMIT: RateLimit;
}
