import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createTestHarness } from 'wrangler';
import {
  LIVE_PROTOCOL,
  type Membership,
  type SyncRequest,
  type SyncResponse,
} from '../src/remote/protocol';

/** The real server, running on this computer and starting empty. */
export async function startServer() {
  // The server wants the folder of the app, which is not there before the first build.
  mkdirSync(join(import.meta.dirname, '../dist'), { recursive: true });
  const harness = createTestHarness({
    root: import.meta.dirname,
    workers: [{ configPath: '../e2e/wrangler.jsonc' }],
  });
  const { url } = await harness.listen();

  const ask = (method: string, path: string, key?: string, body?: unknown) =>
    harness.fetch(`/api/${path}`, {
      method,
      headers: key ? { authorization: `Bearer ${key}` } : {},
      ...(body !== undefined && { body: typeof body === 'string' ? body : JSON.stringify(body) }),
    });
  return {
    ask,
    page: (path: string, authorization?: string) =>
      harness.fetch(path, { headers: authorization ? { authorization } : {} }),
    create: async () => (await (await ask('POST', 'family')).json()) as Membership,
    join: async (code: string) =>
      (await (await ask('POST', 'family/join', undefined, { code })).json()) as Membership,
    sync: async (link: Membership, body: SyncRequest) =>
      (await (await ask('POST', 'sync', keyOf(link), body)).json()) as SyncResponse,
    /** The live connection of a device. Browsers can only send the key as a protocol. */
    live: (link: Membership) => {
      const address = new URL('/api/live', url);
      address.protocol = 'ws:';
      return new WebSocket(address.href, [LIVE_PROTOCOL, keyOf(link)]);
    },
    stop: () => harness.close(),
  };
}

export type Server = Awaited<ReturnType<typeof startServer>>;

export const keyOf = ({ family, token }: Membership) => `${family}.${token}`;
