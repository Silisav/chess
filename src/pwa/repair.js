/**
 * Part of the page itself, so that it still works when nothing else of the app does. When a
 * script or the styles are missing, it removes the stored copy of the app and opens the newest
 * version. Players and games are kept somewhere else and stay. `MESSAGES` is filled in by the
 * build, with the texts of every language.
 */
(() => {
  const messages = MESSAGES;
  const KEY = 'chess.repairs';
  let started = false;

  function explain() {
    let locale;
    try {
      locale = localStorage.getItem('chess.locale');
    } catch {}
    const [title, help, again] = messages[locale] ?? messages.el;
    const main = document.createElement('main');
    main.style.cssText = 'padding:20vh 1rem;text-align:center;font:1.125rem/1.4 system-ui';
    const heading = document.createElement('h1');
    const text = document.createElement('p');
    const button = document.createElement('button');
    heading.textContent = title;
    text.textContent = help;
    button.textContent = again;
    button.style.cssText = 'min-height:48px;padding:0 1.5rem;font:inherit';
    button.onclick = () => location.reload();
    main.append(heading, text, button);
    document.body.replaceChildren(main);
  }

  async function repair(lost) {
    // More than once in a minute means that it does not help.
    let before = 0;
    try {
      before = Number(sessionStorage.getItem(KEY));
      sessionStorage.setItem(KEY, String(Date.now()));
    } catch {}
    if (Date.now() - before < 60_000) return explain();
    try {
      // A new version took over while this page was opening. It is complete.
      const page = await caches.match('/index.html', { ignoreSearch: true });
      if (page && !(await page.text()).includes(lost)) return location.reload();
      // The address is new, so this comes from the internet. Without it, nothing is removed.
      const answer = await fetch(`/?repair=${Date.now()}`, { cache: 'no-store' });
      if (!answer.ok) return explain();
      const workers = (await navigator.serviceWorker?.getRegistrations()) ?? [];
      await Promise.all(workers.map((worker) => worker.unregister()));
      await Promise.all((await caches.keys()).map((name) => caches.delete(name)));
      location.reload();
    } catch {
      explain();
    }
  }

  // Files that do not load are only reported on the way down, not to the window itself.
  addEventListener(
    'error',
    ({ target }) => {
      const lost = String(target?.src ?? target?.href).replace(location.origin, '');
      if (started || !lost.startsWith('/assets/index-')) return;
      started = true;
      if (document.readyState === 'loading')
        addEventListener('DOMContentLoaded', () => repair(lost));
      else repair(lost);
    },
    true,
  );
})();
