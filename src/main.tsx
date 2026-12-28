import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { initPWAInstallCapture } from './services/pwaInstallStore';
import { initPWAUpdateCapture } from './services/pwaUpdateStore';
import './styles/index.css';

// Capture Chromium's one-time beforeinstallprompt event and wire live PWA/WebAPK update checks
initPWAInstallCapture();
initPWAUpdateCapture();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
