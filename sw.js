/*
 * ClauseCard service worker
 * Caches the whole app on first load so it opens with no internet at all.
 * There are no other network calls to cache: the app never talks to a server.
 */
var CACHE = 'clausecard-cache-1';
var FILES = [
  './',
  './index.html',
  './css/styles.css',
  './js/readability.js',
  './js/splitter.js',
  './js/lexicon.js',
  './js/factlock.js',
  './js/messages.js',
  './js/engine.js',
  './js/samples.js',
  './js/app.js',
  './assets/fonts/AtkinsonHyperlegible-Regular.woff2',
  './assets/fonts/AtkinsonHyperlegible-Bold.woff2',
  './icon.svg',
  './manifest.webmanifest'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) { return cache.addAll(FILES); }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    caches.match(event.request).then(function (hit) {
      return hit || fetch(event.request).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE).then(function (cache) { cache.put(event.request, copy); });
        return res;
      });
    })
  );
});
