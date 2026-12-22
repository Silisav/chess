import { cleanupOutdatedCaches, PrecacheController, PrecacheRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { isIncomplete } from './copy';

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: { url: string; revision: string | null; integrity?: string }[];
};

/**
 * Keeps the whole app on the device. Everything is stored on the first visit, and each file
 * of the app has to be exactly the one of this version. During a release a device can be sent files of
 * two versions, and a page stored beside the scripts of another one would stay empty for ever.
 */
const files = new PrecacheController();
files.addToCacheList(self.__WB_MANIFEST);
registerRoute(new PrecacheRoute(files));
registerRoute(
  new NavigationRoute(files.createHandlerBoundToURL('/index.html'), {
    denylist: [/\.txt$/, /^\/api\//],
  }),
);
cleanupOutdatedCaches();

let rescuing = false;

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      // Before this version adds its own files to the same place.
      rescuing = await isIncomplete(caches);
      await files.install(event);
      // Otherwise a new version waits, so that it never interrupts a game.
      if (rescuing) await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      await files.activate(event);
      // Without this, the first visit would only work offline after a reload. Not awaited, and
      // neither is the rest: a page that is opening waits for this to end, and they for the page.
      const claimed = self.clients.claim();
      if (rescuing) claimed.then(reopenAll).catch(() => {});
    })(),
  );
});

/** An empty page cannot do this by itself. */
async function reopenAll() {
  for (const client of await self.clients.matchAll({ type: 'window' })) {
    client.navigate(client.url).catch(() => {});
  }
}

self.addEventListener('message', ({ data }) => {
  if (data?.type === 'SKIP_WAITING') void self.skipWaiting();
});
