// Çevrimdışı açılış: önce ağ, ağ yoksa son kaydedilen kopya. Sürüm: 202612051844
// Yalnızca sitenin kendi dosyaları; GitHub API (kayıtlar), harita karoları ve yazı tipleri hiç önbelleğe girmez.
const CACHE = 'lifezone-202612051844';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('lifezone-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  e.respondWith(fetch(req).then((res) => {
    if (res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req).then((m) => m || (req.mode === 'navigate' ? caches.match(new URL('./', self.location).href) : undefined))));
});
