import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Change, Membership } from '../src/remote/protocol';
import { keyOf, type Server, startServer } from './testServer';

let server: Server;
beforeAll(async () => {
  server = await startServer();
}, 30_000);
afterAll(() => server.stop());

const change = (id: string, data: object | null = {}, base = 0): Change => ({
  kind: 'profile',
  id,
  base,
  data: data && { id, ...data },
});
const everything = async (link: Membership) =>
  (await server.sync(link, { cursor: 0, changes: [] })).changes;
const status = async (method: string, path: string, key?: string, body?: unknown) =>
  (await server.ask(method, path, key, body)).status;

describe('a family', () => {
  it('is shared by every device that has its code', async () => {
    const first = await server.create();
    expect(first.code).toMatch(/^\d{12}$/);
    await server.sync(first, { cursor: 0, changes: [change('anna', { name: 'Anna' })] });
    const second = await server.join(first.code);
    expect(second.family).toBe(first.family);
    expect(second.token).not.toBe(first.token);
    expect(await everything(second)).toMatchObject([{ id: 'anna', data: { name: 'Anna' } }]);
  });

  it('cannot be read or changed by another family', async () => {
    const [ours, theirs] = [await server.create(), await server.create()];
    await server.sync(ours, { cursor: 0, changes: [change('anna', { name: 'Anna' })] });
    // The same name and id elsewhere is somebody else.
    await server.sync(theirs, { cursor: 0, changes: [change('anna', { name: 'Stranger' })] });
    await server.sync(theirs, { cursor: 0, changes: [change('anna', null, 1)] });
    expect(await everything(ours)).toMatchObject([{ id: 'anna', data: { name: 'Anna' } }]);
    expect(await everything(theirs)).toMatchObject([{ id: 'anna', data: null }]);

    // Their own key does not open our family, for any request.
    const forged = `${ours.family}.${theirs.token}`;
    const nothing = { cursor: 0, changes: [] };
    expect(await status('POST', 'sync', forged, nothing)).toBe(401);
    expect(await status('POST', 'family/code', forged)).toBe(401);
    expect(await status('POST', 'family/leave', forged)).toBe(401);
    expect(await status('DELETE', 'family', forged)).toBe(401);
    expect(await status('POST', 'sync', keyOf(ours), nothing)).toBe(200);
    // Nor did trying to change the code break it.
    expect(await status('POST', 'family/join', undefined, { code: ours.code })).toBe(200);
  });

  it('is closed to anyone without a key', async () => {
    const { family, code } = await server.create();
    const nothing = { cursor: 0, changes: [] };
    for (const key of [undefined, '', family, `${family}.`, `${family}.${code}`]) {
      expect(await status('POST', 'sync', key, nothing)).toBe(401);
    }
    const unknown = `${'0'.repeat(32)}.${crypto.randomUUID()}${crypto.randomUUID()}`;
    expect(await status('POST', 'sync', unknown, nothing)).toBe(401);
    for (const wrong of ['000000000000', '1', '', 5, null, { a: 1 }]) {
      expect(await status('POST', 'family/join', undefined, { code: wrong })).toBe(404);
    }
    expect(await status('GET', 'family', undefined)).toBe(404);
  });

  it('can change its code, which signs out every other device', async () => {
    const parent = await server.create();
    const lost = await server.join(parent.code);
    const renewed = await server.ask('POST', 'family/code', keyOf(parent));
    const { code } = (await renewed.json()) as { code: string };
    expect(code).not.toBe(parent.code);
    expect(await status('POST', 'family/join', undefined, { code: parent.code })).toBe(404);
    expect(await status('POST', 'sync', keyOf(lost), { cursor: 0, changes: [] })).toBe(401);
    expect((await server.join(code)).family).toBe(parent.family);
    expect(await everything(parent)).toEqual([]);
  });

  it('forgets a device that leaves, and everything when it is deleted', async () => {
    const first = await server.create();
    const second = await server.join(first.code);
    await server.sync(first, { cursor: 0, changes: [change('anna')] });
    expect(await status('POST', 'family/leave', keyOf(second))).toBe(200);
    expect(await status('POST', 'sync', keyOf(second), { cursor: 0, changes: [] })).toBe(401);
    expect(await everything(first)).toHaveLength(1);
    expect(await status('DELETE', 'family', keyOf(first))).toBe(200);
    expect(await status('POST', 'sync', keyOf(first), { cursor: 0, changes: [] })).toBe(401);
    expect(await status('POST', 'family/join', undefined, { code: first.code })).toBe(404);
  });
});

describe('the server', () => {
  it('refuses what it cannot read and skips changes that make no sense', async () => {
    const link = await server.create();
    const send = (body: unknown) => status('POST', 'sync', keyOf(link), body);
    expect(await send('not JSON')).toBe(400);
    expect(await send({ cursor: 0 })).toBe(400);
    expect(await send({ cursor: 0, changes: Array(101).fill(change('a')) })).toBe(400);
    expect(await send({ cursor: 0, changes: [change('a', { x: 'x'.repeat(1_000_001) })] })).toBe(
      400,
    );
    const odd = [
      null,
      { ...change('a'), kind: 'secret' },
      { ...change('a'), id: '../a' },
      { ...change('a'), data: { id: 'b' } },
      { ...change('a'), base: 'x' },
    ];
    expect(await send({ cursor: 0, changes: [...odd, change('good')] })).toBe(200);
    expect((await everything(link)).map(({ id }) => id)).toEqual(['good']);
  });

  it('sends a long history in parts, without losing or repeating anything', async () => {
    const link = await server.create();
    const ids = Array.from({ length: 450 }, (_, index) => `p${index}`);
    for (let start = 0; start < ids.length; start += 100) {
      const changes = ids.slice(start, start + 100).map((id) => change(id));
      await server.sync(link, { cursor: 0, changes });
    }
    const other = await server.join(link.code);
    const received: string[] = [];
    let [cursor, more] = [0, true];
    while (more) {
      const answer = await server.sync(other, { cursor, changes: [] });
      received.push(...answer.changes.map(({ id }) => id));
      ({ cursor, more } = answer);
    }
    expect(received).toEqual(ids);
  });
});
