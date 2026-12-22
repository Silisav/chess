import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { initLocale } from './i18n';
import { initPwa } from './pwa';
import { initRemote } from './remote';
import { initTheme } from './settings';
import { initSound } from './sound';
import { App } from './ui/App';
import { ProblemBoundary } from './ui/Problem';
import { SavingNote } from './ui/SavingNote';
import './ui/theme.css';
import './ui/game.css';
import './ui/pages.css';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

initLocale();
initTheme();
initSound();
initPwa();
initRemote();

createRoot(root).render(
  <StrictMode>
    <ProblemBoundary>
      <App />
      <SavingNote />
    </ProblemBoundary>
  </StrictMode>,
);
