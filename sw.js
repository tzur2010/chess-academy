// עבודה גם בלי אינטרנט: שמירת קבצי האפליקציה במטמון
const CACHE = 'chess-academy-v11';
const FILES = ['./', 'index.html', 'style.css', 'manifest.json', 'icon.svg',
  'js/chess.js', 'js/engine.js', 'js/engine-worker.js', 'js/data.js', 'js/guides.js', 'js/lessons.js', 'js/sound.js', 'js/board.js', 'js/app.js'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// קודם רשת – תמיד בודקים מול השרת שיש גרסה חדשה (בלי מטמון הדפדפן); בלי אינטרנט – מהמטמון
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match('index.html')))
  );
});
