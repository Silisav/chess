import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { DEFAULT_LOCALE, t } from './i18n';
import { App } from './ui/App';
import './ui/theme.css';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

document.documentElement.lang = DEFAULT_LOCALE;
document.title = t('app.title');

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
