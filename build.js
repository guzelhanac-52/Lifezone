const fs = require('fs');
const r = (p) => fs.readFileSync(__dirname + '/' + p, 'utf8');
const stripUrls = (css) => css.replace(/[^;{}]*url\([^)]*\)[^;{}]*;?/g, '');
const css = stripUrls(r('vendor/leaflet.css')) + '\n' + stripUrls(r('vendor/MarkerCluster.css')) + '\n' + r('src/app.css');
const app = ['core', 'sync', 'ui', 'activity', 'items', 'products', 'money', 'stats', 'cycle', 'school', 'places', 'route', 'tabs', 'tmap', 'visits', 'demo', 'more'].map((f) => r(`src/${f}.js`)).join('\n');
const out = `<title>Lifezone</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,700&family=Figtree:wght@400;500;600;700;800&display=swap">
<style>
${css}
</style>
<div id="app" lang="tr"><div class="boot">Lifezone</div></div>
<script src="https://cdn.jsdelivr.net/npm/htm@3.1.1/preact/standalone.umd.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/leaflet.markercluster/1.5.3/leaflet.markercluster.js"></script>
<script>
${r('src/geo.js')}
${r('src/world.js')}
${r('src/trprov.js')}
${r('src/euregions.js')}
</script>
<script>
${app}
</script>
`;
fs.mkdirSync(__dirname + '/dist', { recursive: true });
fs.writeFileSync(__dirname + '/dist/lifezone.html', out);
console.log('dist/lifezone.html', (out.length / 1024).toFixed(0) + ' KB');
