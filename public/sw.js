// Minimal service worker so phones offer "Install app".
// Pages are always fetched fresh from the network; the last copy of the app
// shell is kept only so the app still opens when the network drops.
const SHELL = 'shell-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.mode !== 'navigate') return; // data and files go straight to the network
  e.respondWith(
    fetch(e.request)
      .then((res) => { const copy = res.clone(); caches.open(SHELL).then((c) => c.put('/', copy)); return res; })
      .catch(() => caches.match('/'))
  );
});
