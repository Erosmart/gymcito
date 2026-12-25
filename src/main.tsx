import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter-tight/wght.css';
import './styles/tokens.css';
import './styles/global.css';
import App from './App';
import { Atmosphere } from './components/Atmosphere';
import { applyTheme, watchSystemTheme } from './theme';

applyTheme();
watchSystemTheme();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Atmosphere />
    <App />
  </StrictMode>
);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Service worker registration optional in local dev
    });
  });
}
