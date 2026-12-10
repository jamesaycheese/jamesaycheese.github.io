// Offline support: app files are cached on install; the pose model and
// MediaPipe runtime are cached the first time they are downloaded.
const VERSION = 'formcheck-v16';
const APP = ['./', 'index.html', 'styles.css', 'app.js', 'analysis.js', 'overlay.js', 'report.js', 'i18n.js',
  'exercises.js', 'demo.js', 'i18n-ex.js', 'model/thresholds.json', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-180.png'];
const RUNTIME_HOSTS = ['cdn.jsdelivr.net', 'storage.googleapis.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(APP)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('formcheck-') && k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.protocol === 'blob:' || url.protocol === 'data:') return;
  const sameOrigin = url.origin === self.location.origin;
  // Demo clips are streamed with range requests; let the browser fetch them directly.
  if (sameOrigin && /\/demos\/.+\.(mp4|webm|mov|jpg|webp)$/.test(url.pathname)) return;
  if (sameOrigin) {
    // Network first for app files so updates show up; cache when offline.
    // 'no-cache' revalidates with the server so a stale HTTP-cached file is never
    // mixed with fresh ones after a deploy.
    e.respondWith(fetch(req, { cache: 'no-cache' }).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true })));
  } else if (RUNTIME_HOSTS.includes(url.hostname)) {
    // Cache first for the big, versioned runtime files.
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
      return res;
    })));
  }
});
