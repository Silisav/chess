/** The scripts and styles that a page of the app cannot do without. */
export const neededFiles = (html: string) =>
  [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(([, path]) => path as string);

/** Whether a page is stored on this device without the files it needs, so that it stays empty. */
export async function isIncomplete(storage: Pick<CacheStorage, 'keys' | 'open'>) {
  for (const name of await storage.keys()) {
    if (!name.includes('precache')) continue;
    const cache = await storage.open(name);
    for (const request of await cache.keys()) {
      if (new URL(request.url).pathname !== '/index.html') continue;
      const html = (await (await cache.match(request))?.text()) ?? '';
      for (const path of neededFiles(html)) if (!(await cache.match(path))) return true;
    }
  }
  return false;
}
