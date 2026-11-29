// Çevrimdışı açılış: önce ağ, ağ yoksa son kaydedilen kopya. Sürüm: 202611290511
const CACHE = 'lifezone-202611290511';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('lifezone-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Yalnızca kendi dosyalarımız; Supabase, harita karoları ve yazı tipleri tarayıcıya kalır.
  if (url.origin !== self.location.origin || url.pathname.startsWith('/login') || url.pathname.startsWith('/logout')) return;
  e.respondWith(fetch(req).then((res) => {
    // Giriş sayfasına yönlendirme ya da hata önbelleğe girmesin.
    if (res.ok && !res.redirected && res.type === 'basic') { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: false }).then((m) => m || caches.match('/'))));
});
