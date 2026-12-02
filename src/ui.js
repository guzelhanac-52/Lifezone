/* Ortak arayüz parçaları. */
const ICONS = {
  archive: 'M21 8v13H3V8M1 3h22v5H1zM10 12h4',
  settings: 'M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6',
  feed: 'M4 6h16M4 12h16M4 18h10',
  cal: 'M7 3v3M17 3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z',
  plus: 'M12 5v14M5 12h14',
  map: 'M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14',
  money: 'M3 7h18v10H3zM7 12h.01M17 12h.01M12 9.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5z',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  filter: 'M4 5h16l-6 8v5l-4 2v-7z',
  back: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  search: 'M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM20 20l-4-4',
  pin: 'M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11zM12 8a2 2 0 1 1 0 4 2 2 0 0 1 0-4z',
  repeat: 'M4 12a8 8 0 0 1 14-5.3M20 4v4h-4M20 12a8 8 0 0 1-14 5.3M4 20v-4h4',
  edit: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4',
  fit: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  layers: 'M12 3 2 8l10 5 10-5-10-5zM2 13l10 5 10-5M2 17.5l10 5 10-5',
  globe: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z',
  city: 'M3 21h18M5 21V8l6-3v16M11 21V3l8 4v14M8 10v.01M8 14v.01M14 9v.01M14 13v.01M17 11v.01M17 15v.01',
  down: 'M6 9l6 6 6-6',
  shrink: 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5',
  target: 'M12 3v3M12 18v3M3 12h3M18 12h3M12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10z',
  heat: 'M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5.3 2 1.3 3 2.5 3C11 9 11 6 12 3z',
};
const Icon = ({ name, size = 22 }) => html`<svg viewBox="0 0 24 24" width=${size} height=${size} fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d=${ICONS[name]} /></svg>`;

const Badge = ({ emoji, color, size = '' }) => html`<span class=${'badge ' + size} style=${{ '--c': color || '#475569' }}>${emoji || '⭐'}</span>`;

function TypeBadge({ typeId, size }) {
  const t = Store.get('types', typeId);
  return html`<${Badge} emoji=${t ? t.emoji : '❔'} color=${t ? t.color : '#475569'} size=${size} />`;
}

function Sheet({ title, left, right, children }) {
  return html`<div class="sheet" role="dialog" aria-label=${title}>
    <div class="sheet-h"><div class="wrap">
      <div class="l">${left !== undefined ? left : html`<button class="linkbtn" onClick=${() => Nav.pop()}>Kapat</button>`}</div>
      <h2>${title}</h2>
      <div class="r">${right || ''}</div>
    </div></div>
    <div class="sheet-b"><div class="wrap">${children}</div></div>
  </div>`;
}
const Back = () => html`<button class="linkbtn" onClick=${() => Nav.pop()} style=${{ display: 'flex', alignItems: 'center', gap: '2px' }}><${Icon} name="back" size=${18} />Geri</button>`;

function Seg({ value, options, onChange }) {
  return html`<div class="seg" role="tablist">${options.map(([v, label]) => html`<button role="tab" aria-selected=${v === value} class=${v === value ? 'on' : ''} onClick=${() => onChange(v)}>${label}</button>`)}</div>`;
}

function Stars({ value, onChange, max = 5 }) {
  return html`<span class=${'stars' + (max > 5 ? ' ten' : '')} role="radiogroup" aria-label="Puan">${Array.from({ length: max }, (_, k) => k + 1).map((i) => html`<button type="button" aria-label=${i + ' yıldız'} class=${i <= (value || 0) ? '' : 'off'} onClick=${() => onChange(value === i ? null : i)}>★</button>`)}</span>`;
}

/** Virgüllü ondalık girişi kabul eden sayı kutusu. */
function NumInput({ value, onChange, placeholder = '0', id }) {
  const [text, setText] = useState(numText(value));
  useEffect(() => { if (parseNum(text) !== (value ?? null)) setText(numText(value)); }, [value]);
  return html`<input class="in num" id=${id} inputmode="decimal" placeholder=${placeholder} value=${text}
    onInput=${(e) => { setText(e.target.value); onChange(parseNum(e.target.value)); }} />`;
}

/** Gün ve saat ayrı ayrı seçilir (iPhone'da gün takvimi ve saat çarkı ayrı açılır). Kimlikler: id-d (gün), id-t (saat; tId verilirse o). */
function DateTimeInput({ id, tId, value, onChange }) {
  const p = (n) => String(n).padStart(2, '0'), x = value ? new Date(value) : null;
  const dv = x ? `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}` : '', tv = x ? `${p(x.getHours())}:${p(x.getMinutes())}` : '';
  const setDay = (d) => { if (!/^\d{4}-\d\d-\d\d$/.test(d)) return; const n = new Date(d + 'T' + (tv || '12:00') + ':00'); if (x) n.setSeconds(x.getSeconds(), 0); onChange(n.getTime(), 'day'); };
  const setTime = (t) => { if (!/^\d\d:\d\d$/.test(t)) return; const n = new Date((dv || dayKey(new Date())) + 'T' + t + ':00'); onChange(n.getTime(), 'time'); };
  return html`<span class="dt" style=${{ display: 'flex', gap: '6px', alignItems: 'center', justifyContent: 'flex-end' }}>
    <input class="in" id=${id + '-d'} type="date" aria-label="Gün" style=${{ width: 'auto' }} value=${dv} onInput=${(e) => setDay(e.target.value)} onChange=${(e) => setDay(e.target.value)} />
    <input class="in" id=${tId || id + '-t'} type="time" aria-label="Saat" style=${{ width: 'auto' }} value=${tv} onInput=${(e) => setTime(e.target.value)} onChange=${(e) => setTime(e.target.value)} />
  </span>`;
}

function DurationInput({ value, onChange, id, sec = false }) {
  if (sec) {
    // Kısa süreler (diş fırçalama): dakika + saniye.
    const t = Math.round((value || 0) * 60), m = Math.floor(t / 60), ss = t % 60;
    const set = (mm, s2) => { const x = mm * 60 + s2; onChange(x > 0 ? x / 60 : null); };
    return html`<span style=${{ display: 'flex', gap: '6px', alignItems: 'center' }}>
      <select class="in" id=${id && id + '-m'} aria-label="Dakika" style=${{ width: 'auto' }} value=${m} onChange=${(e) => set(+e.target.value, ss)}>${Array.from({ length: Math.max(31, m + 1) }, (_, i) => html`<option value=${i}>${i} dk</option>`)}</select>
      <select class="in" id=${id && id + '-s'} aria-label="Saniye" style=${{ width: 'auto' }} value=${ss} onChange=${(e) => set(m, +e.target.value)}>${Array.from({ length: 60 }, (_, i) => html`<option value=${i}>${i} sn</option>`)}</select>
    </span>`;
  }
  const h = Math.floor((value || 0) / 60), m = Math.round((value || 0) % 60);
  const set = (hh, mm) => { const t = hh * 60 + mm; onChange(t > 0 ? t : null); };
  return html`<span style=${{ display: 'flex', gap: '6px', alignItems: 'center' }}>
    <select class="in" id=${id && id + '-h'} aria-label="Saat" style=${{ width: 'auto' }} value=${h} onChange=${(e) => set(+e.target.value, m)}>${Array.from({ length: 24 }, (_, i) => html`<option value=${i}>${i} sa</option>`)}</select>
    <select class="in" id=${id && id + '-m'} aria-label="Dakika" style=${{ width: 'auto' }} value=${m} onChange=${(e) => set(h, +e.target.value)}>${Array.from({ length: 60 }, (_, i) => html`<option value=${i}>${i} dk</option>`)}</select>
  </span>`;
}

function ActivityRow({ a, showDate = false }) {
  const t = Store.get('types', a.typeId);
  const place = Store.get('places', a.placeId);
  const d = Q.duration(a);
  const parts = a.approx ? [approxLabel(a.approx)] : [F.time(a.start) + (a.end ? '–' + F.time(a.end) : '')];
  if (!a.approx && (showDate || Q.planned(a))) parts.unshift(F.shortDate(a.start));
  if (d) parts.push(F.dur(d));
  if (place) parts.push(place.name);
  const s = Q.signed(a);
  return html`<button class="row tap" onClick=${() => Nav.push(ActivityDetail, { id: a.id })}>
    <${Badge} emoji=${t ? t.emoji : '❔'} color=${t ? t.color : '#475569'} />
    <div class="main"><div class="title">${Q.title(a)}${a.ticket ? ' 🎟️' : ''}</div><div class="sub">${Q.planned(a) ? html`<span class="tag plan">${untilText(a.start)}</span> ` : ''}${parts.join(' · ')}</div></div>
    ${s !== null && html`<div class=${'end ' + (s < 0 ? 'expense' : 'income')}>${(s < 0 ? '−' : '+') + F.money(Math.abs(s))}</div>`}
  </button>`;
}

function Tile({ k, v, cls = '' }) {
  return html`<div class="tile"><div class="k">${k}</div><div class=${'v ' + cls}>${v}</div></div>`;
}

function Empty({ title, children }) {
  return html`<div class="empty"><h3>${title}</h3><div>${children}</div></div>`;
}

function PickGrid({ items, value, onPick, swatch = false }) {
  return html`<div class="grid-pick">${items.map((it) => html`<button type="button" aria-label=${it} class=${(it === value ? 'on ' : '') + (swatch ? 'swatch' : '')}
    style=${swatch ? { background: it } : null} onClick=${() => onPick(it)}>${swatch ? '' : it}</button>`)}</div>`;
}

function untilText(t) {
  const d = Math.round((startOfDay(t) - startOfDay(new Date())) / 86400000);
  return d <= 0 ? 'Bugün' : d === 1 ? 'Yarın' : d + ' gün sonra';
}
