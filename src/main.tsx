import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { ensureSeeded } from './lib/storage';
import './styles.css';

ensureSeeded();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
