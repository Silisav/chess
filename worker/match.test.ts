import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Household, Match, MatchAction, Membership } from '../src/remote/protocol';
import { keyOf, type Server, startServer } from './testServer';

let server: Server;
beforeAll(async () => {
  server = await startServer();
}, 30_000);
afterAll(() => server.stop());

/** One device of a family, with what it knows. */
class Device {
  cursor = 0;
  readonly matches = new Map<string, Match>();
  readonly households = new Map<string, Household>();
  readonly link: Membership;

  constructor(link: Membership) {
    this.link = link;
  }

  async sync() {
    const answer = await server.sync(this.link, {
      cursor: this.cursor,
      changes: [],
      matches: true,
    });
    this.cursor = answer.cursor;
    for (const { kind, id, data } of answer.changes) {
      const known = { match: this.matches, household: this.households }[kind as 'match'];
      if (!known) continue;
      if (data) known.set(id, data as unknown as Match);
      else known.delete(id);
    }
    return this;
  }

  async addPlayer(id: string, name = id) {
    const data = { id, name, avatar: 'fox', createdAt: 1, updatedAt: 1, theme: 'playful' };
    await server.sync(this.link, {
      cursor: 0,
      changes: [{ kind: 'profile', id, base: 0, data }],
    });
  }

  async ask(method: string, path: string, body?: unknown) {
    return server.ask(method, path, keyOf(this.link), body);
  }

  challenge(profile: string, opponent: string, household: string | null = null, color = 'white') {
    return this.ask('POST', 'match', { profile, opponent, household, color });
  }

  async act(id: string, profile: string, action: MatchAction) {
    return (await this.ask('POST', `match/${id}`, { profile, action })).status;
  }

  move(id: string, profile: string, move: string, number: number) {
    return this.act(id, profile, { type: 'move', move, number });
  }
}

async function family(...players: string[]) {
  const device = new Device(await server.create());
  for (const player of players) await device.addPlayer(player);
  return device;
}

/** Two families that are linked, with the same link id on both sides. */
async function linked() {
  const north = await family('anna');
  const south = await family('leo');
  const { code } = (await (await north.ask('POST', 'household/invite')).json()) as { code: string };
  expect((await south.ask('POST', 'household', { code })).status).toBe(200);
  await Promise.all([north.sync(), south.sync()]);
  const [id = ''] = north.households.keys();
  return { north, south, id, code };
}

async function start(from: Device, to: Device, household: string | null) {
  const response = await from.challenge('anna', 'leo', household);
  const { id } = (await response.json()) as { id: string };
  expect(await to.act(id, 'leo', { type: 'accept' })).toBe(200);
  return id;
}

describe('a game inside a family', () => {
  it('is played from two devices', async () => {
    const phone = await family('anna', 'leo');
    const tablet = new Device(await server.join(phone.link.code));
    const { id } = (await (await phone.challenge('anna', 'leo')).json()) as { id: string };
    await tablet.sync();
    expect(tablet.matches.get(id)).toMatchObject({ state: 'invited', household: null });
    expect(await tablet.act(id, 'leo', { type: 'accept' })).toBe(200);
    expect(await phone.move(id, 'anna', 'f2f3', 0)).toBe(200);
    expect(await tablet.move(id, 'leo', 'e7e5', 1)).toBe(200);
    expect(await phone.move(id, 'anna', 'g2g4', 2)).toBe(200);
    expect(await tablet.move(id, 'leo', 'd8h4', 3)).toBe(200);
    for (const device of [phone, tablet]) {
      expect((await device.sync()).matches.get(id)).toMatchObject({
        moves: ['f2f3', 'e7e5', 'g2g4', 'd8h4'],
        state: 'over',
        result: '0-1',
      });
    }
  });

  it('refuses moves that are illegal, out of turn, too late or by someone else', async () => {
    const home = await family('anna', 'leo', 'nora');
    const id = await start(home, home, null);
    expect(await home.move(id, 'leo', 'e7e5', 0)).toBe(403);
    expect(await home.move(id, 'anna', 'e2e5', 0)).toBe(403);
    expect(await home.move(id, 'nora', 'e2e4', 0)).toBe(404);
    expect(await home.move(id, 'anna', 'e2e4', 0)).toBe(200);
    expect(await home.move(id, 'anna', 'd2d4', 0)).toBe(409);
    // The answer got lost, so the device asks again.
    expect(await home.move(id, 'anna', 'e2e4', 0)).toBe(200);
    expect((await home.sync()).matches.get(id)?.moves).toEqual(['e2e4']);
  });

  it('is only one at a time for the same two players', async () => {
    const home = await family('anna', 'leo');
    const id = await start(home, home, null);
    expect(await (await home.challenge('leo', 'anna')).json()).toEqual({ id });
    expect(await home.act(id, 'leo', { type: 'resign' })).toBe(200);
    expect(await (await home.challenge('leo', 'anna')).json()).not.toEqual({ id });
  });

  it('cannot be started with oneself or a stranger', async () => {
    const home = await family('anna');
    expect((await home.challenge('anna', 'anna')).status).toBe(404);
    expect((await home.challenge('anna', 'leo')).status).toBe(404);
    expect((await home.challenge('leo', 'anna')).status).toBe(403);
    expect((await home.challenge('anna', 'leo', 'made-up')).status).toBe(404);
  });

  it('disappears when the invitation is taken back', async () => {
    const home = await family('anna', 'leo');
    const { id } = (await (await home.challenge('anna', 'leo')).json()) as { id: string };
    expect((await home.sync()).matches.has(id)).toBe(true);
    expect(await home.act(id, 'anna', { type: 'cancel' })).toBe(200);
    expect((await home.sync()).matches.has(id)).toBe(false);
    expect(await home.act(id, 'leo', { type: 'accept' })).toBe(404);
  });

  it('is lost by a player who is deleted', async () => {
    const home = await family('anna', 'leo');
    const id = await start(home, home, null);
    await server.sync(home.link, {
      cursor: 0,
      changes: [{ kind: 'profile', id: 'leo', base: 99, data: null }],
    });
    await expect
      .poll(async () => (await home.sync()).matches.get(id))
      .toMatchObject({ state: 'over', result: '1-0', reason: 'resigned' });
  });

  it('takes a few reactions, but not many at once and nothing else', async () => {
    const home = await family('anna', 'leo');
    const id = await start(home, home, null);
    expect(await home.act(id, 'anna', { type: 'react', emoji: '👍' })).toBe(200);
    expect(await home.act(id, 'anna', { type: 'react', emoji: '👏' })).toBe(403);
    expect(await home.act(id, 'leo', { type: 'react', emoji: '👏' })).toBe(200);
    expect(await home.act(id, 'leo', { type: 'react', emoji: 'hello' as '👍' })).toBe(400);
    expect((await home.sync()).matches.get(id)?.reactions).toEqual({
      white: { emoji: '👍', ply: 0 },
      black: { emoji: '👏', ply: 0 },
    });
  });
});

describe('linked households', () => {
  it('see names and animals only, also after a change', async () => {
    const { north, south, id } = await linked();
    expect(north.households.get(id)).toEqual({
      id,
      players: [{ id: 'leo', name: 'leo', avatar: 'fox' }],
    });
    await south.addPlayer('mia', 'Mia');
    await expect
      .poll(async () => (await north.sync()).households.get(id)?.players.map(({ name }) => name))
      .toEqual(['leo', 'Mia']);
  });

  it('play each other', async () => {
    const { north, south, id: link } = await linked();
    const id = await start(north, south, link);
    expect(await north.move(id, 'anna', 'e2e4', 0)).toBe(200);
    expect((await south.sync()).matches.get(id)).toMatchObject({
      moves: ['e2e4'],
      household: link,
      white: { name: 'anna', ours: false },
      black: { name: 'leo', ours: true },
    });
    // The other family's player cannot be used from here.
    expect(await north.move(id, 'leo', 'e7e5', 1)).toBe(403);
  });

  it('are linked by a code that works once, and not for its own family', async () => {
    const { north, code } = await linked();
    const third = await family('zoe');
    expect((await third.ask('POST', 'household', { code })).status).toBe(404);
    const invite = (await (await north.ask('POST', 'household/invite')).json()) as { code: string };
    expect((await north.ask('POST', 'household', invite)).status).toBe(404);
    expect((await third.ask('POST', 'household', invite)).status).toBe(200);
    // It is not a way into the family itself.
    expect((await server.ask('POST', 'family/join', undefined, invite)).status).toBe(404);
  });

  it('can be separated by either side, which gives up open games', async () => {
    const { north, south, id: link } = await linked();
    const id = await start(north, south, link);
    expect((await south.ask('DELETE', `household/${link}`)).status).toBe(200);
    for (const device of [north, south]) {
      await device.sync();
      expect(device.households.size).toBe(0);
      expect(device.matches.get(id)).toMatchObject({ state: 'over', result: '1-0' });
    }
    expect((await north.challenge('anna', 'leo', link)).status).toBe(404);
  });

  it('are separated when one of the families is deleted', async () => {
    const { north, south, id: link } = await linked();
    const id = await start(north, south, link);
    expect((await south.ask('DELETE', 'family')).status).toBe(200);
    await north.sync();
    expect(north.households.size).toBe(0);
    expect(north.matches.get(id)).toMatchObject({ state: 'over', result: '1-0' });
  });

  it('keep strangers out', async () => {
    const { north, south, id: link } = await linked();
    const id = await start(north, south, link);
    const stranger = await family('anna');
    expect(await stranger.move(id, 'anna', 'e2e4', 0)).toBe(404);
    expect((await stranger.ask('DELETE', `household/${link}`)).status).toBe(200);
    expect((await north.sync()).households.size).toBe(1);
    for (const path of ['match', `match/${id}`, 'household/invite', 'household']) {
      expect((await server.ask('POST', path, undefined, {})).status, path).toBe(401);
    }
  });
});

describe('the live connection', () => {
  /** Counts the news that arrives. */
  async function listen(device: Device) {
    const socket = server.live(device.link);
    const heard: string[] = [];
    socket.onmessage = ({ data }) => heard.push(data);
    await new Promise((resolve, reject) => {
      socket.onopen = resolve;
      socket.onerror = reject;
    });
    return { socket, heard };
  }

  it('says when there is something new, but never what', async () => {
    const { north, south, id: link } = await linked();
    const { socket, heard } = await listen(south);
    await north.challenge('anna', 'leo', link);
    await expect.poll(() => heard).toContain('news');
    expect(new Set(heard)).toEqual(new Set(['news']));
    socket.send('ping');
    await expect.poll(() => heard).toContain('pong');
    socket.close();
  });

  it('does not tell a device about its own changes', async () => {
    const phone = await family('anna');
    const tablet = new Device(await server.join(phone.link.code));
    const [here, there] = await Promise.all([listen(phone), listen(tablet)]);
    await phone.addPlayer('leo');
    await expect.poll(() => there.heard).toEqual(['news']);
    expect(here.heard).toEqual([]);
    here.socket.close();
    there.socket.close();
  });

  it('is refused without a key, and ends when the device is signed out', async () => {
    const phone = await family('anna');
    const tablet = new Device(await server.join(phone.link.code));
    const { socket, heard } = await listen(tablet);
    expect((await phone.ask('POST', 'family/code')).status).toBe(200);
    await expect.poll(() => heard).toEqual(['news']);
    await expect.poll(() => socket.readyState).toBeGreaterThan(WebSocket.OPEN);
    await expect(listen(tablet)).rejects.toBeDefined();
  });
});

it('hides games from versions of the app that cannot store them', async () => {
  const home = await family('anna', 'leo');
  await start(home, home, null);
  const { changes } = await server.sync(home.link, { cursor: 0, changes: [] });
  expect(changes.map(({ kind }) => kind)).toEqual(['profile', 'profile']);
});

describe('deleting a family', () => {
  it('deletes its finished games, while the other family keeps its own copy', async () => {
    const { north, south, id: household } = await linked();
    const id = await start(north, south, household);
    expect(await north.act(id, 'anna', { type: 'resign' })).toBe(200);
    // It is still there after it is over.
    expect(await south.act(id, 'leo', { type: 'offerDraw' })).toBe(409);
    expect((await north.ask('DELETE', 'family')).status).toBe(200);
    expect(await south.act(id, 'leo', { type: 'offerDraw' })).toBe(404);
    expect((await south.sync()).matches.get(id)).toMatchObject({ state: 'over', result: '0-1' });
  });

  it('ends an open game for the other family, and then deletes it', async () => {
    const { north, south, id: household } = await linked();
    const id = await start(north, south, household);
    expect((await north.ask('DELETE', 'family')).status).toBe(200);
    expect((await south.sync()).matches.get(id)).toMatchObject({ state: 'over', result: '0-1' });
    expect(await south.act(id, 'leo', { type: 'offerDraw' })).toBe(404);
  });
});
