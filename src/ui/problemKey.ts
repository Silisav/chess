import type { MessageKey } from '../i18n';
import { type Problem, RemoteError } from '../remote';

/** What to tell someone when the server could not do what they asked. */
export function problemKey(error: unknown): MessageKey {
  const problem: Problem = error instanceof RemoteError ? error.problem : 'offline';
  return problem === 'removed' ? 'family.removed' : `problem.${problem}`;
}
