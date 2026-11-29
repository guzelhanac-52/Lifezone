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
  const visits = Q.activities().filter((a) => a.placeId === pid);
  const spent = visits.reduce((s, a) => s + (a.cost && !a.cost.income ? a.cost.amount : 0), 0);
  return { visits, spent };
}

function PlacePicker({ value, onPick }) {
  useStore();
  const [q, setQ] = useState('');
  const places = Q.places().filter((p) => !q || (p.name + ' ' + (p.city || '')).toLocaleLowerCase(TR).includes(q.toLocaleLowerCase(TR)));
  const pick = (id) => { onPick(id); Nav.pop(); };
  return html`<${Sheet} title="Mekân seç" left=${html`<${Back} />`}>
    <div class="group"><div class="field"><span class="muted"><${Icon} name="search" size=${18} /></span>
      <input class="in" id="place-q" style=${{ textAlign: 'left' }} placeholder="Kayıtlı mekânlarda ara" value=${q} onInput=${(e) => setQ(e.target.value)} /></div></div>
    <div style=${{ marginTop: '12px' }}>
      <button class="btn primary block" onClick=${() => Nav.push(PlaceEditor, { initialName: q, onSaved: (id) => { Nav.pop(); pick(id); } })}>+ Yeni mekân ekle${q ? `: “${q}”` : ''}</button>
    </div>
    ${places.length > 0 ? html`
      <div class="section-h">Mekânlarım</div>
      <div class="group">${places.map((p) => {
        const n = placeStats(p.id).visits.length;
        return html`<button class="row tap" onClick=${() => pick(p.id)}>
          <span class="badge sm" style=${{ '--c': '#c2413a' }}>📍</span>
          <div class="main"><div class="title">${p.name}</div><div class="sub">${[p.city, n ? n + ' ziyaret' : 'henüz ziyaret yok'].filter(Boolean).join(' · ')}</div></div>
          ${p.id === value && html`<span class="income" style=${{ fontWeight: 800 }}>✓</span>`}
        </button>`;
      })}</div>` : !q && html`<${Empty} title="Henüz kayıtlı mekân yok">Halısaha, berber, sinema gibi sık gittiğin yerleri bir kere ekle, sonra tek dokunuşla seç.<//>`}
  <//>`;
}

function PlaceEditor({ id, initialName = '', initialPt = null, onSaved }) {
  const existing = Store.get('places', id);
  const [name, setName] = useState(existing ? existing.name : initialName);
  const [city, setCity] = useState(existing ? existing.city || '' : 'İstanbul');
  const [abroad, setAbroad] = useState(!!(existing && existing.country && existing.country !== 'TR'));
  const [ctry, setCtry] = useState(existing && existing.country && existing.country !== 'TR' ? existing.country : '');
  const [pt, setPt] = useState(existing && existing.exact ? { lat: existing.lat, lon: existing.lon } : null);
  const [paste, setPaste] = useState('');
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
    if (pt) map.setView([pt.lat, pt.lon], Math.max(map.getZoom(), 12));
    else if (cityRow) map.setView([cityRow[2], cityRow[3]], 9);
  }, [city, pt && pt.lat, pt && pt.lon]);

  /** Türkiye içindeyse ili, dışındaysa ülkeyi bulur; yurt dışında şehir adı elle yazılır. */
  function pickPoint(p, fly) {
    setPt(p);
    if (inTurkey(p.lat, p.lon)) { setAbroad(false); setCtry(''); setCity(nearestCity(p.lat, p.lon)); }
    else { const c = countryAt(p.lat, p.lon); if (!abroad) setCity(''); setAbroad(true); setCtry(c); }
    if (fly && mapRef.current) mapRef.current.setView([p.lat, p.lon], 13);
  }

  function applyPaste(v) {
    setPaste(v);
    if (!v.trim()) { setPasteErr(''); return; }
    const c = parseCoords(v);
    if (c) { pickPoint(c, true); setPasteErr(''); }
    else setPasteErr(/goo\.gl|maps\.app/.test(v) ? 'Kısa linkten konum okunamıyor. Google Haritalar\'da yere basılı tut, üstte çıkan koordinatı kopyalayıp buraya yapıştır.' : 'Bu metinde koordinat bulunamadı.');
  }

  function save() {
    const base = pt || (!abroad && cityRow ? { lat: cityRow[2], lon: cityRow[3] } : { lat: 41.0082, lon: 28.9784 });
    const pid = Store.save('places', { ...(existing || {}), id: existing ? existing.id : undefined, name: name.trim(), city: city.trim(), country: abroad ? (ctry || countryAt(base.lat, base.lon)) : 'TR', lat: base.lat, lon: base.lon, exact: !!pt, lastUsed: Date.now(), createdAt: existing ? existing.createdAt : Date.now() });
    toast('Mekân kaydedildi');
    if (onSaved) onSaved(pid); else Nav.pop();
  }

  return html`<${Sheet} title=${existing ? 'Mekânı düzenle' : 'Yeni mekân'} left=${html`<${Back} />`}
      right=${html`<button class="linkbtn" disabled=${!name.trim() || (abroad && (!city.trim() || !pt))} onClick=${save}>Kaydet</button>`}>
    <div class="group">
      <div class="field"><label for="pl-name">Ad</label><div class="ctl"><input class="in" id="pl-name" placeholder="ör. Yıldız Halısaha" value=${name} onInput=${(e) => setName(e.target.value)} /></div></div>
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
    <div class="section-h">Haritadaki yeri <span class="right muted">${pt ? 'işaretlendi' : abroad ? 'işaretlenmedi' : 'il merkezi kullanılacak'}</span></div>
    <div class="map small" ref=${ref}></div>
    <p class="note">Tam yerini haritaya dokunarak işaretle. İnternet haritası açılamazsa sadece kıyı ve sınırlar görünür; kesin yer için aşağıya Google Haritalar koordinatı yapıştırabilirsin.</p>
    <div class="group" style=${{ marginTop: '10px' }}><div class="field stack">
      <label for="pl-paste">Google Haritalar koordinatı veya linki</label>
      <input class="in" id="pl-paste" placeholder="41.0082, 28.9784" value=${paste} onInput=${(e) => applyPaste(e.target.value)} />
      ${pasteErr && html`<div class="small expense">${pasteErr}</div>`}
    </div></div>
    ${pt && html`<div style=${{ marginTop: '10px' }}><button class="btn small" onClick=${() => setPt(null)}>İşareti kaldır</button></div>`}
    <div style=${{ marginTop: '20px' }}><button class="btn primary block" disabled=${!name.trim() || (abroad && (!city.trim() || !pt))} onClick=${save}>Kaydet</button></div>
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
    <div class="hero" style=${{ marginBottom: '12px' }}><${Badge} emoji=${top ? top.emoji : '📍'} color=${top ? top.color : '#c2413a'} size="lg" />
      <div><h2>${p.name}</h2><div class="muted">${p.city}${placeCountry(p) !== 'TR' ? ', ' + countryName(placeCountry(p)) : ''}${p.exact ? '' : ' (il merkezi)'}</div></div></div>
    <${MiniMap} lat=${p.lat} lon=${p.lon} emoji=${top ? top.emoji : '📍'} color=${top ? top.color : '#c2413a'} />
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
