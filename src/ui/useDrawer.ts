import { type PointerEvent, type RefObject, useLayoutEffect, useRef } from 'react';

/** On a phone, windows slide up from the bottom. This has to match the styles. */
const isDrawer = () => matchMedia('(max-width: 480px)').matches;
/** Further than this, or a quick flick, puts the drawer away. */
const FAR_PX = 90;
const FLICK_PX_PER_MS = 0.5;

/** Keeps a drawer above the keyboard, which would otherwise cover its lower half. */
function useKeyboardSpace(ref: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const measure = () => {
      const style = ref.current?.style;
      // Zooming in makes the visible part smaller too, and is no reason to move.
      if (view.scale > 1.01) {
        style?.removeProperty('--keyboard');
        style?.removeProperty('--visible-height');
        return;
      }
      // Not `innerHeight`, which on an iPhone shrinks while the keyboard moves the page.
      const { clientHeight } = document.documentElement;
      const covered = Math.max(0, clientHeight - view.height - view.offsetTop);
      style?.setProperty('--keyboard', `${Math.round(covered)}px`);
      style?.setProperty('--visible-height', `${Math.round(view.height)}px`);
    };
    measure();
    view.addEventListener('resize', measure);
    view.addEventListener('scroll', measure);
    return () => {
      view.removeEventListener('resize', measure);
      view.removeEventListener('scroll', measure);
    };
  }, [ref]);
}

/**
 * Lets a finger pull a drawer away by its title. `direction` is where it goes: down (1), or
 * up (-1) for a player on the other side of the board.
 */
export function useDrawer(
  ref: RefObject<HTMLElement | null>,
  direction: 1 | -1,
  onClose: () => void,
) {
  const start = useRef<{ y: number; time: number }>(undefined);
  useKeyboardSpace(ref);

  const pulled = (event: PointerEvent) =>
    start.current ? Math.max(0, (event.clientY - start.current.y) * direction) : 0;
  function release() {
    start.current = undefined;
    ref.current?.style.removeProperty('translate');
  }

  return {
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (!isDrawer() || !event.isPrimary || (event.target as Element).closest('button')) return;
      start.current = { y: event.clientY, time: event.timeStamp };
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove: (event: PointerEvent) => {
      if (start.current)
        ref.current?.style.setProperty('translate', `0 ${pulled(event) * direction}px`);
    },
    onPointerUp: (event: PointerEvent) => {
      if (!start.current) return;
      const distance = pulled(event);
      const speed = distance / Math.max(1, event.timeStamp - start.current.time);
      const away = distance > FAR_PX || (distance > 20 && speed > FLICK_PX_PER_MS);
      release();
      if (away) onClose();
    },
    onPointerCancel: release,
  };
}
