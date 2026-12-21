// GitHub Pages sitesi: docs/ klasörü (Ayarlar › Pages › main /docs).
// Kayıtlar sitede DEĞİL, gizli veri deposunda (src/sync.js). Kullanım: node build-site.js
const fs = require('fs');
const W = __dirname + '/';
const r = (p) => fs.readFileSync(W + p, 'utf8');
const OUT = W + 'docs/';
const DATA_REPO = 'guzelhanac-52/lifezone-data';

const stripUrls = (c) => c.replace(/[^;{}]*url\([^)]*\)[^;{}]*;?/g, '');
const css = stripUrls(r('vendor/leaflet.css')) + '\n' + stripUrls(r('vendor/MarkerCluster.css')) + '\n' + r('src/app.css');
const app = ['core', 'sync', 'ui', 'activity', 'items', 'products', 'money', 'stats', 'cycle', 'school', 'places', 'route', 'tabs', 'tmap', 'visits', 'demo', 'more'].map((f) => r(`src/${f}.js`)).join('\n');
const version = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12);

// Yollar göreli: site https://<kullanıcı>.github.io/lifezone/ altında çalışır.
const html = `<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow,noarchive">
<meta name="referrer" content="no-referrer">
<meta name="theme-color" content="#f3f5f7">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="apple-mobile-web-app-title" content="Lifezone">
<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="apple-touch-icon.png">
<link rel="icon" href="icon-192.png">
<title>Lifezone</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,700&family=Figtree:wght@400;500;600;700;800&display=swap">
<style>
${css}
</style>
</head>
<body>
<div id="app" lang="tr"><div class="boot">Lifezone</div></div>
<script>window.LZ_CONFIG = ${JSON.stringify({ dataRepo: DATA_REPO, version })};</script>
<script src="vendor/preact-htm.umd.js?v=${version}"></script>
<script src="vendor/leaflet.js?v=${version}"></script>
<script src="vendor/leaflet.markercluster.js?v=${version}"></script>
<script src="geo.js?v=${version}"></script>
<script src="app.js?v=${version}"></script>
<script>
// Sayfa sabit: iOS'ta iki parmakla yakınlaştırma kapalı (harita kendi yakınlaştırmasını kullanır).
['gesturestart', 'gesturechange'].forEach(function (e) { document.addEventListener(e, function (ev) { if (!(ev.target.closest && ev.target.closest('.leaflet-container'))) ev.preventDefault(); }, { passive: false }); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function () {});
</script>
</body>
</html>
`;

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT + 'vendor', { recursive: true });
fs.writeFileSync(OUT + 'index.html', html);
fs.writeFileSync(OUT + 'app.js', app);
fs.writeFileSync(OUT + 'geo.js', r('src/geo.js') + '\n' + r('src/world.js') + '\n' + r('src/trprov.js') + '\n' + r('src/euregions.js'));
for (const f of ['preact-htm.umd.js', 'leaflet.js', 'leaflet.markercluster.js']) fs.copyFileSync(W + 'vendor/' + f, OUT + 'vendor/' + f);
for (const f of fs.readdirSync(W + 'vendor')) if (f.startsWith('LICENSE')) fs.copyFileSync(W + 'vendor/' + f, OUT + 'vendor/' + f);
fs.cpSync(W + 'icons', OUT, { recursive: true });
fs.writeFileSync(OUT + '.nojekyll', '');
fs.writeFileSync(OUT + 'manifest.webmanifest', JSON.stringify({
  name: 'Lifezone', short_name: 'Lifezone', lang: 'tr', start_url: './', scope: './', display: 'standalone',
  background_color: '#f3f5f7', theme_color: '#f3f5f7',
  icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png' }],
}, null, 2));
fs.writeFileSync(OUT + 'sw.js', r('src/sw.js').replaceAll('__VERSION__', version));
const size = fs.readdirSync(OUT).reduce((s, f) => s + (fs.statSync(OUT + f).isFile() ? fs.statSync(OUT + f).size : 0), 0);
console.log('docs/ hazır, sürüm', version, (size / 1024).toFixed(0) + ' KB');
