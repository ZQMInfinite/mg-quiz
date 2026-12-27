const CACHE = 'mg-quiz-v19';
const PAGE = '/index.html';
const ASSETS = [PAGE, '/style.css', '/data.js', '/chapters.json', '/explanations.js', '/special-bank.js', '/confusing-bank.js', '/practice-state.js', '/quiz-rules.js', '/exam-history.js', '/exam-coverage.js', '/special-notes.js', '/app.js', '/sync.js'];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const responses = await Promise.all(ASSETS.map(async (path) => {
      const response = await fetch(path, { cache: 'reload' });
      if (!response.ok || response.headers.get('X-JG-App') !== '1') {
        throw new Error('Cannot cache ' + path);
      }
      return response;
    }));
    await Promise.all(ASSETS.map((path, i) => cache.put(path, responses[i])));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('mg-quiz-') && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  const path = url.pathname === '/' ? PAGE : url.pathname;
  if (!ASSETS.includes(path)) return;

  const cache = caches.open(CACHE);
  let storeResponse;
  const network = fetch(request).then((response) => {
    if (!response.ok || response.headers.get('X-JG-App') !== '1') return null;
    const copy = response.clone();
    storeResponse = cache.then((store) => store.put(path, copy)).catch(() => {});
    return response;
  }).catch(() => null);
  event.waitUntil(network.then(() => storeResponse));
  event.respondWith((async () => {
    let timer;
    const timeout = new Promise((resolve) => { timer = setTimeout(() => resolve(null), 2200); });
    const live = await Promise.race([network, timeout]);
    clearTimeout(timer);
    return live || await (await cache).match(path) || await network || Response.error();
  })());
});
