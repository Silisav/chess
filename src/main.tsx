import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { initLocale } from './i18n';
import { initTheme } from './settings';
import { App } from './ui/App';
import './ui/theme.css';
import './ui/game.css';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

initLocale();
initTheme();

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
