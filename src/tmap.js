/* Zaman çizelgesi haritası: Google Maps Zaman Çizelgesi gibi solda (telefonda altta) Gün / Yerler / Şehirler / Dünya,
   yanında hepsinin ortak kullandığı tek harita. */
const TM_TABS = [['day', 'Gün', 'cal'], ['places', 'Yerler', 'pin'], ['cities', 'Şehirler', 'city'], ['world', 'Dünya', 'globe'], ['heat', 'Yoğunluk', 'heat']];
const HEAT_RANGES = [['all', 'Tüm zamanlar'], ['year', 'Son 1 yıl'], ['month', 'Son 30 gün']];

/** Yoğunluk (ısı) haritası noktaları: ziyaret edilen mekânlar (ziyaret sayısı kadar ağırlık) ve ulaşımın nereden/nereye
   yerleri. Rota boyunca geçilen yollar v0.32'den beri eklenmez (Ahmet: "yollar olmasın"). */
function heatPoints(range) {
  const since = range === 'year' ? Date.now() - 365 * 864e5 : range === 'month' ? Date.now() - 30 * 864e5 : 0, now = Date.now();
  const pts = [];
  for (const a of Q.mapActivities()) {
    if (a.start > now || Q.planned(a) || (since && (a.approx || a.start < since))) continue;
    const t = Store.get('types', a.typeId);
    if (moveOf(a)) {
      const v = moveOf(a), f = Store.get('places', v.from), to = Store.get('places', v.to);
      // Sadece gidilen yerler; yollar ısınmaz (Ahmet, v0.32: "yollar olmasın" — içinden geçilen yol, zaman geçirilen yer değil).
      if (hasLoc(f)) pts.push([f.lat, f.lon, 1]); if (hasLoc(to)) pts.push([to.lat, to.lon, 1]);
      continue;
    }
    const p = Store.get('places', a.placeId);
    if (hasLoc(p)) pts.push([p.lat, p.lon, 1]);
  }
  return pts;
}

/** Basit ısı katmanı (Google Fotoğraflar haritası gibi): yumuşak lekeler, yoğun yerler kırmızı. */
const HeatLayer = L.Layer.extend({
  initialize(pts) { this._pts = pts; },
  setPoints(pts) { this._pts = pts; if (this._map) this._draw(); },
  onAdd(map) {
    this._c = L.DomUtil.create('canvas', 'lz-heat leaflet-zoom-hide');
    map.getPanes().overlayPane.appendChild(this._c);
    map.on('moveend zoomend resize', this._draw, this);
    this._draw();
  },
  onRemove(map) { map.off('moveend zoomend resize', this._draw, this); L.DomUtil.remove(this._c); },
  _grad() {
    if (this._g) return this._g;
    const c = document.createElement('canvas'); c.width = 1; c.height = 256;
    const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256);
    [[0, 'rgba(70,90,255,0)'], [0.25, '#4f6bff'], [0.45, '#22d3ee'], [0.6, '#4ade80'], [0.75, '#facc15'], [0.9, '#f97316'], [1, '#e2483d']].forEach(([o, col]) => g.addColorStop(o, col));
    x.fillStyle = g; x.fillRect(0, 0, 1, 256);
    return (this._g = x.getImageData(0, 0, 1, 256).data);
  },
  _draw() {
    const map = this._map; if (!map) return;
    const size = map.getSize(), c = this._c;
    L.DomUtil.setPosition(c, map.containerPointToLayerPoint([0, 0]));
    c.width = size.x; c.height = size.y;
    const ctx = c.getContext('2d');
    const z = map.getZoom(), r = Math.max(14, Math.min(34, 10 + z * 1.6)), b = map.getBounds().pad(0.2);
    // Aynı piksele düşen noktalar toplanır (çok nokta varken hızlı kalsın).
    const cell = new Map();
    for (const [la, lo, w] of this._pts) {
      if (!b.contains([la, lo])) continue;
      const p = map.latLngToContainerPoint([la, lo]), k = Math.round(p.x / 3) + ',' + Math.round(p.y / 3);
      const e = cell.get(k); if (e) e[2] += w; else cell.set(k, [p.x, p.y, w]);
    }
    let max = 1; for (const e of cell.values()) max = Math.max(max, e[2]);
    max = Math.max(2, Math.min(max, 6));
    for (const [x, y, w] of cell.values()) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      const a = Math.min(1, w / max);
      g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    if (!cell.size) return;
    const img = ctx.getImageData(0, 0, c.width, c.height), d = img.data, pal = this._grad();
    for (let i = 3; i < d.length; i += 4) {
      const v = d[i]; if (!v) continue;
      const j = v * 4; d[i - 3] = pal[j]; d[i - 2] = pal[j + 1]; d[i - 1] = pal[j + 2]; d[i] = Math.min(255, 90 + v * 0.75);
    }
    ctx.putImageData(img, 0, 0);
  },
});
const TM_SORTS = [['recent', 'En son ziyaret'], ['most', 'En çok ziyaret'], ['name', 'Ada göre']];
const lsGet = (k, d) => { try { return localStorage.getItem(k) || d; } catch (e) { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* yok say */ } };
const esc = (s) => String(s == null ? '' : s).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));

function relAgo(ts) {
  if (!ts) return 'Tarih bilinmiyor';
  const a = new Date(); a.setHours(0, 0, 0, 0);
  const b = new Date(ts); b.setHours(0, 0, 0, 0);
  const days = Math.round((a - b) / 864e5);
  if (days <= 0) return 'Bugün';
  if (days === 1) return 'Dün';
  if (days < 7) return days + ' gün önce';
  if (days < 30) return Math.floor(days / 7) + ' hafta önce';
  if (days < 365) return Math.floor(days / 30) + ' ay önce';
  return Math.floor(days / 365) + ' yıl önce';
}

function hashHue(s) { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; }

/** Ziyaret edilen mekânları türe, şehre ve ülkeye göre toplar. Planlı (henüz olmamış) kayıtlar sayılmaz. */
function visitedIndex() {
  const byPlace = new Map(), now = Date.now();
  const add = (pid, a) => {
    const p = Store.get('places', pid); if (!hasLoc(p)) return;
    let x = byPlace.get(pid);
    if (!x) byPlace.set(pid, x = { p, acts: [], last: 0 });
    if (!x.acts.includes(a)) x.acts.push(a);
    x.last = Math.max(x.last, a.start);
  };
  // Tarihi belirsiz geçmiş ziyaretler de haritada sayılır (takvimde görünmezler).
  for (const a of Q.mapActivities()) {
    if (a.start > now || Q.planned(a)) continue;
    const t = Store.get('types', a.typeId);
    if (moveOf(a)) { const v = moveOf(a); if (v.from) add(v.from, a); if (v.to) add(v.to, a); continue; }
    if (a.placeId) add(a.placeId, a);
  }
  const places = [...byPlace.values()];
  for (const x of places) {
    const counts = {};
    for (const a of x.acts) counts[a.typeId] = (counts[a.typeId] || 0) + 1;
    x.typeId = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
    x.country = placeCountry(x.p);
    x.city = (x.p.city || '').trim() || (x.country === 'TR' ? nearestCity(x.p.lat, x.p.lon) : '') || 'Bilinmeyen';
  }
  const group = (keyFn) => {
    const m = new Map();
    for (const x of places) {
      const k = keyFn(x);
      let g = m.get(k);
      if (!g) m.set(k, g = { key: k, places: [], last: 0, visits: 0 });
      g.places.push(x); g.last = Math.max(g.last, x.last); g.visits += x.acts.length;
    }
    for (const g of m.values()) {
      g.lat = g.places.reduce((s, x) => s + x.p.lat, 0) / g.places.length;
      g.lon = g.places.reduce((s, x) => s + x.p.lon, 0) / g.places.length;
    }
    return m;
  };
  const cats = group((x) => x.typeId);
  for (const g of cats.values()) { g.type = Store.get('types', g.key) || { name: 'Diğer', emoji: '📍', color: '#46535f' }; g.name = g.type.name; }
  const cities = group((x) => x.country + '|' + x.city);
  for (const g of cities.values()) {
    const i = g.key.indexOf('|'); g.country = g.key.slice(0, i); g.name = g.key.slice(i + 1);
    const row = g.country === 'TR' && window.LZ_CITIES.find((r) => r[0] === g.name);
    if (row) { g.lat = row[2]; g.lon = row[3]; g.plate = row[1]; }
  }
  const countries = group((x) => x.country);
  for (const g of countries.values()) {
    g.name = countryName(g.key);
    g.cities = new Set(g.places.map((x) => x.city)).size;
    const w = (window.LZ_WORLD || []).find((c) => c.c === g.key);
    if (w) { g.lat = w.p[0]; g.lon = w.p[1]; g.geo = w.g; }
  }
  return { places, cats, cities, countries };
}

function sortBy(list, sort) {
  const l = [...list];
  if (sort === 'name') return l.sort((a, b) => String(a.name || (a.p && a.p.name)).localeCompare(String(b.name || (b.p && b.p.name)), TR));
  if (sort === 'most') return l.sort((a, b) => (b.visits !== undefined ? b.visits : b.acts.length) - (a.visits !== undefined ? a.visits : a.acts.length) || b.last - a.last);
  return l.sort((a, b) => b.last - a.last);
}

function useMedia(q) {
  const [m, setM] = useState(() => !!(window.matchMedia && window.matchMedia(q).matches));
  useEffect(() => {
    if (!window.matchMedia) return undefined;
    const mq = window.matchMedia(q), f = () => setM(mq.matches);
    if (mq.addEventListener) mq.addEventListener('change', f); else mq.addListener(f);
    return () => { if (mq.removeEventListener) mq.removeEventListener('change', f); else mq.removeListener(f); };
  }, [q]);
  return m;
}

/** Google tarzı kırmızı nokta + yanında ad. */
const gpinIcon = (label, color, count, emoji) => L.divIcon({
  className: '', iconSize: [22, 22], iconAnchor: [11, 11],
  html: `<div class=${emoji ? '"gpin emo"' : '"gpin"'} style="--c:${color || '#d93025'}"><i>${emoji ? `<s>${esc(emoji)}</s>` : ''}</i>${label ? `<b>${esc(label)}</b>` : ''}${count > 1 ? `<em>${count}</em>` : ''}</div>`,
});

function MapTab({ onCalendar }) {
  useStore();
  const wide = useMedia('(min-width: 760px)');
  const [tab, setTabS] = useState(() => { const t = lsGet('lifezone.maptab', 'day'); return TM_TABS.some((x) => x[0] === t) ? t : 'day'; });
  const [sel, setSel] = useState(null);
  const [sort, setSort] = useState('recent');
  const [day, setDay] = useState(dayKey(new Date()));
  const [focus, setFocus] = useState(null);
  const [bm, setBm] = useState(Basemap.pref);
  const [bmState, setBmState] = useState('');
  const [layersOpen, setLayersOpen] = useState(false);
  const [big, setBig] = useState(false);
  const [full, setFull] = useState(false);
  const [heatRange, setHeatRange] = useState('all');
  const ref = useRef(null), mapRef = useRef(null), layerRef = useRef(null), panelRef = useRef(null);
  const setTab = (t) => { setTabS(t); setSel(null); setFocus(null); lsSet('lifezone.maptab', t); };

  const idx = visitedIndex();
  const tl = dayTimeline(day);
  // Ulaşım kaydı olmayan aralar: araba varsayılır, rota yola oturtulur (kayıt oluşturulmaz).
  const autoV = useAutoRoutes();
  for (const it of tl.stops) if (it.prev && !it.via) {
    const r = autoRoute(it.prev.place, it.place);
    if (r) { it.auto = r; tl.km += r.km - it.fromPrev; }
  }
  const dayDate = new Date(day + 'T12:00:00');
  const daysWithPlaces = [...new Set(Q.feedActivities().filter((a) => a.placeId).map((a) => dayKey(a.start)))].sort();

  // Haritada gösterilecek işaretler: sekmeye ve seçime göre.
  let marks = [], shade = [];
  const placeMarks = (list) => list.map((x) => { const t = Store.get('types', x.typeId) || {}; return { k: 'p' + x.p.id, lat: x.p.lat, lon: x.p.lon, label: x.p.name, emoji: placeEmoji(x.p) || t.emoji, n: x.acts.length, go: () => Nav.push(PlaceSummary, { id: x.p.id }) }; });
  const cityMarks = (list, parent) => list.map((g) => ({ k: 'c' + g.key, hide: g.plate && '.cl-' + g.plate, lat: g.lat, lon: g.lon, label: g.name, n: g.places.length, go: () => setSel({ kind: 'city', key: g.key, parent }) }));
  if (tab === 'places') marks = placeMarks(sel && sel.kind === 'cat' ? (idx.cats.get(sel.key) || { places: [] }).places : idx.places);
  else if (tab === 'cities') marks = sel && sel.kind === 'city' ? placeMarks((idx.cities.get(sel.key) || { places: [] }).places) : cityMarks([...idx.cities.values()]);
  else if (tab === 'world') {
    if (sel && sel.kind === 'city') marks = placeMarks((idx.cities.get(sel.key) || { places: [] }).places);
    else if (sel && sel.kind === 'country') marks = cityMarks([...idx.cities.values()].filter((g) => g.country === sel.key), sel);
    else marks = [...idx.countries.values()].map((g) => ({ k: 'w' + g.key, lat: g.lat, lon: g.lon, label: g.name, hide: '.ct-' + g.key, go: () => setSel({ kind: 'country', key: g.key }) }));
    shade = [...idx.countries.values()].filter((g) => g.geo && (!sel || sel.kind !== 'country' || sel.key === g.key));
  }

  const heat = tab === 'heat' ? heatPoints(heatRange) : [];
  const sig = tab === 'heat' ? 'heat|' + heatRange + '|' + heat.length + '|' + heat.reduce((s, p) => s + p[0] + p[1], 0).toFixed(4) : tab === 'day'
    ? 'tl|' + day + '|' + tl.stops.map((s) => s.place.id + ':' + s.place.lat + ':' + s.place.lon + ':' + (placeEmoji(s.place) || '') + ':' + s.acts.length + ':' + (s.acts[0] ? (Store.get('types', s.acts[0].typeId) || {}).emoji : '') + ':' + (s.via ? s.via.id + (s.via.values || {}).by + (s.via.route ? s.via.route.line.length + s.via.route.line.slice(-6) : '') : s.auto ? 'auto' + s.auto.line.length : '')).join('|')
    : tab + '|' + (sel ? sel.kind + sel.key : '') + '|' + marks.map((m) => m.k + ':' + m.lat + ':' + m.lon + ':' + m.label + ':' + (m.n || '') + (m.emoji || '')).join('|') + '|' + shade.map((g) => g.key).join(',');

  useEffect(() => {
    const map = baseMap(ref.current, { minZoom: 2, tiles: false });
    L.control.zoom({ position: 'topright' }).addTo(map);
    mapRef.current = map;
    setTimeout(() => { if (map._container && map._mapPane) map.invalidateSize(); }, 200);
    const onResize = () => map.invalidateSize();
    window.addEventListener('resize', onResize);
    return () => { window.removeEventListener('resize', onResize); try { map.stop(); map.off(); } catch (e) { /* yok say */ } map.remove(); };
  }, []);

  useEffect(() => { const map = mapRef.current; if (map) { map.invalidateSize(); fitAll(); } }, [wide]);
  // Tam ekran: harita bütün ekranı kaplar, panel gizlenir.
  useEffect(() => { const map = mapRef.current; if (map) setTimeout(() => { if (map._container && map._mapPane) map.invalidateSize(); }, 60); }, [full]);
  useEffect(() => { const map = mapRef.current; if (map) Basemap.apply(map, bm, setBmState); }, [bm]);

  useEffect(() => {
    const map = mapRef.current; if (!map) return;
    if (layerRef.current) layerRef.current.remove();
    const g = L.layerGroup();
    if (tab === 'day') {
      const pts = tl.stops.map((s) => [s.place.lat, s.place.lon]);
      const allPts = [...pts];
      // Her ara ayrı çizgi: ulaşım kaydı varsa aracın rengi ve deseni, yoksa düz ana renk.
      for (let i = 1; i < tl.stops.length; i++) {
        const s = tl.stops[i];
        // Kayıtlı rota (yola oturan ya da elle çizilen) varsa onun çizgisi, yoksa düz çizgi.
        const rp = s.via && s.via.route && s.via.route.ends && s.via.route.ends[1] === s.place.id && s.via.route.ends[0] === tl.stops[i - 1].place.id ? routePts(s.via, tl.stops[i - 1].place, s.place) : [];
        const seg = rp.length > 1 ? rp : [pts[i - 1], pts[i]];
        if (rp.length > 2) allPts.push(...rp);
        const auto = !s.via && s.auto && s.auto.line.length > 1 ? s.auto.line : null;
        if (auto) { seg.splice(0, seg.length, ...auto); allPts.push(...auto); }
        const veh = s.via ? vehicleOf((moveOf(s.via) || {}).by) : s.auto ? vehicleOf('Araba') : null;
        L.polyline(seg, { className: 'lz-route-casing', weight: 9, interactive: false }).addTo(g);
        const line = L.polyline(seg, veh ? { color: veh[2], weight: 5, opacity: 0.95, dashArray: veh[3] || null, lineCap: 'round', className: 'lz-veh' } : { className: 'lz-route', weight: 5, interactive: false });
        if (s.via) line.on('click', () => Nav.push(ActivityDetail, { id: s.via.id }));
        else if (s.prev) line.on('click', () => openAutoTrip(s.prev, s));
        line.addTo(g);
      }
      // Aynı mekâna günde iki kez gidildiyse numaralar tek işarette birleşir.
      const at = new Map();
      for (const s of tl.stops) { if (!at.has(s.place.id)) at.set(s.place.id, []); at.get(s.place.id).push(s); }
      for (const list of at.values()) {
        const s = list[0], s0 = list.find((x) => x.acts.length), t = (s0 && Store.get('types', s0.acts[0].typeId)) || { emoji: '📍', color: '#46535f' };
        const nums = list.map((x) => x.no).join(',');
        const m = L.marker([s.place.lat, s.place.lon], {
          title: s.place.name, zIndexOffset: 1000 - s.no,
          icon: L.divIcon({ className: '', iconSize: [40, 40], iconAnchor: [20, 20],
            html: `<div class="stop" style="--c:${t.color || '#46535f'}"><span>${esc(placeEmoji(s.place) || t.emoji || '📍')}</span><em>${nums}</em></div><b class="stoplbl">${esc(s.place.name)}</b>` }),
        });
        m.on('click', () => setFocus(s.no));
        m.addTo(g);
      }
      g.addTo(map);
      layerRef.current = g;
      fitPts(allPts, 15);
      return;
    }
    if (tab === 'heat') {
      const hl = new HeatLayer(heat);
      g.addLayer(hl); g.addTo(map); layerRef.current = g;
      fitAll();
      return;
    }
    // v0.83 (Ahmet): Şehirler sekmesinde gidilen iller il sınırlarıyla boyanır.
    if (tab === 'cities' && !sel && window.LZ_PROV) {
      const on = new Set([...idx.cities.values()].filter((c) => c.country === 'TR').map((c) => c.name));
      const feats = window.LZ_PROV.filter((p) => on.has(p[0])).map(([n, , geo]) => ({ type: 'Feature', properties: { k: 'TR|' + n }, geometry: { type: 'MultiPolygon', coordinates: geo } }));
      if (feats.length) L.geoJSON({ type: 'FeatureCollection', features: feats }, {
        style: () => ({ className: 'lz-prov', weight: 1, fillOpacity: 0.3 }),
        onEachFeature: (f, l) => l.on('click', () => setSel({ kind: 'city', key: f.properties.k })),
      }).addTo(g);
    }
    // Ziyaret edilen ülkeler boyanır.
    if (shade.length) {
      L.geoJSON({ type: 'FeatureCollection', features: shade.map((c) => ({ type: 'Feature', properties: { k: c.key }, geometry: { type: 'MultiPolygon', coordinates: c.geo } })) }, {
        style: () => ({ className: 'lz-visited', weight: 1.5, fillOpacity: 0.28 }),
        onEachFeature: (f, l) => l.on('click', () => setSel({ kind: 'country', key: f.properties.k })),
      }).addTo(g);
    }
    const cl = L.markerClusterGroup({
      maxClusterRadius: 36, showCoverageOnHover: false, zoomToBoundsOnClick: false, spiderfyOnMaxZoom: false,
      iconCreateFunction: (c) => L.divIcon({ className: '', iconSize: [34, 34], html: `<div class="cluster gcl">${c.getChildCount()}</div>` }),
    });
    cl.on('clusterclick', (e) => {
      const ms = e.layer.getAllChildMarkers(), b = e.layer.getBounds();
      if (b.getNorthEast().equals(b.getSouthWest(), 1e-4)) ms[0].options.lzGo();
      else map.fitBounds(b.pad(0.4), { maxZoom: 16 });
    });
    for (const mk of marks) {
      const m = L.marker([mk.lat, mk.lon], { icon: gpinIcon(mk.label, null, 0, mk.emoji), title: mk.label, lzGo: mk.go });
      m.on('click', mk.go);
      cl.addLayer(m);
    }
    cl.addTo(g);
    g.addTo(map);
    layerRef.current = g;
    fitAll();
  }, [sig]);

  useEffect(() => {
    const map = mapRef.current; if (!map || !focus) return;
    if (tab === 'day') {
      const s = tl.stops.find((x) => x.no === focus);
      if (s) map.flyTo([s.place.lat, s.place.lon], Math.max(map.getZoom(), 15), { duration: 0.6 });
      const el = document.getElementById('stop-' + focus);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } else if (focus.lat !== undefined) map.flyTo([focus.lat, focus.lon], Math.max(map.getZoom(), 15), { duration: 0.6 });
  }, [focus]);

  function fitAll() {
    if (tab === 'day') { fitPts(tl.stops.map((s) => [s.place.lat, s.place.lon]), 15); return; }
    if (tab === 'heat') { fitPts(heat.filter((p) => p[2] >= 1).map((p) => [p[0], p[1]]), 13, 13); return; }
    const pts = marks.map((m) => [m.lat, m.lon]);
    const zoomed = sel && sel.kind === 'city';
    fitPts(pts, zoomed ? 14 : tab === 'world' && !sel ? 4 : tab === 'cities' || (sel && sel.kind === 'country') ? 6 : 13, tab === 'world' && !sel ? 5 : zoomed ? 16 : 12);
  }
  /** Noktaları panelin altında kalmayacak şekilde sığdırır. */
  function fitPts(pts, singleZoom, maxZoom = 15) {
    const map = mapRef.current; if (!map) return;
    const panelH = !wide && !full && panelRef.current ? panelRef.current.offsetHeight : 0;
    const opts = { paddingTopLeft: [40, 50], paddingBottomRight: [130, panelH + 30], maxZoom: pts.length === 1 ? singleZoom : maxZoom, animate: false };
    if (pts.length) map.fitBounds(L.latLngBounds(pts), opts);
    else map.fitBounds(TR_BOUNDS, opts);
  }
  const shiftDay = (n) => { setDay(dayKey(addDays(dayDate, n))); setFocus(null); };
  const jumpTo = (k) => { if (k) { setDay(k); setFocus(null); } };
  const prevWith = daysWithPlaces.filter((k) => k < day).pop();
  const nextWith = daysWithPlaces.find((k) => k > day);

  // --- Panel içerikleri
  const sortSel = html`<label class="gsort"><select aria-label="Sıralama ölçütü" value=${sort} onChange=${(e) => setSort(e.target.value)}>
    ${TM_SORTS.map(([k, l]) => html`<option value=${k}>${l}</option>`)}</select><span>Sıralama ölçütü</span><${Icon} name="down" size=${16} /></label>`;
  const sumRow = (n, what) => html`<div class="gsum"><span class="muted"><b class="num">${n}</b> ${what}</span>${sortSel}</div>`;
  const empty = html`<div class="gempty muted small">Henüz konumlu kayıt yok. Aktivite eklerken bir mekân seçtiğinde ya da geçmiş ziyaret eklediğinde burada görünür.</div>`;
  const nApprox = Q.approxActivities().length;
  const pastBar = html`<div class="gpast">
    <button class="btn small" id="gt-addvisit" onClick=${() => Nav.push(VisitEditor, {})}>📍 Geçmiş ziyaret ekle</button>
    ${nApprox > 0 && html`<button class="linkbtn small" id="gt-approx" onClick=${() => Nav.push(ApproxVisits)}>Tarihi belirsiz: ${nApprox}</button>`}</div>`;
  const drillHead = (title, sub, icon) => html`<div class="gdrill">
    <button class="iconbtn" aria-label="Geri" onClick=${() => { setSel(sel.parent || null); setFocus(null); }}><${Icon} name="back" size=${18} /></button>
    ${icon && html`<span class="gdrill-ic">${icon}</span>`}
    <div class="main"><b>${title}</b><div class="small muted">${sub}</div></div></div>`;
  const placeRows = (list) => html`<div class="group">${sortBy(list, sort).map((x) => {
    const t = Store.get('types', x.typeId) || {};
    const pe = placeEmoji(x.p);
    return html`<div class=${'row grow' + (focus && focus.id === x.p.id ? ' on' : '')}>
      <button class="tlbody main" onClick=${() => setFocus({ id: x.p.id, lat: x.p.lat, lon: x.p.lon })} style=${{ display: 'flex', gap: '10px', alignItems: 'center' }}>
        <${Badge} emoji=${pe || t.emoji} color=${t.color} size="sm" />
        <span style=${{ minWidth: 0 }}><div class="title">${x.p.name}</div>
        <div class="sub num">${[x.city, x.acts.length + ' ziyaret', relAgo(x.last)].join(' · ')}</div></span>
      </button>
      <button class="iconbtn" aria-label="Mekân özeti" onClick=${() => Nav.push(PlaceSummary, { id: x.p.id })}><${Icon} name="right" size=${16} /></button>
    </div>`;
  })}</div>`;
  const cityCards = (list, parent) => html`<div class="gcards">${sortBy(list, sort).map((g) => html`
    <button class="gcard photo" style=${{ '--h': hashHue(g.name) }} onClick=${() => setSel({ kind: 'city', key: g.key, parent })}>
      <span class="gart">${g.plate || flagOf(g.country)}</span>
      <span class="gchip num">${g.places.length} yer</span>
      <span class="gcap"><b>${g.name}</b><span>${relAgo(g.last)}</span></span>
    </button>`)}</div>`;

  let body;
  if (tab === 'day') {
    body = html`
      <div class="tlhead gdayhead">
        <button class="iconbtn" aria-label="Önceki gün" onClick=${() => shiftDay(-1)}><${Icon} name="back" size=${18} /></button>
        <label class="tlday">
          <b>${F.dayTitle(dayDate)} <${Icon} name="down" size=${16} /></b>
          <input type="date" id="tl-date" aria-label="Gün seç" value=${day} max=${dayKey(new Date())} onChange=${(e) => jumpTo(e.target.value)} />
        </label>
        <button class="iconbtn" aria-label="Sonraki gün" disabled=${day >= dayKey(new Date())} onClick=${() => shiftDay(1)}><${Icon} name="right" size=${18} /></button>
      </div>
      <div class="gcount small muted num"><${Icon} name="pin" size=${16} /> ${tl.stops.length} ziyaret${tl.km > 0 ? ' · ' + kmText(tl.km) : ''}${tl.spent > 0 ? ' · ' + F.money(tl.spent) : ''}</div>
      <div class="tllist">
        ${tl.items.length === 0 && html`<div class="tlempty">
          <div class="muted small">Bu gün için kayıt yok.</div>
          <div style=${{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center', marginTop: '8px' }}>
            ${prevWith && html`<button class="btn small" onClick=${() => jumpTo(prevWith)}>‹ ${F.dayTitle(new Date(prevWith + 'T12:00:00'))}</button>`}
            ${nextWith && html`<button class="btn small" onClick=${() => jumpTo(nextWith)}>${F.dayTitle(new Date(nextWith + 'T12:00:00'))} ›</button>`}
          </div></div>`}
        ${tl.items.map((it) => {
          const t = (it.acts[0] && Store.get('types', it.acts[0].typeId)) || {};
          const veh = it.via && vehicleOf((it.via.values || {}).by);
          const vd = it.via && Q.duration(it.via), vc = it.via && it.via.cost && !it.via.cost.income ? it.via.cost.amount : 0;
          const vkm = it.via && it.via.values && typeof it.via.values.km === 'number' ? it.via.values.km : it.fromPrev;
          const cost = it.acts.reduce((s, a) => s + (a.cost && !a.cost.income ? a.cost.amount : 0), 0);
          const dur = it.end > it.start ? (it.end - it.start) / 60000 : 0;
          return html`
            ${it.via ? html`<button class="tlmove veh" style=${{ '--c': veh ? veh[2] : 'var(--accent)' }} onClick=${() => Nav.push(ActivityDetail, { id: it.via.id })}>
                <span class=${'tlline' + (veh && veh[3] ? ' dash' : '')}></span>
                <span class="small num"><b>${veh ? veh[1] + ' ' + veh[0] : '🧭 Yolculuk'}</b>${' · ' + [F.time(it.via.start), vd ? F.dur(vd) : null, vkm !== undefined ? kmText(vkm) : null, vc ? F.money(vc) : null].filter(Boolean).join(' · ')}</span></button>`
              : it.fromPrev === undefined ? '' : (it.auto || (it.prev && it.fromPrev >= 0.05 && it.fromPrev <= AUTO_MAX_KM))
                ? html`<button class="tlmove veh auto" title="Ulaşım kaydı olarak kaydet" style=${{ '--c': vehicleOf('Araba')[2] }} onClick=${() => openAutoTrip(it.prev, it)}>
                    <span class="tlline"></span>
                    <span class="small num"><b>🚗 Araba</b> <span class="muted">(otomatik)</span>${' · ' + [kmText(it.auto ? it.auto.km : it.fromPrev), it.gap > 0 ? F.dur(it.gap / 60000) : null].filter(Boolean).join(' · ')}</span></button>`
                : html`<div class="tlmove"><span class="tlline"></span><span class="small muted num">${kmText(it.fromPrev)}${it.gap > 0 ? ' · ' + F.dur(it.gap / 60000) + ' sonra' : ''}</span></div>`}
            <div class=${'tlstop' + (it.no && it.no === focus ? ' on' : '') + (it.place ? '' : ' noplace')} id=${it.no ? 'stop-' + it.no : null}>
              <div class="tltime num">${F.time(it.start)}${dur ? html`<br /><span class="muted">${F.time(it.end)}</span>` : ''}</div>
              <div class="tldot" style=${{ '--c': t.color || (veh ? veh[2] : '#46535f') }}>${it.no || '·'}</div>
              <button class="tlbody" onClick=${() => it.place ? setFocus(it.no) : Nav.push(ActivityDetail, { id: it.acts[0].id })}>
                <div class="title">${it.place ? (placeEmoji(it.place) ? placeEmoji(it.place) + ' ' : '') + it.place.name : 'Konumsuz'}</div>
                <div class="sub">${it.acts.length ? it.acts.map((a) => ((Store.get('types', a.typeId) || {}).emoji || '') + ' ' + Q.title(a)).join(' · ') : it.via ? 'Varış' : 'Çıkış'}</div>
                <div class="sub num">${[dur ? F.dur(dur) : null, cost ? F.money(cost) : null, it.place ? it.place.city : null].filter(Boolean).join(' · ')}</div>
              </button>
              ${it.place && html`<button class="iconbtn" aria-label="Mekân özeti" onClick=${() => Nav.push(PlaceSummary, { id: it.place.id })}><${Icon} name="right" size=${16} /></button>`}
            </div>`;
        })}
      </div>
      <div class="gpast"><button class="btn small" id="gt-dayvisit" onClick=${() => Nav.push(VisitEditor, { day })}>📍 ${day === dayKey(new Date()) ? 'Bugüne' : 'Bu güne'} ziyaret ekle</button></div>`;
  } else if (tab === 'places') {
    if (sel) {
      const list = sel.kind === 'cat' ? (idx.cats.get(sel.key) || { places: [] }).places : idx.places;
      const g = sel.kind === 'cat' && idx.cats.get(sel.key);
      body = html`${drillHead(g ? g.name : 'Ziyaret edilen tüm yerler', list.length + ' yer', g && g.type.emoji)}${sumRow(list.length, 'yer')}${placeRows(list)}`;
    } else if (!idx.places.length) body = empty;
    else {
      body = html`${sumRow(idx.places.length, 'yer ziyaret edildi')}
        <div class="gcards">${sortBy([...idx.cats.values()], sort).map((g) => html`
          <button class="gcard cat" style=${{ '--c': g.type.color || '#46535f' }} onClick=${() => setSel({ kind: 'cat', key: g.key })}>
            <span class="gart">${g.type.emoji}</span>
            <span class="gic">${g.type.emoji}</span>
            <b>${g.name}</b><span class="small muted num">${g.places.length} yer</span>
          </button>`)}</div>
        <button class="btn block gall" onClick=${() => setSel({ kind: 'all', key: 'all' })}>Ziyaret edilen tüm yerleri göster</button>`;
    }
  } else if (tab === 'cities') {
    if (sel) {
      const g = idx.cities.get(sel.key) || { places: [], name: '' };
      body = html`${drillHead(g.name, g.places.length + ' yer · ' + (g.country === 'TR' ? 'Türkiye' : countryName(g.country)), g.plate || flagOf(g.country))}${placeRows(g.places)}`;
    } else if (!idx.places.length) body = empty;
    else body = html`${sumRow(idx.cities.size, 'şehir ziyaret edildi')}${cityCards([...idx.cities.values()])}`;
  } else {
    if (sel && sel.kind === 'city') {
      const g = idx.cities.get(sel.key) || { places: [], name: '' };
      body = html`${drillHead(g.name, g.places.length + ' yer · ' + countryName(g.country), g.plate || flagOf(g.country))}${placeRows(g.places)}`;
    } else if (sel && sel.kind === 'country') {
      const g = idx.countries.get(sel.key) || { places: [], cities: 0 };
      const cl = [...idx.cities.values()].filter((c) => c.country === sel.key);
      body = html`${drillHead(countryName(sel.key), g.cities + ' şehir · ' + g.places.length + ' yer', flagOf(sel.key))}${cityCards(cl, sel)}`;
    } else if (!idx.places.length) body = empty;
    else {
      body = html`${sumRow(idx.countries.size, 'ülke/bölge ziyaret edildi')}
        <div class="gcards">${sortBy([...idx.countries.values()], sort).map((g) => html`
          <button class="gcard photo" style=${{ '--h': hashHue(g.name) }} onClick=${() => setSel({ kind: 'country', key: g.key })}>
            <span class="gart flag">${flagOf(g.key)}</span>
            <span class="gchip num">${g.cities} şehir</span>
            <span class="gcap"><b>${g.name}</b><span>${relAgo(g.last)}</span></span>
          </button>`)}</div>`;
    }
  }

  if (tab === 'heat') {
    const nPlaces = new Set(heat.filter((p) => p[2] >= 1).map((p) => p[0] + ',' + p[1])).size;
    body = html`<div class="chips" style=${{ flexWrap: 'wrap', margin: '10px 0' }}>${HEAT_RANGES.map(([k, l]) => html`<button class=${'chip' + (heatRange === k ? ' on' : '')} onClick=${() => setHeatRange(k)}>${l}</button>`)}</div>
      ${heat.length ? html`<div class="gsum"><span class="muted"><b class="num" id="heat-n">${nPlaces}</b> yer · <b class="num">${heat.filter((p) => p[2] >= 1).length}</b> ziyaret</span></div>
        <div class="heatlegend"><span>Az</span><i></i><span>Çok</span></div>
        <p class="note">Kırmızı yerler en çok bulunduğun bölgeler. Kayıtlı rotaların geçtiği yollar da hafifçe boyanır. Yakınlaştırınca ayrıntı artar.</p>`
        : html`<div class="tlempty muted small">Bu dönemde haritada gösterilecek ziyaret yok.</div>`}`;
  }

  return html`<div class=${'gtl' + (full ? ' full' : '')}>
    <div class="gtl-map">
      <div class="map" ref=${ref}></div>
      ${tab !== 'day' && marks.some((m) => m.hide) && html`<style>${marks.filter((m) => m.hide).map((m) => '.gtl ' + m.hide).join(',')}{display:none}</style>`}
      <div class="gctrl">
        <button class="iconbtn fab" id="map-full" aria-label=${full ? 'Tam ekrandan çık' : 'Tam ekran'} onClick=${() => setFull(!full)}><${Icon} name=${full ? 'shrink' : 'fit'} size=${18} /></button>
        <button class="iconbtn fab" aria-label="Tümünü göster" onClick=${fitAll}><${Icon} name="target" size=${18} /></button>
        <button class=${'iconbtn fab' + (layersOpen ? ' on' : '')} id="map-layers" aria-label="Harita türü" onClick=${() => setLayersOpen(!layersOpen)}><${Icon} name="layers" size=${18} /></button>
        ${layersOpen && html`<div class="glayers" role="menu">
          ${Object.entries(BASEMAPS).map(([k, b]) => html`<button role="menuitemradio" aria-checked=${bm === k} class=${'glayer ' + k + (bm === k ? ' on' : '')} onClick=${() => { Basemap.pref = k; setBm(k); setLayersOpen(false); }}><i></i>${b.name}</button>`)}
          ${bmState === 'blocked' && html`<p class="small muted">İnternet haritası bu sayfada açılamıyor, sade harita gösteriliyor. HTML dosyası tarayıcıda doğrudan açılınca uydu ve sokak haritası görünür.</p>`}
        </div>`}
      </div>
      ${bmState === 'blocked' && bm !== 'plain' && html`<div class="gnote small">Sade harita</div>`}
    </div>
    ${full && html`<div class="gfull-tabs">${TM_TABS.map(([k, l]) => html`<button class=${'chip' + (tab === k ? ' on' : '')} onClick=${() => setTab(k)}>${l}</button>`)}</div>`}
    <aside class=${'gtl-panel' + (big ? ' big' : '')} ref=${panelRef}>
      <button class="ggrab" aria-label=${big ? 'Paneli küçült' : 'Paneli büyüt'} onClick=${() => setBig(!big)}></button>
      <div class="ghead">
        <h2>Zaman Çizelgesi</h2>
        ${onCalendar && html`<button class="iconbtn" id="to-cal" aria-label="Takvime dön" onClick=${onCalendar}><${Icon} name="cal" size=${18} /></button>`}
      </div>
      <div class="gtabs" role="tablist">${TM_TABS.map(([k, l, ic]) => html`<button role="tab" aria-selected=${tab === k} class=${tab === k ? 'on' : ''} id=${'gt-' + k} onClick=${() => setTab(k)}>${tab === k && html`<${Icon} name=${ic} size=${17} />`}${l}</button>`)}</div>
      <div class="gbody">${tab !== 'day' && !sel ? pastBar : ''}${body}</div>
    </aside>
  </div>`;
}
