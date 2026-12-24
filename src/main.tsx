import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router';
import { App } from './App';
import { startSync } from './store/sync';
import { startTheme } from './store/theme';
import { watchDay } from './store/ui';
import './styles.css';

startTheme();
startSync();
watchDay();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </StrictMode>,
);
