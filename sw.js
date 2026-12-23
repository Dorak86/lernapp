/* Offline-Betrieb: Die App liegt nach dem ersten Laden im Gerätespeicher.
   Bei jeder Änderung an der App die VERSION erhöhen. */
const VERSION = 'lernapp-2';
const DATEIEN = ['./', 'index.html', 'css/stil.css', 'js/logik.js', 'js/speicher.js', 'js/netz.js', 'js/kern.js', 'js/lernen.js', 'js/ueben.js', 'js/app.js', 'manifest.webmanifest',
  'fonts/lexend-latin-wght-normal.woff2', 'fonts/lexend-latin-ext-wght-normal.woff2', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(DATEIEN.map(d => new Request(d, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(n => Promise.all(n.filter(x => x.startsWith('lernapp-') && x !== VERSION).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async c => {
    const da = await c.match(e.request, { ignoreSearch: true });
    if (da) return da;
    try { return await fetch(e.request); }
    catch (f) { if (e.request.mode === 'navigate') return c.match('index.html'); throw f; }
  }));
});
