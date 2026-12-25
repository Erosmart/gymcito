// Caché para usar Gymcito sin señal. vite.config.ts completa estos dos valores en cada build.
const VERSION = '__VERSION__';
const FILES = ['__FILES__'];

const PREFIX = 'gymcito-offline-';
const CACHE_NAME = PREFIX + VERSION;
const CORE_URLS = ['/index.html', '/manifest.webmanifest', '/icon.svg'];
// Figura de "Cómo se hace".
const EXTRA_URLS = ['/exercises/human.json', '/exercises/human.bin'];
// Con señal muy mala no se espera más que esto: se abre la versión guardada.
const NAVIGATION_TIMEOUT_MS = 3000;

async function precache() {
  const cache = await caches.open(CACHE_NAME);
  await cache.addAll(CORE_URLS.map((url) => new Request(url, { cache: 'no-cache' })));
  // Los archivos con hash no cambian: si la versión anterior ya los tenía, se reusan.
  await Promise.all(
    FILES.map(async (url) => {
      const known = await caches.match(url);
      await cache.put(url, known || (await fetchOk(url)));
    })
  );
  await Promise.all(
    EXTRA_URLS.map((url) => fetchOk(url).then((r) => cache.put(url, r)).catch(() => undefined))
  );
}

async function fetchOk(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return response;
}

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(precache());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => {
        // Se conserva la versión anterior por si quedó una pestaña abierta con ella.
        const old = keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE_NAME);
        return Promise.all(old.slice(0, -1).map((k) => caches.delete(k)));
      })
      .then(() => self.clients.claim())
  );
});

function isCacheable(response) {
  return response && response.status === 200 && response.type === 'basic';
}

async function save(request, response) {
  if (isCacheable(response)) {
    const cache = await caches.open(CACHE_NAME);
    await cache.put(request, response.clone());
  }
  return response;
}

const savedIndex = async () => {
  const cache = await caches.open(CACHE_NAME);
  return (await cache.match('/index.html')) || caches.match('/index.html');
};

async function navigate(request) {
  const network = fetch(request);
  // Si al final contesta tarde o falla, no queda un error suelto.
  network.catch(() => undefined);
  const timeout = new Promise((resolve) => setTimeout(resolve, NAVIGATION_TIMEOUT_MS));
  try {
    const response = await Promise.race([network, timeout]);
    if (response && response.ok) return response;
    // Error del servidor o demasiada demora.
    return (await savedIndex()) || (await network);
  } catch {
    return (await savedIndex()) || Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // La API y el login siempre van a la red.
  if (url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') {
    event.respondWith(navigate(request));
    return;
  }

  // Archivos con hash: primero el caché (nunca cambian).
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(request).then((cached) => cached || fetch(request).then((r) => save(request, r)))
    );
    return;
  }

  // Figura 3D: se muestra la guardada y se actualiza detrás.
  if (url.pathname.startsWith('/exercises/')) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const fresh = fetch(request).then((r) => save(request, r));
        if (!cached) return fresh;
        event.waitUntil(fresh.catch(() => undefined));
        return cached;
      })
    );
    return;
  }

  // Resto (manifest, ícono): red primero, caché como respaldo.
  event.respondWith(
    fetch(request)
      .then((r) => save(request, r))
      .catch(async () => (await caches.match(request)) || Response.error())
  );
});
