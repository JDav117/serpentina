/* SERPENTINA — service worker: permite instalar el juego como app.
 * Siempre intenta traer la versión nueva de internet; si no hay conexión, usa la copia guardada.
 * Las peticiones /api nunca se guardan (rankings y partidas siempre van al servidor). */
const CACHE = 'serpentina-v4';
const SHELL = ['/', '/style.css', '/snake-core.js', '/meta.js', '/hats.js', '/music.js', '/i18n.js', '/client.js',
  '/social.js', '/clan.js', '/progreso.js', '/tutorial.js', '/manifest.webmanifest', '/icons/icon-192.png',
  '/fonts/bagel-fat-one.woff2', '/fonts/permanent-marker.woff2'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/') || url.pathname === '/admin') return;
  e.respondWith(
    fetch(e.request).then((res) => {
      if (res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('/')))
  );
});
