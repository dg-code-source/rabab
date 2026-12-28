const CACHE_NAME = 'rabab-pwa-v6';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './audio-engine.js',
  './harmonium-samples.js',
  './harmonium/reed-48.ogg',
  './harmonium/reed-51.ogg',
  './harmonium/reed-54.ogg',
  './harmonium/reed-57.ogg',
  './harmonium/reed-59.ogg',
  './harmonium/reed-61.ogg',
  './harmonium/reed-63.ogg',
  './harmonium/reed-64.ogg',
  './harmonium/reed-66.ogg',
  './harmonium/reed-69.ogg',
  './harmonium/reed-71.ogg',
  './harmonium/reed-73.ogg',
  './harmonium/reed-74.ogg',
  './shabads.js',
  './app.js',
  './manifest.json',
  './icon.svg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;

      return fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => {
          if (request.mode === 'navigate') {
            return caches.match('./index.html');
          }
          return Response.error();
        });
    })
  );
});
