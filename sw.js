// Fonctionnement hors ligne. Réseau d'abord (toujours la dernière version en ligne), cache si hors ligne.
const VERSION = 'brumes-0.2.3';
const FICHIERS = [
  './', './index.html', './manifest.webmanifest', './css/style.css', './data/jeu.json',
  './js/main.js', './js/save.js', './js/audio.js', './js/voice.js',
  './js/engine/rng.js', './js/engine/creature.js', './js/engine/battle.js',
  './js/ui/ctx.js', './js/ui/art.js', './js/ui/game.js', './js/ui/script.js', './js/ui/world.js', './js/ui/menus.js', './js/ui/battle-ui.js',
  './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png',
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FICHIERS.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
