import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { ensureSeeded } from './lib/storage';
import { registerServiceWorker } from './lib/pwa';
import './styles.css';

ensureSeeded();
registerServiceWorker();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
