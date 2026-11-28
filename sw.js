/* Service worker — fonctionnement hors ligne (précache de l'application).
   Tous les chemins sont RELATIFS : compatible avec GitHub Pages (https://user.github.io/depot/).
   Incrémenter VERSION à chaque déploiement pour forcer la mise à jour du cache. */
const VERSION = 'ibad-v1.0.7';
const ASSETS = [
  './', './index.html', './manifest.json',
  './css/styles.css',
  './js/app.js', './js/store.js', './js/stats.js', './js/ui.js', './js/charts.js', './js/theme.js',
  './js/views/shared.js', './js/views/home.js', './js/views/add.js', './js/views/history.js',
  './js/views/stats.js', './js/views/friends.js', './js/views/challenges.js', './js/views/settings.js', './js/views/tournament.js', './js/preset.js', './js/boot.js',
  './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('ibad-') && k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  // Navigation : réseau d'abord (version fraîche), repli sur le cache hors ligne
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then((res) => { const copy = res.clone(); caches.open(VERSION).then((c) => c.put('./index.html', copy)); return res; })
        .catch(() => caches.match('./index.html').then((r) => r || caches.match('./')))
    );
    return;
  }
  // Ressources : cache d'abord, puis réseau (et mise en cache)
  e.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
      return res;
    }))
  );
});
