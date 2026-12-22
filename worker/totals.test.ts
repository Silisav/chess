import { afterAll, beforeAll, expect, it } from 'vitest';
import type { Membership } from '../src/remote/protocol';
import { keyOf, type Server, startServer } from './testServer';

let server: Server;
beforeAll(async () => {
  server = await startServer();
}, 30_000);
afterAll(() => server.stop());

const open = (password?: string) =>
  server.page('/api/stats', password === undefined ? undefined : `Basic ${btoa(`me:${password}`)}`);

/** The rows of the page, as plain numbers. */
async function read() {
  const html = await (await open('only for tests')).text();
  return [...html.matchAll(/<tr><th scope="row">.*?<\/tr>/g)].map(([row]) =>
    [...row.matchAll(/<td>(\d+)<\/td>/g)].map(([, value]) => Number(value)),
  );
}

const addPlayer = (link: Membership, id: string) =>
  server.sync(link, {
    cursor: 0,
    changes: [{ kind: 'profile', id, base: 0, data: { id, name: 'Secret', avatar: 'fox' } }],
  });

it('is closed without the password', async () => {
  for (const wrong of [undefined, '', 'guess']) {
    const answer = await open(wrong);
    expect(answer.status).toBe(401);
    expect(await answer.text()).not.toContain('Families');
  }
});

it('counts families and games between devices, without names', async () => {
  const link = await server.create();
  await server.create();
  await addPlayer(link, 'anna');
  await addPlayer(link, 'leo');
  await expect.poll(read).toEqual([[2, 2, 2], [2], [0, 0, 0]]);

  const invited = await server.ask('POST', 'match', keyOf(link), {
    profile: 'anna',
    opponent: 'leo',
    household: null,
    color: 'white',
  });
  const { id } = (await invited.json()) as { id: string };
  expect((await read())[2]).toEqual([0, 0, 0]);
  const accept = { profile: 'leo', action: { type: 'accept' } };
  // Sent twice, but it is one game.
  await server.ask('POST', `match/${id}`, keyOf(link), accept);
  await server.ask('POST', `match/${id}`, keyOf(link), accept);
  await expect.poll(read).toEqual([[2, 2, 2], [2], [1, 1, 1]]);
  expect(await (await open('only for tests')).text()).not.toContain('Secret');

  await server.ask('DELETE', 'family', keyOf(link));
  await expect.poll(read).toEqual([[1, 1, 1], [1], [1, 1, 1]]);
});
