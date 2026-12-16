// Avrupa il/eyalet sınırları (geoBoundaries): FR départements (ADM2, Etalab 2.0), DE Länder (ADM1, dl-de/by-2-0), BE provinces (ADM2, ODbL), NL provincies (ADM1, CC0)
// → sadeleştirilmiş src/euregions.js: window.LZ_REG = { FR: [[ad, MultiPolygon]], … }. Kullanım: node buildregions.js <klasör> src/euregions.js
const fs = require('fs');
const [dir, out] = process.argv.slice(2);
const SRC = { FR: 'FRA_ADM2', DE: 'DEU_ADM1', BE: 'BEL_ADM2', NL: 'NLD_ADM1' };
const REN = { Brussels: 'Brüksel', Henegouwen: 'Hainaut', Luik: 'Liège', Namen: 'Namur', 'Waals-Brabant': 'Brabant wallon', Luxemburg: 'Luxembourg (BE)', Limburg: 'Limburg' };
function dp(pts, tol) { if (pts.length < 3) return pts; const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1; const st = [[0, pts.length - 1]];
  while (st.length) { const [a, b] = st.pop(); let mx = 0, mi = -1; const [x1, y1] = pts[a], [x2, y2] = pts[b], dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1e-12;
    for (let i = a + 1; i < b; i++) { const [x, y] = pts[i]; const dd = (dx || dy) ? Math.abs(dy * x - dx * y + x2 * y1 - y2 * x1) / L : Math.hypot(x - x1, y - y1); if (dd > mx) { mx = dd; mi = i; } }
    if (mx > tol) { keep[mi] = 1; st.push([a, mi], [mi, b]); } }
  return pts.filter((_, i) => keep[i]); }
const res = {};
for (const [cc, f] of Object.entries(SRC)) {
  const d = JSON.parse(fs.readFileSync(dir + '/' + f + '.json', 'utf8'));
  res[cc] = d.features.map((x) => { const n = x.properties.shapeName, polys = x.geometry.type === 'Polygon' ? [x.geometry.coordinates] : x.geometry.coordinates;
    const g = []; for (const p of polys) { const r = dp(p[0], 0.01).map(([a, b]) => [+a.toFixed(3), +b.toFixed(3)]); if (r.length >= 4) g.push([r]); }
    return [cc === 'BE' && REN[n] ? REN[n] : n, g]; }).filter((x) => x[1].length).sort((a, b) => a[0].localeCompare(b[0]));
}
const s = '/* Avrupa il/eyalet sınırları (geoBoundaries): Fransa départements (Etalab Open License 2.0), Almanya Länder (Datenlizenz Deutschland – Namensnennung 2.0), Belçika provinces (ODbL), Hollanda provincies (CC0); sadeleştirilmiş. */\nwindow.LZ_REG=' + JSON.stringify(res) + ';\n';
fs.writeFileSync(out, s); console.log(Object.entries(res).map(([k, v]) => k + ':' + v.length).join(' '), (s.length / 1024).toFixed(0) + ' KB');
