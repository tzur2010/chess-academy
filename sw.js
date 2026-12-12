// עבודה גם בלי אינטרנט: שמירת קבצי האפליקציה במטמון
const CACHE = 'chess-academy-v5';
const FILES = ['./', 'index.html', 'style.css', 'manifest.json', 'icon.svg',
  'js/chess.js', 'js/engine.js', 'js/engine-worker.js', 'js/data.js', 'js/lessons.js', 'js/sound.js', 'js/board.js', 'js/app.js'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// קודם רשת (כדי לקבל עדכונים), ואם אין – מהמטמון
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copy));
      return res;
    }).catch(() => caches.match(e.request))
  );
});
