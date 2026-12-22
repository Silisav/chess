import type { Membership, SyncRequest, SyncResponse } from './protocol';

/** Why something did not work, in terms a person can act on. */
export type Problem =
  /** No connection, or the server is not answering. It may work later. */
  | 'offline'
  /** Too many tries in a short time. */
  | 'busy'
  /** No family has this code. */
  | 'unknownCode'
  /** The server does not know this device any more. */
  | 'removed';

export class RemoteError extends Error {
  readonly problem: Problem;

  constructor(problem: Problem) {
    super(problem);
    this.problem = problem;
  }
}

/** Long enough for a slow connection, short enough not to block the next try. */
const TIMEOUT_MS = 20_000;

async function ask<Answer>(
  method: 'POST' | 'DELETE',
  path: string,
  { link, body }: { link?: Membership; body?: unknown } = {},
): Promise<Answer> {
  let status = 0;
  try {
    const response = await fetch(`/api/${path}`, {
      method,
      headers: {
        'content-type': 'application/json',
        ...(link && { authorization: `Bearer ${link.family}.${link.token}` }),
      },
      ...(body !== undefined && { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    status = response.status;
    // The login page of a hotel network also answers, but not with JSON.
    if (response.ok) return (await response.json()) as Answer;
  } catch {
    throw new RemoteError('offline');
  }
  if (status === 401) throw new RemoteError('removed');
  if (status === 429) throw new RemoteError('busy');
  throw new RemoteError(status === 404 && path === 'family/join' ? 'unknownCode' : 'offline');
}

export const requestFamily = () => ask<Membership>('POST', 'family');
export const requestJoin = (code: string) =>
  ask<Membership>('POST', 'family/join', { body: { code } });
export const requestSync = (link: Membership, body: SyncRequest) =>
  ask<SyncResponse>('POST', 'sync', { link, body });
export const requestNewCode = (link: Membership) =>
  ask<{ code: string }>('POST', 'family/code', { link });
export const requestLeave = (link: Membership) => ask('POST', 'family/leave', { link });
export const requestDelete = (link: Membership) => ask('DELETE', 'family', { link });
