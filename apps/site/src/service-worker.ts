/// <reference types="@sveltejs/kit" />
/// <reference no-default-lib="true"/>
/// <reference lib="esnext" />
/// <reference lib="webworker" />
// Offline support: precache the build + static files + prerendered pages; network-first for everything else.
import { build, files, prerendered, version } from '$service-worker';

const sw = self as unknown as ServiceWorkerGlobalScope;
const CACHE = `prismora-${version}`;
// Social preview images and the sitemap are for crawlers and link unfurlers; visitors never need them offline.
const forCrawlers = (path: string) => path.startsWith('/og/') || path === '/sitemap.xml';
const ASSETS = [...build, ...files, ...prerendered].filter((p) => !forCrawlers(p));

sw.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => sw.skipWaiting()));
});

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
    // Immutable build assets: cache first.
    if (ASSETS.includes(url.pathname)) {
      const hit = await cache.match(url.pathname);
      if (hit) return hit;
    }
    try {
      const res = await fetch(req);
      if (res.ok && res.type === 'basic') void cache.put(req, res.clone());
      return res;
    } catch {
      return (await cache.match(req)) ?? (await cache.match(url.pathname.replace(/\/$/, '') || '/')) ?? Response.error();
    }
  })());
});
