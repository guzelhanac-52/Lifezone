/* Mekânlar: gömülü Türkiye haritası, mekân seçici, düzenleyici ve mekân özeti. */
const TR_BOUNDS = [[35.8, 25.6], [42.2, 44.9]];

/* Altlık: gömülü dünya + ayrıntılı bölge sınırları her zaman çizilir. Seçilirse üstüne internet karoları
   (OSM sokak / Esri uydu) eklenir; karolar yüklenemezse (ör. artifact içinde) sade zemin kalır. */
const BASEMAPS = {
  sat: { name: 'Uydu', urls: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}'],
    attr: 'Esri, Maxar, Earthstar Geographics', max: 18 },
  street: { name: 'Sokak', urls: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], attr: '© OpenStreetMap', max: 19 },
  plain: { name: 'Sade', urls: [] },
};
const Basemap = {
  blocked: false,
  get pref() { try { return localStorage.getItem('lifezone.basemap') || 'sat'; } catch (e) { return 'sat'; } },
  set pref(v) { try { localStorage.setItem('lifezone.basemap', v); } catch (e) { /* yok say */ } },
  /** Seçili altlığı haritaya uygular; sonuç 'tiles' | 'plain' | 'blocked' olarak cb'ye bildirilir. */
  apply(map, kind, cb) {
    if (map._lzTiles) { map._lzTiles.forEach((l) => l.remove()); map._lzTiles = null; }
    const b = BASEMAPS[kind] || BASEMAPS.plain;
    const done = (st) => { map.getContainer().classList.toggle('tiled', st === 'tiles'); if (cb) cb(st); };
    if (!b.urls.length || Basemap.blocked) { done(b.urls.length ? 'blocked' : 'plain'); return; }
    let loaded = 0, errors = 0, settled = false;
    const token = map._lzTok = (map._lzTok || 0) + 1;
    const fail = () => {
      if (settled || token !== map._lzTok) return; settled = true; Basemap.blocked = true;
      if (map._lzTiles) { map._lzTiles.forEach((l) => l.remove()); map._lzTiles = null; }
      done('blocked');
    };
    map._lzTiles = b.urls.map((u, i) => {
      const l = L.tileLayer(u, { maxZoom: b.max, maxNativeZoom: b.max, attribution: i === 0 ? b.attr : '', crossOrigin: false });
      if (i === 0) {
        l.on('tileload', () => { loaded++; if (!settled && token === map._lzTok) { settled = true; done('tiles'); } });
        l.on('tileerror', () => { errors++; if (!loaded && errors >= 3) fail(); });
      }
      return l.addTo(map);
    });
    setTimeout(() => { if (!loaded) fail(); }, 6000);
  },
};

function baseMap(el, opts = {}) {
  const { tiles = true, ...rest } = opts;
  const map = L.map(el, { zoomControl: false, attributionControl: false, minZoom: 4, maxZoom: 19, zoomSnap: 0.5, worldCopyJump: true, ...rest });
  L.control.attribution({ prefix: false, position: 'bottomleft' }).addTo(map);
  // Sade zemin karoların ALTINDA kalsın: ayrı bölme + kendi SVG çizicisi.
  map.createPane('lzbase').style.zIndex = 150;
  map.createPane('lzlbl').style.zIndex = 160;
  const baseR = L.svg({ pane: 'lzbase' });
  const detailed = new Set(['TR', 'GR', 'BG', 'GE', 'AM', 'AZ', 'IR', 'IQ', 'SY', 'CY', 'CY-N', 'LB', 'IL', 'JO', 'RO', 'MK', 'AL', 'RS', 'UA', 'RU', 'EG', 'MD']);
  L.geoJSON({ type: 'FeatureCollection', features: (window.LZ_WORLD || []).filter((c) => !detailed.has(c.c)).map((c) => ({ type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates: c.g } })) }, {
    interactive: false, pane: 'lzbase', renderer: baseR, style: () => ({ className: 'lz-land', weight: 0.8, fillOpacity: 1 }),
  }).addTo(map);
  L.geoJSON(window.LZ_GEO, {
    interactive: false, pane: 'lzbase', renderer: baseR,
    style: (f) => ({ className: f.properties.n === 'TR' ? 'lz-tr' : 'lz-land', weight: 1, fillOpacity: 1 }),
  }).addTo(map);
  const labels = L.layerGroup(window.LZ_CITIES.map(([n, plate, lat, lon]) => L.marker([lat, lon], {
    interactive: false, keyboard: false, pane: 'lzlbl',
    icon: L.divIcon({ className: '', html: `<div class="citylbl cl-${plate}">${n}</div>`, iconSize: [0, 0] }),
  })));
  const clabels = L.layerGroup((window.LZ_WORLD || []).map((c) => L.marker(c.p, {
    interactive: false, keyboard: false, lzArea: c.a, pane: 'lzlbl',
    icon: L.divIcon({ className: '', html: `<div class="citylbl ctry ct-${c.c}">${countryName(c.c)}</div>`, iconSize: [0, 0] }),
  })));
  const upd = () => {
    const z = map.getZoom();
    if (z >= 6.5) labels.addTo(map); else labels.remove();
    clabels.eachLayer((m) => { const show = z < 6.5 && m.options.lzArea >= (z < 3 ? 200 : z < 4 ? 40 : z < 5 ? 8 : 1); if (show && !map.hasLayer(m)) m.addTo(map); else if (!show && map.hasLayer(m)) m.remove(); });
  };
  map.on('zoomend', upd);
  map.fitBounds(TR_BOUNDS);
  upd();
  if (tiles) Basemap.apply(map, Basemap.pref);
  return map;
}

const _RN = (() => { try { return new Intl.DisplayNames(['tr'], { type: 'region' }); } catch (e) { return null; } })();
function countryName(c) {
  if (c === 'CY-N') return 'Kuzey Kıbrıs';
  if (c === 'XK') return 'Kosova';
  if (c === 'SO-S') return 'Somaliland';
  if (!c || c === '??') return 'Bilinmeyen';
  try { return (_RN && _RN.of(c)) || c; } catch (e) { return c; }
}
const flagOf = (c) => (c && /^[A-Z]{2}$/.test(c) ? String.fromCodePoint(...[...c].map((ch) => 0x1F1E6 + ch.charCodeAt(0) - 65)) : '🏳️');

/** Koordinatın hangi ülkede olduğunu gömülü dünya sınırlarından bulur. */
function countryAt(lat, lon) {
  const inRing = (r) => { let ins = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > lat) !== (yj > lat) && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) ins = !ins; } return ins; };
  for (const c of window.LZ_WORLD || []) for (const poly of c.g) if (inRing(poly[0])) return c.c;
  let best = null, bd = Infinity;
  for (const c of window.LZ_WORLD || []) for (const poly of c.g) for (const [x, y] of poly[0]) {
    const d = (y - lat) ** 2 + ((x - lon) * Math.cos(lat * Math.PI / 180)) ** 2;
    if (d < bd) { bd = d; best = c.c; }
  }
  return bd < 4 ? best : '??';
}
const TR_CITY = new Set((window.LZ_CITIES || []).map((c) => c[0]));
function inTurkey(lat, lon) {
  const f = (window.LZ_GEO.features || []).find((x) => x.properties.n === 'TR'); if (!f) return false;
  const inRing = (r) => { let ins = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > lat) !== (yj > lat) && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) ins = !ins; } return ins; };
  return f.geometry.coordinates.some((poly) => inRing(poly[0]));
}
function placeCountry(p) { return p.country || (TR_CITY.has(p.city) ? 'TR' : countryAt(p.lat, p.lon)); }

function pinIcon(emoji, color, count) {
  const safe = String(emoji || '📍').replace(/[<>&"]/g, '');
  return L.divIcon({
    className: '', iconSize: [36, 36], iconAnchor: [18, 42],
    html: `<div class="pin" style="--c:${color || '#c2413a'}"><span>${safe}</span>${count > 1 ? `<em>${count}</em>` : ''}</div>`,
  });
}

function MiniMap({ lat, lon, emoji, color }) {
  const ref = useRef(null);
  useEffect(() => {
    const map = baseMap(ref.current, { dragging: false, scrollWheelZoom: false, doubleClickZoom: false, touchZoom: false, boxZoom: false, keyboard: false });
    map.setView([lat, lon], 11);
    L.marker([lat, lon], { icon: pinIcon(emoji, color), interactive: false }).addTo(map);
    setTimeout(() => { if (map._container && map._mapPane) map.invalidateSize(); }, 250);
    return () => map.remove();
  }, [lat, lon, emoji, color]);
  return html`<div class="map mini" ref=${ref}></div>`;
}

// v0.47.5 (Ahmet): hazır havalimanları; uçuşta kodla (ESB, OGU, SAW, IST) ya da adla seçilir, seçilince mekân olarak kaydedilir.
const AIRPORTS = [['IST', 'İstanbul Havalimanı', 'İstanbul', 41.2753, 28.7519], ['SAW', 'Sabiha Gökçen Havalimanı', 'İstanbul', 40.8986, 29.3092],
  ['ESB', 'Esenboğa Havalimanı', 'Ankara', 40.1281, 32.9951], ['OGU', 'Ordu-Giresun Havalimanı', 'Ordu', 40.9661, 38.0800],
  ['ADB', 'İzmir Adnan Menderes Havalimanı', 'İzmir', 38.2924, 27.1570], ['AYT', 'Antalya Havalimanı', 'Antalya', 36.8987, 30.8005],
  ['TZX', 'Trabzon Havalimanı', 'Trabzon', 40.9951, 39.7897], ['SZF', 'Samsun Çarşamba Havalimanı', 'Samsun', 41.2545, 36.5671],
  ['RZV', 'Rize-Artvin Havalimanı', 'Rize', 41.1797, 40.8542], ['DLM', 'Dalaman Havalimanı', 'Muğla', 36.7131, 28.7925],
  ['BJV', 'Milas-Bodrum Havalimanı', 'Muğla', 37.2506, 27.6643], ['GZP', 'Gazipaşa-Alanya Havalimanı', 'Antalya', 36.2992, 32.3006],
  ['COV', 'Çukurova Havalimanı', 'Mersin', 36.8876, 35.0597], ['GZT', 'Gaziantep Havalimanı', 'Gaziantep', 36.9472, 37.4787],
  ['ASR', 'Kayseri Erkilet Havalimanı', 'Kayseri', 38.7704, 35.4954], ['NAV', 'Kapadokya Havalimanı', 'Nevşehir', 38.7719, 34.5345],
  ['KYA', 'Konya Havalimanı', 'Konya', 37.9790, 32.5619], ['DIY', 'Diyarbakır Havalimanı', 'Diyarbakır', 37.8939, 40.2010],
  ['ERZ', 'Erzurum Havalimanı', 'Erzurum', 39.9565, 41.1702], ['VAN', 'Van Ferit Melen Havalimanı', 'Van', 38.4682, 43.3323],
  ['MLX', 'Malatya Havalimanı', 'Malatya', 38.4353, 38.0910], ['EZS', 'Elazığ Havalimanı', 'Elazığ', 38.6069, 39.2914],
  ['HTY', 'Hatay Havalimanı', 'Hatay', 36.3628, 36.2822], ['KSY', 'Kars Harakani Havalimanı', 'Kars', 40.5622, 43.1150],
  ['EDO', 'Balıkesir Koca Seyit Havalimanı', 'Balıkesir', 39.5546, 27.0138],
  ['CDG', 'Paris Charles de Gaulle Havalimanı', 'Paris', 49.0097, 2.5479, 'FR']];
// v0.47.6 (Ahmet): otobüste kalkış/varış otogarı. Hazır birkaç büyük otogar (kod yok); başkası bir kez haritadan seçilince listede kalır.
const BUS_STATIONS = [[null, 'AŞTİ (Ankara Otogarı)', 'Ankara', 39.9187, 32.8107], [null, 'Esenler Otogarı', 'İstanbul', 41.0392, 28.8938],
  [null, 'Alibeyköy Otogarı', 'İstanbul', 41.0716, 28.9466], [null, 'İzmir Otogarı', 'İzmir', 38.4396, 27.2121]];
// v0.47.8: tren garları (yaklaşık konum; yanlışsa Mekânlarım'dan düzeltilir).
const TRAIN_STATIONS = [[null, 'Ankara YHT Garı', 'Ankara', 39.9360, 32.8430], [null, 'Söğütlüçeşme Garı', 'İstanbul', 40.9930, 29.0370],
  [null, 'Pendik Garı', 'İstanbul', 40.8776, 29.2340], [null, 'Eskişehir Garı', 'Eskişehir', 39.7770, 30.5160]];
// v0.47.9: iskeleler (yaklaşık konum; yanlışsa Mekânlarım'dan düzeltilir).
const PIERS = [[null, 'Yenikapı İskelesi', 'İstanbul', 41.0035, 28.9530], [null, 'Kabataş İskelesi', 'İstanbul', 41.0330, 28.9940],
  [null, 'Kadıköy İskelesi', 'İstanbul', 40.9920, 29.0230], [null, 'Eminönü İskelesi', 'İstanbul', 41.0170, 28.9740],
  [null, 'Bostancı İskelesi', 'İstanbul', 40.9520, 29.0950], [null, 'Yalova İskelesi', 'Yalova', 40.6560, 29.2750],
  [null, 'Mudanya İskelesi', 'Bursa', 40.3760, 28.8830]];
const HUB = { sea: { list: PIERS, kind: 'İskele', ph: 'İskele adı ya da il' }, train: { list: TRAIN_STATIONS, kind: 'Tren garı', ph: 'Gar adı ya da il' }, air: { list: AIRPORTS, kind: 'Havalimanı', ph: 'Kod ya da ad (ESB, SAW…)' }, bus: { list: BUS_STATIONS, kind: 'Otogar', ph: 'Otogar adı ya da il' } };
const apLabel = (a) => (a[0] ? `${a[1]} (${a[0]})` : a[1]);
/** Hazır havalimanını mekân olarak bulur ya da kaydeder; mekân kimliğini döndürür. */
function hubSaved(a) { const re = a[0] && new RegExp('\\(' + a[0] + '\\)'); return Store.list('places').find((p) => (re ? re.test(p.name || '') : p.name === a[1])); }
function airportPlace(code, hub = HUB.air) {
  const a = hub.list.find((x) => (x[0] || x[1]) === code); if (!a) return null;
  const have = hubSaved(a);
  if (have) return have.id;
  return Store.save('places', { name: apLabel(a), kind: hub.kind, emoji: null, kindEmoji: null, osm: null, city: a[2], country: a[5] || 'TR', lat: a[3], lon: a[4], exact: true, pending: false, lastUsed: Date.now(), createdAt: Date.now() });
}
/** Havalimanı seçimi: kod ya da ad yaz, listeden seç; listede yoksa haritadan. */
function AirportInput({ f, value, onChange }) {
  const id = 'f-' + f.id, p = Store.get('places', value), hub = HUB[f.hub || 'air'];
  const [q, setQ] = useState(null), [open, setOpen] = useState(false);
  const shown = q !== null ? q : p ? p.name : '';
  const nq = (q || '').trim().toLocaleLowerCase(TR);
  const saved = Store.list('places').filter((x) => x.kind === hub.kind && !hub.list.some((a) => hubSaved(a) === x));
  const opts = [...hub.list.map((a) => ({ code: a[0], key: a[0] || a[1], label: apLabel(a), sub: a[2] })), ...saved.map((x) => ({ pid: x.id, label: x.name, sub: x.city || '' }))];
  const list = !nq ? opts : opts.filter((o) => (o.code || '').toLocaleLowerCase(TR).startsWith(nq)).concat(opts.filter((o) => !(o.code || '').toLocaleLowerCase(TR).startsWith(nq) && (o.label + ' ' + o.sub).toLocaleLowerCase(TR).includes(nq)));
  const pick = (o) => { onChange(o.key ? airportPlace(o.key, hub) : o.pid); setQ(null); setOpen(false); const el = document.getElementById(id); if (el) el.blur(); };
  const commit = () => { const code = (q || '').trim().toLocaleUpperCase('en'); if (hub.list.some((a) => a[0] === code)) pick({ key: code }); else { setQ(null); setOpen(false); } };
  return html`<div class="field"><label for=${id}>${f.name}</label><div class="ctl">
      <input class="in" id=${id} value=${shown} placeholder=${hub.ph} autocomplete="off" autocapitalize=${f.hub ? 'words' : 'characters'}
        onFocus=${() => { setQ(''); setOpen(true); }} onBlur=${() => setTimeout(commit, 150)} onKeyDown=${(e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } }}
        onInput=${(e) => { setQ(e.target.value); setOpen(true); }} />
      <button class="linkbtn" id=${id + '-map'} title="Haritadan seç" onPointerDown=${(e) => e.preventDefault()} onClick=${() => Nav.push(PlacePicker, { value, onPick: onChange })}>🗺️</button></div></div>
    ${open && list.length > 0 && html`<div class="sugg" id=${id + '-list'}>${list.slice(0, 12).map((o) => html`<button class="row tap" onPointerDown=${(e) => e.preventDefault()} onMouseDown=${(e) => e.preventDefault()}
      onClick=${() => pick(o)}><span class="main">${o.code ? html`<b>${o.code}</b> ` : ''}${o.code ? o.label.replace(' (' + o.code + ')', '') : o.label} <span class="muted small">${o.sub}</span></span></button>`)}</div>`}`;
}

/** v0.47.4 (Ahmet): seyahatte kuş uçuşu km. Uçakta havalimanları arası; diğerlerinde yazılan il merkezleri arası. */
function cityByName(t) {
  const n = String(t || '').trim().toLocaleLowerCase(TR); if (!n) return null;
  const all = window.LZ_CITIES || [];
  return all.find((c) => c[0].toLocaleLowerCase(TR) === n) || all.find((c) => n.startsWith(c[0].toLocaleLowerCase(TR) + ' ')) || null;
}
function tripKm(v, route) {
  v = v || {};
  const h = TRIP_HUBS[v.by];
  // v0.47.7: otobüste yola oturan rotanın km'si (kuş uçuşu değil); rota yoksa km yok.
  if (h && h[3]) { const m = tripMove(v), ok = route && routeFits(route, m) && route.km; if (ok) return { km: Math.round(route.km), how: h[3] === 'road' ? 'yol rotası' : 'çizdiğin rota', road: true }; if (h[3] === 'road') return null; }
  if (h) {
    const a = Store.get('places', v[h[0]]), b = Store.get('places', v[h[1]]);
    if (hasLoc(a) && hasLoc(b) && a.id !== b.id) return { km: Math.round(distKm(a, b)), how: h[2] + ' arası' };
  }
  const a = cityByName(v.from), b = cityByName(v.to);
  if (a && b && a !== b) return { km: Math.round(distKm({ lat: a[2], lon: a[3] }, { lat: b[2], lon: b[3] })), how: 'il merkezleri arası' };
  return null;
}

function nearestCity(lat, lon) {
  let best = null, bd = Infinity;
  for (const c of window.LZ_CITIES) {
    const d = (c[2] - lat) ** 2 + ((c[3] - lon) * Math.cos(lat * Math.PI / 180)) ** 2;
    if (d < bd) { bd = d; best = c; }
  }
  return best ? best[0] : '';
}

/** Google Maps linkinden veya "41.0082, 28.9784" gibi metinden koordinat çıkarır. */
function parseCoords(text) {
  let s = String(text || '');
  try { s = decodeURIComponent(s); } catch (e) { /* olduğu gibi */ }
  const pats = [
    /@(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/,
    /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/,
    /[?&](?:q|ll|query|destination|center)=(-?\d+\.\d+),\s*(-?\d+\.\d+)/,
    /(-?\d{1,2}[.,]\d{3,})°?\s*[NK]?\s*[,; ]\s*(-?\d{1,3}[.,]\d{3,})/,
  ];
  for (const p of pats) {
    const m = s.match(p);
    if (m) {
      const lat = Number(m[1].replace(',', '.')), lon = Number(m[2].replace(',', '.'));
      if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180) return { lat, lon };
    }
  }
  return null;
}

function placeStats(pid) {
  const visits = Q.activities().filter((a) => a.placeId === pid && !Q.hiddenIn(a, 'map'));
  const spent = visits.reduce((s, a) => s + (a.cost && !a.cost.income ? a.cost.amount : 0), 0);
  return { visits, spent };
}

/* Mekân türleri: ad + varsayılan emoji. Emoji isteğe bağlı olarak değiştirilebilir. */
const PLACE_KINDS = [['Ev', '🏠'], ['Arkadaş / akraba evi', '🏡'], ['İş', '💼'], ['Okul', '🏫'], ['Restoran', '🍽️'], ['Kafe', '☕'], ['Bar', '🍺'], ['Market', '🛒'],
  ['AVM', '🛍️'], ['Mağaza', '🏬'], ['Berber / kuaför', '💈'], ['Halısaha', '🥅'], ['Basketbol sahası', '🏀'], ['Spor salonu', '🏋️'], ['Stadyum', '🏟️'], ['Sinema', '🎬'], ['Tiyatro', '🎭'],
  ['Konser salonu', '🎵'], ['Hastane', '🏥'], ['Eczane', '💊'], ['Park', '🌳'], ['Plaj', '🏖️'], ['Cami', '🕌'], ['Müze', '🏛️'], ['Otel', '🏨'],
  ['Havalimanı', '✈️'], ['Otogar', '🚏'], ['Tren garı', '🚉'], ['İskele', '⛴️'], ['İstasyon / durak', '🚉'], ['İskele', '⛴️'], ['Benzinlik', '⛽'], ['Banka', '🏦'], ['Diğer', '📍']];
/** Konumu girilmiş mi? Acele kaydedilen (yalnız adı olan) mekânlarda konum yoktur. */
const hasLoc = (p) => !!p && typeof p.lat === 'number' && typeof p.lon === 'number';
/** Bilgisi eksik mekân: yalnızca adla kaydedilmiş, konumu/türü sonra girilecek. */
const placeIncomplete = (p) => !!p && (!hasLoc(p) || p.pending);
/** Hazır türler + Ahmet'in kendi eklediği türler (mekânlardan toplanır; emojisi place.kindEmoji). */
function allKinds() {
  const out = [...PLACE_KINDS], have = new Set(PLACE_KINDS.map((x) => x[0]));
  for (const p of Store.list('places')) if (p.kind && !have.has(p.kind)) { have.add(p.kind); out.splice(out.length - 1, 0, [p.kind, p.kindEmoji || p.emoji || '📍']); }
  return out;
}
const kindEmoji = (k) => {
  if (!k) return null;
  const h = PLACE_KINDS.find((x) => x[0] === k); if (h) return h[1];
  const p = Store.list('places').find((x) => x.kind === k && (x.kindEmoji || x.emoji));
  return p ? p.kindEmoji || p.emoji : null;
};
/** Ev: Ayarlar › Ev'de seçilen mekân (meta/prefs.homeId). Silinmişse null. */
const homeId = () => { const m = Store.get('meta', 'prefs'), id = m && m.homeId; return id && Store.get('places', id) ? id : null; };
const setHome = (id) => Store.save('meta', { ...(Store.get('meta', 'prefs') || {}), id: 'prefs', homeId: id || null });
/** Kaydın zaman çizelgesindeki mekânı: kendi mekânı, yoksa türü "evde yapılır" ise (atHome; homeIf: ör. tıraşta Evde) Ev.
   Ulaşım kayıtlarının mekânı yoktur (iki mekân arası). */
function actPlaceId(a) {
  if (a.placeId) return a.placeId;
  const t = Store.get('types', a.typeId);
  if (!t || t.transport || !t.atHome) return null;
  if (t.homeIf && !(a.values && a.values[t.homeIf[0]] === t.homeIf[1])) return null;
  return homeId();
}
/** v0.53: Mekânın bulunduğu üst mekân (LC Waikiki → Forum AVM, kafe → havalimanı, eczane → hastane).
   En üstteki mekânın id'sini döndürür; üstü yoksa kendisi. */
function placeRootId(id) {
  let p = Store.get('places', id), n = 0;
  while (p && p.inId && n++ < 6) { const q = Store.get('places', p.inId); if (!q || q.id === id) break; p = q; }
  return p ? p.id : id;
}
const placeParent = (p) => (p && p.inId ? Store.get('places', p.inId) || null : null);
/** Mekânın kendi emojisi (elle girilen ya da türünden); yoksa null. */
const placeEmoji = (p) => (p && (p.emoji || kindEmoji(p.kind))) || null;
// OpenStreetMap etiketinden mekân türü tahmini.
const OSM_KIND = { restaurant: 'Restoran', fast_food: 'Restoran', food_court: 'Restoran', cafe: 'Kafe', bar: 'Bar', pub: 'Bar', supermarket: 'Market', convenience: 'Market', greengrocer: 'Market',
  mall: 'AVM', department_store: 'AVM', hairdresser: 'Berber / kuaför', barber: 'Berber / kuaför', pitch: 'Halısaha', fitness_centre: 'Spor salonu', sports_centre: 'Spor salonu',
  stadium: 'Stadyum', cinema: 'Sinema', theatre: 'Tiyatro', arts_centre: 'Tiyatro', concert_hall: 'Konser salonu', hospital: 'Hastane', clinic: 'Hastane', doctors: 'Hastane',
  pharmacy: 'Eczane', park: 'Park', garden: 'Park', beach: 'Plaj', beach_resort: 'Plaj', place_of_worship: 'Cami', mosque: 'Cami', museum: 'Müze', hotel: 'Otel', hostel: 'Otel', motel: 'Otel',
  aerodrome: 'Havalimanı', airport: 'Havalimanı', station: 'İstasyon / durak', bus_station: 'İstasyon / durak', halt: 'İstasyon / durak', stop: 'İstasyon / durak', platform: 'İstasyon / durak', tram_stop: 'İstasyon / durak',
  ferry_terminal: 'İskele', pier: 'İskele', fuel: 'Benzinlik', bank: 'Banka', school: 'Okul', university: 'Okul', college: 'Okul', kindergarten: 'Okul', house: 'Ev', apartments: 'Ev', residential: 'Ev' };
function osmKind(key, val) { return OSM_KIND[val] || (key === 'shop' ? 'Mağaza' : key === 'amenity' && /school/.test(val || '') ? 'Okul' : ''); }

/** Photon (OpenStreetMap) mekân araması. near: { lat, lon } yakındakileri öne alır. */
const PHOTON = 'https://photon.komoot.io/api/';
async function photonSearch(q, near) {
  const u = PHOTON + '?limit=6&q=' + encodeURIComponent(q) + (near ? `&lat=${near.lat.toFixed(3)}&lon=${near.lon.toFixed(3)}` : '');
  const r = await fetch(u); if (!r.ok) throw new Error('photon ' + r.status);
  const j = await r.json(), seen = new Set();
  return (j.features || []).map((f) => {
    const p = f.properties || {}, [lon, lat] = (f.geometry && f.geometry.coordinates) || [];
    const name = p.name || [p.street, p.housenumber].filter(Boolean).join(' ') || p.city || '';
    const cc = (p.countrycode || '').toUpperCase();
    const city = cc === 'TR' ? (TR_CITY.has(p.state) ? p.state : TR_CITY.has(p.city) ? p.city : nearestCity(lat, lon)) : (p.city || p.county || p.state || '');
    const sub = [p.street, p.district || p.locality, p.city !== city ? p.city : null, city, cc && cc !== 'TR' ? countryName(cc) : null].filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).join(', ');
    return { id: (p.osm_type || '') + p.osm_id, name, lat: +(+lat).toFixed(5), lon: +(+lon).toFixed(5), city, country: cc || null, kind: osmKind(p.osm_key, p.osm_value), sub };
  }).filter((x) => x.name && isFinite(x.lat) && isFinite(x.lon) && !seen.has(x.id) && seen.add(x.id));
}
/** Yazdıkça (3+ harf) gecikmeli OSM önerisi. */
function useOsmSuggest(q, near, on = true) {
  const [st, setSt] = useState({ q: '', res: [], loading: false, err: false });
  useEffect(() => {
    const t = (q || '').trim();
    if (!on || t.length < 3) { setSt({ q: t, res: [], loading: false, err: false }); return; }
    let dead = false;
    setSt((x) => ({ ...x, loading: true }));
    const h = setTimeout(() => photonSearch(t, near).then((res) => { if (!dead) setSt({ q: t, res, loading: false, err: false }); })
      .catch(() => { if (!dead) setSt({ q: t, res: [], loading: false, err: true }); }), 350);
    return () => { dead = true; clearTimeout(h); };
  }, [q, on, near && near.lat, near && near.lon]);
  return st;
}
function OsmList({ st, onPick }) {
  if (st.loading && !st.res.length) return html`<div class="small muted" style=${{ padding: '8px 4px' }}>Haritada aranıyor…</div>`;
  if (st.err) return html`<div class="small muted" style=${{ padding: '8px 4px' }}>Haritadan öneri alınamadı (internet yok olabilir). Elle ekleyebilirsin.</div>`;
  if (!st.res.length) return st.q.length >= 3 ? html`<div class="small muted" style=${{ padding: '8px 4px' }}>Haritada bulunamadı. Elle ekleyip yerini haritaya dokunarak işaretle.</div>` : null;
  return html`<div class="group osm-sugg">${st.res.map((r) => html`<button class="row tap" onClick=${() => onPick(r)}>
    <span class="badge sm" style=${{ '--c': '#2563eb' }}>${kindEmoji(r.kind) || '📍'}</span>
    <div class="main"><div class="title">${r.name}</div><div class="sub">${[r.kind, r.sub].filter(Boolean).join(' · ')}</div></div></button>`)}</div>`;
}

function PlacePicker({ value, onPick }) {
  useStore();
  const [q, setQ] = useState('');
  const places = Q.places().filter((p) => !q || (p.name + ' ' + (p.city || '')).toLocaleLowerCase(TR).includes(q.toLocaleLowerCase(TR)));
  const pick = (id) => { onPick(id); Nav.pop(); };
  const recent = Q.places()[0];
  const osm = useOsmSuggest(q, recent ? { lat: recent.lat, lon: recent.lon } : null);
  const fromOsm = (r) => Nav.push(PlaceEditor, { initialName: r.name, initialOsm: r, onSaved: (id) => { Nav.pop(); pick(id); } });
  return html`<${Sheet} title="Mekân seç" left=${html`<${Back} />`}>
    <div class="group"><div class="field"><span class="muted"><${Icon} name="search" size=${18} /></span>
      <input class="in" id="place-q" style=${{ textAlign: 'left' }} placeholder="Kayıtlı mekânlarda ara" value=${q} onInput=${(e) => setQ(e.target.value)} /></div></div>
    <div style=${{ marginTop: '12px' }}>
      <button class="btn primary block" onClick=${() => Nav.push(PlaceEditor, { initialName: q, onSaved: (id) => { Nav.pop(); pick(id); } })}>+ Yeni mekân ekle${q ? `: “${q}”` : ''}</button>
      ${q.trim() && html`<button class="btn block" id="place-quick" style=${{ marginTop: '8px' }} onClick=${() => {
        const id = Store.save('places', { name: q.trim(), pending: true, city: '', lastUsed: Date.now(), createdAt: Date.now() });
        toast('Mekân adıyla kaydedildi, bilgilerini sonra Mekânlarım\'dan girersin'); pick(id);
      }}>⚡ Sadece adıyla kaydet (bilgileri sonra)</button>`}
    </div>
    ${places.length > 0 ? html`
      <div class="section-h">Mekânlarım</div>
      <div class="group">${places.map((p) => {
        const n = placeStats(p.id).visits.length;
        return html`<button class="row tap" onClick=${() => pick(p.id)}>
          <span class="badge sm" style=${{ '--c': '#c2413a' }}>${placeEmoji(p) || '📍'}</span>
          <div class="main"><div class="title">${p.name}</div><div class="sub">${[placeIncomplete(p) ? '⚠️ bilgisi eksik' : null, p.kind, p.city, n ? n + ' ziyaret' : 'henüz ziyaret yok'].filter(Boolean).join(' · ')}</div></div>
          ${p.id === value && html`<span class="income" style=${{ fontWeight: 800 }}>✓</span>`}
        </button>`;
      })}</div>` : !q && html`<${Empty} title="Henüz kayıtlı mekân yok">Halısaha, berber, sinema gibi sık gittiğin yerleri bir kere ekle, sonra tek dokunuşla seç.<//>`}
    ${q.trim().length >= 3 && html`<div class="section-h">Haritada bulunanlar <span class="right muted">OpenStreetMap</span></div>
      <${OsmList} st=${osm} onPick=${fromOsm} />`}
  <//>`;
}

function PlaceEditor({ id, initialName = '', initialPt = null, initialOsm = null, onSaved }) {
  const existing = Store.get('places', id);
  const [name, setName] = useState(existing ? existing.name : initialName);
  const [kind, setKind] = useState(existing ? existing.kind || '' : (initialOsm && initialOsm.kind) || '');
  const [emoji, setEmoji] = useState(existing ? existing.emoji || '' : '');
  const [osmId, setOsmId] = useState(existing ? existing.osm || null : initialOsm ? initialOsm.id : null);
  // Öneri listesi: yeni mekânda ad yazılırken; bir öneri seçilince ad değişene dek kapanır.
  const [suggOn, setSuggOn] = useState((!existing || placeIncomplete(existing)) && !initialOsm);
  // Ahmet Ankara'da yaşıyor: yeni mekân Ankara seçili gelir (değiştirilebilir).
  const [city, setCity] = useState(existing && existing.city ? existing.city : 'Ankara');
  const [newKind, setNewKind] = useState(false);
  const [abroad, setAbroad] = useState(!!(existing && existing.country && existing.country !== 'TR'));
  const [ctry, setCtry] = useState(existing && existing.country && existing.country !== 'TR' ? existing.country : '');
  const [pt, setPt] = useState(existing && existing.exact ? { lat: existing.lat, lon: existing.lon } : null);
  const [paste, setPaste] = useState('');
  const [inId, setInId] = useState(existing ? existing.inId || null : null);
  const [showPaste, setShowPaste] = useState(false);
  const [pasteErr, setPasteErr] = useState('');
  const ref = useRef(null), mapRef = useRef(null), markerRef = useRef(null);
  const cityRow = window.LZ_CITIES.find((c) => c[0] === city);

  useEffect(() => {
    const map = baseMap(ref.current);
    mapRef.current = map;
    map.on('click', (e) => pickPoint({ lat: +e.latlng.lat.toFixed(5), lon: +e.latlng.lng.toFixed(5) }));
    setTimeout(() => { if (map._container && map._mapPane) map.invalidateSize(); }, 250);
    // Fotoğraftan gelen konum: nokta işaretli açılır (ad yazılır).
    if (initialPt && !existing) pickPoint(initialPt, true);
    if (initialOsm && !existing) applyOsm(initialOsm);
    // Bilgisi eksik mekân açılınca adıyla haritada aranır.
    if (existing && placeIncomplete(existing)) setSuggOn(true);
    return () => map.remove();
  }, []);
  useEffect(() => {
    const map = mapRef.current; if (!map) return;
    if (markerRef.current) { markerRef.current.remove(); markerRef.current = null; }
    if (pt) {
      markerRef.current = L.marker([pt.lat, pt.lon], { icon: L.divIcon({ className: '', html: '<div class="target"></div>', iconSize: [22, 22], iconAnchor: [11, 11] }) }).addTo(map);
    }
  }, [pt]);
  useEffect(() => {
    const map = mapRef.current; if (!map) return;
    if (pt) map.setView([pt.lat, pt.lon], Math.max(map.getZoom(), 12), { animate: false });
    else if (cityRow) map.setView([cityRow[2], cityRow[3]], 9);
  }, [city, pt && pt.lat, pt && pt.lon]);

  /** Türkiye içindeyse ili, dışındaysa ülkeyi bulur; yurt dışında şehir adı elle yazılır. */
  function pickPoint(p, fly) {
    setPt(p);
    // v0.55.2: kıyıdaki noktalar (Beşiktaş, Kadıköy) kaba sınırda denize düşüp 'Yurt dışı' oluyordu; en yakın ülke TR ise Türkiye sayılır.
    const c = inTurkey(p.lat, p.lon) ? 'TR' : countryAt(p.lat, p.lon);
    if (c === 'TR') { setAbroad(false); setCtry(''); setCity(nearestCity(p.lat, p.lon)); }
    else { if (!abroad) setCity(''); setAbroad(true); setCtry(c); }
    if (fly && mapRef.current) mapRef.current.setView([p.lat, p.lon], 13);
  }

  const center = cityRow ? { lat: cityRow[2], lon: cityRow[3] } : null;
  const osm = useOsmSuggest(name, pt || center, suggOn);
  /** OSM önerisi seçildi: ad, konum, il/ülke ve tür otomatik dolar. */
  function applyOsm(r) {
    setName(r.name); setOsmId(r.id); setSuggOn(false);
    if (r.kind && !kind) setKind(r.kind);
    const p = { lat: r.lat, lon: r.lon };
    setPt(p);
    if (r.country === 'TR' || (!r.country && (inTurkey(p.lat, p.lon) || countryAt(p.lat, p.lon) === 'TR'))) { setAbroad(false); setCtry(''); setCity(r.city || nearestCity(p.lat, p.lon)); }
    else { setAbroad(true); setCtry(r.country || countryAt(p.lat, p.lon)); setCity(r.city || ''); }
    if (mapRef.current) mapRef.current.setView([p.lat, p.lon], 16, { animate: false });
  }

  function applyPaste(v) {
    setPaste(v);
    if (!v.trim()) { setPasteErr(''); return; }
    const c = parseCoords(v);
    if (c) { pickPoint(c, true); setPasteErr(''); }
    else setPasteErr(/goo\.gl|maps\.app/.test(v) ? 'Kısa linkten konum okunamıyor. Google Haritalar\'da yere basılı tut, üstte çıkan koordinatı kopyalayıp buraya yapıştır.' : 'Bu metinde koordinat bulunamadı.');
  }

  function save() {
    const par = inId && Store.get('places', inId);
    // v0.53: Kendi yeri işaretlenmediyse konumu bulunduğu yerden (AVM) gelir.
    const base = pt || (par && hasLoc(par) ? { lat: par.lat, lon: par.lon } : null) || (!abroad && cityRow ? { lat: cityRow[2], lon: cityRow[3] } : { lat: 41.0082, lon: 28.9784 });
    const pid = Store.save('places', { ...(existing || {}), id: existing ? existing.id : undefined, name: name.trim(), kind: kind.trim() || null, emoji: emoji.trim() || null, kindEmoji: kind.trim() && !PLACE_KINDS.some((x) => x[0] === kind.trim()) ? (emoji.trim() || kindEmoji(kind.trim()) || null) : null, osm: osmId || null, city: par && !pt ? par.city || city.trim() : city.trim(), country: par && !pt ? par.country || 'TR' : abroad ? (ctry || countryAt(base.lat, base.lon)) : 'TR', lat: base.lat, lon: base.lon, exact: !!pt || !!(par && par.exact), inId: par ? par.id : null, pending: false, lastUsed: Date.now(), createdAt: existing ? existing.createdAt : Date.now() });
    toast('Mekân kaydedildi');
    if (onSaved) onSaved(pid); else Nav.pop();
  }

  return html`<${Sheet} title=${existing ? 'Mekânı düzenle' : 'Yeni mekân'} left=${html`<${Back} />`}
      right=${html`<button class="linkbtn" disabled=${!name.trim() || (abroad && !inId && (!city.trim() || !pt))} onClick=${save}>Kaydet</button>`}>
    <div class="group">
      <div class="field"><label for="pl-name">Ad</label><div class="ctl"><input class="in" id="pl-name" placeholder="ör. Yıldız Halısaha" autocomplete="off" value=${name} onInput=${(e) => { setName(e.target.value); setSuggOn(true); setOsmId(null); }} /></div></div>
    </div>
    ${suggOn && name.trim().length >= 3 && html`<div class="section-h">Haritada bulunanlar <span class="right muted">dokun, konumu otomatik gelsin</span></div><${OsmList} st=${osm} onPick=${applyOsm} />`}
    <div class="group" style=${{ marginTop: '10px' }}>
      <div class="field"><label for="pl-kind">Tür</label><div class="ctl">
        ${newKind ? html`<input class="in" id="pl-kind-new" placeholder="Yeni tür adı, ör. Kuran kursu" value=${kind} onInput=${(e) => setKind(e.target.value)} />
            <button class="linkbtn small" onClick=${() => { setNewKind(false); setKind(''); }}>Listeden seç</button>`
          : html`<select class="in" id="pl-kind" value=${kind} onChange=${(e) => { if (e.target.value === '__new') { setNewKind(true); setKind(''); } else setKind(e.target.value); }}>
          <option value="">Seçilmedi</option>${allKinds().map(([k, em]) => html`<option value=${k}>${em} ${k}</option>`)}<option value="__new">+ Yeni tür ekle…</option></select>`}</div></div>
      <div class="field"><label for="pl-emoji">Emoji</label><div class="ctl">
        <input class="in" id="pl-emoji" style=${{ width: '70px', fontSize: '20px', textAlign: 'center' }} maxlength="8" placeholder=${kindEmoji(kind.trim()) || '📍'} value=${emoji} onInput=${(e) => setEmoji(e.target.value)} />
        <span class="muted small">isteğe bağlı</span></div></div>
      <div class="field"><label for="pl-city">İl</label><div class="ctl">
        <select class="in" id="pl-city" value=${abroad ? '__abroad' : city} onChange=${(e) => {
          if (e.target.value === '__abroad') { setAbroad(true); setCity(''); setPt(null); if (mapRef.current) mapRef.current.setView([48, 15], 4); }
          else { setAbroad(false); setCtry(''); setCity(e.target.value); setPt(null); }
        }}>
          ${window.LZ_CITIES.map((c) => html`<option value=${c[0]}>${c[0]}</option>`)}
          <option value="__abroad">Yurt dışı…</option></select></div></div>
      ${abroad && html`<div class="field"><label for="pl-city2">Şehir</label><div class="ctl"><input class="in" id="pl-city2" placeholder="ör. Paris" value=${city} onInput=${(e) => setCity(e.target.value)} /></div></div>
        <div class="field"><span class="lbl">Ülke</span><div class="ctl">${ctry ? flagOf(ctry) + ' ' + countryName(ctry) : html`<span class="muted">Haritada yerini işaretle</span>`}</div></div>`}
    </div>
    <div class="group" style=${{ marginTop: '10px' }}>
      <div class="field"><label for="pl-in">Bulunduğu yer</label><div class="ctl">
        <select class="in" id="pl-in" value=${inId || ''} onChange=${(e) => setInId(e.target.value || null)}>
          <option value="">Yok (ayrı bir yer)</option>
          ${Q.places().filter((q) => !existing || (q.id !== existing.id && placeRootId(q.id) !== existing.id)).map((q) => html`<option value=${q.id}>${placeEmoji(q) || '📍'} ${q.name}</option>`)}</select></div></div>
    </div>
    <p class="note">AVM'deki dükkân, havalimanındaki kafe ya da hastanedeki eczane gibi. Seçersen orada bulunurken burada yaptığın kayıt çakışma sayılmaz, Akış'ta onun kutusunda görünür; yerini işaretlemezsen konumu oradan alınır.</p>
    <div class="section-h">Haritadaki yeri <span class="right muted">${pt ? 'işaretlendi' : inId && Store.get('places', inId) ? Store.get('places', inId).name + ' konumu kullanılacak' : abroad ? 'işaretlenmedi' : 'il merkezi kullanılacak'}</span></div>
    <div class="map small" ref=${ref}></div>
    <p class="note">Haritada bulunamadıysa tam yerini haritaya dokunarak işaretle. İnternet haritası açılamazsa sadece kıyı ve sınırlar görünür; yerini yine dokunarak işaretleyebilirsin.</p>
    ${!showPaste ? html`<div style=${{ marginTop: '8px' }}><button class="linkbtn small" id="pl-paste-open" onClick=${() => setShowPaste(true)}>Koordinat ya da Google Haritalar linki yapıştır (isteğe bağlı)</button></div>` : html`<div class="group" style=${{ marginTop: '10px' }}><div class="field stack">
      <label for="pl-paste">Google Haritalar koordinatı veya linki</label>
      <input class="in" id="pl-paste" placeholder="41.0082, 28.9784" value=${paste} onInput=${(e) => applyPaste(e.target.value)} />
      ${pasteErr && html`<div class="small expense">${pasteErr}</div>`}
    </div></div>`}
    ${pt && html`<div style=${{ marginTop: '10px' }}><button class="btn small" onClick=${() => setPt(null)}>İşareti kaldır</button></div>`}
    <div style=${{ marginTop: '20px' }}><button class="btn primary block" disabled=${!name.trim() || (abroad && !inId && (!city.trim() || !pt))} onClick=${save}>Kaydet</button></div>
  <//>`;
}

function PlaceSummary({ id }) {
  useStore();
  const p = Store.get('places', id);
  if (!p) return html`<${Sheet} title="Mekân"><${Empty} title="Mekân bulunamadı">Silinmiş olabilir.<//><//>`;
  const { visits, spent } = placeStats(id);
  // Tarihi belirsiz ziyaretler (ay/yıl/dönem/bilinmiyor) ayrı listelenir, ziyaret sayısına eklenir.
  const approx = Q.approxActivities().filter((a) => a.placeId === id);
  const byType = {};
  for (const a of visits) byType[a.typeId] = (byType[a.typeId] || 0) + 1;
  const typeRows = Object.entries(byType).sort((a, b) => b[1] - a[1]);
  const top = typeRows[0] && Store.get('types', typeRows[0][0]);
  const del = () => askConfirm(`“${p.name}” silinsin mi? ${visits.length + approx.length} aktivite mekânsız kalır.`, 'Sil', () => {
    Nav.pop();
    for (const a of [...visits, ...approx]) Store.save('activities', { ...a, placeId: null });
    Store.remove('places', id);
  });
  return html`<${Sheet} title="Mekân" right=${html`<button class="linkbtn" onClick=${() => Nav.push(PlaceEditor, { id })}>Düzenle</button>`}>
    <div class="hero" style=${{ marginBottom: '12px' }}><${Badge} emoji=${placeEmoji(p) || (top ? top.emoji : '📍')} color=${top ? top.color : '#c2413a'} size="lg" />
      <div><h2>${p.name}</h2><div class="muted">${placeParent(p) ? html`<span id="pl-parent">🏬 ${placeParent(p).name} içinde · </span>` : ''}${p.kind ? p.kind + ' · ' : ''}${hasLoc(p) ? html`${p.city}${placeCountry(p) !== 'TR' ? ', ' + countryName(placeCountry(p)) : ''}${p.exact ? '' : ' (il merkezi)'}` : 'Konumu girilmedi'}</div></div></div>
    ${placeIncomplete(p) && html`<div class="group" id="pl-incomplete"><button class="row tap" onClick=${() => Nav.push(PlaceEditor, { id })}><span class="badge sm" style=${{ '--c': '#ca8a04' }}>⚠️</span>
      <div class="main"><div class="title">Bilgisi eksik</div><div class="sub">Türünü, emojisini ve haritadaki yerini girmek için dokun</div></div><span class="chev"><${Icon} name="right" size=${18} /></span></button></div>`}
    ${hasLoc(p) && html`<${MiniMap} lat=${p.lat} lon=${p.lon} emoji=${placeEmoji(p) || (top ? top.emoji : '📍')} color=${top ? top.color : '#c2413a'} />`}
    <div class="tiles" style=${{ marginTop: '12px' }}>
      <${Tile} k="Ziyaret" v=${visits.length + approx.length} />
      <${Tile} k="Toplam harcama" v=${F.money(spent)} cls=${spent ? 'expense' : ''} />
      <${Tile} k="Son ziyaret" v=${visits[0] ? F.dayTitle(visits[0].start) : '–'} />
    </div>
    ${visits.length > 1 && html`<div class="group" style=${{ marginTop: '12px' }}>
      <div class="field"><span class="lbl">İlk ziyaret</span><div class="ctl">${F.shortDate(visits[visits.length - 1].start)}</div></div>
      ${spent > 0 && html`<div class="field"><span class="lbl">Ziyaret başı ortalama</span><div class="ctl num">${F.money(spent / visits.length)}</div></div>`}
    </div>`}
    ${typeRows.length > 1 && html`<div class="section-h">Türlere göre</div><div class="group">${typeRows.map(([tid, n]) => {
      const t = Store.get('types', tid);
      return html`<div class="row"><${Badge} emoji=${t && t.emoji} color=${t && t.color} size="sm" /><div class="main">${t ? t.name : 'Silinmiş tür'}</div><div class="end">${n}</div></div>`;
    })}</div>`}
    <div style=${{ marginTop: '14px', display: 'grid', gap: '10px' }}><button class="btn primary block" onClick=${() => Nav.push(AddFlow, { placeId: id })}>Burada yeni aktivite ekle</button>
      <button class="btn block" id="pl-addvisit" onClick=${() => Nav.push(VisitEditor, { placeId: id })}>📍 Buraya geçmiş ziyaret ekle</button></div>
    ${visits.length > 0 && html`<div class="section-h">Ziyaretler</div><div class="group">${visits.map((a) => html`<${ActivityRow} a=${a} showDate=${true} />`)}</div>`}
    ${approx.length > 0 && html`<div class="section-h">Tarihi belirsiz ziyaretler <span class="right muted num">${approx.length}</span></div><div class="group">${approx.map((a) => html`<${ActivityRow} a=${a} />`)}</div>`}
    <div style=${{ marginTop: '18px' }}><button class="btn danger block" onClick=${del}>Mekânı sil</button></div>
  <//>`;
}
