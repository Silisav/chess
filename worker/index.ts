import type { Color } from '../src/game/types';
import {
  type ChallengeRequest,
  type Change,
  CODE_LENGTH,
  INVITE_DAYS,
  KINDS,
  LIVE_PROTOCOL,
  MAX_BODY,
  MAX_CHANGES,
  type MatchAction,
  type MatchRequest,
  type Membership,
  REACTIONS,
  type SyncRequest,
} from '../src/remote/protocol';
import type { Env } from './env';
import type { Seat } from './rules';
import { totalsPage } from './totalsPage';

export { Family, FamilyCode } from './family';
export { RemoteGame } from './remoteGame';
export { Totals } from './totals';

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
const problem = (status: number) => json({}, status);

const newFamily = () => crypto.randomUUID().replaceAll('-', '');

/** Every digit equally likely: 250 of the 256 values a byte can have are used. */
function newCode(): string {
  let code = '';
  while (code.length < CODE_LENGTH) {
    const [byte = 255] = crypto.getRandomValues(new Uint8Array(1));
    if (byte < 250) code += byte % 10;
  }
  return code;
}

const family = (env: Env, name: string) => env.FAMILY.get(env.FAMILY.idFromName(name));
const codeOf = (env: Env, code: string) => env.FAMILY_CODE.get(env.FAMILY_CODE.idFromName(code));

const inviteOf = (env: Env, code: string) => codeOf(env, `invite:${code}`);
const game = (env: Env, id: string) => env.REMOTE_GAME.get(env.REMOTE_GAME.idFromName(id));

/** Finds a free code and points it to the family. */
async function claimCode(env: Env, name: string): Promise<string> {
  for (;;) {
    const code = newCode();
    if (await codeOf(env, code).claim(name)) return code;
  }
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function isChange(value: unknown): value is Change {
  if (!isObject(value)) return false;
  const { kind, id, base, data } = value;
  return (
    KINDS.some((known) => known === kind) &&
    typeof id === 'string' &&
    /^[\w-]{1,64}$/.test(id) &&
    Number.isSafeInteger(base) &&
    (data === null || (isObject(data) && data.id === id))
  );
}

async function readBody(request: Request): Promise<unknown> {
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY) return undefined;
  const text = await request.text();
  if (text.length > MAX_BODY) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function readSync(body: unknown): SyncRequest | undefined {
  if (!isObject(body) || !Number.isSafeInteger(body.cursor)) return undefined;
  const { cursor, changes } = body;
  if (!Array.isArray(changes) || changes.length > MAX_CHANGES) return undefined;
  // One bad change must not hold back all the others for ever.
  return {
    cursor: cursor as number,
    changes: changes.filter(isChange),
    matches: body.matches === true,
  };
}

async function createFamily(env: Env): Promise<Response> {
  const name = newFamily();
  const code = await claimCode(env, name);
  const token = await family(env, name).create(code);
  return json({ family: name, token, code } satisfies Membership);
}

function readCode(body: unknown): string | undefined {
  const code = isObject(body) ? body.code : undefined;
  return typeof code === 'string' && /^\d+$/.test(code) && code.length === CODE_LENGTH
    ? code
    : undefined;
}

async function joinFamily(env: Env, body: unknown): Promise<Response> {
  const code = readCode(body);
  if (!code) return problem(404);
  const name = await codeOf(env, code).family();
  const token = name && (await family(env, name).join(code));
  return name && token ? json({ family: name, token, code } satisfies Membership) : problem(404);
}

const isId = (value: unknown): value is string =>
  typeof value === 'string' && /^[\w-]{1,64}$/.test(value);

function isChallenge(value: unknown): value is ChallengeRequest {
  if (!isObject(value)) return false;
  const { profile, household, opponent, color } = value;
  return (
    isId(profile) &&
    isId(opponent) &&
    (household === null || isId(household)) &&
    (color === 'white' || color === 'black')
  );
}

const PLAIN_ACTIONS: readonly MatchAction['type'][] = [
  'accept',
  'decline',
  'cancel',
  'resign',
  'offerDraw',
  'acceptDraw',
  'declineDraw',
];

function isAction(value: unknown): value is MatchRequest {
  if (!isObject(value) || !isId(value.profile) || !isObject(value.action)) return false;
  const { type, move, number, emoji } = value.action;
  if (type === 'move') {
    return typeof move === 'string' && move.length <= 5 && Number.isSafeInteger(number);
  }
  if (type === 'react') return REACTIONS.some((known) => known === emoji);
  return PLAIN_ACTIONS.some((known) => known === type);
}

async function challenge(env: Env, name: string, token: string, body: unknown) {
  if (!isChallenge(body)) return problem(400);
  const allowed = await family(env, name).may(token, body.profile);
  if (allowed !== 200) return problem(allowed);
  const match = await family(env, name).prepareMatch(body.profile, body.household, body.opponent);
  if (!match) return problem(404);
  if ('open' in match) return json({ id: match.open });
  const us: Seat = { ...match.us, family: name };
  const them: Seat = { ...match.them, family: match.family ?? name };
  const color: Color = body.color;
  const id = crypto.randomUUID();
  await game(env, id).start({
    id,
    white: color === 'white' ? us : them,
    black: color === 'white' ? them : us,
    invitedBy: color,
    household: body.household,
  });
  return json({ id });
}

/** What the answers of a game mean over the web. */
const OUTCOMES = { done: 200, gone: 404, stale: 409, refused: 403 } as const;

async function actInMatch(env: Env, name: string, token: string, id: string, body: unknown) {
  if (!isAction(body)) return problem(400);
  const allowed = await family(env, name).may(token, body.profile);
  if (allowed !== 200) return problem(allowed);
  return problem(OUTCOMES[await game(env, id).act(name, body.profile, body.action)]);
}

async function createInvite(env: Env, name: string) {
  const until = Date.now() + INVITE_DAYS * 24 * 60 * 60 * 1000;
  for (;;) {
    const code = newCode();
    if (await inviteOf(env, code).claim(name, until)) return json({ code });
  }
}

/** Links two families, once a parent of the second one types the code of the first. */
async function acceptInvite(env: Env, name: string, body: unknown) {
  const code = readCode(body);
  const other = code && (await inviteOf(env, code).take(name));
  if (!other) return problem(404);
  if (await family(env, name).isLinked(other)) return json({});
  const [ours, theirs] = await Promise.all([
    family(env, name).players(),
    family(env, other).players(),
  ]);
  const id = crypto.randomUUID();
  if (!(await family(env, other).link(id, name, ours))) return problem(404);
  if (await family(env, name).link(id, other, theirs)) return json({});
  await family(env, other).unlink(id);
  return problem(404);
}

async function unlink(env: Env, name: string, id: string) {
  const other = await family(env, name).unlink(id);
  if (other) await family(env, other).unlink(id);
  return json({});
}

/**
 * The key of a device. A browser cannot add it to the request for a live connection in
 * the usual way, and an address is no place for a secret, so there it comes as a protocol.
 */
function readKey(request: Request): { name: string; token: string } | undefined {
  const protocols = request.headers.get('sec-websocket-protocol')?.split(',') ?? [];
  const sent = request.headers.get('upgrade')
    ? protocols.map((text) => text.trim()).find((text) => text !== LIVE_PROTOCOL)
    : /^Bearer (.*)$/.exec(request.headers.get('authorization') ?? '')?.[1];
  const [, name, token] = /^([0-9a-f]{32})\.([\w-]{72})$/.exec(sent ?? '') ?? [];
  return name && token ? { name, token } : undefined;
}

export default {
  async fetch(request, env): Promise<Response> {
    const { pathname } = new URL(request.url);
    const route = `${request.method} ${pathname}`;
    const [, matchId] = /^POST \/api\/match\/([\w-]{36})$/.exec(route) ?? [];
    const [, linkId] = /^DELETE \/api\/household\/([\w-]{36})$/.exec(route) ?? [];

    if (['POST /api/family', 'POST /api/family/join', 'POST /api/household'].includes(route)) {
      const key = request.headers.get('cf-connecting-ip') ?? 'unknown';
      if (!(await env.JOIN_LIMIT.limit({ key })).success) return problem(429);
      if (route === 'POST /api/family') return createFamily(env);
      if (route === 'POST /api/family/join') return joinFamily(env, await readBody(request));
    }

    if (route === 'GET /api/stats') {
      const key = `stats:${request.headers.get('cf-connecting-ip') ?? 'unknown'}`;
      if (!(await env.JOIN_LIMIT.limit({ key })).success) return problem(429);
      return totalsPage(request, env);
    }

    const known = [
      'GET /api/live',
      'POST /api/sync',
      'POST /api/match',
      'POST /api/household',
      'POST /api/household/invite',
      'POST /api/family/code',
      'POST /api/family/leave',
      'DELETE /api/family',
    ];
    if (!known.includes(route) && !matchId && !linkId) return problem(404);

    // Everything else needs the key of a device, which only opens its own family.
    const key = readKey(request);
    if (!key) return problem(401);
    const { name, token } = key;

    if (route === 'POST /api/sync') {
      const body = readSync(await readBody(request));
      if (!body) return problem(400);
      const response = await family(env, name).sync(token, body);
      return response ? json(response) : problem(401);
    }

    if (route === 'GET /api/live') {
      if (request.headers.get('upgrade') !== 'websocket') return problem(426);
      return family(env, name).fetch('https://family/live', {
        headers: { upgrade: 'websocket', 'x-token': token },
      });
    }

    if (route === 'POST /api/family/leave') {
      return (await family(env, name).leave(token)) ? json({}) : problem(401);
    }

    if (route === 'DELETE /api/family') {
      const removed = await family(env, name).remove(token);
      if (!removed) return problem(401);
      await codeOf(env, removed.code).release();
      await Promise.all(removed.links.map((link) => family(env, link.family).unlink(link.id)));
      return json({});
    }

    if (route === 'POST /api/match') {
      return challenge(env, name, token, await readBody(request));
    }
    if (matchId) return actInMatch(env, name, token, matchId, await readBody(request));

    if (!(await family(env, name).isMember(token))) return problem(401);
    if (route === 'POST /api/household/invite') return createInvite(env, name);
    if (route === 'POST /api/household') return acceptInvite(env, name, await readBody(request));
    if (linkId) return unlink(env, name, linkId);

    const code = await claimCode(env, name);
    const old = await family(env, name).renew(token, code);
    await codeOf(env, old ?? code).release();
    return old === null ? problem(401) : json({ code });
  },
} satisfies ExportedHandler<Env>;
