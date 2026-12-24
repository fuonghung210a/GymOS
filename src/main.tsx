import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router';
import { App } from './App';
import { BrokenData } from './features/settings/BrokenData';
import { unreadable } from './store/data';
import { startSync } from './store/sync';
import { startTheme } from './store/theme';
import { watchDay } from './store/ui';
import './styles.css';

startTheme();
// Không đọc được bản lưu thì không đồng bộ, kẻo dữ liệu mẫu đè lên server.
if (unreadable === null) {
  startSync();
  watchDay();
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {unreadable === null ? (
      <HashRouter>
        <App />
      </HashRouter>
    ) : (
      <BrokenData raw={unreadable} />
    )}
  </StrictMode>,
);
