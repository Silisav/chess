import { LIVE_PROTOCOL, NEWS } from './protocol';

/** How often to check that the connection still works. A dead one looks like a quiet one. */
const PULSE_MS = 20_000;
const FIRST_RETRY_MS = 1000;
const LAST_RETRY_MS = 30_000;

/**
 * Keeps a connection to the server while someone looks at the app, so that moves show up
 * at once. It only ever says that there is news. Asking for it is up to `onNews`, which
 * also runs after every new connection, because anything may have happened in between.
 */
export function createLive(onNews: () => void) {
  let key: string | undefined;
  let socket: WebSocket | undefined;
  let pulse: ReturnType<typeof setInterval> | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let failures = 0;

  function close() {
    clearInterval(pulse);
    clearTimeout(retry);
    const old = socket;
    socket = undefined;
    old?.close();
  }

  function open() {
    close();
    if (!key || document.visibilityState !== 'visible') return;
    const opened = new WebSocket(
      `${location.origin.replace(/^http/, 'ws')}/api/live`,
      // A browser cannot send the key in any other way, except in the address.
      [LIVE_PROTOCOL, key],
    );
    socket = opened;
    let answered = true;
    const lost = () => {
      if (socket !== opened) return;
      close();
      retry = setTimeout(open, Math.min(LAST_RETRY_MS, FIRST_RETRY_MS * 2 ** failures));
      failures += 1;
    };
    opened.onopen = () => {
      failures = 0;
      onNews();
    };
    opened.onmessage = ({ data }) => {
      answered = true;
      if (data === NEWS && socket === opened) onNews();
    };
    opened.onclose = lost;
    pulse = setInterval(() => {
      if (!answered || opened.readyState !== WebSocket.OPEN) return lost();
      answered = false;
      opened.send('ping');
    }, PULSE_MS);
  }

  document.addEventListener('visibilitychange', open);
  addEventListener('online', open);

  return {
    /** Connects as this device, or not at all when it is in no family. */
    use(next: string | undefined) {
      if (next === key) return;
      key = next;
      failures = 0;
      open();
    },
  };
}
