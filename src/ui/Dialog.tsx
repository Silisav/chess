import { type ReactNode, useId, useLayoutEffect, useRef } from 'react';
import { useI18n } from '../i18n';
import { Icon } from './Icon';
import { openWindow } from './navigation';
import { useDrawer } from './useDrawer';

interface DialogProps {
  title: string;
  onClose: () => void;
  className?: string;
  /** For the player on the other side of the board. */
  upsideDown?: boolean;
  children: ReactNode;
}

/**
 * A modal window, or on a phone a drawer at the bottom, where a thumb can reach it. The browser
 * traps focus inside, and gives it back on closing. It closes with its button, a tap outside,
 * Escape, Back or by pulling the drawer away.
 */
export function Dialog(props: DialogProps) {
  const { title, onClose, className = '', upsideDown = false, children } = props;
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const { t } = useI18n();
  const pull = useDrawer(ref, upsideDown ? -1 : 1, onClose);
  const closeRef = useRef(onClose);
  useLayoutEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  // A layout effect, because focus can only be given back while the dialog is still on the page.
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    // The first button closes the window, and nobody should do that by accident.
    titleRef.current?.focus();
    const closed = openWindow(() => closeRef.current());
    return () => {
      closed();
      dialog?.close();
    };
  }, []);

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: Escape already closes it from the keyboard
    <dialog
      ref={ref}
      className={`dialog ${upsideDown ? 'dialog-upside-down' : ''} ${className}`}
      aria-labelledby={titleId}
      onCancel={(event) => {
        // Escape in a window on top of this one is not meant for this one.
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        // The contents fill the dialog, so only the backdrop reports the dialog itself.
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="dialog-body">
        <div className="dialog-title" {...pull}>
          <h2 id={titleId} ref={titleRef} tabIndex={-1}>
            {title}
          </h2>
          <button
            type="button"
            className="icon-button"
            aria-label={t('action.close')}
            onClick={onClose}
          >
            <Icon name="close" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
