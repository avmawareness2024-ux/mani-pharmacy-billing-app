import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import { MULTI_SHOP } from './lib/supabaseClient.js';

// Installable on phones: the subscription app uses its own name and manifest.
if (MULTI_SHOP) document.getElementById('app-manifest')?.setAttribute('href', '/manifest-shop.webmanifest');
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
