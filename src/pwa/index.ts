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

/** After an interrupted download, such as during a release. */
const TRY_AGAIN_MS = 30_000;
const LOOK_AGAIN_MS = 60 * 60 * 1000;
/** A page that is being closed or opened again is hidden too, but no longer exists after this. */
const LEFT_MS = 1000;
/** The browser normally switches at once. If it does not say so, the page opens again anyway. */
const SWITCH_MS = 4000;

let state: PwaState = { offlineReady: false, updateReady: false, install: null };
const listeners = new Set<() => void>();
let installPrompt: InstallPromptEvent | undefined;
let waiting: ServiceWorker | undefined;
let playing = false;

function change(changes: Partial<PwaState>) {
  state = { ...state, ...changes };
  for (const listener of listeners) listener();
}

/** Says whether someone is in the middle of a game or a puzzle, which no update may interrupt. */
export function setPlaying(value: boolean) {
  playing = value;
}

const canInterrupt = () => !playing && !document.querySelector('dialog[open]');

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

/** Opens the new version in this tab, once that does not interrupt anyone. */
function reopen() {
  if (canInterrupt()) location.reload();
  else setTimeout(reopen, 1000);
}

/** Lets the new version take over. Every open tab then opens again by itself. */
const takeOver = () => waiting?.postMessage({ type: 'SKIP_WAITING' });

/** Lets it take over while nobody is looking, but never while a page is only opening again. */
function takeOverWhenLeft() {
  setTimeout(() => {
    if (document.hidden && canInterrupt()) takeOver();
  }, LEFT_MS);
}

/** For the button. Whoever pressed it expects something to happen in any case. */
export function applyUpdate() {
  takeOver();
  setTimeout(reopen, SWITCH_MS);
}

function offer(worker: ServiceWorker) {
  waiting = worker;
  change({ updateReady: true });
  if (document.hidden) takeOverWhenLeft();
}

async function register(attempts = 5) {
  const { serviceWorker } = navigator;
  const registration = await serviceWorker.register('/sw.js');
  const follow = (worker: ServiceWorker | null) => {
    worker?.addEventListener('statechange', () => {
      if (worker.state === 'installed' && registration.active) offer(worker);
      if (worker.state === 'redundant' && worker !== waiting && attempts > 0) {
        setTimeout(() => register(attempts - 1).catch(() => {}), TRY_AGAIN_MS);
      }
    });
  };
  follow(registration.installing);
  registration.addEventListener('updatefound', () => follow(registration.installing));
  return registration;
}

/** Opens this tab again when the stored page is of another version than the one that is open. */
async function reopenIfOutdated() {
  const worker = (await navigator.serviceWorker.ready).active;
  if (worker?.state === 'activating') {
    await new Promise((done) => worker.addEventListener('statechange', done, { once: true }));
  }
  const page = await (await caches.match('/index.html', { ignoreSearch: true }))?.text();
  const own = document.querySelector('script[type="module"][src]')?.getAttribute('src');
  if (page && own && !page.includes(own)) reopen();
}

async function startWorker() {
  const { serviceWorker } = navigator;
  let controlled = Boolean(serviceWorker.controller);
  serviceWorker.addEventListener('controllerchange', () => {
    if (controlled) return reopen();
    // On the very first visit, the first worker takes over a page that is already up to date.
    controlled = true;
    reopenIfOutdated().catch(() => {});
  });
  const registration = await register();
  if (registration.waiting) {
    offer(registration.waiting);
    // It came during an earlier visit, and this one has only just begun.
    if (canInterrupt()) takeOver();
  } else if (controlled) {
    // The browser may have switched while this page was opening.
    reopenIfOutdated().catch(() => {});
  }

  const look = () => registration.update().catch(() => {});
  setInterval(look, LOOK_AGAIN_MS);
  document.addEventListener('visibilitychange', () => {
    // An installed app can stay open for days, so look again whenever it is reopened.
    if (!document.hidden) look();
    else takeOverWhenLeft();
  });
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
  if (import.meta.env.PROD && 'serviceWorker' in navigator) startWorker().catch(() => {});
}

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
