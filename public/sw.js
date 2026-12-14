const CACHE_NAME = 'gymcito-offline-v2';
const CORE_URLS = ['/', '/index.html', '/manifest.webmanifest', '/icon.svg'];

// En la instalación se guarda el index y también los archivos de /assets que referencia
// (JS y CSS con hash), para que la app abra sin conexión desde la primera visita.
async function precache() {
  const cache = await caches.open(CACHE_NAME);
  await cache.addAll(CORE_URLS);
  try {
    const response = await fetch('/index.html', { cache: 'no-store' });
    if (!response.ok) return;
    const html = await response.text();
    const assetUrls = Array.from(html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)).map((m) => m[1]);
    if (assetUrls.length > 0) await cache.addAll(Array.from(new Set(assetUrls)));
  } catch {
    // Sin conexión durante la instalación: se cachea al navegar.
  }
}

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(precache());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function saveToCache(request, response) {
  if (response && response.status === 200 && response.type === 'basic') {
    const copy = response.clone();
    caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
  }
  return response;
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Navegación: primero la red (para recibir versiones nuevas) y, sin conexión, el index guardado.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/index.html', copy));
          }
          return response;
        })
        .catch(() => caches.match('/index.html').then((cached) => cached || caches.match('/')))
    );
    return;
  }

  // Archivos con hash: primero el caché (nunca cambian).
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(request).then((cached) => cached || fetch(request).then((r) => saveToCache(request, r)))
    );
    return;
  }

  // Resto (manifest, ícono): red primero, caché como respaldo.
  event.respondWith(
    fetch(request)
      .then((r) => saveToCache(request, r))
      .catch(() => caches.match(request))
  );
});
