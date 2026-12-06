// Offline support for what was visited. Nothing is downloaded ahead: the whole site is over 100 MB (every page is
// prerendered), far more than a visitor should pay for on a first visit. Build files are kept the first time they
// are used, since they never change; pages come from the network, and the last copy is shown without one.
import { version } from '$app/env';
import { immutable } from '$app/manifest';

const sw = self as unknown as ServiceWorkerGlobalScope;
const CACHE = `prismora-${version}`;
// Social preview images and the sitemap are for crawlers and link unfurlers; visitors never need them offline.
const forCrawlers = (path: string) => path.startsWith('/og/') || path === '/sitemap.xml';
// Absolute pathnames, whatever form the manifest gives them in.
const IMMUTABLE = new Set(immutable.map(({ path }) => new URL(path, sw.location.href).pathname));

sw.addEventListener('install', (event) => { event.waitUntil(sw.skipWaiting()); });

sw.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => sw.clients.claim()),
  );
});

sw.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== sw.location.origin || forCrawlers(url.pathname)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // Build files and the themes stylesheet have their content in their name: the kept copy is always right.
    if (IMMUTABLE.has(url.pathname) || url.pathname.startsWith('/site-themes/')) {
      const hit = await cache.match(url.pathname);
      if (hit) return hit;
    }
    try {
      const res = await fetch(req);
      // The copy is read while the page reads its own; leaving the page mid-way cuts it short (WebKit then rejects with
      // NotReadableError). Nothing is kept then, and the next visit stores it.
      if (res.ok && res.type === 'basic') cache.put(req, res.clone()).catch(() => undefined);
      return res;
    } catch (e) {
      // The page let go of the request (a reload or a new page mid-load): nobody reads the answer, and an error
      // response would only be logged as a failed load (Firefox does).
      if (req.signal?.aborted || (e as Error)?.name === 'AbortError') return new Response(null, { status: 204 });
      return (await cache.match(req)) ?? (await cache.match(url.pathname.replace(/\/$/, '') || '/')) ?? Response.error();
    }
  })());
});
