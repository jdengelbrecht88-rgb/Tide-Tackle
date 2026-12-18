import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import ErrorBoundary from './components/ErrorBoundary';
import { registerServiceWorker } from './lib/pwa';
import { initData } from './lib/records';
import { startCloud } from './lib/cloud';
import { startFeed } from './lib/feed';
import './styles.css';

registerServiceWorker();

// Load spots and catches from the phone's database before the first render.
// If the database never answers (it can stall on phones, e.g. right after an
// app update), say so after a few seconds instead of showing a blank screen.
const help = (window as { __ttBootHelp?: (why?: string) => void }).__ttBootHelp;
const slow = setTimeout(() => help?.('Still waiting for the phone to open your saved data. Try Reload, or close the app fully and open it again.'), 6000);

void initData()
  .then(() => {
    clearTimeout(slow);
    ReactDOM.createRoot(document.getElementById('root')!).render(
      <React.StrictMode>
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
      </React.StrictMode>,
    );
    void startCloud();
    startFeed();
  })
  .catch((e: unknown) => {
    clearTimeout(slow);
    help?.(`Couldn't start: ${e instanceof Error ? e.message : String(e)}`);
  });
