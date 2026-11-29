const topo = require('topojson-client');
const w = require('./node_modules/world-atlas/countries-10m.json');
const fc = topo.feature(w, w.objects.countries);
const [minX,minY,maxX,maxY] = [22.5, 33.5, 47.5, 44.5];
const keep = ['Turkey','Greece','Bulgaria','Georgia','Armenia','Azerbaijan','Iran','Iraq','Syria','Cyprus','N. Cyprus','Lebanon','Israel','Jordan','Romania','Macedonia','North Macedonia','Albania','Serbia','Ukraine','Russia','Egypt','Moldova'];
function simplify(ring, tol){ // radial distance simplification
  const out=[ring[0]]; let last=ring[0];
  for (let i=1;i<ring.length;i++){ const p=ring[i]; if (Math.hypot(p[0]-last[0],p[1]-last[1])>=tol || i===ring.length-1){ out.push(p); last=p; } }
  return out;
}
const feats=[];
for (const f of fc.features) {
  const name=f.properties.name; if(!keep.includes(name)) continue;
  const tol = name==='Turkey' ? 0.004 : 0.04;
  const polys = f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates;
  const outP=[];
  for (const poly of polys){
    const outer=poly[0];
    const inBox=outer.some(([x,y])=>x>minX&&x<maxX&&y>minY&&y<maxY);
    if(!inBox) continue;
    const rings=poly.map(r=>simplify(r,tol).map(([x,y])=>[+x.toFixed(3),+y.toFixed(3)])).filter(r=>r.length>=4);
    if(rings.length) outP.push(rings);
  }
  if(outP.length) feats.push({type:'Feature',properties:{n:name==='Turkey'?'TR':''},geometry:{type:'MultiPolygon',coordinates:outP}});
}
const cities=require('./node_modules/memleketim-tr-cities/cities.json').map(c=>[c.name,c.plate,+c.coordinates.lat.toFixed(4),+c.coordinates.lng.toFixed(4)]);
const out='window.LZ_GEO='+JSON.stringify({type:'FeatureCollection',features:feats})+';\nwindow.LZ_CITIES='+JSON.stringify(cities)+';\n';
require('fs').writeFileSync('/home/claude/lifezone-web/src/geo.js',out);
console.log(feats.map(f=>f.properties.n||'x').length, 'features', (out.length/1024).toFixed(0),'KB');
