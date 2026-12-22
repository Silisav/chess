import { type ComponentProps, useEffect, useRef } from 'react';

/** Whether a screen has been shown before. The first one leaves the focus where it is. */
let started = false;

/** What someone most likely wants next: the button that stands out, or else the board. */
const NEXT = ['.next-step .button-primary:enabled', '.board-buttons [tabindex="0"]'];

const nothingFocused = () => !document.activeElement || document.activeElement === document.body;

/**
 * The main part of the page. With a keyboard or a screen reader, a button that disappears
 * takes the focus with it. A new screen then starts at its title, so that it is read out,
 * and on the same screen the focus goes to what comes next.
 */
export function Screen(props: ComponentProps<'main'>) {
  const ref = useRef<HTMLElement>(null);
  const focused = useRef<Element>(null);

  useEffect(() => {
    const title = ref.current?.querySelector('h1');
    if (started && title && nothingFocused()) {
      title.tabIndex = -1;
      title.focus({ preventScroll: true });
    }
    started = true;
  }, []);

  // After every change, because any of them can remove a button.
  useEffect(() => {
    const last = focused.current;
    if (!last || !nothingFocused() || (last.isConnected && !last.matches(':disabled'))) return;
    const next = NEXT.map((one) => ref.current?.querySelector<HTMLElement>(one)).find(Boolean);
    next?.focus({ preventScroll: true });
  });

  return (
    <main
      {...props}
      ref={ref}
      onFocus={(event) => {
        focused.current = event.target;
      }}
    />
  );
}
