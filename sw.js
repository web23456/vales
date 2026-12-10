// Versión de caché dinámica: cada vez que actualices el código, cambia este número
const CACHE_VERSION = 'v5.1.0';
const CACHE_NAME = `vales-primera-mano-${CACHE_VERSION}`;

const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './direcciones-habana.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

const EXTERNAL_LIBS_TO_CACHE = [
  'https://cdn.jsdelivr.net/npm/decimal.js@10.4.3/decimal.min.js',
  'https://cdn.jsdelivr.net/npm/dayjs@1.11.13/dayjs.min.js',
  'https://cdn.jsdelivr.net/npm/@orama/orama@2.0.22/dist/index.js',
  'https://cdn.jsdelivr.net/npm/fuse.js@7.0.0/dist/fuse.min.js',
  'https://cdn.jsdelivr.net/npm/sweetalert2@11/dist/sweetalert2.all.min.js',
  'https://cdn.jsdelivr.net/npm/lucide@0.460.0/dist/umd/lucide.min.js',
  'https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js'
];

// Instalación: descarga y almacena en caché los activos esenciales + librerías CDN (resiliente)
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await cache.addAll(ASSETS_TO_CACHE);
      // Cachear librerías externas sin bloquear la instalación si falla alguna red lenta
      await Promise.allSettled(
        EXTERNAL_LIBS_TO_CACHE.map((url) =>
          fetch(url, { mode: 'cors' })
            .then((res) => {
              if (res && res.ok) return cache.put(url, res);
            })
            .catch(() => {})
        )
      );
    })
  );
});

// Activación: elimina cachés viejas sin tocar localStorage ni IndexedDB del usuario
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
          return Promise.resolve();
        })
      );
    }).then(() => self.clients.claim())
  );
});

// Estrategia Offline-First (Cache-First) para app local y librerías CDN cacheadas
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const requestUrl = new URL(event.request.url);
  const isSameOrigin = requestUrl.origin === self.location.origin;
  const isAllowedCdn = requestUrl.origin === 'https://cdn.jsdelivr.net';

  if (!isSameOrigin && !isAllowedCdn) return;

  // Navegaciones / documento principal: siempre responder al instante desde caché
  if (isSameOrigin && (event.request.mode === 'navigate' || event.request.destination === 'document')) {
    event.respondWith(
      caches.match('./index.html').then((cachedDoc) => {
        if (cachedDoc) return cachedDoc;
        return fetch(event.request).then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const clone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', clone));
          }
          return networkResponse;
        }).catch(() => caches.match('./'));
      })
    );
    return;
  }

  // Activos locales y librerías CDN: Cache-First con respaldo a red
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) return cachedResponse;
      return fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const responseClone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, responseClone));
          }
          return networkResponse;
        })
        .catch(() => new Response('', { status: 503, statusText: 'Offline' }));
    })
  );
});

// Escuchar mensaje desde la app para aplicar la nueva versión cuando el usuario lo autorice
self.addEventListener('message', (event) => {
  if (event.data && event.data.action === 'skipWaiting') {
    self.skipWaiting();
  }
});
