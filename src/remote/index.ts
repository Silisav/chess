import { useSyncExternalStore } from 'react';
import {
  enterFamily,
  exitFamily,
  getFamily,
  keepStorage,
  listProfiles,
  nextBatch,
  type Profile,
  receive,
  updateFamily,
  watchUnsent,
} from '../store';
import {
  type Problem,
  RemoteError,
  requestDelete,
  requestFamily,
  requestJoin,
  requestLeave,
  requestNewCode,
  requestSync,
} from './api';
import { findSamePlayers } from './samePlayers';

export { type Problem, RemoteError } from './api';
export { CODE_LENGTH } from './protocol';

/** Waits for the computer's reply as well, so that a move takes one request. */
const AFTER_CHANGE_MS = 1500;
/** How soon a change made elsewhere shows up on a device that is being looked at. */
const CHECK_EVERY_MS = 60_000;

/** Why the last try to share did not work. Null when it did. */
let problem: Problem | null = null;
const listeners = new Set<() => void>();
const gameListeners = new Set<(ids: readonly string[]) => void>();

function setProblem(next: Problem | null) {
  problem = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const useSyncProblem = () => useSyncExternalStore(subscribe, () => problem);

/** Calls back with games that another device has changed. */
export function watchReplacedGames(listener: (ids: readonly string[]) => void) {
  gameListeners.add(listener);
  return () => {
    gameListeners.delete(listener);
  };
}

/** Sends and receives until both sides have everything. */
async function exchange() {
  for (;;) {
    const link = await getFamily();
    if (!link || link.removed) return;
    const batch = await nextBatch();
    try {
      const response = await requestSync(link, { cursor: link.cursor, changes: batch.changes });
      const replaced = await receive(link.token, batch, response);
      if (replaced === null) continue;
      if (replaced.length > 0) for (const listener of gameListeners) listener(replaced);
      if (!response.more && (await nextBatch()).sent.length === 0) return;
    } catch (error) {
      if (error instanceof RemoteError && error.problem === 'removed') {
        await updateFamily(link.token, { removed: true });
      }
      throw error;
    }
  }
}

/** Two open tabs share one store, so only one of them may exchange at a time. */
const alone = (task: () => Promise<void>) =>
  navigator.locks ? navigator.locks.request('chess-sync', task) : task();

let running: Promise<void> | undefined;
let again = false;

/** Shares everything now. Never fails: whatever could not be sent waits for the next try. */
export function sync(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = alone(exchange)
    .then(
      () => setProblem(null),
      (error) => setProblem(error instanceof RemoteError ? error.problem : 'offline'),
    )
    .then(() => {
      running = undefined;
      if (!again || problem) {
        again = false;
        return;
      }
      again = false;
      return sync();
    });
  return running;
}

/** Call once at the start. Without a family, nothing is ever sent. */
export function initRemote() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  watchUnsent((count) => {
    clearTimeout(timer);
    if (count > 0) timer = setTimeout(() => void sync(), AFTER_CHANGE_MS);
  });
  addEventListener('online', () => void sync());
  // Both when coming back to the app and when leaving it.
  document.addEventListener('visibilitychange', () => void sync());
  setInterval(() => {
    if (document.visibilityState === 'visible') void sync();
  }, CHECK_EVERY_MS);
  void sync();
}

export async function createFamily() {
  await enterFamily(await requestFamily());
  void keepStorage();
  await sync();
}

/** Someone on this device who seems to be in the family already. */
export interface SamePlayer {
  here: Profile;
  family: Profile;
}

/** Adds this device to a family. Returns players that may be the same person. */
export async function joinFamily(code: string): Promise<SamePlayer[]> {
  const before = await listProfiles();
  await enterFamily(await requestJoin(code));
  void keepStorage();
  await sync();
  return findSamePlayers(before, await listProfiles());
}

async function requireLink() {
  const link = await getFamily();
  if (!link) throw new RemoteError('removed');
  return link;
}

/** Replaces the code. All other devices have to join again. */
export async function renewCode() {
  const link = await requireLink();
  const { code } = await requestNewCode(link);
  await updateFamily(link.token, { code });
}

/** Everything stays on this device, and on the others. */
export async function leaveFamily() {
  const link = await requireLink();
  await sync();
  // Leaving must also work offline. The server then keeps a key that nobody has.
  await requestLeave(link).catch(() => {});
  await exitFamily();
  setProblem(null);
}

/** Deletes the family from the server. Everything stays on the devices. */
export async function deleteFamily() {
  await requestDelete(await requireLink());
  await exitFamily();
  setProblem(null);
}
