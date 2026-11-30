/* Ana sekmeler: Akış, Takvim, Harita, Para. */

function TopBar({ title, children }) {
  // Sürüm numarası her sekmenin başlığında: güncellemenin geldiği hemen görünsün.
  return html`<div class="topbar"><div class="wrap"><h1>${title}<span class="appver" id="top-version">${APP_VERSION}</span></h1>${children}</div></div>`;
}

const VEHICLE = { 'Uçak': '✈️', 'Otobüs': '🚌', 'Tren': '🚆', 'Araba': '🚗', 'Gemi': '⛴️' };

/** Zaman çizelgesinde bir kaydın başlığı ve ayrıntı satırları. */
function timelineInfo(a, inPlace) {
  const t = Store.get('types', a.typeId) || { name: 'Aktivite', fields: [] };
  const v = a.values || {};
  const lines = [];
  let title = Q.title(a);
  const fid = (re) => (t.fields || []).find((f) => re.test(f.name));
  const fFrom = fid(/^nereden/i), fTo = fid(/^nereye/i), fBy = (t.fields || []).find((f) => f.kind === 'choice' && /araç|ulaşım/i.test(f.name));
  if (fFrom || fTo) {
    const from = fFrom && fieldDisplay(fFrom, v[fFrom.id]), to = fTo && fieldDisplay(fTo, v[fTo.id]), by = fBy && v[fBy.id];
    const fCo = fid(/^firma/i), co = fCo && v[fCo.id];
    if (from || to || by) {
      title = a.title || t.name;
      lines.push([by ? VEHICLE[by] || (vehicleOf(by) || [])[1] || '🧭' : '🧭', [[from, to].filter(Boolean).join(' → '), by, co].filter(Boolean).join(' · ')]);
    }
  }
  const d = Q.duration(a);
  if (d) lines.push(['⏱️', F.time(a.start) + '–' + F.time(a.end) + ' · ' + F.dur(d)]);
  const p = Store.get('places', a.placeId);
  if (p && !inPlace) lines.push(['📍', [p.name, p.city].filter(Boolean).join(', ')]);
  if (a.ticket) lines.push(['🎟️', ['Bilet alındı', a.ticket.seat && 'Koltuk ' + a.ticket.seat].filter(Boolean).join(' · ')]);
  return { t, title, lines };
}

/** Saat etiketi: önceki günden başlayan ya da ertesi güne taşan kayıtlarda küçük not. */
function tlTime(start, end, day) {
  return html`${day && dayKey(start) < day ? html`<small>${dayKey(start) === dayKey(addDays(new Date(day + 'T12:00:00'), -1)) ? 'dünden' : F.shortDate(start).replace(/ \d{4}$/, '')}</small>${F.time(start)}` : F.time(start)}${day && end && dayKey(end) > day ? html`<small>yarına</small>` : ''}`;
}

function TlRow({ a, day, inPlace }) {
  const { t, title, lines } = timelineInfo(a, inPlace);
  const s = Q.signed(a);
  return html`<button class=${'tl-item' + (inPlace ? ' inplace' : '')} style=${{ '--c': t.color || '#475569' }} onClick=${() => Nav.push(ActivityDetail, { id: a.id })}>
    <span class="tl-time num">${tlTime(a.start, a.end, day)}</span>
    <span class="tl-dot">${t.emoji || '⭐'}</span>
    <span class="tl-card">
      <span class="tl-title"><b>${title}</b>${Q.planned(a) ? html` <span class="tag plan">Planlı</span>` : ''}${s !== null ? html`<span class=${'tl-cost num ' + (s < 0 ? 'expense' : 'income')}>${(s < 0 ? '−' : '+') + F.money(Math.abs(s))}</span>` : ''}</span>
      ${lines.map(([ic, txt]) => html`<span class="tl-line"><i>${ic}</i>${txt}</span>`)}
    </span>
  </button>`;
}

function DayTimeline({ acts, day }) {
  return html`<div class="tl">${acts.map((a) => html`<${TlRow} a=${a} day=${day} />`)}</div>`;
}

/** Günü mekân bloklarına böler (Google Maps zaman çizelgesi gibi): aynı mekânda art arda yapılanlar tek blok,
   ulaşım iki mekân arasında ayrı satır, mekânı bilinmeyen kayıt kendi başına durur (mekân uydurulmaz).
   Mekân: kaydın kendi mekânı, yoksa ev rutinlerinde Ev (actPlaceId). Bloğun saati içindeki kayıtlardan gelir;
   bu mekâna varan / buradan çıkan ulaşım kaydı varsa onun saatine kadar uzar. */
function placeBlocks(acts) {
  const out = [];
  for (const a of acts) {
    const t = Store.get('types', a.typeId) || {};
    if (t.transport) { out.push({ kind: 'move', a }); continue; }
    const pid = actPlaceId(a), p = pid && Store.get('places', pid);
    const last = out[out.length - 1];
    if (p && last && last.kind === 'place' && last.place.id === p.id) { last.acts.push(a); last.end = Math.max(last.end, a.end || a.start); continue; }
    out.push(p ? { kind: 'place', place: p, acts: [a], start: a.start, end: a.end || a.start } : { kind: 'act', a });
  }
  for (let i = 0; i < out.length; i++) {
    const b = out[i]; if (b.kind !== 'place') continue;
    const pv = out[i - 1], nx = out[i + 1];
    if (pv && pv.kind === 'move' && (pv.a.values || {}).to === b.place.id && pv.a.end) b.start = Math.min(b.start, pv.a.end);
    if (nx && nx.kind === 'move' && (nx.a.values || {}).from === b.place.id) b.end = Math.max(b.end, nx.a.start);
  }
  return out;
}

function PlaceDay({ acts, day }) {
  return html`<div class="tl">${placeBlocks(acts).map((b) => {
    if (b.kind !== 'place') return html`<${TlRow} a=${b.a} day=${day} />`;
    const p = b.place, visits = b.acts.filter((a) => (Store.get('types', a.typeId) || {}).visit), rest = b.acts.filter((a) => !visits.includes(a));
    const t0 = Store.get('types', (rest[0] || b.acts[0]).typeId) || {};
    const pe = placeEmoji(p) || t0.emoji || '📍';
    const cost = b.acts.reduce((s, a) => s + (a.cost && !a.cost.income ? a.cost.amount : 0), 0);
    const note = visits.map((a) => a.note).filter(Boolean).join(' · ');
    const open = () => (visits.length === 1 && !rest.length ? Nav.push(ActivityDetail, { id: visits[0].id }) : Nav.push(PlaceSummary, { id: p.id }));
    return html`<div class="tl-place" style=${{ '--c': '#c2413a' }}>
      <button class="tl-phead" onClick=${open}>
        <span class="tl-time num">${tlTime(b.start, b.end, day)}${b.end > b.start && dayKey(b.end) <= day ? html`<small class="tl-to">${F.time(b.end)}</small>` : ''}</span>
        <span class="tl-dot pdot">${pe}</span>
        <span class="tl-card pcard">
          <span class="tl-title"><b>${p.name}</b>${p.id === homeId() && p.name !== 'Ev' ? html` <span class="tag">Ev</span>` : ''}${cost ? html`<span class="tl-cost num expense">−${F.money(cost)}</span>` : ''}</span>
          <span class="tl-line"><i>⏱️</i>${[F.time(b.start) + (b.end > b.start ? '–' + F.time(b.end) : ''), b.end > b.start ? F.dur((b.end - b.start) / 60000) : null, p.kind, p.city].filter(Boolean).join(' · ')}</span>
          ${note && html`<span class="tl-line"><i>📝</i>${note}</span>`}
        </span>
      </button>
      ${rest.length > 0 && html`<div class="tl-sub">${rest.map((a) => html`<${TlRow} a=${a} day=${day} inPlace=${true} />`)}</div>`}
    </div>`;
  })}</div>`;
}

/** Saat ızgarası (ajanda / Google Takvim gün görünümü gibi): her mekân süresi kadar uzun renkli kutu, içinde mekânın adı
   ve orada yapılanlar; ulaşım ve mekânsız kayıtlar kendi renginde kutu. Çakışanlar yan yana sütunlara bölünür. */
const DG_PX = 64, DG_MIN = 26;
function DayGrid({ acts, day }) {
  const d0 = new Date(day + 'T00:00:00').getTime(), d1 = addDays(new Date(day + 'T00:00:00'), 1).getTime();
  const H = (d1 - d0) / 36e5;
  const bl = placeBlocks(acts).map((b) => {
    const s0 = b.kind === 'place' ? b.start : b.a.start, e0 = b.kind === 'place' ? b.end : Math.max(b.a.end || b.a.start, b.a.start);
    const s = Math.max(s0, d0), e = Math.min(e0, d1);
    return { b, s0, e0, s, e };
  }).filter((x) => x.e >= x.s);
  const startH = bl.length ? Math.floor((Math.min(...bl.map((x) => x.s)) - d0) / 36e5) : 7;
  const endH = Math.min(H, Math.max(startH + 2, Math.ceil((Math.max(...bl.map((x) => x.e), d0) - d0) / 36e5) + 1));
  // Çakışma gerçek saatlere göre (kısa kutunun en az yüksekliği yanındakini sütuna itmesin).
  for (const x of bl) { x.top = ((x.s - d0) / 36e5 - startH) * DG_PX; x.real = Math.max(((x.e - x.s) / 36e5) * DG_PX, 1); x.h = Math.max(x.real, DG_MIN); }
  // Çakışan kutular yan yana: küme küme sütun ata.
  bl.sort((p, q) => p.top - q.top || q.h - p.h);
  let cluster = [], cEnd = -1;
  const close = () => { const n = Math.max(1, ...cluster.map((x) => x.lane + 1)); for (const x of cluster) x.n = n; cluster = []; };
  for (const x of bl) {
    if (x.top >= cEnd) { close(); cEnd = -1; }
    const ends = [];
    for (const y of cluster) ends[y.lane] = Math.max(ends[y.lane] || 0, y.top + y.real);
    let lane = 0; while (ends[lane] !== undefined && ends[lane] > x.top + 0.5) lane++;
    x.lane = lane; cluster.push(x); cEnd = Math.max(cEnd, x.top + x.real);
  }
  close();
  const hours = []; for (let h = startH; h <= endH; h++) hours.push(h);
  const now = Date.now(), nowTop = now >= d0 && now < d1 ? ((now - d0) / 36e5 - startH) * DG_PX : null;
  const range = (x) => html`${x.s0 < d0 ? html`<small>dünden </small>` : ''}${F.time(x.s0)}${x.e0 > x.s0 ? '–' + F.time(x.e0) : ''}${x.e0 > d1 ? html`<small> yarına</small>` : ''}`;
  return html`<div class="dg" style=${{ height: (endH - startH) * DG_PX + 'px' }}>
    ${hours.map((h) => html`<div class="dg-h" style=${{ top: (h - startH) * DG_PX + 'px' }}><span class="num">${String(h % 24).padStart(2, '0')}:00</span></div>`)}
    <div class="dg-col">
      ${bl.map((x) => {
        const st = { top: x.top + 'px', height: x.h + 'px', left: `calc(${(x.lane / x.n) * 100}% + 1px)`, width: `calc(${100 / x.n}% - 3px)` };
        const b = x.b;
        if (b.kind === 'place') {
          const p = b.place, visits = b.acts.filter((a) => (Store.get('types', a.typeId) || {}).visit), rest = b.acts.filter((a) => !visits.includes(a));
          const cost = b.acts.reduce((t, a) => t + (a.cost && !a.cost.income ? a.cost.amount : 0), 0);
          const note = visits.map((a) => a.note).filter(Boolean).join(' · ');
          const open = () => (visits.length === 1 && !rest.length ? Nav.push(ActivityDetail, { id: visits[0].id }) : Nav.push(PlaceSummary, { id: p.id }));
          return html`<div class=${'dg-b place' + (x.h < 46 ? ' short' : '')} style=${{ ...st, '--c': `hsl(${hashHue(p.name)} 52% 40%)` }} onClick=${open}>
            <div class="dg-t"><b>${placeEmoji(p) || '📍'} ${p.name}</b><span class="num">${range(x)}</span>${cost ? html`<span class="num"> · ${F.money(cost)}</span>` : ''}</div>
            <div class="dg-acts">${rest.map((a) => { const t = Store.get('types', a.typeId) || {}; return html`<button class="dg-a" onClick=${(e) => { e.stopPropagation(); Nav.push(ActivityDetail, { id: a.id }); }}><span class="num">${F.time(a.start)}</span> ${t.emoji || '⭐'} ${Q.title(a)}</button>`; })}
              ${note && html`<span class="dg-note">📝 ${note}</span>`}</div>
          </div>`;
        }
        const a = b.a, { t, title, lines } = timelineInfo(a);
        const sub = lines.find(([ic]) => ic !== '⏱️');
        return html`<button class=${'dg-b ' + b.kind + (x.h < 46 ? ' short' : '')} style=${{ ...st, '--c': t.color || '#475569' }} onClick=${() => Nav.push(ActivityDetail, { id: a.id })}>
          <div class="dg-t"><b>${t.emoji || '⭐'} ${title}</b><span class="num">${range(x)}</span>${Q.planned(a) ? html` <span class="tag plan">Planlı</span>` : ''}</div>
          ${sub && html`<div class="dg-acts"><span class="dg-note">${sub[0]} ${sub[1]}</span></div>`}
        </button>`;
      })}
      ${nowTop !== null && nowTop >= 0 && html`<div class="dg-now" style=${{ top: nowTop + 'px' }}></div>`}
    </div>
  </div>`;
}

function TimelineTab({ onMap }) {
  useStore();
  const todayK = dayKey(new Date());
  const [sel, setSel] = useState(todayK);
  const [dview, setDview] = useState(() => lsGet('lifezone.dayview', 'grid'));
  const [month, setMonth] = useState(startOfMonth(new Date()));
  const first = startOfMonth(month), next = addMonths(first, 1);
  const lead = (first.getDay() + 6) % 7;
  const daysIn = Math.round((next - first) / 86400000);
  const all = Q.feedActivities();
  const byDay = {};
  // Gün sınırını aşan kayıt (gece uykusu gibi) kapsadığı her güne yazılır.
  const spanDays = (a) => { const out = [], endK = dayKey(a.end && a.end > a.start ? a.end : a.start); let d = startOfDay(a.start); for (let i = 0; i < 31; i++) { const k = dayKey(d); out.push(k); if (k >= endK) break; d = addDays(d, 1); } return out; };
  for (const a of all) if (a.start < next.getTime() && (a.end || a.start) >= first.getTime()) for (const k of spanDays(a)) (byDay[k] = byDay[k] || []).push(a);
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push(null);
  for (let i = 0; i < daysIn; i++) cells.push(addDays(first, i));
  const selDate = new Date(sel + 'T12:00:00');
  const acts = all.filter((a) => dayKey(a.start) <= sel && dayKey(a.end && a.end > a.start ? a.end : a.start) >= sel).sort((a, b) => a.start - b.start);
  // Harcama sadece başladığı güne sayılır (iki kere sayılmasın).
  const spent = acts.filter((a) => dayKey(a.start) === sel).reduce((s, a) => s + (a.cost && !a.cost.income ? a.cost.amount : 0), 0);
  const isToday = sel === todayK;
  const goDay = (d) => { setSel(dayKey(d)); setMonth(startOfMonth(d)); };
  const shiftMonth = (n) => setMonth(addMonths(first, n));
  return html`<div class="screen">
    <${TopBar} title="Akış">
      ${onMap && html`<button class="btn small" id="to-map" onClick=${onMap}><${Icon} name="map" size=${16} /> Harita</button>`}
      <button class="iconbtn" aria-label="Ara" onClick=${() => Nav.push(SearchSheet)}><${Icon} name="search" size=${18} /></button>
      ${!isToday && html`<button class="btn small" onClick=${() => goDay(new Date())}>Bugün</button>`}
    <//>
    <div class="wrap">
      <div class="cal mini">
        <div class="cal-h">
          <button class="iconbtn" aria-label="Önceki ay" onClick=${() => shiftMonth(-1)}><${Icon} name="back" size=${16} /></button>
          <h2>${F.monthTitle(first)}</h2>
          <button class="iconbtn" aria-label="Sonraki ay" onClick=${() => shiftMonth(1)}><${Icon} name="right" size=${16} /></button>
        </div>
        <div class="cal-g">
          ${['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz'].map((w) => html`<div class="wd">${w}</div>`)}
          ${cells.map((d) => {
            if (!d) return html`<div></div>`;
            const k = dayKey(d), its = byDay[k] || [];
            const colors = [...new Set(its.map((a) => (Store.get('types', a.typeId) || {}).color).filter(Boolean))].slice(0, 3);
            return html`<button class=${'day' + (k === todayK ? ' today' : '') + (k === sel ? ' sel' : '')} onClick=${() => setSel(k)} aria-label=${F.dayTitle(d) + ', ' + its.length + ' kayıt'}>
              <b>${d.getDate()}</b><span class="dots">${colors.map((c) => html`<i style=${{ '--c': c }}></i>`)}</span></button>`;
          })}
        </div>
      </div>
      <div class="dayhead">
        <button class="iconbtn" aria-label="Önceki gün" onClick=${() => goDay(addDays(selDate, -1))}><${Icon} name="back" size=${16} /></button>
        <div><h2>${F.dayTitle(selDate)}</h2><small>${[acts.length ? acts.length + ' kayıt' : 'Kayıt yok', spent ? F.money(spent) + ' harcama' : null].filter(Boolean).join(' · ')}</small></div>
        <button class="iconbtn" aria-label="Sonraki gün" onClick=${() => goDay(addDays(selDate, 1))}><${Icon} name="right" size=${16} /></button>
      </div>
      ${acts.length > 0 && html`<div class="dg-view" id="day-view"><${Seg} value=${dview} options=${[['grid', 'Saat'], ['list', 'Liste']]} onChange=${(v) => { setDview(v); lsSet('lifezone.dayview', v); }} /></div>`}
      ${Store.mode === 'cloud' && !Store.ready && html`<div class="banner">${Store.slow ? 'Kayıtlara henüz ulaşılamadı. Bağlantı gelince kendiliğinden yüklenir.' : 'Kayıtlar yükleniyor…'}</div>`}
      ${Store.mode === 'local' && html`<div class="banner">Bu görünümde bulut kaydı kapalı: kayıtlar sadece bu tarayıcıda tutuluyor.</div>`}
      ${acts.length > 0 ? (dview === 'list' ? html`<${PlaceDay} acts=${acts} day=${sel} />` : html`<${DayGrid} acts=${acts} day=${sel} />`)
        : html`<div class="group"><div class="row muted">${Store.ready && all.length === 0 ? 'İlk aktiviteni alttaki + ile ekle.' : 'Bu gün için kayıt yok.'}</div></div>`}
      <div style=${{ marginTop: '12px' }}><button class="btn block" onClick=${() => Nav.push(AddFlow, { day: sel })}>+ ${isToday ? 'Bugüne' : F.dayTitle(selDate) + ' gününe'} ekle</button></div>
      <${WearWarn} />
    </div>
  </div>`;
}

/** Bütün kayıtlarda arama (eski Akış listesi). */
function SearchSheet() {
  useStore();
  const [typeFilter, setTypeFilter] = useState('');
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(60);
  const all = Q.feedActivities();
  const items = all.filter((a) => (!typeFilter || a.typeId === typeFilter) &&
    (!q || (Q.title(a) + ' ' + (a.note || '') + ' ' + ((Store.get('places', a.placeId) || {}).name || '') + ' ' + Object.values(a.values || {}).join(' ')).toLocaleLowerCase(TR).includes(q.toLocaleLowerCase(TR))));
  const groups = [];
  for (const a of items.slice(0, limit)) {
    const k = dayKey(a.start);
    if (!groups.length || groups[groups.length - 1].k !== k) groups.push({ k, d: a.start, items: [] });
    groups[groups.length - 1].items.push(a);
  }
  const types = Q.types(true).filter((t) => all.some((a) => a.typeId === t.id));
  return html`<${Sheet} title="Tüm kayıtlar">
    <div class="group"><div class="field"><span class="muted"><${Icon} name="search" size=${18} /></span>
      <input class="in" id="feed-q" style=${{ textAlign: 'left' }} placeholder="Aktivite, mekân veya not ara" value=${q} onInput=${(e) => setQ(e.target.value)} /></div></div>
    ${types.length > 1 && html`<div class="chips" style=${{ marginTop: '10px' }}>
      <button class=${'chip' + (!typeFilter ? ' on' : '')} onClick=${() => setTypeFilter('')}>Hepsi</button>
      ${types.map((t) => html`<button class=${'chip' + (typeFilter === t.id ? ' on' : '')} onClick=${() => setTypeFilter(typeFilter === t.id ? '' : t.id)}>${t.emoji} ${t.name}</button>`)}
    </div>`}
    ${groups.map((g) => html`<div class="section-h">${F.dayTitle(g.d)}</div><div class="group">${g.items.map((a) => html`<${ActivityRow} a=${a} />`)}</div>`)}
    ${items.length > limit && html`<div style=${{ marginTop: '14px' }}><button class="btn block" onClick=${() => setLimit(limit + 100)}>Daha eski kayıtlar</button></div>`}
    ${items.length === 0 && html`<${Empty} title=${all.length ? 'Eşleşen kayıt yok' : 'Henüz kayıt yok'}>${all.length ? 'Aramayı veya filtreyi değiştir.' : 'Alttaki + ile ilk aktiviteni ekle.'}<//>`}
  <//>`;
}

function distKm(a, b) {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
const kmText = (km) => (km < 1 ? `${Math.round(km * 1000)} m` : `${F.num(Math.round(km * 10) / 10)} km`);

/** Bir günün kayıtlarını Google Maps zaman çizelgesi gibi duraklara böler: aynı mekândaki ardışık aktiviteler tek durak. */
/** Konumu olan mekân (yalnız adla kaydedilenler haritada durak olmaz). */
const locPlace = (id) => { const p = Store.get('places', id); return hasLoc(p) ? p : null; };
function dayTimeline(key) {
  const acts = Q.feedActivities().filter((a) => dayKey(a.start) === key).sort((a, b) => a.start - b.start);
  const items = [];
  for (const a of acts) {
    const t = Store.get('types', a.typeId);
    // Ulaşım kaydı: kalkış ve varış yerleri durak olur, aradaki çizgi aracın rengini alır.
    if (t && t.transport) {
      const v = a.values || {}, from = locPlace(v.from), to = locPlace(v.to);
      if (!from && !to) { items.push({ place: null, acts: [a], start: a.start, end: a.end || a.start }); continue; }
      const last = items[items.length - 1];
      if (from && !(last && last.place && last.place.id === from.id)) items.push({ place: from, acts: [], start: a.start, end: a.start });
      if (to) items.push({ place: to, acts: [], start: a.end || a.start, end: a.end || a.start, via: a });
      continue;
    }
    const p = locPlace(actPlaceId(a));
    const last = items[items.length - 1];
    if (p && last && last.place && last.place.id === p.id) { last.acts.push(a); last.end = Math.max(last.end, a.end || a.start); continue; }
    items.push({ place: p, acts: [a], start: a.start, end: a.end || a.start });
  }
  let n = 0, prev = null, km = 0;
  for (const it of items) {
    if (!it.place) continue;
    it.no = ++n;
    if (prev) {
      it.fromPrev = distKm(prev.place, it.place);
      it.prev = prev;
      const vk = it.via && it.via.values && it.via.values.km;
      km += typeof vk === 'number' ? vk : it.fromPrev;
      it.gap = Math.max(0, (it.via ? it.via.start : it.start) - prev.end);
    }
    prev = it;
  }
  const spent = acts.reduce((s, a) => s + (a.cost && !a.cost.income ? a.cost.amount : 0), 0);
  return { acts, items, stops: items.filter((i) => i.place), km, spent };
}

function MapFilters({ filter, onChange }) {
  useStore();
  const [f, setF] = useState(filter);
  const up = (p) => { const n = { ...f, ...p }; setF(n); onChange(n); };
  const toggle = (id) => up({ types: f.types.includes(id) ? f.types.filter((x) => x !== id) : [...f.types, id] });
  return html`<${Sheet} title="Harita filtreleri" right=${html`<button class="linkbtn" onClick=${() => Nav.pop()}>Tamam</button>`}>
    <div class="section-h">Tarih</div>
    <div class="chips" style=${{ flexWrap: 'wrap' }}>${RANGES.map(([k, l]) => html`<button class=${'chip' + (f.range === k ? ' on' : '')} onClick=${() => up({ range: k })}>${l}</button>`)}</div>
    <div class="section-h">Harcama</div>
    <${Seg} value=${f.spend} options=${[['all', 'Hepsi'], ['paid', 'Harcamalı'], ['free', 'Ücretsiz']]} onChange=${(v) => up({ spend: v })} />
    <div class="section-h">Türler <span class="right muted">Seçim yoksa hepsi</span></div>
    <div class="group">${Q.types(true).map((t) => html`<button class="row tap" onClick=${() => toggle(t.id)}>
      <${Badge} emoji=${t.emoji} color=${t.color} size="sm" /><div class="main">${t.name}</div>${f.types.includes(t.id) && html`<span style=${{ color: 'var(--accent)', fontWeight: 800 }}>✓</span>`}</button>`)}</div>
    <div style=${{ marginTop: '16px' }}><button class="btn block" onClick=${() => up({ types: [], range: 'all', spend: 'all' })}>Filtreleri sıfırla</button></div>
  <//>`;
}
