/* Geçmiş ziyaretler: eski fotoğraflara bakarak nerede, ne zaman bulunduğunu arka arkaya hızlıca ekleme.
   Tarih tam (gün + saat), yalnız ay, yalnız yıl, dönem (Lise, Üniversite…) ya da bilinmiyor olabilir.
   Belirsiz tarihliler takvime/gün çizelgesine düşmez; haritada (Yerler, Şehirler, Dünya) ve mekân özetinde görünür. */

/** Fotoğrafın EXIF bilgisinden çekim tarihi ve GPS konumu (JPEG ve HEIC). Fotoğraf hiçbir yere yüklenmez, saklanmaz. */
async function readPhotoMeta(file) {
  const buf = new Uint8Array(await file.arrayBuffer());
  // "Exif\0\0" imzasından hemen sonra TIFF başlığı gelir (JPEG APP1 ve HEIC Exif öğesi aynı).
  let tiff = -1;
  for (let i = 0; i < buf.length - 10; i++) {
    if (buf[i] === 0x45 && buf[i + 1] === 0x78 && buf[i + 2] === 0x69 && buf[i + 3] === 0x66 && buf[i + 4] === 0 && buf[i + 5] === 0) {
      const j = i + 6;
      if ((buf[j] === 0x49 && buf[j + 1] === 0x49) || (buf[j] === 0x4d && buf[j + 1] === 0x4d)) { tiff = j; break; }
    }
  }
  if (tiff < 0) return {};
  const dv = new DataView(buf.buffer, buf.byteOffset + tiff);
  const le = buf[tiff] === 0x49;
  const u16 = (o) => dv.getUint16(o, le), u32 = (o) => dv.getUint32(o, le);
  const SZ = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };
  const ifd = (off) => {
    const out = {};
    if (!off || off + 2 > dv.byteLength) return out;
    const n = u16(off);
    for (let k = 0; k < n; k++) {
      const e = off + 2 + k * 12; if (e + 12 > dv.byteLength) break;
      const tag = u16(e), type = u16(e + 2), cnt = u32(e + 4), size = (SZ[type] || 1) * cnt;
      const vo = size > 4 ? u32(e + 8) : e + 8;
      if (vo + size > dv.byteLength) continue;
      if (type === 2) { let s = ''; for (let q = 0; q < cnt; q++) { const c = dv.getUint8(vo + q); if (!c) break; s += String.fromCharCode(c); } out[tag] = s; }
      else if (type === 5) out[tag] = Array.from({ length: cnt }, (_, q) => { const d = u32(vo + q * 8 + 4); return d ? u32(vo + q * 8) / d : 0; });
      else if (type === 3) out[tag] = cnt === 1 ? u16(vo) : Array.from({ length: cnt }, (_, q) => u16(vo + q * 2));
      else if (type === 4) out[tag] = cnt === 1 ? u32(vo) : Array.from({ length: cnt }, (_, q) => u32(vo + q * 4));
      else if (type === 1 || type === 7) out[tag] = cnt === 1 ? dv.getUint8(vo) : null;
    }
    return out;
  };
  const i0 = ifd(u32(4));
  const ex = ifd(i0[0x8769]);
  const gps = ifd(i0[0x8825]);
  const res = {};
  const ds = ex[0x9003] || ex[0x9004] || i0[0x0132];
  const m = ds && ds.match(/^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/);
  if (m && +m[1] > 1900) res.t = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)).getTime();
  const dms = (v) => (Array.isArray(v) && v.length >= 3 ? v[0] + v[1] / 60 + v[2] / 3600 : null);
  const lat = dms(gps[2]), lon = dms(gps[4]);
  if (lat !== null && lon !== null && (lat || lon)) {
    res.lat = +((/S/i.test(gps[1] || '') ? -lat : lat).toFixed(5));
    res.lon = +((/W/i.test(gps[3] || '') ? -lon : lon).toFixed(5));
  }
  return res;
}

/** Bir noktaya en yakın kayıtlı mekân (en fazla maxKm uzakta). */
function nearestPlace(lat, lon, maxKm = 0.25) {
  let best = null, bd = Infinity;
  for (const p of Store.list('places').filter(hasLoc)) { const d = distKm({ lat, lon }, p); if (d < bd) { bd = d; best = p; } }
  return best && bd <= maxKm ? best : null;
}

const thisYear = () => new Date().getFullYear();
/** Bir kaydın tarih durumunu forma çevirir. */
function whenOf(a) {
  if (a && a.approx) return { p: a.approx.p, y: a.approx.y || null, m: a.approx.m || 1, y2: a.approx.y2 || null, label: a.approx.label || '', day: dayKey(Date.now()), time: '12:00' };
  const t = a ? a.start : Date.now(), d = new Date(t);
  return { p: 'day', y: d.getFullYear(), m: d.getMonth() + 1, y2: null, label: '', day: dayKey(t), time: a ? toLocalInput(t).slice(11) : '12:00', endTime: a && a.end && a.end > a.start ? toLocalInput(a.end).slice(11) : '' };
}
/** Formdaki tarihten kaydın start/approx alanları; eksikse hata metni. */
function whenToRec(w) {
  if (w.p === 'day') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(w.day || '')) return { err: 'Tarih seç' };
    const t = new Date(w.day + 'T' + (/^\d\d:\d\d$/.test(w.time || '') ? w.time : '12:00') + ':00').getTime();
    if (!Number.isFinite(t)) return { err: 'Tarih seç' };
    // v0.51: Bitiş saati (isteğe bağlı); başlangıçtan önceyse ertesi gün sayılır.
    let end = null;
    if (/^\d\d:\d\d$/.test(w.endTime || '')) { end = new Date(w.day + 'T' + w.endTime + ':00').getTime(); if (end <= t) end += 86400000; }
    return { start: t, end, approx: null };
  }
  const okY = (y) => typeof y === 'number' && y >= 1900 && y <= thisYear();
  if ((w.p === 'month' || w.p === 'year') && !okY(w.y)) return { err: 'Yılı yaz' };
  if (w.p === 'era' && !(w.label || '').trim() && !okY(w.y)) return { err: 'Dönemin adını ya da yılını yaz' };
  let approx;
  if (w.p === 'month') approx = { p: 'month', y: w.y, m: w.m || 1 };
  else if (w.p === 'year') approx = { p: 'year', y: w.y };
  else if (w.p === 'era') { approx = { p: 'era', label: (w.label || '').trim() }; if (okY(w.y)) approx.y = w.y; if (okY(w.y) && okY(w.y2) && w.y2 > w.y) approx.y2 = w.y2; }
  else approx = { p: 'unknown' };
  return { start: approxStart(approx), approx };
}

function WhenInput({ w, onChange, kinds = APPROX_KINDS, unknownText, noteText, withEnd }) {
  const up = (p) => onChange({ ...w, ...p });
  const yearIn = (k, id, ph) => html`<${NumInput} id=${id} value=${w[k]} placeholder=${ph || String(thisYear())} onChange=${(v) => up({ [k]: v === null ? null : Math.round(v) })} />`;
  return html`
    <div class="vwhen"><${Seg} value=${w.p} options=${kinds} onChange=${(p) => up({ p })} /></div>
    <div class="group" style=${{ marginTop: '8px' }}>
      ${w.p === 'day' && html`
        <div class="field"><label for="v-day">Tarih</label><div class="ctl"><input class="in" type="date" id="v-day" max=${dayKey(new Date())} value=${w.day} onChange=${(e) => up({ day: e.target.value })} /></div></div>
        <div class="field"><label for="v-time">${withEnd ? 'Başlangıç' : 'Saat'}</label><div class="ctl"><input class="in" type="time" id="v-time" value=${w.time} onChange=${(e) => up({ time: e.target.value })} /></div></div>
        ${withEnd && html`<div class="field"><label for="v-end">Bitiş</label><div class="ctl"><input class="in" type="time" id="v-end" value=${w.endTime || ''} onChange=${(e) => up({ endTime: e.target.value })} />${w.endTime && html`<button type="button" class="linkbtn" id="v-end-clear" onClick=${() => up({ endTime: '' })}>Sil</button>`}</div></div>`}`}
      ${w.p === 'month' && html`
        <div class="field"><label for="v-month">Ay</label><div class="ctl"><select class="in" id="v-month" value=${w.m} onChange=${(e) => up({ m: +e.target.value })}>${MONTHS.map((n, i) => html`<option value=${i + 1}>${n}</option>`)}</select></div></div>
        <div class="field"><label for="v-year">Yıl</label><div class="ctl">${yearIn('y', 'v-year')}</div></div>`}
      ${w.p === 'year' && html`<div class="field"><label for="v-year">Yıl</label><div class="ctl">${yearIn('y', 'v-year')}</div></div>`}
      ${w.p === 'era' && html`
        <div class="field"><label for="v-era">Dönem</label><div class="ctl"><input class="in" id="v-era" placeholder="ör. Lise yılları" value=${w.label} onInput=${(e) => up({ label: e.target.value })} /></div></div>
        <div class="field stack"><div class="chips vchips">${ERAS.map((x) => html`<button type="button" class=${'chip' + (w.label === x ? ' on' : '')} onClick=${() => up({ label: w.label === x ? '' : x })}>${x}</button>`)}</div></div>
        <div class="field"><label for="v-y1">Yaklaşık yıl</label><div class="ctl" style=${{ display: 'flex', gap: '6px', alignItems: 'center', justifyContent: 'flex-end' }}>${yearIn('y', 'v-y1', 'başı')}<span class="muted">–</span>${yearIn('y2', 'v-y2', 'sonu')}</div></div>`}
      ${w.p === 'unknown' && html`<div class="field muted small">${unknownText || 'Tarih yok. Haritada ve mekân özetinde görünür, takvime düşmez.'}</div>`}
    </div>
    ${w.p !== 'day' && w.p !== 'unknown' && html`<p class="note">${noteText || html`Tarihi belirsiz ziyaret takvime ve gün çizelgesine düşmez; haritada (Yerler, Şehirler, Dünya) ve mekân özetinde görünür.`}</p>`}`;
}

/** Hızlı geçmiş ziyaret ekleme: yer + ne zaman + (isteğe bağlı) not. "Kaydet ve yenisi" tarihi korur, yeri boşaltır. */
function VisitEditor({ id, placeId, day, closeAll }) {
  useStore();
  const existing = Store.get('activities', id);
  const [pid, setPid] = useState(existing ? existing.placeId : placeId || null);
  const [w, setW] = useState(() => {
    if (existing) return whenOf(existing);
    const x = whenOf(null);
    x.time = toLocalInput(Date.now()).slice(11); // v0.51: yeni ziyaret şimdiden başlar
    if (day) x.day = day;
    // Belirsiz tarih türü (ay/yıl/dönem) hatırlanır; tam tarihte bugün/şimdi gelir.
    try { const last = JSON.parse(localStorage.getItem('lifezone.visitWhen') || 'null'); if (last && last.p && last.p !== 'day' && !day) return { ...x, ...last }; } catch (e) { /* yok say */ }
    return x;
  });
  const [note, setNote] = useState(existing ? existing.note || '' : '');
  const [rate, setRate] = useState(existing && existing.values ? existing.values.placeRate || null : null);
  const [added, setAdded] = useState([]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);
  const place = Store.get('places', pid);
  // Son kullanılan yerler: tek dokunuşla seçmek için.
  const recent = [];
  for (const a of Q.allActivities()) { if (a.placeId && !recent.includes(a.placeId) && Store.get('places', a.placeId)) recent.push(a.placeId); if (recent.length >= 8) break; }
  for (const p of Q.places()) { if (recent.length >= 8) break; if (!recent.includes(p.id)) recent.push(p.id); }

  async function fromPhoto(e) {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    setBusy(true);
    let meta = {};
    try { meta = await readPhotoMeta(f); } catch (x) { meta = {}; }
    setBusy(false);
    if (!meta.t && meta.lat === undefined) { toast('Bu fotoğrafta tarih ve konum bilgisi yok'); return; }
    if (meta.t) setW((x) => ({ ...x, p: 'day', day: dayKey(meta.t), time: toLocalInput(meta.t).slice(11) }));
    if (meta.lat !== undefined) {
      const near = nearestPlace(meta.lat, meta.lon);
      if (near) { setPid(near.id); toast('Yakındaki kayıtlı mekân seçildi: ' + near.name); }
      else Nav.push(PlaceEditor, { initialPt: { lat: meta.lat, lon: meta.lon }, onSaved: (nid) => { Nav.pop(); setPid(nid); } });
    } else toast('Tarih alındı; fotoğrafta konum yok, yeri seç');
  }

  function save(again) {
    if (!pid || !place) { setErr('Yer seç'); return; }
    const r = whenToRec(w);
    if (r.err) { setErr(r.err); return; }
    setErr('');
    const rec = {
      ...(existing || {}),
      id: existing ? existing.id : undefined,
      typeId: existing ? existing.typeId : 'visit', title: existing ? existing.title || '' : '',
      start: r.start, end: r.approx ? null : r.end || null,
      values: (() => { const v = { ...((existing && existing.values) || {}) }; if (rate > 0 && placeRatable(place)) v.placeRate = rate; else delete v.placeRate; return v; })(), note: (note || '').trim(), placeId: pid,
      cost: existing ? existing.cost || null : null, ticket: existing ? existing.ticket || null : null,
      approx: r.approx, createdAt: existing ? existing.createdAt || Date.now() : Date.now(),
    };
    if (clashBlock(rec)) return;
    const nid = Store.save('activities', rec);
    Store.save('places', { ...place, lastUsed: Date.now() });
    try { const { p, y, m, y2, label, day: d, time } = w; localStorage.setItem('lifezone.visitWhen', JSON.stringify({ p, y, m, y2, label, day: d, time })); } catch (e) { /* yok say */ }
    if (again) {
      setAdded((l) => [nid, ...l]); setPid(null); setNote(''); setRate(null); setW((x) => ({ ...x, endTime: '' }));
      toast('Eklendi: ' + place.name);
      return;
    }
    toast(existing ? 'Kaydedildi' : 'Ziyaret eklendi');
    if (closeAll && !existing) Nav.popAll(); else Nav.pop();
  }
  const del = () => askConfirm('Bu ziyaret silinsin mi?', 'Sil', () => { Nav.popAll(); Store.remove('activities', existing.id); toast('Silindi'); });

  return html`<${Sheet} title=${existing ? 'Ziyareti düzenle' : 'Ziyaret'} left=${html`<${Back} />`}
      right=${html`<button class="linkbtn" id="v-save-top" onClick=${() => save(false)}>${existing ? 'Kaydet' : 'Bitti'}</button>`}>
    ${!existing && html`<p class="note" style=${{ marginTop: 0 }}>Başka aktivitenin uymadığı, sadece bulunduğun yer. Geçmiş için fotoğraflarına bakarak da ekleyebilirsin; <b>Kaydet ve yenisi</b> tarihi tutar, sadece yeri değiştirirsin.</p>`}
    <div class="group">
      <button class="row tap" id="v-photo" disabled=${busy} onClick=${() => fileRef.current && fileRef.current.click()}>
        <span class="badge sm" style=${{ '--c': '#0284c7' }}>📷</span>
        <div class="main"><div class="title">${busy ? 'Okunuyor…' : 'Fotoğraftan doldur'}</div><div class="sub">İsteğe bağlı: çekim tarihi ve konumu okunur, fotoğraf saklanmaz</div></div>
      </button>
      <input type="file" accept="image/*,.heic,.heif" ref=${fileRef} id="v-file" style=${{ display: 'none' }} onChange=${fromPhoto} />
    </div>

    <div class="section-h">Yer</div>
    <div class="group">
      <button class="row tap" id="v-place" onClick=${() => Nav.push(PlacePicker, { value: pid, onPick: (x) => setPid(x) })}>
        <span class="badge sm" style=${{ '--c': '#d93025' }}>📍</span>
        <div class="main"><div class="title">${place ? place.name : 'Yer seç veya yeni ekle'}</div>${place && html`<div class="sub">${[place.city, hasLoc(place) && placeCountry(place) !== 'TR' ? countryName(placeCountry(place)) : null, placeIncomplete(place) ? '⚠️ bilgisi eksik' : null].filter(Boolean).join(', ')}</div>`}</div>
        <span class="chev"><${Icon} name="right" size=${18} /></span>
      </button>
    </div>
    ${recent.length > 0 && html`<div class="chips vchips" style=${{ marginTop: '8px' }}>${recent.map((rid) => { const p = Store.get('places', rid); return html`<button type="button" class=${'chip' + (rid === pid ? ' on' : '')} onClick=${() => setPid(rid)}>${p.name}</button>`; })}</div>`}

    <div class="section-h">Ne zaman</div>
    <${WhenInput} w=${w} onChange=${setW} withEnd=${true} />

    ${placeRatable(place) && html`<div class="group" style=${{ marginTop: '12px' }}><${PlaceRateRow} value=${rate} onChange=${setRate} /></div><${PlaceRating} place=${place} exceptId=${existing && existing.id} />`}
    <div class="section-h">Not <span class="right muted">isteğe bağlı</span></div>
    <div class="group"><div class="field stack"><textarea class="in" id="v-note" placeholder="ör. Kiminle, ne için" value=${note} onInput=${(e) => setNote(e.target.value)}></textarea></div></div>

    ${err && html`<div class="small expense" id="v-err" style=${{ marginTop: '10px' }}>${err}</div>`}
    <div style=${{ display: 'grid', gap: '10px', marginTop: '16px' }}>
      ${!existing && html`<button class="btn primary block" id="v-again" onClick=${() => save(true)}>Kaydet ve yenisini ekle</button>`}
      <button class=${'btn block' + (existing ? ' primary' : '')} id="v-save" onClick=${() => save(false)}>${existing ? 'Kaydet' : 'Kaydet ve kapat'}</button>
      ${existing && html`<button class="btn danger block" onClick=${del}>Ziyareti sil</button>`}
    </div>

    ${added.length > 0 && html`<div class="section-h">Az önce eklenenler <span class="right muted num">${added.length}</span></div>
      <div class="group" id="v-added">${added.map((aid) => Store.get('activities', aid)).filter(Boolean).map((a) => {
        const p = Store.get('places', a.placeId);
        return html`<button class="row tap" onClick=${() => Nav.push(VisitEditor, { id: a.id })}>
          <span class="badge sm" style=${{ '--c': '#d93025' }}>📍</span>
          <div class="main"><div class="title">${p ? p.name : 'Yer yok'}</div><div class="sub">${a.approx ? approxLabel(a.approx) : F.dateTime(a.start)}</div></div></button>`;
      })}</div>`}
  <//>`;
}

/** Tarihi belirsiz bütün ziyaretler (takvimde görünmedikleri için burada toplanır). */
function ApproxVisits() {
  useStore();
  const list = Q.approxActivities();
  const groups = [];
  for (const a of list) { const k = approxLabel(a.approx); let g = groups.find((x) => x.k === k); if (!g) groups.push(g = { k, items: [] }); g.items.push(a); }
  return html`<${Sheet} title="Tarihi belirsiz ziyaretler" left=${html`<${Back} />`}>
    <div style=${{ marginBottom: '12px' }}><button class="btn primary block" onClick=${() => Nav.push(VisitEditor, {})}>+ Geçmiş ziyaret ekle</button></div>
    ${groups.map((g) => html`<div class="section-h">${g.k} <span class="right muted num">${g.items.length}</span></div>
      <div class="group">${g.items.map((a) => { const p = Store.get('places', a.placeId); return html`<button class="row tap" onClick=${() => Nav.push(VisitEditor, { id: a.id })}>
        <span class="badge sm" style=${{ '--c': '#d93025' }}>📍</span><div class="main"><div class="title">${p ? p.name : 'Yer yok'}</div><div class="sub">${[p && p.city, a.note].filter(Boolean).join(' · ')}</div></div></button>`; })}</div>`)}
    ${list.length === 0 && html`<${Empty} title="Tarihi belirsiz ziyaret yok">Ay, yıl, dönem ya da "bilinmiyor" diye eklediğin ziyaretler burada toplanır.<//>`}
  <//>`;
}
