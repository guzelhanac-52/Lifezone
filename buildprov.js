// Türkiye il sınırları (geoBoundaries TUR ADM1, kaynak OpenStreetMap, ODbL) → sadeleştirilmiş src/trprov.js
const fs = require('fs');
const [src, out, citiesJs] = process.argv.slice(2);
const d = JSON.parse(fs.readFileSync(src, 'utf8'));
global.window = {}; require(citiesJs); const C = window.LZ_CITIES;
const fix = { 'Hakkâri': 'Hakkari' };
function dp(pts, tol) { if (pts.length < 3) return pts; const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1; const st = [[0, pts.length - 1]];
  while (st.length) { const [a, b] = st.pop(); let mx = 0, mi = -1; const [x1, y1] = pts[a], [x2, y2] = pts[b], dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1e-12;
    for (let i = a + 1; i < b; i++) { const [x, y] = pts[i]; const dd = (dx || dy) ? Math.abs(dy * x - dx * y + x2 * y1 - y2 * x1) / L : Math.hypot(x - x1, y - y1); if (dd > mx) { mx = dd; mi = i; } }
    if (mx > tol) { keep[mi] = 1; st.push([a, mi], [mi, b]); } }
  return pts.filter((_, i) => keep[i]); }
const tol = +process.argv[5] || 0.01;
const res = [];
for (const f of d.features) { const n = fix[f.properties.shapeName] || f.properties.shapeName; const c = C.find((x) => x[0] === n); if (!c) throw new Error('il yok ' + n);
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  const g = []; for (const p of polys) { const r = dp(p[0], tol).map(([x, y]) => [+x.toFixed(3), +y.toFixed(3)]); if (r.length >= 4) g.push([r]); }
  res.push([n, c[1], g]); }
res.sort((a, b) => a[1].localeCompare(b[1]));
const s = '/* Türkiye il sınırları: geoBoundaries TUR ADM1 (veri © OpenStreetMap katkıcıları, ODbL), sadeleştirilmiş. [ad, plaka, MultiPolygon] */\nwindow.LZ_PROV=' + JSON.stringify(res) + ';\n';
fs.writeFileSync(out, s); console.log(res.length, (s.length / 1024).toFixed(0) + ' KB');
