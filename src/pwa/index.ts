import { registerSW } from 'virtual:pwa-register';
import { useSyncExternalStore } from 'react';

/** Chrome and Edge offer this so an app can show its own install button. */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<unknown>;
}

interface PwaState {
  /** Everything is stored, so the app works with no connection. */
  offlineReady: boolean;
  /** A new version is downloaded and waiting. */
  updateReady: boolean;
  /** How this device can install the app, if it is not installed already. */
  install: 'prompt' | 'apple' | null;
}

let state: PwaState = { offlineReady: false, updateReady: false, install: null };
const listeners = new Set<() => void>();
let installPrompt: InstallPromptEvent | undefined;
let startUpdate: () => Promise<void> = async () => {};

function change(changes: Partial<PwaState>) {
  state = { ...state, ...changes };
  for (const listener of listeners) listener();
}

/** Safari on iPhone and iPad has no install prompt. iPads call themselves Macs. */
function isAppleTouchDevice() {
  return (
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
  );
}

function isInstalled() {
  return (
    matchMedia('(display-mode: standalone)').matches ||
    ('standalone' in navigator && navigator.standalone === true)
  );
}

/**
 * The service worker only becomes ready once everything is stored. The store is checked
 * too, because a browser may clear it later.
 */
async function checkOfflineReady() {
  try {
    await navigator.serviceWorker.ready;
    const page = await caches.match('/index.html', { ignoreSearch: true });
    change({ offlineReady: Boolean(page) });
  } catch {
    // Not supported here, so the app needs a connection.
  }
}

/** Call once at the start. */
export function initPwa() {
  if (!isInstalled()) {
    if (isAppleTouchDevice()) change({ install: 'apple' });
    addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      installPrompt = event as InstallPromptEvent;
      change({ install: 'prompt' });
    });
    addEventListener('appinstalled', () => change({ install: null }));
  }

  void checkOfflineReady();
  startUpdate = registerSW({
    immediate: true,
    onNeedRefresh: () => change({ updateReady: true }),
    onRegisteredSW: (_url, registration) => {
      // An installed app can stay open for days, so look again whenever it is reopened.
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') registration?.update().catch(() => {});
      });
    },
  });
}

/** Switches to the new version, which reloads the app. */
export const applyUpdate = () => startUpdate();

export async function showInstallPrompt() {
  await installPrompt?.prompt();
  // The browser allows each prompt to be used once.
  installPrompt = undefined;
  change({ install: null });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const usePwa = () => useSyncExternalStore(subscribe, () => state);
