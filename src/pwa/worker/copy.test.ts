import { describe, expect, it } from 'vitest';
import { isIncomplete, neededFiles } from './copy';

const page = (version: string) =>
  `<script type="module" src="/assets/index-${version}.js"></script>
   <link rel="stylesheet" href="/assets/index-${version}.css"><link rel="icon" href="/icon.svg">`;

/** What a browser keeps, with the content of each file by its address. */
const stored = (files: Record<string, string>, name = 'workbox-precache-v2-https://chess.test/') =>
  ({
    keys: async () => [name],
    open: async () => ({
      keys: async () => Object.keys(files).map((path) => new Request(`https://chess.test${path}`)),
      match: async (request: Request | string) => {
        const { pathname, search } = new URL(
          typeof request === 'string' ? request : request.url,
          'https://chess.test',
        );
        const body = files[pathname + search];
        return body === undefined ? undefined : new Response(body);
      },
    }),
  }) as unknown as CacheStorage;

it('finds the files of the app in its page', () => {
  expect(neededFiles(page('a'))).toEqual(['/assets/index-a.js', '/assets/index-a.css']);
});

describe('isIncomplete', () => {
  const PAGE = '/index.html?__WB_REVISION__=1';

  it('accepts a complete copy, or none', async () => {
    expect(await isIncomplete(stored({}))).toBe(false);
    const complete = { [PAGE]: page('a'), '/assets/index-a.js': '', '/assets/index-a.css': '' };
    expect(await isIncomplete(stored(complete))).toBe(false);
  });

  it('notices an old page beside the files of a new version', async () => {
    const mixed = { [PAGE]: page('a'), '/assets/index-b.js': '', '/assets/index-b.css': '' };
    expect(await isIncomplete(stored(mixed))).toBe(true);
  });

  it('notices one lost file', async () => {
    expect(await isIncomplete(stored({ [PAGE]: page('a'), '/assets/index-a.js': '' }))).toBe(true);
  });

  it('leaves the storage of others alone', async () => {
    expect(await isIncomplete(stored({ [PAGE]: page('a') }, 'something else'))).toBe(false);
  });
});
