// Kendi sitesi için derleme: site/ klasörü (Cloudflare Pages bunu yayınlar).
// Kullanım: node build-site.js   (config.js içindeki Supabase adresi ve anahtarıyla)
const fs = require('fs');
const path = require('path');
const W = __dirname + '/';
const r = (p) => fs.readFileSync(W + p, 'utf8');
const OUT = W + 'site/';
const cfg = require('./config.js');

const stripUrls = (c) => c.replace(/[^;{}]*url\([^)]*\)[^;{}]*;?/g, '');
const css = stripUrls(r('vendor/leaflet.css')) + '\n' + stripUrls(r('vendor/MarkerCluster.css')) + '\n' + r('src/app.css');
const app = ['core', 'supa', 'ui', 'activity', 'items', 'money', 'stats', 'places', 'tabs', 'tmap', 'visits', 'more'].map((f) => r(`src/${f}.js`)).join('\n');
const version = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12);

const html = `<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow">
<meta name="theme-color" content="#f6f3ee">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="apple-mobile-web-app-title" content="Lifezone">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="icon" href="/icon-192.png">
<title>Lifezone</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,700&family=Figtree:wght@400;500;600;700;800&display=swap">
<style>
html, body { margin: 0; height: 100%; }
${css}
</style>
</head>
<body>
<div id="app" lang="tr"><div class="boot">Lifezone</div></div>
<script>window.LZ_CONFIG = ${JSON.stringify({ url: cfg.supabaseUrl, key: cfg.supabaseKey, version })};</script>
<script src="/vendor/preact-htm.umd.js?v=${version}"></script>
<script src="/vendor/leaflet.js?v=${version}"></script>
<script src="/vendor/leaflet.markercluster.js?v=${version}"></script>
<script src="/vendor/supabase.js?v=${version}"></script>
<script src="/geo.js?v=${version}"></script>
<script src="/app.js?v=${version}"></script>
<script>
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(function () {});
</script>
</body>
</html>
`;

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT + 'vendor', { recursive: true });
fs.writeFileSync(OUT + 'index.html', html);
fs.writeFileSync(OUT + 'app.js', app);
fs.writeFileSync(OUT + 'geo.js', r('src/geo.js') + '\n' + r('src/world.js'));
for (const f of ['preact-htm.umd.js', 'leaflet.js', 'leaflet.markercluster.js', 'supabase.js']) fs.copyFileSync(W + 'vendor/' + f, OUT + 'vendor/' + f);
for (const f of fs.readdirSync(W + 'vendor')) if (f.startsWith('LICENSE')) fs.copyFileSync(W + 'vendor/' + f, OUT + 'vendor/' + f);
fs.cpSync(W + 'icons', OUT, { recursive: true });
fs.writeFileSync(OUT + 'manifest.webmanifest', JSON.stringify({
  name: 'Lifezone', short_name: 'Lifezone', lang: 'tr', start_url: '/', scope: '/', display: 'standalone',
  background_color: '#f6f3ee', theme_color: '#f6f3ee',
  icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }],
}, null, 2));
fs.writeFileSync(OUT + 'sw.js', r('src/sw.js').replaceAll('__VERSION__', version));
fs.writeFileSync(OUT + '_headers', `/*
  X-Robots-Tag: noindex, nofollow
  X-Content-Type-Options: nosniff
  Referrer-Policy: same-origin
  Cache-Control: no-cache
`);
// Giriş kapısının (functions/_middleware.js) ayarları.
fs.mkdirSync(W + 'lib', { recursive: true });
fs.writeFileSync(W + 'lib/lz-config.js', `// build-site.js üretir; elle değiştirme.\nexport const SUPABASE_URL = ${JSON.stringify(cfg.supabaseUrl)};\nexport const SUPABASE_KEY = ${JSON.stringify(cfg.supabaseKey)};\nexport const GATE_SECRET = ${JSON.stringify(cfg.gateSecret)};\n`);
const size = fs.readdirSync(OUT).reduce((s, f) => s + (fs.statSync(OUT + f).isFile() ? fs.statSync(OUT + f).size : 0), 0);
console.log('site/ hazır, sürüm', version, (size / 1024).toFixed(0) + ' KB');
