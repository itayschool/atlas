import React from 'react';
import ReactDOM from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import { initPWAInstallCapture } from './services/pwaInstallStore';
import './styles/index.css';

// Capture Chromium's one-time beforeinstallprompt event immediately at startup
initPWAInstallCapture();
registerSW({ immediate: true });

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
