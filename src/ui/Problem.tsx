import { Component, type ReactNode } from 'react';
import { useI18n } from '../i18n';
import { isStorageError } from '../store';
import { replaceWith } from './navigation';
import { useAfter, WaitingText } from './Waiting';

/** Starts the app again from the first screen, because this one may be what does not work. */
function restart() {
  replaceWith({});
  location.reload();
}

/** In place of the app when it cannot go on. */
function ProblemScreen({ help }: { help: 'error.saved' | 'error.storage' }) {
  const { t } = useI18n();
  return (
    <main className="page problem">
      <h1>{t('error.title')}</h1>
      <p role="alert">{t(help)}</p>
      <button type="button" className="button-primary" onClick={restart}>
        {t('error.again')}
      </button>
    </main>
  );
}

/** Opening what is saved takes a moment, and can fail without ever saying so. */
const LONG_MS = 6000;

/** Asks to wait at first, and says that something is wrong when it takes too long. */
export function Opening() {
  return useAfter(LONG_MS) ? <ProblemScreen help="error.storage" /> : <WaitingText />;
}

/** Catches what goes wrong anywhere below it, which would otherwise leave an empty page. */
export class ProblemBoundary extends Component<{ children: ReactNode }, { error?: unknown }> {
  override state: { error?: unknown } = {};

  static getDerivedStateFromError(error: unknown) {
    return { error: error ?? new Error('Unknown') };
  }

  override render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return <ProblemScreen help={isStorageError(error) ? 'error.storage' : 'error.saved'} />;
  }
}
