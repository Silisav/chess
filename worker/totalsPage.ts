import type { Env } from './env';
import { fingerprint } from './fingerprint';
import { totals } from './totals';

const HEADERS = { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' };

/** The password someone typed in the browser's own window. The user name does not matter. */
function readPassword(request: Request): string | undefined {
  const [, sent] = /^Basic (.+)$/.exec(request.headers.get('authorization') ?? '') ?? [];
  try {
    const text = new TextDecoder().decode(
      Uint8Array.from(atob(sent ?? ''), (letter) => letter.charCodeAt(0)),
    );
    return text.includes(':') ? text.slice(text.indexOf(':') + 1) : undefined;
  } catch {
    return undefined;
  }
}

/** A page with totals for the owner. Without a password in the settings, there is no page. */
export async function totalsPage(request: Request, env: Env): Promise<Response> {
  if (!env.STATS_KEY) return Response.json({}, { status: 404, headers: HEADERS });
  const password = readPassword(request);
  // Comparing fingerprints takes equally long however much of a guess is right.
  if (!password || (await fingerprint(password)) !== (await fingerprint(env.STATS_KEY))) {
    return new Response('Password needed', {
      status: 401,
      headers: { ...HEADERS, 'www-authenticate': 'Basic realm="Skaki", charset="UTF-8"' },
    });
  }
  const counts = await totals(env).read();
  const row = (label: string, ...values: (number | string)[]) =>
    `<tr><th scope="row">${label}</th>${values.map((value) => `<td>${value}</td>`).join('')}</tr>`;
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width"><title>Skaki totals</title>
<style>
body { max-width: 32rem; margin: 2rem auto; padding: 0 1rem; font: 1.125rem/1.5 system-ui; }
table { width: 100%; border-collapse: collapse; }
th, td { padding: 0.5rem; border-bottom: 1px solid #ccc; text-align: right; }
th:first-child { text-align: left; font-weight: normal; }
p { color: #555; font-size: 1rem; }
</style></head><body>
<h1>Skaki totals</h1>
<table>
<thead><tr><td></td><th scope="col">7 days</th><th scope="col">30 days</th><th scope="col">All</th></tr></thead>
<tbody>
${row('Families that opened the app', counts.activeWeek, counts.activeMonth, counts.families)}
${row('New families', '', counts.newFamilies, '')}
${row('Games between two devices', counts.gamesWeek, counts.gamesMonth, counts.games)}
</tbody></table>
<p>Counted since December 2026. People who play without a family are not counted.</p>
</body></html>`;
  return new Response(html, {
    headers: {
      ...HEADERS,
      'content-type': 'text/html; charset=utf-8',
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'",
    },
  });
}
