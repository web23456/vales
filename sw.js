// Versión de caché dinámica: cada vez que actualices el código, cambia este número
const CACHE_VERSION = 'v3.0.0';
const CACHE_NAME = `vales-primera-mano-${CACHE_VERSION}`;

const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

// Instalación: descarga y almacena en caché todos los activos esenciales para modo 100% offline.
// NO llamamos a skipWaiting() aquí automáticamente para no recargar la app mientras el usuario trabaja.
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS_TO_CACHE);
    })
  );
});

// Activación: elimina cachés de versiones anteriores sin tocar localStorage ni IndexedDB del usuario.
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

// Estrategia Offline-First (Cache-First):
// La app abre al instante desde caché sin depender de internet (como una APK instalada).
// Las actualizaciones se detectan mediante registration.update() cuando hay conexión ocasional.
self.addEventListener('fetch', (event) => {
  // Solo interceptamos peticiones GET del mismo origen (http/https)
  if (event.request.method !== 'GET') return;

  const requestUrl = new URL(event.request.url);
  if (requestUrl.origin !== self.location.origin) return;

  // Para navegaciones / documento principal: siempre responder al instante desde caché
  if (event.request.mode === 'navigate' || event.request.destination === 'document') {
    event.respondWith(
      caches.match('./index.html').then((cachedDoc) => {
        if (cachedDoc) {
          return cachedDoc;
        }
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

  // Para el resto de activos locales (iconos, manifest, etc.): Cache-First con fallback a red
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) {
        return cachedResponse;
      }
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
