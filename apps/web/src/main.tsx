import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/sandhill.css';
import './styles/edunext.css';
import { App } from './App.js';

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Service worker registration is progressive
    });
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
