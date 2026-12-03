/* Ulaşım rotaları. Araba / taksi / bisiklet: OSRM ile yola oturur (kendiliğinden), Ahmet noktaları sürükleyerek değiştirebilir.
   Toplu taşıma, yaya, vapur, uçak: yola hizalanmaz; parmakla serbestçe çizilir (yoksa düz çizgi).
   Kayıt: activity.route = { mode: 'road'|'free', ends: [nereden, nereye], via: [[lat,lon]], line: 'kodlu çizgi', km, edited } */
const ROAD_PROFILE = { Araba: 'car', Taksi: 'car', Bisiklet: 'bike' };
// v0.47.7: road=true → aracı ne olursa olsun yola oturur (şehirlerarası otobüs, otogardan otogara).
const routeModeOf = (by, road) => (road || ROAD_PROFILE[by] ? 'road' : 'free');

/** Google kodlu çizgi (polyline, 5 basamak): uzun rotalar az yer kaplasın. */
function encodeLine(pts) {
  let out = '', pLat = 0, pLon = 0;
  const enc = (v) => { v = v < 0 ? ~(v << 1) : v << 1; let s = ''; while (v >= 0x20) { s += String.fromCharCode((0x20 | (v & 0x1f)) + 63); v >>= 5; } return s + String.fromCharCode(v + 63); };
  for (const [la, lo] of pts) { const a = Math.round(la * 1e5), b = Math.round(lo * 1e5); out += enc(a - pLat) + enc(b - pLon); pLat = a; pLon = b; }
  return out;
}
function decodeLine(str) {
  const pts = []; let i = 0, la = 0, lo = 0;
  const dec = () => { let r = 0, sh = 0, b; do { b = str.charCodeAt(i++) - 63; r |= (b & 0x1f) << sh; sh += 5; } while (b >= 0x20 && i <= str.length); return r & 1 ? ~(r >> 1) : r >> 1; };
  while (str && i < str.length) { la += dec(); lo += dec(); pts.push([la / 1e5, lo / 1e5]); }
  return pts;
}
function lineKm(pts) { let k = 0; for (let i = 1; i < pts.length; i++) k += distKm({ lat: pts[i - 1][0], lon: pts[i - 1][1] }, { lat: pts[i][0], lon: pts[i][1] }); return k; }

const OSRM = { car: ['https://routing.openstreetmap.de/routed-car/route/v1/driving/', 'https://router.project-osrm.org/route/v1/driving/'],
  bike: ['https://routing.openstreetmap.de/routed-bike/route/v1/driving/'] };
/** pts: [[lat,lon], …] (başlangıç, ara noktalar, varış) → { line: [[lat,lon]], km } */
async function osrmRoute(profile, pts) {
  const coords = pts.map(([la, lo]) => lo.toFixed(5) + ',' + la.toFixed(5)).join(';');
  let last;
  for (const base of OSRM[profile] || OSRM.car) {
    try {
      const r = await fetch(base + coords + '?overview=full&geometries=polyline&steps=false');
      if (!r.ok) throw new Error('osrm ' + r.status);
      const j = await r.json();
      if (j.code !== 'Ok' || !j.routes || !j.routes[0]) throw new Error('osrm ' + j.code);
      return { line: decodeLine(j.routes[0].geometry), km: j.routes[0].distance / 1000 };
    } catch (e) { last = e; }
  }
  throw last || new Error('osrm');
}

/** v0.47.10: seyahatte aynı iki nokta arasında daha önce elle çizilen rota (ters yönse çevrilir); yoksa null. */
function rememberedRoute(a, b) {
  const list = Store.list('activities').filter((x) => x.route && x.route.mode === 'free' && x.route.line && x.route.ends).sort((x, y) => (y.start || 0) - (x.start || 0));
  const same = list.find((x) => x.route.ends[0] === a && x.route.ends[1] === b);
  if (same) return { ...same.route };
  const rev = list.find((x) => x.route.ends[0] === b && x.route.ends[1] === a);
  return rev ? { ...rev.route, ends: [a, b], line: encodeLine(decodeLine(rev.route.line).reverse()) } : null;
}
/** Kayıtlı rota bu nereden/nereye ve araçla hâlâ geçerli mi? */
function routeFits(route, v) {
  return !!(route && v && route.ends && route.ends[0] === v.from && route.ends[1] === v.to && route.mode === routeModeOf(v.by, v.road));
}
/** Haritada çizilecek noktalar: geçerli rota varsa onun çizgisi, yoksa düz çizgi. */
function routePts(a, from, to) {
  const r = a && a.route;
  if (r && r.line && routeFits(r, moveOf(a) || a.values)) { const p = decodeLine(r.line); if (p.length > 1) return p; }
  return from && to ? [[from.lat, from.lon], [to.lat, to.lon]] : [];
}
const ptsOf = (p) => [p.lat, p.lon];

/** Düzenleyici/ayrıntıda küçük, dokunulmaz rota haritası. */
function RouteMini({ pts, color, dash }) {
  const ref = useRef(null);
  const sig = pts.length + ':' + (pts[0] || []).join() + ':' + (pts[pts.length - 1] || []).join() + ':' + (pts[pts.length >> 1] || []).join();
  useEffect(() => {
    const map = baseMap(ref.current, { dragging: false, scrollWheelZoom: false, doubleClickZoom: false, touchZoom: false, boxZoom: false, keyboard: false });
    if (pts.length > 1) {
      L.polyline(pts, { className: 'lz-route-casing', weight: 8, interactive: false }).addTo(map);
      L.polyline(pts, { color: color || '#2563eb', weight: 5, dashArray: dash || null, lineCap: 'round', interactive: false }).addTo(map);
      L.marker(pts[0], { interactive: false, icon: endIcon('A') }).addTo(map);
      L.marker(pts[pts.length - 1], { interactive: false, icon: endIcon('B') }).addTo(map);
      map.fitBounds(L.latLngBounds(pts), { padding: [24, 24], maxZoom: 16, animate: false });
    }
    setTimeout(() => { if (map._container && map._mapPane) { map.invalidateSize(); if (pts.length > 1) map.fitBounds(L.latLngBounds(pts), { padding: [24, 24], maxZoom: 16, animate: false }); } }, 250);
    return () => map.remove();
  }, [sig, color]);
  return html`<div class="map mini route-mini" ref=${ref}></div>`;
}
const endIcon = (t) => L.divIcon({ className: '', iconSize: [24, 24], iconAnchor: [12, 12], html: `<div class="rend">${t}</div>` });
const viaIcon = () => L.divIcon({ className: '', iconSize: [26, 26], iconAnchor: [13, 13], html: '<div class="rvia"></div>' });

/** Aktivite düzenleyicideki "Rota" bölümü. Araç rotası nereden/nereye seçilince kendiliğinden yola oturur;
   Ahmet değiştirmedikçe öyle kalır. */
function RouteSection({ values, route, onRoute }) {
  const from = locPlace(values.from), to = locPlace(values.to);
  const mode = routeModeOf(values.by, values.road), veh = vehicleOf(values.by);
  const [st, setSt] = useState('');
  const fits = routeFits(route, values);
  useEffect(() => {
    if (!from || !to || from.id === to.id) { if (route && !fits) onRoute(null); return; }
    if (fits) return;
    if (mode !== 'road') { onRoute(values.draw ? rememberedRoute(from.id, to.id) : null); return; }
    let dead = false;
    setSt('loading');
    osrmRoute(ROAD_PROFILE[values.by] || 'car', [ptsOf(from), ptsOf(to)])
      .then((r) => { if (!dead) { setSt(''); onRoute({ mode: 'road', ends: [from.id, to.id], via: [], line: encodeLine(r.line), km: Math.round(r.km * 10) / 10, edited: false }); } })
      .catch(() => { if (!dead) { setSt('err'); onRoute(null); } });
    return () => { dead = true; };
  }, [values.from, values.to, values.by, from && from.lat, from && from.lon, to && to.lat, to && to.lon]);
  if (!from || !to) return html`<div class="section-h">Rota</div><p class="note" id="route-hint">Nereden ve nereye seçince (ikisinin de haritada yeri girilmişse) rota haritada görünür.</p>`;
  if (from.id === to.id) return null;
  const pts = fits && route.line ? decodeLine(route.line) : [ptsOf(from), ptsOf(to)];
  const label = st === 'loading' ? 'Yola oturtuluyor…' : fits
    ? (route.mode === 'road' ? (route.edited ? 'Yola oturan rota (değiştirdin)' : 'Yola oturan rota') : 'Elle çizilen rota') + ' · ' + kmText(route.km || lineKm(pts))
    : mode === 'road' ? (st === 'err' ? 'Rota bulunamadı (internet yok olabilir), düz çizgi' : 'Düz çizgi') : 'Düz çizgi · istersen parmağınla çiz';
  return html`<div class="section-h">Rota <span class="right muted" id="route-label">${label}</span></div>
    <${RouteMini} pts=${pts} color=${veh ? veh[2] : null} dash=${veh ? veh[3] : null} />
    <div style=${{ marginTop: '8px' }}><button class="btn block" id="route-edit" onClick=${() => Nav.push(RouteEditor, { values, route: fits ? route : null, onSave: onRoute })}>
      ${mode === 'road' ? '✋ Rotayı değiştir' : '✏️ Rotayı çiz'}</button></div>`;
}

/** Tam ekran rota düzenleyici. Yol modu: haritaya veya çizgiye dokun → ara nokta, sürükle → rota yeniden yola oturur, noktaya dokun → kalkar.
   Serbest mod: "Çiz" açıkken parmakla çiz; yol dışına da çıkabilir. */
function RouteEditor({ values, route, onSave }) {
  const from = Store.get('places', values.from), to = Store.get('places', values.to);
  const mode = routeModeOf(values.by, values.road), veh = vehicleOf(values.by);
  const color = veh ? veh[2] : '#2563eb';
  const [via, setVia] = useState(() => (route && route.mode === 'road' ? route.via || [] : []));
  const [strokes, setStrokes] = useState(() => (route && route.mode === 'free' && route.line ? [decodeLine(route.line).slice(1, -1)] : []).filter((x) => x.length));
  const [line, setLine] = useState(() => (route && route.line ? decodeLine(route.line) : [ptsOf(from), ptsOf(to)]));
  const [km, setKm] = useState(route ? route.km : null);
  const [hist, setHist] = useState([]);
  const [draw, setDraw] = useState(mode === 'free');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const ref = useRef(null), mapRef = useRef(null), layRef = useRef(null), stRef = useRef({});
  stRef.current = { via, strokes, line, draw };

  const freeLine = (sk) => [ptsOf(from), ...sk.flat(), ptsOf(to)];
  async function reroute(nv) {
    setBusy(true); setErr('');
    try { const r = await osrmRoute(ROAD_PROFILE[values.by] || 'car', [ptsOf(from), ...nv, ptsOf(to)]); setLine(r.line); setKm(r.km); }
    catch (e) { setErr('Rota hesaplanamadı (internet yok olabilir).'); setLine([ptsOf(from), ...nv, ptsOf(to)]); setKm(null); }
    setBusy(false);
  }
  const pushHist = () => setHist((h) => [...h.slice(-30), { via: stRef.current.via, strokes: stRef.current.strokes }]);
  /** Yeni ara noktayı çizgi üzerindeki sırasına göre yerleştirir. */
  function addVia(p) {
    const { via: cur, line: ln } = stRef.current;
    const near = (q) => { let bi = 0, bd = Infinity; ln.forEach((x, i) => { const d = (x[0] - q[0]) ** 2 + (x[1] - q[1]) ** 2; if (d < bd) { bd = d; bi = i; } }); return bi; };
    const k = near(p), nv = [...cur];
    let at = nv.findIndex((v) => near(v) > k); if (at < 0) at = nv.length;
    nv.splice(at, 0, p);
    pushHist(); setVia(nv); reroute(nv);
  }
  function moveVia(i, p) { const nv = stRef.current.via.map((v, j) => (j === i ? p : v)); pushHist(); setVia(nv); reroute(nv); }
  function delVia(i) { const nv = stRef.current.via.filter((_, j) => j !== i); pushHist(); setVia(nv); reroute(nv); }
  function undo() {
    const h = hist[hist.length - 1]; if (!h) return;
    setHist(hist.slice(0, -1));
    if (mode === 'road') { setVia(h.via); reroute(h.via); } else { setStrokes(h.strokes); setLine(freeLine(h.strokes)); }
  }
  function reset() {
    pushHist();
    if (mode === 'road') { setVia([]); reroute([]); } else { setStrokes([]); setLine(freeLine([])); }
  }

  useEffect(() => {
    const map = baseMap(ref.current, { maxZoom: 19 });
    L.control.zoom({ position: 'topright' }).addTo(map);
    mapRef.current = map;
    map.fitBounds(L.latLngBounds(line.length > 1 ? line : [ptsOf(from), ptsOf(to)]), { padding: [40, 40], maxZoom: 16, animate: false });
    setTimeout(() => { if (map._container && map._mapPane) map.invalidateSize(); }, 250);
    if (mode === 'road') map.on('click', (e) => addVia([+e.latlng.lat.toFixed(5), +e.latlng.lng.toFixed(5)]));
    // Serbest çizim: parmak/fare ile basılı tutup sürükle.
    const el = map.getContainer();
    let cur = null;
    const ll = (ev) => { const r = el.getBoundingClientRect(); const q = map.containerPointToLatLng([ev.clientX - r.left, ev.clientY - r.top]); return [+q.lat.toFixed(5), +q.lng.toFixed(5)]; };
    const down = (ev) => { if (mode !== 'free' || !stRef.current.draw || ev.target.closest('.leaflet-control')) return; ev.preventDefault(); ev.stopPropagation(); cur = [ll(ev)]; el.setPointerCapture && el.setPointerCapture(ev.pointerId); };
    const move = (ev) => {
      if (!cur) return; ev.preventDefault();
      const p = ll(ev), a = map.latLngToContainerPoint(cur[cur.length - 1]), b = map.latLngToContainerPoint(p);
      if (a.distanceTo(b) >= 4) { cur.push(p); setLine([ptsOf(from), ...stRef.current.strokes.flat(), ...cur, ptsOf(to)]); }
    };
    const up = () => {
      if (!cur) return; const sk = cur; cur = null;
      pushHist(); const ns = [...stRef.current.strokes, sk]; setStrokes(ns); setLine(freeLine(ns));
    };
    el.addEventListener('pointerdown', down, true); el.addEventListener('pointermove', move, true);
    el.addEventListener('pointerup', up, true); el.addEventListener('pointercancel', up, true);
    return () => map.remove();
  }, []);
  useEffect(() => {
    const map = mapRef.current; if (!map) return;
    const free = mode === 'free' && draw;
    if (free) { map.dragging.disable(); map.getContainer().style.touchAction = 'none'; } else map.dragging.enable();
    map.getContainer().classList.toggle('drawing', free);
  }, [draw]);
  useEffect(() => {
    const map = mapRef.current; if (!map) return;
    if (layRef.current) layRef.current.remove();
    const g = L.layerGroup();
    L.polyline(line, { className: 'lz-route-casing', weight: 10, interactive: false }).addTo(g);
    const pl = L.polyline(line, { color, weight: 6, dashArray: veh && veh[3] || null, lineCap: 'round', className: 'route-line' }).addTo(g);
    if (mode === 'road') pl.on('click', (e) => { L.DomEvent.stop(e); addVia([+e.latlng.lat.toFixed(5), +e.latlng.lng.toFixed(5)]); });
    L.marker(ptsOf(from), { icon: endIcon('A'), interactive: false, title: from.name }).addTo(g);
    L.marker(ptsOf(to), { icon: endIcon('B'), interactive: false, title: to.name }).addTo(g);
    if (mode === 'road') via.forEach((v, i) => {
      const m = L.marker(v, { icon: viaIcon(), draggable: true, autoPan: true });
      m.on('dragend', () => { const q = m.getLatLng(); moveVia(i, [+q.lat.toFixed(5), +q.lng.toFixed(5)]); });
      m.on('click', (e) => { L.DomEvent.stop(e); delVia(i); });
      m.addTo(g);
    });
    g.addTo(map); layRef.current = g;
  }, [line, via]);

  function save() {
    const pts = mode === 'free' ? freeLine(strokes) : line;
    const k = mode === 'road' && km != null ? km : lineKm(pts);
    const changed = mode === 'road' ? via.length > 0 : strokes.length > 0;
    onSave(mode === 'free' && !changed ? null : { mode, ends: [from.id, to.id], via: mode === 'road' ? via : [], line: encodeLine(pts), km: Math.round(k * 10) / 10, edited: changed });
    Nav.pop();
  }
  const dist = mode === 'road' && km != null ? km : lineKm(line);
  return html`<${Sheet} title="Rota" left=${html`<${Back} />`} right=${html`<button class="linkbtn" id="route-save" disabled=${busy} onClick=${save}>Kaydet</button>`}>
    <div class="small muted" style=${{ marginBottom: '6px' }}><b>${from.name}</b> → <b>${to.name}</b> · ${veh ? veh[1] + ' ' + veh[0] : ''} · <span class="num" id="route-km">${busy ? 'hesaplanıyor…' : kmText(dist)}</span></div>
    <div class="map route-big" ref=${ref}></div>
    ${err && html`<div class="small expense" style=${{ marginTop: '6px' }}>${err}</div>`}
    <div class="chips" style=${{ marginTop: '10px', flexWrap: 'wrap' }}>
      ${mode === 'free' && html`<button class=${'chip' + (draw ? ' on' : '')} id="route-draw" onClick=${() => setDraw(!draw)}>${draw ? '✏️ Çiziyorsun' : '✋ Haritayı kaydır'}</button>`}
      <button class="chip" id="route-undo" disabled=${!hist.length} onClick=${undo}>↶ Geri al</button>
      <button class="chip" id="route-reset" onClick=${reset}>${mode === 'road' ? 'En kısa yola dön' : 'Düz çizgiye dön'}</button>
    </div>
    <p class="note">${mode === 'road'
      ? 'Rota yola kendiliğinden oturur. Başka yoldan gittiysen haritada geçtiğin yere ya da çizgiye dokun: beyaz nokta çıkar, rota oradan geçer. Noktayı sürükleyip taşıyabilir, üstüne dokunup kaldırabilirsin.'
      : 'Toplu taşıma ve yürüyüş yola hizalanmaz. "Çiziyorsun" açıkken parmağınla A\'dan B\'ye gittiğin yolu çiz; yol dışına da çıkabilirsin. Haritayı kaydırmak için düğmeye dokun.'}</p>
  <//>`;
}

/* Otomatik yolculuk: iki durak arasında ulaşım kaydı yoksa araba varsayılır ve yola oturan rota gösterilir.
   Kayıt oluşturulmaz; Ahmet dokununca Ulaşım kaydı (Araba, rota hazır) açılır, aracı değiştirebilir.
   Rotalar bu cihazda önbellekte tutulur (kişisel kayıt değil, sadece çizgi). */
const AUTO_MAX_KM = 300;
const autoCache = (() => { try { return JSON.parse(localStorage.getItem('lifezone.autoroute') || '{}'); } catch (e) { return {}; } })();
const autoPending = new Set(), autoSubs = new Set();
const autoKey = (a, b) => [a.lat, a.lon, b.lat, b.lon].map((x) => (+x).toFixed(5)).join(',');
/** a→b için araba rotası: hazırsa { line, km }, değilse null (arka planda istenir). */
function autoRoute(a, b) {
  if (!hasLoc(a) || !hasLoc(b) || distKm(a, b) > AUTO_MAX_KM || distKm(a, b) < 0.05) return null;
  const k = autoKey(a, b), c = autoCache[k];
  if (c) return c.fail ? null : { line: decodeLine(c.line), km: c.km };
  if (!autoPending.has(k)) {
    autoPending.add(k);
    osrmRoute('car', [ptsOf(a), ptsOf(b)]).then((r) => { autoCache[k] = { line: encodeLine(r.line), km: Math.round(r.km * 10) / 10 }; })
      .catch(() => { /* internet yoksa düz çizgi kalır; sonra yeniden denenir */ })
      .finally(() => {
        autoPending.delete(k);
        try { const ks = Object.keys(autoCache); if (ks.length > 400) delete autoCache[ks[0]]; localStorage.setItem('lifezone.autoroute', JSON.stringify(autoCache)); } catch (e) { /* yok say */ }
        autoSubs.forEach((f) => f());
      });
  }
  return null;
}
/** Otomatik rotalar geldikçe bileşeni yeniler. */
function useAutoRoutes() {
  const [n, setN] = useState(0);
  useEffect(() => { const f = () => setN((x) => x + 1); autoSubs.add(f); return () => autoSubs.delete(f); }, []);
  return n;
}
/** Otomatik yolculuğu gerçek Ulaşım kaydına çevirmek için düzenleyiciyi açar (Araba, rota hazır). */
function openAutoTrip(prev, it) {
  const gapMin = Math.max(1, Math.round((it.start - prev.end) / 60000));
  Nav.push(ActivityEditor, { typeId: 'transport', initValues: { from: prev.place.id, to: it.place.id, by: 'Araba' }, startAt: it.start, presetDur: gapMin });
}
