import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { registerServiceWorker } from './lib/pwa';
import { initData } from './lib/records';
import { startCloud } from './lib/cloud';
import { startFeed } from './lib/feed';
import './styles.css';

registerServiceWorker();

// Load spots and catches from the phone's database before the first render.
void initData().then(() => {
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
  void startCloud();
  startFeed();
});
