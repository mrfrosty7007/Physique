const CACHE_VERSION = 'physique-shell-v5';
const CORE_SHELL_URLS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
];

function isNonShellOrExternalRequest(request, url) {
  // Strictly cache/serve same-origin static GET shell requests only
  if (url.origin !== self.location.origin) {
    return true;
  }
  if (request.method !== 'GET') {
    return true;
  }
  return false;
}

function extractLocalBundleAssets(htmlText) {
  const matches = new Set();
  const assetRegex = /(?:src|href)=["'](\/assets\/[^"']+)["']/g;
  let match = assetRegex.exec(htmlText);
  while (match !== null) {
    matches.add(match[1]);
    match = assetRegex.exec(htmlText);
  }
  return Array.from(matches);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_VERSION);
      await cache.addAll(CORE_SHELL_URLS);

      try {
        const manifestRes = await fetch('/precache-manifest.json', { cache: 'no-store' });
        if (manifestRes && manifestRes.ok) {
          const manifestAssets = await manifestRes.json();
          if (Array.isArray(manifestAssets) && manifestAssets.length > 0) {
            await cache.addAll(manifestAssets);
            return;
          }
        }
      } catch {
        // Fallback to extracting asset tags from /index.html below
      }

      try {
        const htmlRes = await fetch('/index.html', { cache: 'no-store' });
        if (htmlRes && htmlRes.ok) {
          const htmlText = await htmlRes.text();
          const bundleUrls = extractLocalBundleAssets(htmlText);
          if (bundleUrls.length > 0) {
            await cache.addAll(bundleUrls);
          }
        }
      } catch {
        // Ignore if offline during install; core URLs are already cached
      }
    })()
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_VERSION)
            .map((key) => caches.delete(key))
        )
      )
  );
  self.clients.claim();
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (isNonShellOrExternalRequest(request, url)) {
    return;
  }

  // App shell navigations: Network-first so updates arrive immediately, with offline fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            void caches.open(CACHE_VERSION).then((cache) => cache.put('/index.html', copy));
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match('/index.html', { ignoreVary: true });
          return cached || Response.error();
        })
    );
    return;
  }

  // Static app bundle/assets only (JS, CSS, SVG, PNG icons)
  const isStaticAsset =
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname === '/manifest.webmanifest' ||
    url.pathname === '/favicon.svg';

  if (!isStaticAsset) {
    return;
  }

  event.respondWith(
    caches
      .match(url.pathname, { ignoreVary: true })
      .then((cached) => {
        if (cached) {
          return cached;
        }
        return fetch(request).then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const copy = response.clone();
            void caches.open(CACHE_VERSION).then((cache) => cache.put(url.pathname, copy));
          }
          return response;
        });
      })
  );
});
