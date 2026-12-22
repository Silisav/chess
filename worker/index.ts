import {
  type Change,
  CODE_LENGTH,
  KINDS,
  MAX_BODY,
  MAX_CHANGES,
  type Membership,
  type SyncRequest,
} from '../src/remote/protocol';
import type { Family, FamilyCode } from './family';

export { Family, FamilyCode } from './family';

interface Env {
  FAMILY: DurableObjectNamespace<Family>;
  FAMILY_CODE: DurableObjectNamespace<FamilyCode>;
  /** Slows down anyone who tries codes one after another. */
  JOIN_LIMIT: RateLimit;
}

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
  return { cursor: cursor as number, changes: changes.filter(isChange) };
}

async function createFamily(env: Env): Promise<Response> {
  const name = newFamily();
  const code = await claimCode(env, name);
  const token = await family(env, name).create(code);
  return json({ family: name, token, code } satisfies Membership);
}

async function joinFamily(env: Env, body: unknown): Promise<Response> {
  const code = isObject(body) ? body.code : undefined;
  if (typeof code !== 'string' || !/^\d+$/.test(code) || code.length !== CODE_LENGTH) {
    return problem(404);
  }
  const name = await codeOf(env, code).family();
  const token = name && (await family(env, name).join(code));
  return name && token ? json({ family: name, token, code } satisfies Membership) : problem(404);
}

export default {
  async fetch(request, env): Promise<Response> {
    const { pathname } = new URL(request.url);
    const route = `${request.method} ${pathname}`;

    if (route === 'POST /api/family' || route === 'POST /api/family/join') {
      const key = request.headers.get('cf-connecting-ip') ?? 'unknown';
      if (!(await env.JOIN_LIMIT.limit({ key })).success) return problem(429);
      if (route === 'POST /api/family') return createFamily(env);
      return joinFamily(env, await readBody(request));
    }

    const known = ['POST /api/sync', 'POST /api/family/code', 'POST /api/family/leave'];
    if (!known.includes(route) && route !== 'DELETE /api/family') return problem(404);

    // Everything else needs the key of a device, which only opens its own family.
    const key = /^Bearer ([0-9a-f]{32})\.([\w-]{72})$/.exec(
      request.headers.get('authorization') ?? '',
    );
    const [, name, token] = key ?? [];
    if (!name || !token) return problem(401);

    if (route === 'POST /api/sync') {
      const body = readSync(await readBody(request));
      if (!body) return problem(400);
      const response = await family(env, name).sync(token, body);
      return response ? json(response) : problem(401);
    }

    if (route === 'POST /api/family/leave') {
      return (await family(env, name).leave(token)) ? json({}) : problem(401);
    }

    if (route === 'DELETE /api/family') {
      const code = await family(env, name).remove(token);
      if (code === null) return problem(401);
      await codeOf(env, code).release();
      return json({});
    }

    const code = await claimCode(env, name);
    const old = await family(env, name).renew(token, code);
    await codeOf(env, old ?? code).release();
    return old === null ? problem(401) : json({ code });
  },
} satisfies ExportedHandler<Env>;
