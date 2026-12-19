/* Arşivim: satın alınıp sonra tekrar tekrar kullanılan şeyler (kitap, dergi, oyun, dizi…). */

const ACQ = [['buy', 'Satın aldım'], ['gift', 'Hediye'], ['free', 'Ücretsiz']];
const statusesOf = (t) => (t && t.statuses) || ITEM_STATUS;
const statusLabel = (k, t) => (statusesOf(t).find((x) => x[0] === k) || [null, ''])[1];
/** v0.64 (Ahmet): fırça/başlık gibi ömürlü eşyanın kullanımı neden bitti. */
const END_REASONS = ['Ömrünü tamamladı', 'Bozuldu', 'Kırıldı', 'Kayboldu', 'Kullanılmaz hale geldi'];
const ymd = (t) => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
/** v0.64: kullanımı sonlandır (neden + tarih). Bitmiş olanın nedenini/tarihini değiştirmek için de açılır. */
// v0.88.4 (Ahmet): gardıroptan çıkarırken neden (yırtılma, eskime, başkasına verme…), tarih ve not.
const WEAR_END = ['Yırtıldı', 'Eskidi', 'Küçük geldi / olmadı', 'Lekelendi', 'Başkasına verdim', 'Bağışladım', 'Sattım', 'Kayboldu', 'Attım', 'Diğer'];
const isWear = (t) => !!(t && (t.wardrobe || t.id === 'i_cleats'));
function EndItemSheet({ id }) {
  const it = Store.get('items', id);
  const wear = isWear(it && Store.get('types', it.typeId));
  const [why, setWhy] = useState((it && it.endReason) || '');
  const [note, setNote] = useState((it && it.endNote) || '');
  const [day, setDay] = useState(ymd((it && it.status === 'done' && it.finishedAt) || Date.now()));
  if (!it) return null;
  const since = Q.itemSince(it);
  const save = () => {
    const at = new Date(day + 'T12:00:00').getTime();
    if (!day || isNaN(at)) return toast('Tarihi seç');
    if (since && at < new Date(ymd(since) + 'T00:00:00').getTime()) return toast('Kullanmaya başladığın günden önce olamaz');
    Store.save('items', { ...it, status: 'done', finishedAt: at, endReason: why || null, ...(wear ? { endNote: note.trim() || null } : {}) }); Nav.pop(); toast(wear ? 'Gardıroptan çıkarıldı' : 'Kullanım sonlandı');
  };
  return html`<${Sheet} title=${wear ? 'Gardıroptan çıkar' : 'Kullanımı sonlandır'} left=${html`<${Back} />`} right=${html`<button class="linkbtn" id="end-save" onClick=${save}>Kaydet</button>`}>
    <div class="muted" style=${{ margin: '4px 2px 10px' }}>${it.title || 'Adsız'}${since ? ' · ' + F.shortDate(since) + ' tarihinden beri' : ''}</div>
    <div class="section-h">Neden?</div>
    <div class="chips" id="end-why" style=${{ flexWrap: 'wrap', overflow: 'visible' }}>${(wear ? WEAR_END : END_REASONS).map((r) => html`<button class=${'chip' + (why === r ? ' on' : '')} onClick=${() => setWhy(why === r ? '' : r)}>${r}</button>`)}</div>
    <div class="section-h">Hangi gün?</div>
    <div class="group"><div class="field"><span class="lbl">Tarih</span><input class="in" type="date" id="end-date" value=${day} max=${ymd(Date.now())} onInput=${(e) => setDay(e.target.value)} /></div></div>
    ${wear && html`<div class="section-h">Not</div><div class="group"><div class="field"><label for="end-note">Kime / not</label><div class="ctl"><input class="in" id="end-note" value=${note} placeholder="ör. Kardeşime verdim" autocomplete="off" onInput=${(e) => setNote(e.target.value)} /></div></div></div>`}
    <button class="btn primary block" style=${{ marginTop: '16px' }} onClick=${save}>${wear ? 'Gardıroptan çıkar' : 'Sonlandır'}</button>
  <//>`;
}

/** Tek kullanılan şeylerde (krampon) ad + taban türü: "Nike Phantom Elite - Halı Saha". */
function itemLabel(it) {
  const t = Store.get('types', it.typeId);
  return (it.title || 'Adsız') + (t && t.single && it.values && it.values.kind ? ' - ' + it.values.kind : '');
}
const trDate = (d) => new Date(d).toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric' });

function ItemRow({ it, onClick, picker }) {
  const t = Store.get('types', it.typeId);
  // Seçme ekranında krampon: "22.03.2025 tarihinden beri kullanımda".
  if (picker && t && t.single) {
    const since = Q.itemSince(it), uses = Q.itemUses(it.id).length;
    const sub = [it.status === 'active' ? (since ? trDate(since) + ' tarihinden beri kullanımda' : 'Kullanımda') : it.status === 'done' ? (since ? trDate(since) + ' – ' : '') + (it.finishedAt ? trDate(it.finishedAt) + ' arası kullanıldı' : 'Artık kullanılmıyor') : statusLabel(it.status, t), uses ? uses + ' ' + ((t.useLabel) || 'kullanım').toLocaleLowerCase(TR) : null].filter(Boolean).join(' · ');
    return html`<button class="row tap" onClick=${onClick}>
      <${Badge} emoji=${t.emoji} color=${t.color} />
      <div class="main"><div class="title">${itemLabel(it)}</div><div class="sub">${sub}</div></div></button>`;
  }
  const uses = Q.itemUses(it.id).length;
  const rep = t && (t.replaceDays || t.single) && it.status === 'active';
  const pr = t && t.shelf ? Q.progress(it) : t && t.episodic ? Q.series(it) : null;
  const sub = [t && t.name, t && t.instant ? t.doneLabel || 'Okundu' : statusLabel(it.status, t), pr && pr.pct !== null && it.status === 'active' ? '%' + pr.pct : null, uses ? uses + ' ' + ((t && t.useLabel) || 'kullanım').toLocaleLowerCase(TR) : null, rep ? 'kullanımda ' + F.age(Q.itemAgeDays(it)) + (Q.replaceDue(it) ? ' · değiştir: ' + F.shortDate(Q.replaceDue(it)) : '') : t && t.replaceDays && it.status === 'done' && it.finishedAt && Q.itemSince(it) ? F.age(Math.max(0, Math.floor((it.finishedAt - Q.itemSince(it)) / 86400000))) + ' kullanıldı' : it.buy && it.buy.date ? F.shortDate(it.buy.date) : null, it.status === 'done' && it.endReason].filter(Boolean).join(' · ');
  return html`<button class="row tap" onClick=${onClick || (() => Nav.push(ItemDetail, { id: it.id }))}>
    <${Badge} emoji=${t ? t.emoji : '📦'} color=${t ? t.color : '#475569'} />
    <div class="main"><div class="title">${it.title || 'Adsız'}</div><div class="sub">${sub}</div></div>
    ${it.buy && it.buy.amount > 0 && html`<div class="end expense">${F.money(it.buy.amount)}</div>`}
  </button>`;
}

/** Arşiv listesi: arama, tür ve durum filtresi. Arşiv ve istatistik ekranının Arşiv bölümünde durur. */
// v0.59.2 (Ahmet): kitaplık ve bütün kitaplar Arşiv › Kitap'ta (only='i_book'); Arşiv bölümünde kitaplar yok (exclude).
function ItemsList({ only = null, exclude = [] } = {}) {
  useStore();
  const [tf, setTf] = useState('');
  const [sf, setSf] = useState('');
  const [q, setQ] = useState('');
  const [view, setView] = useState('shelf');
  const onlyL = only ? [].concat(only) : null;
  const keep = (tid) => (onlyL ? onlyL.includes(tid) : !exclude.includes(tid));
  const types = Q.itemTypes(true).filter((t) => keep(t.id) && Store.list('items').some((i) => i.typeId === t.id));
  const all = Q.items().filter((i) => keep(i.typeId));
  if (only && !all.length) return null;
  const items = all.filter((i) => (!tf || i.typeId === tf) && (!sf || i.status === sf) &&
    (!q || ((i.title || '') + ' ' + Object.values(i.values || {}).join(' ')).toLocaleLowerCase(TR).includes(q.toLocaleLowerCase(TR))));
  const spent = items.reduce((s, i) => s + (i.buy && i.buy.amount > 0 ? i.buy.amount : 0), 0);
  // Sadece kitaplar listeleniyorsa kitaplık (raf) görünümü.
  const shelfOk = items.length > 0 && items.every((i) => (Store.get('types', i.typeId) || {}).shelf);
  return html`
    <div class="group" style=${{ marginTop: '12px' }}><div class="field"><span class="muted"><${Icon} name="search" size=${18} /></span>
      <input class="in" id="items-q" style=${{ textAlign: 'left' }} placeholder=${onlyL ? onlyL.map((x) => (Store.get('types', x) || {}).name || '').join(', ') + ' ara' : exclude.includes('i_book') ? 'Film, dizi, oyun ara' : 'Kitap, film, dizi, oyun ara'} value=${q} onInput=${(e) => setQ(e.target.value)} /></div></div>
    ${types.length > 1 && html`<div class="chips" style=${{ marginTop: '10px' }}>
      <button class=${'chip' + (!tf ? ' on' : '')} onClick=${() => setTf('')}>Hepsi</button>
      ${types.map((t) => html`<button class=${'chip' + (tf === t.id ? ' on' : '')} onClick=${() => setTf(tf === t.id ? '' : t.id)}>${t.emoji} ${t.name}</button>`)}
    </div>`}
    <div class="chips" style=${{ marginTop: '8px' }}>
      ${ITEM_STATUS.map(([k, l]) => html`<button class=${'chip' + (sf === k ? ' on' : '')} onClick=${() => setSf(sf === k ? '' : k)}>${l}</button>`)}
    </div>
    ${items.length > 0 && html`<div class="tiles" style=${{ marginTop: '12px' }}>
      <${Tile} k="Öğe" v=${items.length} />
      <${Tile} k="Bitti" v=${items.filter((i) => i.status === 'done').length} />
      <${Tile} k="Harcanan" v=${F.money(spent)} cls=${spent ? 'expense' : ''} />
    </div>`}
    ${shelfOk && html`<div style=${{ marginTop: '12px' }}><${Seg} value=${view} options=${[['shelf', '📚 Kitaplık'], ['list', 'Liste']]} onChange=${setView} /></div>`}
    ${shelfOk && view === 'shelf' ? html`<${Bookshelf} items=${items} />`
      : items.length > 0
      ? html`<div class="group" style=${{ marginTop: '12px' }}>${items.map((it) => html`<${ItemRow} it=${it} />`)}</div>`
      : all.length > 0 ? html`<${Empty} title="Eşleşen öğe yok">Filtreyi veya aramayı değiştir.<//>`
      : html`<${Empty} title="Arşivin boş">Aldığın kitapları, dergileri, oyunları, izlediğin filmleri ve dizileri buraya ekle. Sonra "Kitap okuma", "Oyun oynama" gibi aktivitelerde listeden seçersin; her öğenin kaç kez kullanıldığı birikir.<//>`}
    ${!only && html`<p class="note">Anında tüketilen alışverişleri (market, kahve…) aktivite olarak ekle. Arşiv, saklanan ve tekrar kullanılan şeyler içindir.</p>`}
  `;
}

/** Kitaplık görünümü: her kitap rafta bir sırt; kalınlığı sayfa sayısından, rengi addan. */
const SPINE_COLORS = ['#7c2d12', '#1e3a8a', '#14532d', '#581c87', '#831843', '#0f766e', '#92400e', '#334155', '#9f1239', '#3f6212', '#1d4ed8', '#a16207'];
function spineColor(s) { let h = 0; for (const ch of s || '') h = (h * 31 + ch.charCodeAt(0)) >>> 0; return SPINE_COLORS[h % SPINE_COLORS.length]; }
function Bookshelf({ items }) {
  const sorted = [...items].sort((a, b) => (a.status === 'active' ? -1 : 0) - (b.status === 'active' ? -1 : 0) || Q.itemGot(b) - Q.itemGot(a));
  const rows = [];
  for (let i = 0; i < sorted.length; i += 9) rows.push(sorted.slice(i, i + 9));
  return html`<div class="shelf" role="list">${rows.map((row) => html`<div class="shelf-row">${row.map((it) => {
    const pages = it.values && typeof it.values.pages === 'number' ? it.values.pages : 250;
    const w = Math.max(26, Math.min(48, 20 + pages / 25)), h = 120 + ((it.title || '').length * 7) % 34;
    const pr = Q.progress(it), pct = it.status === 'done' ? 100 : pr.pct;
    const author = it.values && it.values.author;
    return html`<button role="listitem" class=${'spine' + (it.status === 'queue' ? ' queue' : '')} style=${{ width: w + 'px', height: h + 'px', '--c': spineColor(it.title) }}
        title=${it.title} aria-label=${it.title + (author ? ', ' + author : '') + ', ' + statusLabel(it.status)} onClick=${() => Nav.push(ItemDetail, { id: it.id })}>
      <span class="spine-t">${it.title}</span>
      ${author && html`<span class="spine-a">${author}</span>`}
      ${it.status === 'done' ? html`<i class="spine-done">✓</i>` : pct ? html`<i class="spine-bar" style=${{ height: pct + '%' }}></i>` : ''}
    </button>`;
  })}</div>`)}
  <div class="shelf-key small muted">✓ okundu · sarı çizgi okunan kısım · soluk = sırada</div></div>`;
}

/** Değiştirme zamanı gelen öğeler için uyarı (ör. 6 ayı dolduran diş fırçası). */
function WearWarn() {
  useStore();
  const worn = Q.wornItems(), soon = Q.soonItems();
  if (!worn.length && !soon.length) return null;
  return html`${soon.map((it) => {
    const t = Store.get('types', it.typeId), due = Q.replaceDue(it), left = Math.ceil((due - Date.now()) / 86400000);
    return html`<button class="banner soon tap" onClick=${() => Nav.push(ItemDetail, { id: it.id })}>
      <b>🔔 ${t.name} değiştirme günü yaklaşıyor</b><br />“${it.title}”: ${F.shortDate(due)} (${left} gün kaldı).</button>`;
  })}${worn.map((it) => {
    const t = Store.get('types', it.typeId);
    return html`<button class="banner warn tap" onClick=${() => Nav.push(ItemDetail, { id: it.id })}>
      <b>⚠️ ${t.name} değiştirme zamanı</b><br />“${it.title}” kullanımda: ${F.shortDate(Q.itemSince(it))} başladın, ${F.age(Q.itemAgeDays(it))} oldu (değiştirme günü ${F.shortDate(Q.replaceDue(it))}). Yenisini alınca bir sonraki fırçalamada seçmen yeter.</button>`;
  })}`;
}

/** Değiştirme günü için takvim (.ics) hatırlatıcısı: o gün 09:00, alarmlı. iPhone'da dokununca Takvim'e eklenir. */
function icsHref(title, due) {
  const d = new Date(due), p = (n) => String(n).padStart(2, '0'), day = `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`;
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Lifezone//TR', 'BEGIN:VEVENT', `UID:lifezone-${day}-${Math.abs([...title].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 0))}`,
    `DTSTAMP:${day}T000000`, `DTSTART:${day}T090000`, `DTEND:${day}T091500`, `SUMMARY:${title.replace(/[,;\\]/g, ' ')}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${title.replace(/[,;\\]/g, ' ')}`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  return 'data:text/calendar;charset=utf-8,' + encodeURIComponent(ics);
}

function ItemTypePick({ onSaved }) {
  useStore();
  return html`<${Sheet} title="Arşive ne ekliyorsun?" left=${html`<${Back} />`}>
    <div class="tgrid">${Q.itemTypes().map((t) => html`<button class="tcell" onClick=${() => { Nav.pop(); Nav.push(ItemEditor, { typeId: t.id, onSaved }); }}>
      <${Badge} emoji=${t.emoji} color=${t.color} size="lg" /><span>${t.name}</span></button>`)}</div>
  <//>`;
}

function ItemEditor({ typeId, id, closeAll, onSaved, onDraft, initialTitle = '' }) {
  useStore();
  const existing = Store.get('items', id);
  const type = Store.get('types', existing ? existing.typeId : typeId);
  const [s, setS] = useState(() => existing
    ? { ...existing, values: { ...(existing.values || {}) }, buy: existing.buy ? { ...existing.buy, catId: M.resolve(existing.buy, false) } : null }
    : { typeId, title: initialTitle, status: type && type.defaultStatus ? type.defaultStatus : type && (type.replaceDays || type.single) ? 'active' : 'queue', startedAt: type && (type.replaceDays || type.single) ? Date.now() : null, values: { ...((type && type.defaultVals) || {}), ...Object.fromEntries(((type && type.fields) || []).filter((f) => f.kind === 'date' && type.instant && !type.noAutoDate).map((f) => [f.id, Date.now()])), ...(type && type.episodic ? { numbering: 'Sezon ve bölüm' } : {}) }, seasons: [], note: '', buy: type && type.usesCost && !type.noBuy ? { amount: null, date: Date.now(), seller: '', catId: M.typeCat(type), accountId: lastAccount() } : null });
  if (!type) return html`<${Sheet} title="Arşiv"><${Empty} title="Tür bulunamadı">Bu tür silinmiş olabilir.<//><//>`;
  const up = (p) => setS((x) => ({ ...x, ...p }));
  const setVal = (fid, v) => setS((x) => {
    const n = { ...x, values: { ...x.values, [fid]: v } };
    // Türe göre gider kategorisi (giyside Ayakkabı → Giyim › Ayakkabı).
    if (type.catBy && fid === type.catBy[0] && x.buy) n.buy = { ...x.buy, catId: M.byPath(false, type.catBy[1][v] || type.catBy[2]) || x.buy.catId };
    return n;
  });
  const setBuy = (p) => setS((x) => ({ ...x, buy: { ...(x.buy || { amount: null, date: Date.now(), seller: '', catId: M.typeCat(type), accountId: lastAccount() }), ...p } }));
  // Ad boşsa marka + model (yoksa değişen şeylerde tür adı) ad olur; "Kaydet" sessizce takılmasın.
  const autoTitle = () => [s.values.brand, s.values.model].filter((x) => x && String(x).trim()).join(' ').trim()
    || (type.replaceDays ? [s.values.kind, type.name.toLocaleLowerCase(TR)].filter(Boolean).join(' ').replace(/^./, (c) => c.toLocaleUpperCase(TR)) : '');
  function save() {
    const title = (s.title || '').trim() || autoTitle();
    if (!title) { toast('Önce adını yaz'); const el = document.getElementById('item-title'); if (el) el.focus(); return; }
    const values = {};
    for (const [k, v] of Object.entries(s.values)) if (v !== null && v !== undefined && v !== '') values[k] = v;
    const bought = !type.acquire || (s.acq || 'buy') === 'buy';
    const b = bought && !type.noBuy ? s.buy : null;
    const seasons = type.episodic && !isFlat(s) ? (s.seasons || []).map((n) => (n > 0 ? Math.round(n) : 0)) : undefined;
    // Yeni sezon/bölüm eklenince biten dizi yeniden "Devam ediyor" olur.
    let status = type.instant ? 'done' : s.status || 'queue';
    if (type.episodic && existing && status === 'done' && existing.status === 'done') { const pr = Q.series({ ...existing, values, seasons }); if (pr.pct !== null && pr.pct < 100 && pr.watched > 0) status = 'active'; }
    const rec = {
      id: existing ? existing.id : undefined, typeId: type.id, title, status, values, seasons, note: s.note || '',
      finishedAt: type.instant ? (b && b.date) || (existing && existing.finishedAt) || Date.now() : status === 'done' ? (existing && existing.status === 'done' ? existing.finishedAt || (existing.past ? null : Date.now()) : Date.now()) : null,
      startedAt: s.startedAt || (s.status !== 'queue' && existing && existing.startedAt) || (s.status === 'active' ? Date.now() : null),
      buy: b && (b.amount > 0 || b.seller) ? { amount: b.amount > 0 ? b.amount : null, date: b.date || Date.now(), seller: (b.seller || '').trim(), catId: b.catId || M.typeCat(type), category: M.path(b.catId || M.typeCat(type)), accountId: b.accountId || null } : null,
      acq: type.acquire ? s.acq || 'buy' : undefined,
      gotAt: type.acquire && !bought ? s.gotAt || Date.now() : null,
      giftFrom: type.acquire && s.acq === 'gift' ? (s.giftFrom || '').trim() : '',
      createdAt: existing ? existing.createdAt || Date.now() : Date.now(),
      ...(existing && existing.past ? { past: true } : {}),
    };
    // v0.52: alışveriş içinden eklenen eşya alışverişle birlikte kaydedilir (satın alma bilgisi oradan).
    if (onDraft) { delete rec.id; onDraft({ ...rec, buy: { catId: (s.buy && s.buy.catId) || M.typeCat(type), category: M.path((s.buy && s.buy.catId) || M.typeCat(type)) }, acq: type.acquire ? 'buy' : undefined }); Nav.pop(); return; }
    // Alışverişe bağlı satın alma bilgisi korunur (ücret alışverişte).
    if (existing && existing.buy && existing.buy.shopId && (!type.acquire || (s.acq || 'buy') === 'buy')) rec.buy = { ...existing.buy, ...(rec.buy || {}), amount: null, shopId: existing.buy.shopId };
    const nid = Store.save('items', rec);
    toast(existing ? 'Güncellendi' : 'Arşive eklendi');
    if (closeAll) Nav.popAll(); else Nav.pop();
    if (onSaved) onSaved(nid);
  }
  return html`<${Sheet} title=${existing ? 'Düzenle' : type.name} left=${closeAll ? html`<${Back} />` : undefined}
      right=${html`<button class="linkbtn" onClick=${save}>Kaydet</button>`}>
    <div class="hero" style=${{ marginBottom: '12px' }}>
      <${Badge} emoji=${type.emoji} color=${type.color} size="lg" />
      <input class="in" id="item-title" style=${{ textAlign: 'left', fontSize: '19px', fontWeight: 700 }} placeholder=${type.name + ' adı' + (type.replaceDays ? ' (boşsa marka + model)' : '')}
        value=${s.title} onInput=${(e) => up({ title: e.target.value })} />
    </div>
    ${!type.instant && html`<${Seg} value=${s.status || 'queue'} options=${statusesOf(type)} onChange=${(v) => up({ status: v })} />`}
    ${(type.replaceDays || type.single) && s.status !== 'queue' && html`<div class="group" style=${{ marginTop: '12px' }}>
      <div class="field"><label for="item-start">Kullanmaya başladım</label><div class="ctl">
        <input class="in" id="item-start" type="date" value=${s.startedAt ? dayKey(s.startedAt) : ''} onChange=${(e) => e.target.value && up({ startedAt: new Date(e.target.value + 'T12:00:00').getTime() })} /></div></div></div>
      <p class="note">${(() => { const d = Q.replaceDays({ typeId: type.id, values: s.values }); return d ? html`${Math.round(d / 30)} ayda bir değişir: değiştirme günü <b>${F.shortDate((s.startedAt || Date.now()) + d * 86400000)}</b>. 7 gün kala ve günü gelince Akış'ta hatırlatırım. ` : type.replaceNever ? 'Gövde ömür boyu kullanılır, değiştirme hatırlatması yok; başlığı 6 ayda bir değişir (Fırça başlığı olarak ekle). ' : ''; })()}Yenisini seçtiğinde bu otomatik "Bitti" olur.</p>`}
    ${type.wardrobe && html`<div class="section-h">Dolapta görünüşü</div><${WearPreview} title=${s.title} values=${s.values} />`}
    ${(type.fields || []).length > 0 && html`
      <div class="section-h">Bilgiler</div>
      <div class="group">${type.fields.filter((f) => fieldShown(f, s.values)).map((f) => html`<${FieldInput} f=${f} typeId=${type.id} value=${s.values[f.id]} onChange=${(v) => setVal(f.id, v)} />`)}</div>`}
    ${type.episodic && !isFlat(s) && html`<${SeasonEditor} seasons=${s.seasons || []} onChange=${(v) => up({ seasons: v })} />`}
    ${type.episodic && isFlat(s) && html`<p class="note">Sıralı bölümde sezon sorulmaz; bölümler 1'den başlayıp sırayla gider. Toplam bölüm bilinmiyorsa boş bırak.</p>`}
    ${(onDraft || (existing && existing.buy && existing.buy.shopId)) ? html`<div class="section-h">Satın alma</div><p class="note" id="item-shop">🛍️ ${onDraft ? 'Bu alışverişle birlikte kaydedilir; ücret alışverişin ücretidir.' : html`${F.shortDate(existing.buy.date)} tarihindeki alışverişte alındı${existing.buy.seller ? ' (' + existing.buy.seller + ')' : ''}; ücret o alışverişte. ${Store.get('activities', existing.buy.shopId) ? html`<button class="linkbtn" onClick=${() => Nav.push(ActivityDetail, { id: existing.buy.shopId })}>Alışverişi aç</button>` : ''}`}</p>`
    : html`${type.acquire && html`<div class="section-h">Nasıl edindin?</div>
      <${Seg} value=${s.acq || 'buy'} options=${ACQ} onChange=${(v) => up(v === 'buy' ? { acq: v, buy: s.buy || { amount: null, date: s.gotAt || Date.now(), seller: '', catId: M.typeCat(type), accountId: lastAccount() } } : { acq: v, gotAt: s.gotAt || (s.buy && s.buy.date) || Date.now() })} />`}
    ${type.acquire && (s.acq || 'buy') !== 'buy' ? html`<div class="group" style=${{ marginTop: '12px' }}>
        <div class="field"><label for="got-date">${s.acq === 'gift' ? 'Hediye edildiği tarih' : 'Edinme tarihi'}</label><div class="ctl">
          <input class="in" id="got-date" type="date" value=${dayKey(s.gotAt || Date.now())} onChange=${(e) => e.target.value && up({ gotAt: new Date(e.target.value + 'T12:00:00').getTime() })} /></div></div>
        ${s.acq === 'gift' && html`<div class="field"><label for="got-from">Kimden</label><div class="ctl"><input class="in" id="got-from" placeholder="ör. annem" value=${s.giftFrom || ''} onInput=${(e) => up({ giftFrom: e.target.value })} /></div></div>`}
      </div><p class="note">Ücret yok, Para sekmesine bir şey yazılmaz.</p>`
    : type.noBuy ? null : html`<div class="section-h">Satın alma <span class="right muted">${type.usesCost ? '' : 'isteğe bağlı'}</span></div>
    ${s.buy ? html`<div class="group">
        <div class="field"><label for="buy-amount">Ücret</label><div class="ctl"><${NumInput} id="buy-amount" value=${s.buy.amount} onChange=${(v) => setBuy({ amount: v })} /><span class="unit">₺</span></div></div>
        <div class="field"><label for="buy-date">Satın alma tarihi</label><div class="ctl">
          <input class="in" id="buy-date" type="datetime-local" value=${toLocalInput(s.buy.date)} onInput=${(e) => setBuy({ date: fromLocalInput(e.target.value) })} onChange=${(e) => setBuy({ date: fromLocalInput(e.target.value) })} /></div></div>
        <div class="field"><label for="buy-seller">Satın alma yeri</label><div class="ctl"><input class="in" id="buy-seller" placeholder="D&R, PlayStation Store, Steam…" value=${s.buy.seller} onInput=${(e) => setBuy({ seller: e.target.value })} /></div></div>
        <div class="field"><label for="buy-cat">Kategori</label><div class="ctl"><${CatButton} id="buy-cat" income=${false} value=${s.buy.catId} onChange=${(v) => setBuy({ catId: v })} /></div></div>
        <div class="field"><label for="buy-acc">Hesap</label><div class="ctl"><${AccountSelect} id="buy-acc" value=${s.buy.accountId} onChange=${(v) => setBuy({ accountId: v })} /></div></div>
        <button class="row tap" onClick=${() => up({ buy: null })}><span class="expense small" style=${{ fontWeight: 600 }}>Satın alma bilgisini kaldır</span></button>
      </div>
      <p class="note">Ücret, Para sekmesine satın alma tarihinde gider olarak yazılır.</p>`
    : html`<div class="group"><button class="row tap" onClick=${() => setBuy({})}><span style=${{ color: 'var(--accent)', fontWeight: 700 }}>+ Satın alma bilgisi ekle</span></button></div>`}`}`}
    <div class="section-h">Not</div>
    <div class="group"><div class="field stack"><textarea class="in" id="item-note" placeholder="Not ekle" value=${s.note} onInput=${(e) => up({ note: e.target.value })}></textarea></div></div>
    <div style=${{ marginTop: '20px' }}><button class="btn primary block" onClick=${save}>Kaydet</button></div>
  <//>`;
}

/** Sezonlar ve her sezonun bölüm sayısı (yayında olan sezonda bilinen kadarı). */
function SeasonEditor({ seasons, onChange }) {
  const set = (i, v) => onChange(seasons.map((x, j) => (j === i ? v : x)));
  return html`<div class="section-h">Sezonlar <span class="right muted">${seasons.length ? seasons.length + ' sezon · ' + seasons.reduce((t, n) => t + (n || 0), 0) + ' bölüm' : ''}</span></div>
    <div class="group">
      ${seasons.map((n, i) => html`<div class="field"><label for=${'season-' + (i + 1)}>${i + 1}. sezon</label><div class="ctl">
        <${NumInput} id=${'season-' + (i + 1)} value=${n || null} onChange=${(v) => set(i, v || 0)} /><span class="unit">bölüm</span></div></div>`)}
      <div class="field" style=${{ gap: '14px' }}>
        <button class="linkbtn" id="season-add" onClick=${() => onChange([...seasons, seasons.length ? seasons[seasons.length - 1] : 0])}>+ Sezon ekle</button>
        ${seasons.length > 0 && html`<button class="linkbtn expense" id="season-del" onClick=${() => onChange(seasons.slice(0, -1))}>Son sezonu sil</button>`}
      </div>
    </div>
    <p class="note">Her sezonun bölüm sayısını yaz; izledikçe sezonun ve dizinin yüzde kaçı bittiği hesaplanır. Yeni sezon çıkınca buradan eklersin.</p>`;
}

/** TV Time gibi: sezon sezon bölüm kutuları; izlenen dolu (platform rengiyle), boşa dokununca o bölüm kaydedilir. */
const PLAT_COLORS = { TV: '#475569', Netflix: '#e50914', 'Amazon Prime Video': '#00a8e1', 'Disney+': '#113ccf', Exxen: '#f6b800', 'HBO Max': '#5822b4', Tabii: '#0f766e', YouTube: '#ff0000', 'IP TV': '#ea580c', 'Diğer': '#64748b' };
function SeasonGrid({ it, type }) {
  const pr = Q.series(it);
  const wt = usageTypesFor(it.typeId).find(([ut]) => ut.episodes);
  const open = (s, e) => {
    const a = pr.seen.get(s + ':' + e);
    if (a && Q.isPast(a)) Nav.push(PastSeriesEditor, { itemId: it.id, id: a.id });
    else if (a) Nav.push(ActivityDetail, { id: a.id });
    else if (wt) Nav.push(ActivityEditor, { typeId: wt[0].id, initValues: { ...nextEpValues(wt[0], { series: it.id }, null), season: s || undefined, episode: e, count: 1 } });
  };
  const plats = Object.entries(pr.plat).sort((a, b) => b[1] - a[1]);
  return html`
    <div class="tiles" style=${{ marginTop: '12px' }}>
      <${Tile} k="İzlenen bölüm" v=${pr.watched} />
      <${Tile} k="Toplam" v=${pr.total || '–'} />
      <${Tile} k="Bitti" v=${pr.pct === null ? '–' : '%' + pr.pct} cls=${pr.pct === 100 ? 'income' : ''} />
    </div>
    ${wt && pr.next && it.status !== 'done' && html`<button class="btn primary block" id="ep-next" style=${{ marginTop: '10px' }} onClick=${() => Nav.push(ActivityEditor, { typeId: wt[0].id, initValues: nextEpValues(wt[0], { series: it.id }, null) })}>▶ ${epLabel(pr.next.s, pr.next.e)} izledim</button>`}
    ${pr.seasons.length > 0 && html`<${SeasonTabs} pr=${pr} open=${open} type=${type} />`}
    ${!pr.seasons.length && html`<p class="note">Dizinin sezonlarını “Düzenle”den ekle.</p>`}
    ${wt && (() => { const past = Q.seriesPast(it.id); return html`<div class="section-h">Geçmişte izlediklerim</div>
      ${past.length > 0 && html`<div class="group" id="past-list">${past.map((a) => html`<button class="row tap" onClick=${() => Nav.push(PastSeriesEditor, { itemId: it.id, id: a.id })}>
        <span class="badge sm" style=${{ '--c': '#7c3aed' }}>🕰️</span><div class="main"><div class="title">${pastLabel(a, it)}</div><div class="sub">${[approxLabel(a.approx), a.values.platform, a.values.rating > 0 ? a.values.rating + '/10' : null].filter(Boolean).join(' · ')}</div></div></button>`)}</div>`}
      <button class="btn block" id="past-add" style=${{ marginTop: '8px' }} onClick=${() => Nav.push(PastSeriesEditor, { itemId: it.id })}>🕰️ Geçmişte izlediklerimi ekle</button>
      <p class="note">Hangi gün, nereden izlediğini hatırlamadığın bölümler için. Akışa, takvime ve haritaya düşmez.</p>`; })()}
    ${plats.length > 0 && html`<div class="section-h">Hangi platformdan izledim?</div>
      <${HBars} rows=${plats.map(([name, value]) => ({ name, value }))} fmt=${(v) => v + ' bölüm'} />`}
    <p class="note">Yeşil tikli bölümler izlendi. Tiksiz bölüme dokununca o bölümü kaydedersin.</p>`;
}

/** v0.43: geçmiş kaydın kapsadığı bölümler: "Tüm dizi", "1. sezon", "1. sezon 1. bölüm – 3. sezon 5. bölüm". */
function pastLabel(a, it) {
  const r = (a.values && a.values.range) || [], [s1, e1, s2, e2] = r;
  if (a.values.pastMode === 'all') return 'Tüm dizi';
  if (a.values.pastMode === 'season') return s1 + '. sezon';
  return isFlat(it) ? `${e2}. bölüme kadar` : `${s2}. sezon ${e2}. bölüme kadar`;
}

/** v0.43: Geçmişte izlenen bölümler (tarih/yer hatırlanmıyor): hepsi, bir sezon ya da bir bölüme kadar; belirsiz tarih, platform, 10 üzerinden genel dizi puanı. */
function PastSeriesEditor({ itemId, id }) {
  useStore();
  const it = Store.get('items', itemId), existing = Store.get('activities', id);
  const flat = isFlat(it), seasons = flat ? [] : (it && it.seasons) || [];
  const ev = (existing && existing.values) || {};
  const [mode, setMode] = useState(ev.pastMode || 'all');
  const [sn, setSn] = useState(ev.range ? (ev.pastMode === 'season' ? ev.range[0] : ev.range[2]) : 1);
  const [ep, setEp] = useState(ev.range && ev.pastMode === 'upto' ? ev.range[3] : 1);
  const [w, setW] = useState(() => (existing ? whenOf(existing) : { ...whenOf(null), p: 'unknown', y: null }));
  const [plat, setPlat] = useState(ev.platform || (it && it.values && it.values.platform) || '');
  const [rate, setRate] = useState(ev.rating || null);
  const [err, setErr] = useState('');
  if (!it) return html`<${Sheet} title="Geçmiş"><${Empty} title="Dizi bulunamadı" /><//>`;
  const total = flat ? (it.values || {}).episodes || 0 : 0;
  const epsIn = (n) => (flat ? total : seasons[n - 1] || 0);
  const modes = flat ? [['all', 'Hepsini izledim'], ['upto', 'Şuraya kadar']] : [['all', 'Hepsini izledim'], ['season', 'Bir sezon'], ['upto', 'Şuraya kadar']];
  const numSel = (idv, val, n, lab, on) => html`<select class="in" id=${idv} value=${String(val)} onChange=${(e) => on(Number(e.target.value))}>${Array.from({ length: n }, (_, i) => html`<option value=${String(i + 1)}>${lab(i + 1)}</option>`)}</select>`;
  function range() {
    if (mode === 'all') {
      if (flat) return total > 0 ? [0, 1, 0, total] : null;
      if (!seasons.length || seasons.some((n) => !(n > 0))) return null;
      return [1, 1, seasons.length, seasons[seasons.length - 1]];
    }
    if (mode === 'season') return epsIn(sn) > 0 ? [sn, 1, sn, epsIn(sn)] : null;
    return flat ? [0, 1, 0, ep] : [1, 1, sn, ep];
  }
  function save() {
    const r = range();
    if (!r) { setErr(flat ? 'Önce dizinin toplam bölüm sayısını gir (Düzenle)' : 'Önce sezonların bölüm sayılarını gir (Düzenle)'); return; }
    const wr = whenToRec(w);
    if (wr.err) { setErr(wr.err); return; }
    const values = { series: it.id, past: true, pastMode: mode, range: r };
    if (plat) values.platform = plat;
    if (rate > 0) values.rating = rate;
    Store.save('activities', { ...(existing || {}), id: existing ? existing.id : undefined, typeId: 'series_watch', title: '', start: wr.start, end: null, approx: wr.approx, values, placeId: null, note: existing ? existing.note || '' : '', cost: null, createdAt: existing ? existing.createdAt || Date.now() : Date.now() });
    pastStatus(it, wr.start);
    toast(existing ? 'Kaydedildi' : 'Eklendi');
    Nav.pop();
  }
  const del = () => askConfirm('Bu geçmiş kayıt silinsin mi?', 'Sil', () => { Nav.pop(); Store.remove('activities', existing.id); pastStatus(it, null); toast('Silindi'); });
  const r = range(), n = r ? epKeys({ values: { range: r } }, it).length : 0;
  return html`<${Sheet} title="Geçmişte izlediklerim" left=${html`<${Back} />`} right=${html`<button class="linkbtn" id="past-save" onClick=${save}>Kaydet</button>`}>
    <div class="hero"><${Badge} emoji="🕰️" color="#7c3aed" size="lg" /><div><h2>${it.title}</h2><div class="muted">Tarihini ve yerini hatırlamadığın bölümler</div></div></div>
    <div class="section-h">Ne izledim?</div>
    <div class="vwhen" id="past-mode"><${Seg} value=${mode} options=${modes} onChange=${(m) => { setMode(m); setErr(''); }} /></div>
    <div class="group" style=${{ marginTop: '8px' }}>
      ${mode !== 'all' && !flat && seasons.length > 0 && html`<div class="field"><label for="past-season">${mode === 'season' ? 'Sezon' : 'Hangi sezona kadar'}</label><div class="ctl">${numSel('past-season', sn, seasons.length, (i) => i + '. sezon', (v) => { setSn(v); setEp(Math.max(1, epsIn(v))); })}</div></div>`}
      ${mode === 'upto' && html`<div class="field"><label for="past-ep">Hangi bölüme kadar</label><div class="ctl">${epsIn(sn) > 0 ? numSel('past-ep', Math.min(ep, epsIn(sn)), epsIn(sn), (i) => i + '. bölüm', setEp) : html`<${NumInput} id="past-ep" value=${ep} onChange=${(v) => setEp(v > 0 ? Math.round(v) : 1)} />`}</div></div>`}
      <div class="field small muted" id="past-sum">${r ? `${n} bölüm izlendi sayılır${mode === 'upto' ? ' (baştan bu bölüm dahil)' : ''}.` : flat ? 'Dizinin toplam bölüm sayısı girilmemiş; Düzenle’den gir ya da “Şuraya kadar” seç.' : 'Sezonların bölüm sayıları eksik; dizinin sayfasında Düzenle’den gir.'}</div>
    </div>
    <div class="section-h">Ne zaman?</div>
    <${WhenInput} w=${w} onChange=${setW} kinds=${APPROX_KINDS.filter((k) => k[0] !== 'day')} unknownText="Tarih yok. Yalnız dizinin toplamlarında sayılır." noteText="Akışa ve takvime düşmez. Yıl ya da ay seçersen o yılın dizi istatistiğinde sayılır." />
    <div class="section-h">Ayrıntılar (isteğe bağlı)</div>
    <div class="group">
      <div class="field"><label for="past-plat">Platform</label><div class="ctl"><select class="in" id="past-plat" value=${plat} onChange=${(e) => setPlat(e.target.value)}><option value="">Seçilmedi</option>${SERIES_PLATFORMS.map((o) => html`<option value=${o}>${o}</option>`)}</select></div></div>
      <div class="field" style=${{ display: 'block' }}><div style=${{ display: 'flex', justifyContent: 'space-between' }}><span class="lbl">Genel dizi puanım</span><b class="num" id="past-rate-val">${rate ? rate + '/10' : ''}</b></div>
        <div id="past-rate" style=${{ marginTop: '4px' }}><${Stars} value=${rate} max=${10} onChange=${setRate} /></div></div>
    </div>
    <p class="note">Genel puan, ortalama dizi puanına bir puan olarak girer.</p>
    ${err && html`<p class="note expense" id="past-err">${err}</p>`}
    <button class="btn primary block" style=${{ marginTop: '12px' }} onClick=${save}>Kaydet</button>
    ${existing && html`<button class="btn block expense" id="past-del" style=${{ marginTop: '8px' }} onClick=${del}>Sil</button>`}
  <//>`;
}
/** v0.72 (Ahmet, TV Time gibi): üstte sezon kutucukları (her birinde bitirme yüzdesi), seçili sezonun bölümleri alt alta; izlenenler yeşil ve tikli.
 *  Açılışta 1. sezon seçili. Bölüme dokununca kaydı açılır, izlenmemişse o bölüm kaydedilir. */
function SeasonTabs({ pr, open, type }) {
  const [sel, setSel] = useState(pr.seasons[0].n);
  const x = pr.seasons.find((y) => y.n === sel) || pr.seasons[0];
  const n = Math.max(x.total, ...[...pr.seen.keys()].filter((k) => +k.split(':')[0] === x.n).map((k) => +k.split(':')[1]), 0);
  const pctTxt = (y) => (y.total ? '%' + y.pct : y.watched ? y.watched + ' bölüm' : '–');
  return html`
    ${!pr.flat && html`<div class="section-h">Sezonlar</div>
      <div class="seasons" id="season-tabs" role="tablist">${pr.seasons.map((y) => html`<button role="tab" aria-selected=${y.n === x.n} data-s=${y.n}
        class=${'season' + (y.n === x.n ? ' on' : '') + (y.total && y.pct >= 100 ? ' full' : '')} onClick=${() => setSel(y.n)}>
        <b>${y.n}. Sezon</b><span class="num">${y.total && y.pct >= 100 ? '✓ ' : ''}${pctTxt(y)}</span>
        ${y.total > 0 && html`<span class="wear"><i class=${y.pct >= 100 ? 'done' : ''} style=${{ width: y.pct + '%' }}></i></span>`}</button>`)}</div>`}
    <div class="section-h"><span>${pr.flat ? 'Bölümler' : x.n + '. sezon'}</span><span class="right muted num" id="season-pct">${x.total ? `${x.watched}/${x.total} bölüm · %${x.pct} bitti` : x.watched ? x.watched + ' bölüm izlendi' : ''}</span></div>
    ${x.total > 0 && html`<div class="wear" style=${{ margin: '0 0 8px' }}><i class=${x.pct >= 100 ? 'done' : ''} style=${{ width: x.pct + '%' }}></i></div>`}
    <div class="group eps" role="list">${Array.from({ length: n }, (_, i) => {
      const a = pr.seen.get(x.n + ':' + (i + 1)), pf = a && a.values && a.values.platform;
      const r = a && a.values && a.values.rating > 0 ? a.values.rating + '/10' : null;
      return html`<button role="listitem" class=${'row tap ep' + (a ? ' on' : '')} aria-label=${epLabel(x.n, i + 1) + (a ? ', izlendi' : ', izlenmedi')} onClick=${() => open(x.n, i + 1)}>
        <div class="main"><div class="title">${i + 1}. Bölüm</div>${a && html`<div class="sub">${[whenText(a), pf, r ? '⭐ ' + r : null].filter(Boolean).join(' · ')}</div>`}</div>
        <span class="tick">${a ? '✓' : ''}</span></button>`;
    })}${!x.total && html`<button class="row tap ep add" aria-label="Sonraki bölüm" onClick=${() => open(x.n, n + 1)}><div class="main"><div class="title">+ ${n + 1}. bölümü ekle</div></div></button>`}</div>`;
}
/** Geçmiş kayıttan sonra dizinin durumu: hepsi izlendiyse Bitti, değilse (izlenen varsa) İzliyorum. */
function pastStatus(it0, when) {
  const it = Store.get('items', it0.id); if (!it) return;
  const pr = Q.series(it);
  if (pr.pct === 100 && it.status !== 'done') Store.save('items', { ...it, status: 'done', finishedAt: when || Date.now() });
  else if (pr.pct !== 100 && pr.watched > 0 && it.status !== 'active') Store.save('items', { ...it, status: 'active', finishedAt: null });
  else if (!pr.watched && it.status === 'done') Store.save('items', { ...it, status: 'queue', finishedAt: null }); // geçmiş kayıt silinince
}

/** Bu arşiv türünü seçebilen aktivite türleri (ör. Kitap → Kitap okuma). */
function usageTypesFor(itemTypeId) {
  const out = [];
  for (const t of Q.types()) for (const f of t.fields || []) if (f.kind === 'item' && (f.itemTypes || []).includes(itemTypeId)) { out.push([t, f]); break; }
  return out;
}

function ItemDetail({ id }) {
  useStore();
  const it = Store.get('items', id);
  if (!it) return html`<${Sheet} title="Arşiv"><${Empty} title="Öğe bulunamadı">Silinmiş olabilir.<//><//>`;
  const t = Store.get('types', it.typeId);
  const fields = ((t && t.fields) || []).map((f) => [f.name, fieldDisplay(f, it.values && it.values[f.id])]).filter((x) => x[1]);
  const uses = Q.itemUses(id);
  const done = uses.filter((a) => !Q.planned(a));
  const dur = done.reduce((s, a) => s + (Q.duration(a) || 0), 0);
  // Kullanım kayıtlarındaki sayı alanlarının toplamı (ör. okunan sayfa).
  const sums = {};
  for (const a of done) {
    const at = Store.get('types', a.typeId);
    for (const f of (at && at.fields) || []) if (f.kind === 'number' && a.values && typeof a.values[f.id] === 'number' && !/sezon|bölüm/i.test(f.name)) {
      const k = f.name;
      sums[k] = (sums[k] || 0) + a.values[f.id];
    }
  }
  const usage = usageTypesFor(it.typeId);
  const since = Q.itemSince(it), age = Q.itemAgeDays(it);
  const repD = Q.replaceDays(it), due = Q.replaceDue(it);
  const worn = repD && it.status === 'active' && age >= repD;
  const del = () => askConfirm(`“${it.title}” arşivden silinsin mi? ${uses.length ? 'Kullanım kayıtları kalır ama bu öğeye bağlantıları kopar.' : ''}`, 'Sil', () => { Nav.pop(); Store.remove('items', id); toast('Silindi'); });
  const setStatus = (v) => (v === 'done' && isWear(t) && it.status !== 'done' ? Nav.push(EndItemSheet, { id }) : Store.save('items', { ...it, status: v, finishedAt: v === 'done' ? it.finishedAt || Date.now() : null, startedAt: it.startedAt || (v === 'active' ? Date.now() : null) }));
  return html`<${Sheet} title=${t ? t.name : 'Arşiv'} right=${html`<button class="linkbtn" onClick=${() => Nav.push(ItemEditor, { id })}>Düzenle</button>`}>
    <div class="hero"><${Badge} emoji=${t && t.emoji} color=${t && t.color} size="lg" /><div><h2>${it.title || 'Adsız'}</h2><div class="muted">${t ? t.name : ''}</div></div></div>
    ${!(t && t.instant) && html`<div style=${{ marginTop: '12px' }}><${Seg} value=${it.status || 'queue'} options=${statusesOf(t)} onChange=${setStatus} /></div>`}
    ${isWear(t) && !t.single && it.status === 'done' && html`<div class="group" id="wear-end" style=${{ marginTop: '12px' }}>
      ${Q.itemGot(it) && html`<div class="field"><span class="lbl">Gardıroba girdi</span><div class="ctl">${F.shortDate(Q.itemGot(it))}</div></div>`}
      ${it.finishedAt && html`<div class="field"><span class="lbl">Çıkardım</span><div class="ctl">${F.shortDate(it.finishedAt)}</div></div>`}
      ${Q.itemGot(it) && it.finishedAt && html`<div class="field"><span class="lbl">Kullandım</span><div class="ctl num">${F.age(Math.max(0, Math.floor((it.finishedAt - Q.itemGot(it)) / 86400000)))}</div></div>`}
      <div class="field"><span class="lbl">Neden</span><div class="ctl" id="item-why">${it.endReason || '–'}</div></div>
      ${it.endNote && html`<div class="field"><span class="lbl">Not</span><div class="ctl">${it.endNote}</div></div>`}
    </div><button class="btn block" id="wear-end-edit" style=${{ marginTop: '10px' }} onClick=${() => Nav.push(EndItemSheet, { id })}>✏️ Çıkarma nedenini / gününü düzenle</button>`}
    ${!!worn && html`<div class="banner warn">⚠️ ${F.age(age)} oldu. ${Math.round(repD / 30)} ayı geçti, değiştirme zamanı.</div>`}
    ${t && (t.replaceDays || t.single) && since && it.status !== 'queue' && html`<div class="group" style=${{ marginTop: '12px' }}>
      <div class="field"><span class="lbl">Ne zamandan beri</span><div class="ctl">${F.shortDate(since)}</div></div>
      <div class="field"><span class="lbl">${it.status === 'done' ? 'Kullanım süresi' : 'Kullanılıyor'}</span><div class="ctl num">${F.age(Math.floor((((it.status === 'done' && it.finishedAt) || Date.now()) - since) / 86400000))}</div></div>
      ${it.status === 'done' && it.finishedAt && html`<div class="field"><span class="lbl">Bıraktım</span><div class="ctl">${F.shortDate(it.finishedAt)}</div></div>`}
      ${it.status === 'done' && it.endReason && html`<div class="field"><span class="lbl">Neden</span><div class="ctl" id="item-why">${it.endReason}</div></div>`}
      ${it.status === 'active' && due && html`<div class="field"><span class="lbl">Değiştirilmesi gereken gün</span><div class=${'ctl' + (worn ? ' expense' : '')} id="item-due"><b>${F.shortDate(due)}</b></div></div>`}
      ${it.status === 'active' && !due && t.replaceNever && html`<div class="field"><span class="lbl">Değiştirme</span><div class="ctl muted">Gövde ömür boyu</div></div>`}
    </div>
    ${t && t.replaceDays && it.status !== 'queue' && html`<button class="btn block" id="item-end" style=${{ marginTop: '12px' }} onClick=${() => Nav.push(EndItemSheet, { id })}>${it.status === 'done' ? '✏️ Sonlanma nedenini / gününü değiştir' : '⏹ Kullanımı sonlandır'}</button>
      ${it.status === 'active' && html`<p class="note">Ömrünü tamamladı, bozuldu, kırıldı, kayboldu ya da kullanılmaz hale geldiyse.</p>`}`}
    ${it.status === 'active' && due && !worn && html`<a class="btn block" id="item-ics" style=${{ display: 'block', boxSizing: 'border-box', marginTop: '12px', textAlign: 'center', textDecoration: 'none' }} href=${icsHref(`${t.name} değiştir: ${it.title}`, due)} download="lifezone-hatirlatici.ics">📅 Telefon takvimine hatırlatıcı ekle</a>
      <p class="note">Akış'ta 7 gün kala ve günü gelince ayrıca uyarı çıkar.</p>`}`}
    ${usage.length > 0 && !(t && t.episodic) && html`<div style=${{ display: 'grid', gap: '8px', marginTop: '12px' }}>${usage.map(([ut, f]) => html`
      <button class="btn primary block" onClick=${() => Nav.push(ActivityEditor, { typeId: ut.id, initValues: { [f.id]: id }, closeAll: false })}>${ut.emoji} ${ut.name} ekle</button>`)}</div>`}
    ${t && t.episodic && html`<${SeasonGrid} it=${it} type=${t} />`}
    ${!(t && t.wardrobe) && html`<div class="tiles" style=${{ marginTop: '12px' }}>
      <${Tile} k=${t && t.episodic ? 'İzleme' : (t && t.useLabel) || 'Kullanım'} v=${done.length} />
      <${Tile} k="Süre" v=${dur ? F.dur(dur) : '–'} />
      <${Tile} k="Son" v=${done.length ? F.shortDate(done[0].start) : '–'} />
    </div>`}
    ${(() => { // İzleyiş/kullanım puanları: son puan ve birden çoksa ortalama.
      const rs = []; let mx = 5; for (const a of [...done, ...(t && t.episodic ? Q.seriesPast(it.id) : [])]) { const at = Store.get('types', a.typeId); const rf = ((at && at.fields) || []).find((f) => f.kind === 'rating'); const r = rf && a.values && a.values[rf.id]; if (r > 0) { rs.push(r); if (rf.max > 5) mx = rf.max; } }
      if (!rs.length || (t && t.single)) return null; // v0.38.2: krampon sayfasında maç puanı yok (Arşiv › Futbol'da)
      const avg = rs.reduce((x, y) => x + y, 0) / rs.length;
      // v0.42: dizinin puanı, bölümlere verdiğim puanların ortalaması (10 üzerinden).
      if (mx > 5) return html`<div class="group" style=${{ marginTop: '10px' }}><div class="field"><span class="lbl">Ortalama dizi puanım</span><div class="ctl" id="item-avg"><b class="num">${F.num(Math.round(avg * 10) / 10)}/${mx}</b> <span class="muted small">(${rs.length} puan)</span></div></div></div>`;
      return html`<div class="group" style=${{ marginTop: '10px' }}><div class="field"><span class="lbl">Puanım</span><div class="ctl">${'★'.repeat(rs[0]) + '☆'.repeat(Math.max(0, 5 - rs[0]))}${rs.length > 1 ? html` <span class="muted small num">ort. ${F.num(Math.round(avg * 10) / 10)}</span>` : ''}</div></div></div>`;
    })()}
    ${Object.keys(sums).length > 0 && !(t && t.single) && html`<div class="group" style=${{ marginTop: '10px' }}>${Object.entries(sums).map(([k, v]) => html`<div class="field"><span class="lbl">Toplam ${k.toLocaleLowerCase(TR)}</span><div class="ctl num">${F.num(v)}</div></div>`)}</div>`}
    ${fields.length > 0 && html`<div class="section-h">Bilgiler</div><div class="group">${fields.map(([k, v]) => html`<div class="field"><span class="lbl">${k}</span><div class="ctl" style=${{ textAlign: 'right' }}>${v}</div></div>`)}</div>`}
    ${t && t.shelf && (() => { const pr = Q.progress(it); return pr.total ? html`<div class="group" style=${{ marginTop: '10px' }}><div class="field" style=${{ display: 'block' }}>
      <div style=${{ display: 'flex', justifyContent: 'space-between' }}><span class="lbl">Okunan</span><b class="num">%${it.status === 'done' ? 100 : pr.pct}</b></div>
      <div class="wear"><i style=${{ width: (it.status === 'done' ? 100 : pr.pct) + '%' }}></i></div>
      <div class="small muted num" style=${{ marginTop: '6px' }}>${F.num(pr.read)} / ${F.num(pr.total)} sayfa</div></div></div>` : null; })()}
    ${(it.acq === 'gift' || it.acq === 'free') && html`<div class="section-h">Edinme</div><div class="group">
      <div class="field"><span class="lbl">${it.acq === 'gift' ? 'Hediye' : 'Ücretsiz'}</span><div class="ctl">${F.shortDate(it.gotAt || it.createdAt)}</div></div>
      ${it.giftFrom && html`<div class="field"><span class="lbl">Kimden</span><div class="ctl">${it.giftFrom}</div></div>`}</div>`}
    ${it.buy && html`<div class="section-h">Satın alma</div><div class="group">
      ${it.buy.amount > 0 && html`<div class="field"><span class="lbl">Ücret</span><div class="ctl num expense">${F.money(it.buy.amount)}</div></div>`}
      <div class="field"><span class="lbl">Tarih</span><div class="ctl">${F.shortDate(it.buy.date)}</div></div>
      ${it.buy.seller && html`<div class="field"><span class="lbl">Yer</span><div class="ctl">${it.buy.seller}</div></div>`}</div>`}
    ${uses.length > 0 && html`<div class="section-h">${t && t.useLabel ? t.useLabel + " geçmişi" : "Kullanım geçmişi"}</div><div class="group">${uses.map((a) => html`<${ActivityRow} a=${a} showDate=${true} />`)}</div>`}
    ${it.note && html`<div class="section-h">Not</div><div class="group"><div class="field" style=${{ whiteSpace: 'pre-wrap' }}>${it.note}</div></div>`}
    <div style=${{ marginTop: '22px' }}><button class="btn danger block" onClick=${del}>Arşivden sil</button></div>
  <//>`;
}

function ItemPicker({ itemTypes, value, onPick }) {
  useStore();
  const [q, setQ] = useState('');
  const allowed = (itemTypes || []).length ? itemTypes : Q.itemTypes(true).map((t) => t.id);
  const items = Q.items().filter((i) => allowed.includes(i.typeId) && (!q || (i.title || '').toLocaleLowerCase(TR).includes(q.toLocaleLowerCase(TR))))
    .sort((a, b) => (a.status === 'active' ? 0 : 1) - (b.status === 'active' ? 0 : 1));
  const pick = (id) => { onPick(id); Nav.pop(); };
  const types = allowed.map((id) => Store.get('types', id)).filter(Boolean);
  return html`<${Sheet} title="Arşivden seç" left=${html`<${Back} />`}>
    <div class="group"><div class="field"><span class="muted"><${Icon} name="search" size=${18} /></span>
      <input class="in" id="ip-q" style=${{ textAlign: 'left' }} placeholder="Ara" value=${q} onInput=${(e) => setQ(e.target.value)} /></div></div>
    <div style=${{ display: 'grid', gap: '8px', marginTop: '12px' }}>${types.map((t) => html`
      <button class="btn primary block" onClick=${() => Nav.push(ItemEditor, { typeId: t.id, initialTitle: q, onSaved: (nid) => pick(nid) })}>+ Yeni ${t.name.toLocaleLowerCase(TR)}${q ? `: “${q}”` : ''}</button>`)}</div>
    ${value && html`<div style=${{ marginTop: '8px', textAlign: 'center' }}><button class="linkbtn" onClick=${() => pick(null)}>Seçimi kaldır</button></div>`}
    ${items.length > 0 ? html`<div class="section-h">Arşivim</div>
      <div class="group">${items.map((it) => html`<div style=${{ position: 'relative' }}><${ItemRow} it=${it} picker=${true} onClick=${() => pick(it.id)} />${it.id === value && html`<span class="income" style=${{ position: 'absolute', right: '14px', top: '14px', fontWeight: 800 }}>✓</span>`}</div>`)}</div>`
      : !q && html`<${Empty} title="Henüz yok">Yukarıdan yenisini ekle; bir kere ekleyince sonraki seferlerde listeden seçersin.<//>`}
  <//>`;
}
