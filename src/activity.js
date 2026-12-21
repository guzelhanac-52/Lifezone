/* Aktivite ekleme akışı, düzenleyici ve ayrıntı sayfası. */

function AddFlow({ placeId, day }) {
  // Geçmiş/ileri bir gün seçiliyse kayıt o güne, şimdiki saatle açılır.
  const startAt = day && day !== dayKey(new Date()) ? (() => { const d = new Date(day + 'T00:00:00'), n = new Date(); d.setHours(n.getHours(), n.getMinutes(), 0, 0); return d.getTime(); })() : null;
  useStore();
  const live = (id) => { const t = Store.get('types', id); return t && !t.archived && t.mode !== 'item' ? t : null; };
  // Sabit sıra: önce hazır liste, sonra listede olmayan diğer türler.
  // v0.58 (Ahmet): dinamik sıra: en çok eklenen en üstte; eşitlikte Ahmet'in sabit sırası. Seyahat, Alışveriş, Ziyaret hep sonda.
  const acts = Store.list('activities'), cnt = {};
  acts.forEach((a) => { (cnt[a.typeId] = cnt[a.typeId] || []).push(a); });
  const uses = (t, o = {}) => { const k = o.init && Object.keys(o.init)[0]; const l = cnt[t.id] || []; return k ? l.filter((a) => a.values && a.values[k] === o.init[k]).length : l.length; };
  const byUse = (l) => l.map((x, i) => [x, uses(x[0], x[1]), i]).sort((p, q) => q[1] - p[1] || p[2] - q[2]).map((x) => x[0]);
  const all = ADD_ORDER.map(([id, o]) => [live(id), o || {}]).filter((x) => x[0]);
  const main = [...byUse(all.filter((x) => !x[1].pin)), ...all.filter((x) => x[1].pin)];
  const inMain = new Set(ADD_ORDER.map((x) => x[0]));
  const rest = byUse(Q.types().filter((t) => !inMain.has(t.id) && !t.noAdd).map((t) => [t, {}])).map((x) => x[0]);
  // Ziyaret: geçmiş ziyaretleri arka arkaya eklemek için ayrı hızlı ekran.
  const cell = (t, o = {}) => html`<button class="tcell" onClick=${() => t.visit ? Nav.push(VisitEditor, { placeId, day, closeAll: true }) : Nav.push(ActivityEditor, { typeId: t.id, placeId, startAt, closeAll: true, initValues: o.init, presetDur: o.dur })}>
    <${Badge} emoji=${o.emoji || t.emoji} color=${t.color} size="lg" /><span>${o.label || t.name}</span>
</button>`; // v0.58: altta varsayılan süre yazmaz
  return html`<${Sheet} title="Ne yaptın?">
    <div class="section-h">Aktiviteler <span class="right muted">en çok eklenen üstte</span></div>
    <div class="tgrid">${main.map(([t, o]) => cell(t, o))}</div>
    ${rest.length > 0 && html`<div class="section-h">Diğer</div><div class="tgrid">${rest.map((t) => cell(t))}</div>`}
    <p class="note">Süre, kayıt açılınca "az önce bitti" diye dolu gelir; istersen değiştirirsin. İleri bir tarih seçersen kayıt <b>planlı</b> olur.</p>
    <p class="note" id="add-shop-note">Kitap, krampon, diş fırçası, film, dergi, gazete, oyun gibi eşyaları <b>Alışveriş</b>'in içinden arşive eklersin; eskiden aldıklarını ya da hediyeleri Arşiv sekmesinden ya da aktivitede seçerken eklersin.</p>
    <div style=${{ marginTop: '14px', textAlign: 'center' }}>
      <button class="linkbtn" onClick=${() => Nav.push(TypesScreen)}>Türleri düzenle veya yeni tür ekle</button>
    </div>
  <//>`;
}

const QUICK = [['30 dk', 30], ['1 sa', 60], ['1,5 sa', 90], ['2 sa', 120], ['3 sa', 180], ['8 sa', 480]];

/** Bu türde, bu seçimle (ör. Berberde) en son kullanılan yer. */
function lastPlaceFor(typeId, fid, v) {
  const a = Store.list('activities').filter((x) => x.typeId === typeId && x.placeId && x.values && x.values[fid] === v && Store.get('places', x.placeId)).sort((p, q) => q.start - p.start)[0];
  return a ? a.placeId : null;
}

/** Okuma kaydında seçili kitabın ilerlemesi: önceki okumalar + bu kayıttaki sayfa. */
function ReadProgress({ itemId, add, exceptId }) {
  const it = Store.get('items', itemId);
  if (!it) return null;
  const pr = Q.progress(it, exceptId), plus = typeof add === 'number' ? add : 0;
  if (!pr.total) return html`<p class="note">Kitabın sayfa sayısını girersen yüzde kaçını bitirdiğin görünür.</p>`;
  const read = pr.read + plus, pct = Math.min(100, Math.round((read / pr.total) * 100)), left = Math.max(0, pr.total - read);
  return html`<div class="group progress-card" style=${{ marginTop: '10px' }}><div class="field" style=${{ display: 'block' }}>
    <div style=${{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}><span class="lbl">${it.title}</span><b class="num">%${pct}</b></div>
    <div class="wear"><i class=${pct >= 100 ? 'over done' : ''} style=${{ width: pct + '%' }}></i></div>
    <div class="small muted num" style=${{ marginTop: '6px' }}>${F.num(read)} / ${F.num(pr.total)} sayfa${plus ? ` (bu okumayla +${F.num(plus)})` : ''}${pct >= 100 ? ' · kaydedince kitap “Bitti” olur' : ` · ${F.num(left)} sayfa kaldı`}</div>
  </div></div>`;
}

/** Dizi seçilince sıradaki bölüm, 1 bölüm ve son kullanılan platform gelir. */
function nextEpValues(type, values, exceptId) {
  const it = Store.get('items', values[type.episodes[0]]);
  if (!it) return values;
  const pr = Q.series(it, exceptId), v = { ...values };
  const nx = pr.next || pr.last || { s: pr.flat ? 0 : 1, e: 1 };
  if (!pr.flat) v.season = nx.s || 1; else delete v.season;
  v.episode = nx.e; v.count = 1;
  const lastW = Q.itemUses(it.id).filter((a) => a.id !== exceptId && a.values && a.values.platform).sort((a, b) => b.start - a.start)[0];
  v.platform = (lastW && lastW.values.platform) || (it.values && it.values.platform) || v.platform;
  return v;
}

/** v0.42: Bölüm puanının üstünde: bu dizinin bölümlerine verdiğim puanların ortalaması (10 üzerinden). */
function SeriesAvgRow({ it, f, exceptId }) {
  if (!it) return null;
  const rs = [...Q.itemUses(it.id), ...Q.seriesPast(it.id)].filter((a) => a.id !== exceptId && !Q.planned(a) && a.values && a.values[f.id] > 0).map((a) => a.values[f.id]); // v0.43: geçmişe verilen genel puan da
  return html`<div class="field" id="series-avg"><span class="lbl">Ortalama dizi puanım</span><div class="ctl">${rs.length ? html`<b class="num">${F.num(Math.round((rs.reduce((x, y) => x + y, 0) / rs.length) * 10) / 10)}/${f.max || 5}</b> <span class="muted small">(${rs.length} puan)</span>` : html`<span class="muted small">Henüz puan yok</span>`}</div></div>`;
}

/** Dizi izleme kaydında: hangi bölüm, sezonun ve dizinin yüzde kaçı bitti. */
function EpisodeProgress({ type, values, exceptId, start }) {
  const it = Store.get('items', values[type.episodes[0]]);
  if (!it || typeof values.episode !== 'number') return null;
  const draft = { id: '_draft', typeId: type.id, start: start || Date.now(), values };
  const before = Q.series(it, exceptId), after = Q.series(it, exceptId, draft);
  const keys = epKeys(draft, it), again = keys.filter((k) => before.seen.has(k));
  const s = after.flat ? 0 : values.season || 1, sx = after.seasons.find((x) => x.n === s);
  const bar = (label, pct, sub) => html`<div class="field" style=${{ display: 'block' }}>
    <div style=${{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}><span class="lbl">${label}</span><b class="num">${pct === null ? '' : '%' + pct}</b></div>
    ${pct !== null && html`<div class="wear"><i class=${pct >= 100 ? 'done' : ''} style=${{ width: pct + '%' }}></i></div>`}
    <div class="small muted num" style=${{ marginTop: '6px' }}>${sub}</div></div>`;
  return html`<div class="group progress-card" id="ep-progress" style=${{ marginTop: '10px' }}>
    <div class="field"><span class="lbl">${it.title}</span><b>${epLabel(s, values.episode, keys.length)}</b></div>
    ${!after.flat && sx && bar(s + '. sezon', sx.pct, sx.total ? `${sx.watched} / ${sx.total} bölüm` : 'Sezonun bölüm sayısını dizinin sayfasından girersen yüzdesi görünür.')}
    ${bar(after.flat ? 'Dizi' : 'Tüm dizi', after.pct, after.total ? `${after.watched} / ${after.total} bölüm${after.pct >= 100 && it.status !== 'done' ? ' · kaydedince dizi “Bitti” olur' : ''}` : 'Bölüm sayılarını girersen dizinin yüzde kaçını bitirdiğin görünür.')}
    ${again.length > 0 && html`<div class="field small muted">↺ Bu bölümü daha önce izledin (${F.shortDate(before.seen.get(again[0]).start)}). Tekrar izleme olarak kaydedilir.</div>`}
  </div>`;
}

function ActivityEditor({ typeId, id, templateId, placeId, closeAll, initValues, startAt, presetDur }) {
  useStore();
  const type = Store.get('types', typeId);
  const existing = Store.get('activities', id);
  const [s, setS] = useState(() => {
    const src = existing || Store.get('activities', templateId);
    const now = startAt || Date.now();
    if (existing) return { ...existing, values: { ...(existing.values || {}) }, cost: existing.cost ? { ...existing.cost, catId: M.resolve(existing.cost, !!existing.cost.income) } : null, ticket: existing.ticket ? { ...existing.ticket } : null, hasEnd: !!existing.end };
    const base = { typeId, title: '', start: now, end: null, hasEnd: false, values: { ...(initValues || {}) }, note: '', placeId: placeId || null, cost: null, ticket: null };
    // Süreyle girilen türlerde (uyku) yeni kayıt "şimdi bitti" varsayılır.
    if (type && type.durationInput && (presetDur || type.defaultDur) && !src) Object.assign(base, { start: now - (presetDur || type.defaultDur) * 60000, end: now, hasEnd: true });
    if (src) {
      const d = src.end ? src.end - src.start : 0;
      // Tekrar: aynı süreyle, şimdi bitmiş gibi.
      Object.assign(base, { title: src.title || '', values: { ...(src.values || {}) }, placeId: placeId || src.placeId || null, cost: src.cost ? { ...src.cost } : null });
      // Tekrarla: aynı güzergâh, aynı rota.
      if (src.route) base.route = src.route;
      if (d > 0) Object.assign(base, { start: now - d, end: now, hasEnd: true });
    }
    // Arşivden seçilen alanlar (fırça, başlık, okunan kitap) son kayıttan gelir; öğe bittiyse gelmez.
    if (type) for (const f of type.fields || []) if (f.kind === 'item' && !base.values[f.id]) {
      const last = Store.list('activities').filter((a) => a.typeId === typeId && !a.approx && a.values && a.values[f.id]).sort((a, b) => b.start - a.start)[0];
      const it = last && Store.get('items', last.values[f.id]);
      if (it && it.status !== 'done') base.values[f.id] = it.id;
      // Kitap (v0.41): son okunan bittiyse ya da hiç okuma yoksa, "Okuyorum" durumundaki en son kitap gelir.
      if (!base.values[f.id] && !src && (f.itemTypes || []).includes('i_book')) {
        const cur = Store.list('items').filter((i) => i.typeId === 'i_book' && i.status === 'active').sort((a, b) => (b.startedAt || b.createdAt || 0) - (a.startedAt || a.createdAt || 0))[0];
        if (cur) base.values[f.id] = cur.id;
      }
      // Hiç kayıt yoksa: tek kullanılan şeyin (krampon) kullanımdaki olanı gelir.
      if (!base.values[f.id] && !src) {
        const act = Store.list('items').filter((i) => (f.itemTypes || []).includes(i.typeId) && i.status === 'active' && Store.get('types', i.typeId)?.single);
        if (act.length === 1) base.values[f.id] = act[0].id;
      }
    }
    if (type && type.episodes && base.values[type.episodes[0]] && (typeof base.values.episode !== 'number' || src)) base.values = nextEpValues(type, base.values);
    // Hep aynı yerde, aynı ücretle yapılanlar (halısaha): yer ve ücret son kayıttan gelir.
    if (type && type.repeatLast && !src) {
      const last = Store.list('activities').filter((a) => a.typeId === typeId && !Q.planned(a)).sort((a, b) => b.start - a.start)[0];
      if (last) {
        if (!base.placeId && last.placeId && Store.get('places', last.placeId)) base.placeId = last.placeId;
        if (last.cost && last.cost.amount > 0) base.cost = { amount: last.cost.amount, income: !!last.cost.income, catId: last.cost.catId || M.typeCat(type), accountId: last.cost.accountId || lastAccount() };
      }
    }
    if (type && type.transport && !src && !base.values.from) {
      const prev = Store.list('activities').filter((a) => !a.approx && a.start <= base.start && (a.placeId || (a.values && a.values.to))).sort((a, b) => b.start - a.start)[0];
      const pid = prev && (prev.values && prev.values.to && Store.get('types', prev.typeId)?.transport ? prev.values.to : prev.placeId);
      if (pid && Store.get('places', pid)) base.values.from = pid;
    }
    // Kalıcı alanlar (boy): son girilen değer kendiliğinden gelir.
    if (type && type.sticky && !src) for (const k of type.sticky) if (base.values[k] == null) {
      const last = Store.list('activities').filter((a) => a.typeId === typeId && a.values && a.values[k] != null).sort((a, b) => b.start - a.start)[0];
      if (last) base.values[k] = last.values[k];
    }
    if (type && type.defaultVals && !src) for (const [k, v] of Object.entries(type.defaultVals)) if (base.values[k] == null) base.values[k] = v;
    if (type && type.placeBy && !src) {
      const last = Store.list('activities').filter((a) => a.typeId === typeId && a.values && a.values[type.placeBy]).sort((a, b) => b.start - a.start)[0];
      if (last && !base.values[type.placeBy]) base.values[type.placeBy] = last.values[type.placeBy];
      if (!base.placeId && base.values[type.placeBy]) base.placeId = type.homeUnless && base.values[type.placeBy] !== type.homeUnless[1] ? homeId() : lastPlaceFor(typeId, type.placeBy, base.values[type.placeBy]);
    }
    // Ev rutinleri (uyku, duş…): yer, Ayarlar › Ev'de seçilen ev olarak gelir (değiştirilebilir). Tıraşta yalnız "Evde" iken.
    if (type && type.atHome && !src && !base.placeId && (!type.homeIf || base.values[type.homeIf[0]] === type.homeIf[1]) && (!type.homeUnless || base.values[type.homeUnless[0]] !== type.homeUnless[1])) base.placeId = homeId();
    // Tiyatro: satın alma yeri ve tarihi her zaman sorulur; tarih, gösteri geçmişteyse gösteri günü.
    if (type && type.ticketAlways && !base.ticket) base.ticket = { boughtAt: Math.min(Date.now(), base.start), seller: '', seat: '', code: '' };
    // Seçime bağlı gider kategorisi (tıraşta Sakal → Sakal Tıraşı) baştan doğru gelir.
    if (!base.cost && type && type.usesCost) base.cost = { amount: null, income: false, catId: (type.catBy && M.byPath(false, type.catBy[1][base.values[type.catBy[0]]] || (base.values[type.catBy[0]] && type.costUnless ? type.catBy[2] : null))) || M.typeCat(type), accountId: lastAccount() };
    if (base.cost && !base.cost.catId) base.cost.catId = M.resolve(base.cost, !!base.cost.income);
    return base;
  });
  if (!type) return html`<${Sheet} title="Aktivite"><${Empty} title="Tür bulunamadı">Bu tür silinmiş olabilir.<//><//>`;
  const up = (patch) => setS((x) => ({ ...x, ...patch }));
  const setVal = (fid, v) => setS((x) => {
    const n = { ...x, values: { ...x.values, [fid]: v } };
    // Evde/Berberde gibi seçim değişince yer, o seçimle son kullanılan yerden gelir.
    if (type.placeBy === fid && !existing) n.placeId = type.homeUnless && type.homeUnless[0] === fid && v !== type.homeUnless[1] ? homeId() // v0.44.1 Film: sinema dışında Ev
      : lastPlaceFor(typeId, fid, v) || (type.atHome && type.homeIf && type.homeIf[0] === fid && v === type.homeIf[1] ? homeId() : null);
    // Branşa göre gider kategorisi (futbol → Futbol Maç Bileti).
    if (type.catBy && fid === type.catBy[0] && x.cost && !x.cost.income) n.cost = { ...x.cost, catId: M.byPath(false, type.catBy[1][v] || type.catBy[2]) || x.cost.catId };
    // Film: sinemada ücret "Sinema Bileti", evde/platformda "Eğlence".
    if (type.ticketIf && !type.catBy && fid === type.ticketIf[0] && x.cost && !x.cost.income) n.cost = { ...x.cost, catId: v === type.ticketIf[1] ? M.typeCat(type) : M.byPath(false, ['Eğlence']) || x.cost.catId };
    // Halısaha: iki skor da girilince sonuç kendiliğinden seçilir (değiştirilebilir).
    if (type.scorePair && type.scorePair.includes(fid)) {
      const us = n.values[type.scorePair[0]], them = n.values[type.scorePair[1]];
      const opts = ((type.fields || []).find((f) => f.id === 'result') || {}).options || [];
      const r = typeof us === 'number' && typeof them === 'number' ? (us > them ? 'Galibiyet' : us < them ? 'Mağlubiyet' : 'Beraberlik') : null;
      if (r && opts.includes(r)) n.values.result = r; // basketbolda beraberlik yok
    }
    if (type.episodes && fid === type.episodes[0] && v) n.values = nextEpValues(type, n.values, existing && existing.id);
    // v0.42: sezon değişince bölüm, o sezonun izlenmemiş ilk bölümü olur.
    if (type.episodes && fid === type.episodes[1] && v && v !== x.values[fid]) {
      const it = Store.get('items', n.values[type.episodes[0]]);
      if (it) { const pr = Q.series(it, existing && existing.id), tot = (it.seasons || [])[v - 1] || 0; let e = 1; while (pr.seen.has(v + ':' + e) && (!tot || e < tot)) e++; n.values.episode = e; }
    }
    // Art arda birkaç bölüm: süre bölüm sayısıyla orantılı büyür.
    if (type.episodes && fid === type.episodes[3] && x.hasEnd && x.end > x.start && v > 0) {
      const prev = x.values[fid] > 0 ? x.values[fid] : 1;
      n.end = x.start + Math.round((x.end - x.start) / prev / 60000) * v * 60000;
    }
    return n;
  });
  const setCost = (patch) => setS((x) => ({ ...x, cost: { ...(x.cost || { amount: null, income: false, catId: M.typeCat(type), accountId: lastAccount() }), ...patch } }));
  const setTicket = (patch) => setS((x) => ({ ...x, ticket: { ...(x.ticket || { boughtAt: Date.now(), seller: '', seat: '', code: '' }), ...patch } }));
  const place = Store.get('places', s.placeId);
  // Sıralı numaralanan dizide sezon sorulmaz.
  const epItem = type.episodes && Store.get('items', s.values[type.episodes[0]]);
  // Yemek: "Nasıl" (Ev yapımı / Dışarıdan / Sipariş) yalnız yer Ev iken (yer boşsa da Ev sayılır).
  const atHomeNow = !s.placeId || s.placeId === homeId();
  // Ev yapımı yemekte puan sorulmaz (yalnız yer Ev iken; başka yerde puan açık).
  const homeHidden = (f) => (f.atHomeOnly && !atHomeNow) || (f.notHomeMade && type.homeSrc && atHomeNow && s.values[type.homeSrc[0]] === type.homeSrc[1]);
  // v0.42.1 (Ahmet): "Kaç bölüm" sorulmaz (her kayıt 1 bölüm); eski çok bölümlü kayıt düzenlenirken görünür.
  // keepOld: gizlenen alan eski kayıtta doluysa görünür kalır (veri kaybolmasın).
  const keptOld = (f) => !!(f.keepOld && existing && existing.values && existing.values[f.id] != null && existing.values[f.id] !== '');
  const shownFields = (type.fields || []).filter((f) => !(type.episodes && f.id === type.episodes[1] && isFlat(epItem)) && !(type.episodes && f.id === type.episodes[3] && !(existing && existing.values && existing.values[f.id] > 1)) && (fieldShown(f, s.values) || keptOld(f)) && !homeHidden(f) && !f.sub && !(f.oldOnly && !(existing && existing.values && existing.values[f.id] != null))); // oldOnly: yalnız eski kayıtta değer varsa görünür
  // v0.42: sezon/bölüm seçim listesi; sayıları bilinmiyorsa eskisi gibi elle yazılır.
  const epField = (f) => {
    if (!type.episodes || !epItem || (f.id !== type.episodes[1] && f.id !== type.episodes[2])) return f;
    const pr = Q.series(epItem, existing && existing.id), flat = isFlat(epItem);
    const cur = s.values[f.id];
    if (f.id === type.episodes[1]) {
      const n = Math.max((epItem.seasons || []).length, typeof cur === 'number' ? cur : 0);
      if (!(epItem.seasons || []).length) return f;
      return { ...f, numOpts: Array.from({ length: n }, (_, i) => { const x = pr.seasons.find((y) => y.n === i + 1); return [i + 1, `${x && x.total && x.watched >= x.total ? '✅ ' : ''}${i + 1}. sezon`]; }) };
    }
    const sn = flat ? 0 : s.values[type.episodes[1]] || 1;
    const total = flat ? (epItem.values || {}).episodes : (epItem.seasons || [])[sn - 1];
    if (!(total > 0)) return f;
    const n = Math.max(total, typeof cur === 'number' ? cur : 0);
    return { ...f, numOpts: Array.from({ length: n }, (_, i) => [i + 1, `${pr.seen.has(sn + ':' + (i + 1)) ? '✅ ' : ''}${i + 1}. bölüm`]) };
  };
  // v0.52: alışverişte satın alınmış film (arşivde satın alma bilgisi var) izlenince Ödeme ve ücret sorulmaz.
  const ownedIt = type.ownedFree && Store.get('items', s.values[type.ownedFree]);
  const owned = !!(ownedIt && ownedIt.buy) && !(existing && existing.cost && existing.cost.amount > 0);
  // v0.54 (Ahmet): internetten alışverişte süre/bitiş yok, tek tarih ve saat.
  const noDur = !!(type.durHideIf && s.values[type.durHideIf[0]] === type.durHideIf[1]);
  const isPlanned = s.start > Date.now() + 60000;
  // Ücret bazı türlerde bir seçime bağlı (ör. tıraşta sadece "Berberde").
  const showCost = type.usesCost && !owned && (!type.costIf || s.values[type.costIf[0]] === type.costIf[1])
    && (!type.homeSrc || !atHomeNow || s.values[type.homeSrc[0]] !== type.homeSrc[1]) // Yemek: Ev yapımında ücret yok
    && (!type.costHideIf || !type.costHideIf[1].includes(s.values[type.costHideIf[0]]) || !!(existing && existing.cost && existing.cost.amount > 0)) // eski ücret kaybolmasın; v0.44.1 Film: TV/YouTube'da ücret yok
    && (!type.costUnless || s.values[type.costUnless[0]] !== type.costUnless[1] || !shownFields.some((f) => f.id === type.costUnless[0])); // v0.44 Film: Abonelikte ücret yok
  // Film: yer ve bilet yalnızca "Sinema" seçilince.
  const showPlace = (type.usesPlace || type.atHome) && (!type.placeIf || s.values[type.placeIf[0]] === type.placeIf[1]);
  // v0.47.3: uçak bileti: kapı, uçuş, bilet no; satın alma yeri hazır liste + daha önce yazılanlar.
  const isFlight = !!(type.flightIf && s.values[type.flightIf[0]] === type.flightIf[1]);
  const sellers = type.tripTitle && TRIP_SELLERS[s.values.by];
  const showTicket = type.usesTicket && (!type.ticketIf || s.values[type.ticketIf[0]] === type.ticketIf[1]) && (!type.ticketUnless || s.values[type.ticketUnless[0]] !== type.ticketUnless[1]);
  // Bitiş saati seçilirse süre ondan hesaplanır (başlangıçtan önceyse ertesi gün sayılır).
  // Gün ayrıca seçilebildiği için: saat değişince bitişin kendi günü korunur (yoksa başlangıç günü).
  const setEndTime = (hm, full) => {
    if (!/^\d\d:\d\d$/.test(hm)) return;
    setS((x) => {
      if (full && x.hasEnd && x.end > x.start && dayKey(x.end) !== dayKey(x.start)) return { ...x, hasEnd: true, end: full };
      const d = new Date(x.start); const [h, m] = hm.split(':').map(Number); d.setHours(h, m, 0, 0);
      let e = d.getTime(); if (e <= x.start) e += 86400000;
      return { ...x, hasEnd: true, end: e };
    });
  };
  // Süre modunda başlangıç değişince süre korunur, bitiş kayar.
  const setStart = (t) => setS((x) => (type.durationInput && x.hasEnd && x.end > x.start ? { ...x, start: t, end: t + (x.end - x.start) } : { ...x, start: t }));

  function save() {
    const values = {};
    for (const [k, v] of Object.entries(s.values)) if (v !== null && v !== undefined && v !== '' && !((type.fields || []).some((f) => f.id === k && ((!fieldShown(f, s.values) && !keptOld(f)) || homeHidden(f))))) values[k] = v;
    // Mekân puanı yalnız Ev dışındaki bir mekân seçiliyken saklanır.
    if (!(showPlace && placeRatable(place))) delete values.placeRate;
    const rec = {
      id: existing ? existing.id : undefined,
      typeId, title: (s.title || '').trim(), start: s.start,
      end: type.usesDuration && !noDur && s.hasEnd && s.end > s.start ? s.end : null, // süre modunda end = start + süre
      values, note: s.note || '',
      placeId: showPlace ? s.placeId || null : null,
      cost: showCost && s.cost && s.cost.amount > 0 ? { amount: s.cost.amount, income: !!s.cost.income, catId: s.cost.catId || M.other(!!s.cost.income), category: M.path(s.cost.catId), accountId: s.cost.accountId || null } : null,
      route: (type.transport && s.route && routeFits(s.route, values)) || (type.tripTitle && s.route && tripMove(values) && tripMove(values).draw && routeFits(s.route, tripMove(values))) ? s.route : null,
      ticket: showTicket && s.ticket ? { boughtAt: s.ticket.boughtAt || Date.now(), seller: (s.ticket.seller || '').trim(), seat: (s.ticket.seat || '').trim(), code: (s.ticket.code || '').trim(), ...Object.fromEntries(TICKET_KEYS.map((x) => x[0]).map((k) => [k, (s.ticket[k] || '').trim()]).filter((x) => x[1])) } : null,
      createdAt: existing ? existing.createdAt || Date.now() : Date.now(),
    };
    if (clashBlock(rec)) return;
    const lines = type.buyItems && Array.isArray(rec.values.products) ? rec.values.products : [];
    // v0.55: gider ürün cinsine göre kategori kategori bölünür.
    if (rec.cost && !rec.cost.income && lines.length) { const sp = prodSplit(lines, rec.cost.amount, rec.cost.catId); if (sp && sp.length > 1) rec.cost.split = sp.map((p) => ({ ...p, category: M.path(p.catId) })); }
    if (lines.length) rememberProdCats(lines);
    // v0.88.8 (Ahmet: 'ayakkabı aldığımda otomatik oluşturmuyor mu'): Gardırop'a / Ev eşyalarına giden ürün, kaydedince o bölümde kendi kaydıyla oluşur (sonra renk, desen, oda… eklenir).
    for (const l of lines) if (!l.itemId && !l.draft && !l.typeId && (l.dest === 'wear' || l.dest === 'durable')) {
      const wk = l.dest === 'wear' ? wearKindOf(l) : null, cleat = wk && /^Futbol Ayakkabısı/.test(wk); // v0.88.9: futbol ayakkabısı krampon olarak (Futbol'da seçilir)
      const tid = cleat ? 'i_cleats' : l.dest === 'wear' ? 'i_clothes' : 'i_home'; if (!Store.get('types', tid)) continue;
      const kind = capTR(l.kind), title = l.model ? [l.brand, l.model].filter(Boolean).join(' ') : [kind, l.brand].filter(Boolean).join(' ') || 'Adsız';
      const hk = Object.keys(HOME_CAT_KIND).find((x) => pNorm(x) === pNorm(l.kind));
      const vals = cleat ? { brand: l.brand, model: l.model, kind: /Çim/.test(wk) ? 'Çim Saha' : 'Halı Saha' } : tid === 'i_clothes' ? { kind: wk, brand: l.brand, model: l.model } : { kind: hk && HOME_CAT_KIND[hk], brand: l.brand, model: l.model };
      l.draft = { typeId: tid, title, status: 'active', ...(cleat ? { startedAt: rec.start } : {}), values: Object.fromEntries(Object.entries(vals).filter((x) => x[1])), note: '' };
      l.typeId = tid; l.title = title;
    }
    const aid = Store.save('activities', rec);
    // v0.52/v0.55 Alışveriş: arşive giden ürünler (fırça, krampon, kitap, film…) bilgileriyle arşive yazılır; satın alma bu alışverişe bağlı, kendi ücreti yok.
    const drafts = lines.filter((l) => l.draft && !l.itemId);
    if (drafts.length) {
      const seller = rec.values.where === 'İnternetten' ? rec.values.site || '' : (place && place.name) || '';
      const ids = {};
      for (const l of drafts) { const d = l.draft; ids[l.id] = Store.save('items', { ...d, buy: { amount: null, paid: l.price > 0 ? l.price : null, date: rec.start, seller, catId: l.catId || (d.buy && d.buy.catId), category: M.path(l.catId || (d.buy && d.buy.catId)), accountId: null, shopId: aid },
        finishedAt: d.status === 'done' ? rec.start : d.finishedAt || null }); }
      const products = lines.map((l) => (ids[l.id] ? (({ draft, ...r }) => ({ ...r, itemId: ids[l.id] }))(l) : l));
      Store.save('activities', { ...rec, id: aid, values: { ...rec.values, products, bought: [...(rec.values.bought || []), ...Object.values(ids)] } });
    }
    if (rec.cost && rec.cost.accountId) touchAccount(rec.cost.accountId);
    // Arşivden seçilen öğe "Sırada" ise artık "Devam ediyor" olur.
    if (!Q.planned(rec)) for (const f of type.fields || []) {
      const it = f.kind === 'item' && Store.get('items', values[f.id]);
      if (it && (it.status || 'queue') === 'queue') Store.save('items', { ...it, status: 'active', startedAt: it.startedAt || rec.start });
      // Değiştirilen şeylerde (diş fırçası, başlık) yenisi seçilince eskisi "Bitti" olur.
      const it2 = it && Store.get('types', it.typeId);
      if (it2 && (it2.replaceDays || it2.single)) for (const o of Store.list('items')) if (o.typeId === it.typeId && o.id !== it.id && o.status === 'active') Store.save('items', { ...o, status: 'done', finishedAt: rec.start });
    }
    // Kitap: okunan sayfalar sayfa sayısına ulaşınca kitap "Bitti" olur.
    if (type.progress && !Q.planned(rec)) {
      const it = Store.get('items', values[type.progress[0]]);
      if (it && it.status !== 'done') {
        const pr = Q.progress(it);
        if (pr.pct === 100) { Store.save('items', { ...it, status: 'done', finishedAt: rec.end || rec.start }); setTimeout(() => toast(`“${it.title}” bitti 🎉`), 400); }
      }
    }
    // Dizi: bütün bölümler izlenince "Bitti"; yeni sezon eklenip izlenmeye devam edilirse yeniden "Devam ediyor".
    if (type.episodes && !Q.planned(rec)) {
      const it = Store.get('items', values[type.episodes[0]]);
      if (it) {
        const pr = Q.series(it);
        if (pr.pct === 100 && it.status !== 'done') { Store.save('items', { ...it, status: 'done', finishedAt: rec.end || rec.start }); setTimeout(() => toast(`“${it.title}” bitti 🎉`), 400); }
        else if (pr.pct !== null && pr.pct < 100 && it.status === 'done') Store.save('items', { ...it, status: 'active', finishedAt: null });
      }
    }
    Store.save('types', { ...type, lastUsed: Date.now() });
    if (rec.placeId && place) Store.save('places', { ...place, lastUsed: Date.now() });
    toast(existing ? 'Güncellendi' : rec.start > Date.now() + 60000 ? 'Planlandı' : 'Kaydedildi');
    if (closeAll) Nav.popAll(); else Nav.pop();
  }

  return html`<${Sheet} title=${existing ? 'Düzenle' : type.name} left=${closeAll ? html`<${Back} />` : undefined}
      right=${html`<button class="linkbtn" onClick=${save}>Kaydet</button>`}>
    <div class="hero" style=${{ marginBottom: '12px' }}>
      <${Badge} emoji=${type.emoji} color=${type.color} size="lg" />
      <input class="in" id="act-title" style=${{ textAlign: 'left', fontSize: '19px', fontWeight: 700 }} placeholder=${type.name + ' (başlık isteğe bağlı)'}
        value=${s.title} onInput=${(e) => up({ title: e.target.value })} />
    </div>

    <div class="section-h">Zaman</div>
    <div class="group">
      <div class="field"><label for="act-start-d">${noDur ? 'Tarih ve saat' : 'Başlangıç'}</label><div class="ctl">
        <${DateTimeInput} id="act-start" value=${s.start} onChange=${(t) => setStart(t)} /></div></div>
      ${type.usesDuration && !noDur && type.durationInput && html`
        <div class="field"><label>Süre</label><div class="ctl"><${DurationInput} id="act-dur" sec=${!!type.durSec} value=${s.hasEnd && s.end > s.start ? (type.durSec ? Math.round((s.end - s.start) / 1000) / 60 : Math.round((s.end - s.start) / 60000)) : null}
          onChange=${(m) => up(m ? { hasEnd: true, end: s.start + Math.round(m * 60000) } : { hasEnd: false, end: null })} /></div></div>
        <div class="field"><div class="chips">${(type.quick || QUICK.map((q) => q[1])).map((m) => html`<button class=${'chip' + (s.hasEnd && s.end - s.start === m * 60000 ? ' on' : '')} onClick=${() => up({ hasEnd: true, end: s.start + m * 60000 })}>${F.dur(m)}</button>`)}</div></div>
        <div class="field"><label for="act-end-d">Bitiş</label><div class="ctl">
          <${DateTimeInput} id="act-end" tId="act-endtime" value=${s.hasEnd && s.end ? s.end : null} onChange=${(t, k) => (k === 'time' ? setEndTime(F.time(t), t) : setS((x) => ({ ...x, hasEnd: true, end: t })))} /></div></div>
        ${s.hasEnd && s.end <= s.start && html`<p class="note expense" id="act-endwarn">Bitiş, başlangıçtan önce olamaz.</p>`}`}
      ${type.usesDuration && !noDur && !type.durationInput && html`
        <div class="field"><label for="act-hasend">Bitiş saati</label><div class="ctl">
          <input id="act-hasend" type="checkbox" checked=${s.hasEnd} onChange=${(e) => up({ hasEnd: e.target.checked, end: s.end || s.start + 3600000 })} /></div></div>
        ${s.hasEnd && html`<div class="field"><label for="act-end-d">Bitiş</label><div class="ctl">
          <${DateTimeInput} id="act-end" value=${s.end || s.start} onChange=${(t) => up({ end: t })} /></div></div>`}
        ${s.hasEnd && s.end > s.start && html`<div class="field"><span class="lbl">Süre</span><div class="ctl num">${F.dur((s.end - s.start) / 60000)}</div></div>`}
        <div class="field"><div class="chips">${QUICK.map(([l, m]) => html`<button class="chip" onClick=${() => up({ hasEnd: true, end: s.start + m * 60000 })}>${l}</button>`)}</div></div>`}
    </div>
    ${isPlanned && html`<p class="note">📅 İleri bir tarih: bu kayıt <b>planlı</b> olarak "Yaklaşanlar"da durur, zamanı gelince yapılmış sayılır.</p>`}

    ${shownFields.length > 0 && html`
      <div class="section-h">Bilgiler</div>
      <div class="group">${shownFields.filter((f) => !shownFields.some((g) => g.pair === f.id) && !(owned && type.costUnless && f.id === type.costUnless[0])).map((f) => f.pair ? html`<${PairInput} key=${f.id} f=${f} g=${shownFields.find((x) => x.id === f.pair)} values=${s.values} setVal=${setVal} typeId=${typeId} />` : html`${type.episodes && f.kind === 'rating' && html`<${SeriesAvgRow} it=${epItem} f=${f} exceptId=${existing && existing.id} />`}<${FieldInput} key=${f.id} f=${epField(f)} typeId=${typeId} values=${s.values} setVal=${setVal} type=${type} value=${s.values[f.id]} onChange=${(v) => setVal(f.id, v)} />`)}</div>`}
    ${type.tripTitle && tripMove(s.values) && tripMove(s.values).draw && html`<${RouteSection} values=${tripMove(s.values)} route=${s.route} onRoute=${(r) => setS((x) => ({ ...x, route: r }))} />`}
    ${type.tripTitle && TRIP_HUBS[s.values.by] && !TRIP_HUBS[s.values.by][3] && (() => { const h = TRIP_HUBS[s.values.by], f = Store.get('places', s.values[h[0]]), to = Store.get('places', s.values[h[1]]), veh = vehicleOf(s.values.by);
      return hasLoc(f) && hasLoc(to) && f.id !== to.id && html`<div id="flight-map" style=${{ marginTop: '10px' }}><${RouteMini} pts=${[[f.lat, f.lon], [to.lat, to.lon]]} color=${veh[2]} dash=${veh[3]} /></div>`; })()}
    ${type.tripTitle && (() => { const tk = tripKm(s.values, s.route); return tk && !tk.road && html`<p class="note" id="trip-km">📏 Kuş uçuşu ${F.num(tk.km)} km (${tk.how})</p>`; })()}
    ${typeId === 'intimacy' && html`<div class="group" id="risk-row" style=${{ marginTop: '10px' }}><div class="field"><span class="lbl">Gebelik riski</span><div class="ctl"><b id="risk-val">${Cycle.riskAt(s.start) || '–'}</b></div></div></div>
      <p class="note">${Cycle.has() ? '🌸 Eşinin adet takviminden kendiliğinden hesaplanır (Arşiv › Cinsel aktivite).' : html`Eşinin adet takvimi girilince kendiliğinden hesaplanır. <button class="linkbtn" id="risk-cycle" onClick=${() => Nav.push(CycleScreen)}>Adet takvimini aç</button>`}</p>`}
    ${type.transport && html`<${RouteSection} values=${s.values} route=${s.route}
      onRoute=${(r) => setS((x) => ({ ...x, route: r, values: r && r.km > 0 ? { ...x.values, km: r.km } : x.values }))} />`}
    ${type.episodes && html`<${EpisodeProgress} type=${type} values=${s.values} exceptId=${existing && existing.id} start=${s.start} />`}
    ${type.measure && bmiOf(s.values.weight, s.values.height) && html`<div class="group" id="bmi-card" style=${{ marginTop: '10px' }}><div class="field"><span class="lbl">Vücut kitle endeksi</span><div class="ctl"><b class="num">${F.num(bmiOf(s.values.weight, s.values.height))}</b> <span class="muted small">${bmiLabel(bmiOf(s.values.weight, s.values.height))}</span></div></div></div>`}
    ${type.measure && html`<p class="note">Hangisini ölçtüysen onu doldur, diğerlerini boş bırak. Boy son ölçümden gelir.</p>`}
    ${owned && html`<p class="note" id="film-owned">🛍️ Bu filmi ${ownedIt.buy.date ? F.shortDate(ownedIt.buy.date) + ' tarihinde ' : ''}satın aldın; ücret tekrar sorulmaz.</p>`}
    ${type.buyItems && html`<${ProductLines} type=${type} lines=${s.values.products || []} exceptId=${existing && existing.id}
      onChange=${(lines) => setS((x) => { const sum = prodSum(lines), prevSum = prodSum(x.values.products);
        // Tutar ürünlerin toplamı; elle değiştirildiyse (toplamdan farklıysa) dokunulmaz.
        const auto = !x.cost || !(x.cost.amount > 0) || Math.abs(x.cost.amount - prevSum) < 0.005;
        const big = prodSplit(lines, sum, null); const cat = big && big[0] && big[0].catId;
        const cost = auto && sum > 0 ? { ...(x.cost || { income: false, accountId: lastAccount() }), amount: sum, catId: (x.cost && x.cost.catTouched) ? x.cost.catId : cat || (x.cost && x.cost.catId) || M.typeCat(type) } : x.cost;
        return { ...x, cost, values: { ...x.values, products: lines } }; })} />`}
    ${type.buyItems && (s.values.bought || []).filter((x) => Store.get('items', x) && !(s.values.products || []).some((l) => l.itemId === x)).length > 0 && html`<div class="group" style=${{ marginTop: '8px' }}>${(s.values.bought || []).filter((x) => Store.get('items', x) && !(s.values.products || []).some((l) => l.itemId === x)).map((id) => html`<${ItemRow} it=${Store.get('items', id)} />`)}</div>`}
    ${type.progress && html`<${ReadProgress} itemId=${s.values[type.progress[0]]} add=${s.values[type.progress[1]]} exceptId=${existing && existing.id} />`}

    ${showCost && html`
      <div class="section-h">Ücret</div>
      <div class="group">
        <div class="field"><label for="act-amount">Tutar</label><div class="ctl">
          <${NumInput} id="act-amount" value=${s.cost && s.cost.amount} onChange=${(v) => setCost({ amount: v })} /><span class="unit">₺</span></div></div>
        <div class="field"><${Seg} value=${s.cost && s.cost.income ? 'in' : 'out'} options=${[['out', 'Gider'], ['in', 'Gelir']]}
          onChange=${(v) => setCost({ income: v === 'in', catId: v === 'in' ? M.other(true) : M.typeCat(type) })} /></div>
        <div class="field"><label for="act-cat">Kategori</label><div class="ctl">
          <${CatButton} id="act-cat" income=${!!(s.cost && s.cost.income)} value=${s.cost && s.cost.catId} onChange=${(v) => setCost({ catId: v, catTouched: true })} /></div></div>
        <div class="field"><label for="act-acc">Hesap</label><div class="ctl">
          <${AccountSelect} id="act-acc" value=${s.cost && s.cost.accountId} onChange=${(v) => setCost({ accountId: v })} /></div></div>
      </div>`}

    ${showTicket && html`
      <div class="section-h">${type.ticketAlways ? 'Bilet ve satın alma' : 'Bilet'}</div>
      <div class="group">
        ${!type.ticketAlways && html`<div class="field"><label for="act-ticket">Önceden bilet aldım</label><div class="ctl">
          <input id="act-ticket" type="checkbox" checked=${!!s.ticket} onChange=${(e) => (e.target.checked ? setTicket({}) : up({ ticket: null }))} /></div></div>`}
        ${s.ticket && html`
          <div class="field"><label for="tk-date">Satın alma tarihi</label><div class="ctl">
            <input class="in" id="tk-date" type="datetime-local" value=${toLocalInput(s.ticket.boughtAt)} onInput=${(e) => setTicket({ boughtAt: fromLocalInput(e.target.value) })} onChange=${(e) => setTicket({ boughtAt: fromLocalInput(e.target.value) })} /></div></div>
          ${sellers ? html`<${FieldInput} f=${{ id: 'seller', name: 'Satın alma yeri', kind: 'text', suggest: flightSellers(s.values.by) }} value=${s.ticket.seller} onChange=${(v) => setTicket({ seller: v })} />`
            : html`<div class="field"><label for="tk-seller">Satın alma yeri</label><div class="ctl"><input class="in" id="tk-seller" placeholder="Biletix, gişe, uygulama…" value=${s.ticket.seller} onInput=${(e) => setTicket({ seller: e.target.value })} /></div></div>`}
          ${(type.tripTitle && TICKET_EXTRA[s.values.by] || []).map(([k, l, ph]) => html`<div class="field"><label for=${'tk-' + k.toLowerCase()}>${l}</label><div class="ctl"><input class="in" id=${'tk-' + k.toLowerCase()} placeholder=${ph} value=${s.ticket[k] || ''} onInput=${(e) => setTicket({ [k]: e.target.value })} /></div></div>`)}
          <div class="field"><label for="tk-seat">Koltuk${sellers ? ' no' : ''}</label><div class="ctl"><input class="in" id="tk-seat" placeholder="ör. F12" value=${s.ticket.seat} onInput=${(e) => setTicket({ seat: e.target.value })} /></div></div>
          <div class="field"><label for="tk-code">${isFlight || (type.tripTitle && TRAINS.includes(s.values.by)) ? 'PNR no' : 'Bilet / PNR no'}</label><div class="ctl"><input class="in" id="tk-code" value=${s.ticket.code} onInput=${(e) => setTicket({ code: e.target.value })} /></div></div>`}
      </div>
      ${s.ticket && type.usesCost && html`<p class="note">Ücret, Para sekmesine bileti aldığın gün yazılır.</p>`}`}

    ${showPlace && html`
      <div class="section-h">${type.placeLabel || 'Yer'}</div>
      <div class="group">
        <button class="row tap" onClick=${() => Nav.push(PlacePicker, { value: s.placeId, onPick: (pid) => up({ placeId: pid }) })}>
          <span class="badge sm" style=${{ '--c': '#c2413a' }}>${placeEmoji(place) || '📍'}</span>
          <div class="main" id="act-place">${place ? html`<div class="title">${place.name}</div><div class="sub">${[place.id === homeId() ? 'Ev' : null, place.city].filter(Boolean).join(' · ')}</div>` : html`<div class="title">Yer seç</div><div class="sub">${type.atHome && !homeId() ? 'Ayarlar › Ev\'de evini seçersen kendiliğinden gelir' : 'Kayıtlı yerlerden seç veya yenisini yaz'}</div>`}</div>
          <span class="chev"><${Icon} name="right" size=${18} /></span>
        </button>
        ${placeRatable(place) && html`<${PlaceRateRow} value=${s.values.placeRate} onChange=${(v) => setVal('placeRate', v)} />`}
        ${place && html`<button class="row tap" onClick=${() => up({ placeId: null })}><span class="expense small" style=${{ fontWeight: 600 }}>Mekânı kaldır</span></button>`}
      </div>
      ${placeRatable(place) && html`<${PlaceRating} place=${place} exceptId=${existing && existing.id} />`}`}

    <div class="section-h">Not</div>
    <div class="group"><div class="field stack"><textarea class="in" id="act-note" placeholder="Not ekle" value=${s.note} onInput=${(e) => up({ note: e.target.value })}></textarea></div></div>

    <div style=${{ marginTop: '20px' }}><button class="btn primary block" onClick=${save}>Kaydet</button></div>
  <//>`;
}

/** Mekânın ortalama puanı: o mekânda daha önce verilen puanlar (halısaha, berber, restoran). Ör. 4.5/5 ⭐ (2). */
function placeRatingOf(placeId, exceptId) {
  const rs = Store.list('activities').filter((a) => a.placeId === placeId && a.id !== exceptId && !Q.planned(a)).map((a) => {
    const r = a.values && a.values.placeRate; // v0.40: tek ortak alan, her türde
    return r > 0 ? { r, at: a.start } : null;
  }).filter(Boolean).sort((a, b) => b.at - a.at);
  return rs.length ? { avg: Math.round((rs.reduce((x, y) => x + y.r, 0) / rs.length) * 10) / 10, n: rs.length, last: rs[0].r } : null;
}
/** v0.40: Ev dışındaki her mekân için ortak "Mekân puanı" satırı (aktivite, ziyaret, kalış). */
function PlaceRateRow({ value, onChange }) {
  return html`<div class="field"><label>Mekân puanı</label><div class="ctl" id="place-rate"><${Stars} value=${value} onChange=${onChange} /></div></div>`;
}
const placeRatable = (p) => !!(p && p.id !== homeId());
function PlaceRating({ place, exceptId }) {
  const pr = placeRatingOf(place.id, exceptId);
  return html`<p class="note" id="place-rating">📍 ${place.name}: ${pr ? html`<b>${F.num(pr.avg)}/5 ⭐</b> (${pr.n})${pr.n > 1 ? ' · son puanın ' + pr.last : ''}. Yeni puanın ortalamaya eklenir.` : 'henüz puan yok; verdiğin puan bu mekânın ortalaması olur.'}</p>`;
}

/** Hazır listeli metin alanı: dokununca liste açılır, yazdıkça süzülür ("or" → Oral-B), listede olmayan da yazılabilir.
 *  Liste: alanın hazır önerileri + bu türde daha önce yazılanlar. */
function suggestNorm(x) { return String(x || '').toLocaleLowerCase(TR).replace(/[^\p{L}\p{N}]/gu, ''); }
/** Farklı mekânda aynı saatte kayıt varsa kaydı durdurur ve hangisiyle çakıştığını söyler. */
function clashBlock(rec) {
  const c = Q.placeClash(rec);
  if (!c) return false;
  const p = Store.get('places', actPlaceId(c));
  askConfirm(`Bu saatte ${p ? '“' + p.name + '” mekânında' : 'başka bir mekânda'} “${Q.title(c)}” kaydın var (${F.time(c.start)}${c.end ? '–' + F.time(c.end) : ''}). Aynı anda iki yerde olunamaz; saati ya da mekânı düzelt. Kaydedilmedi.`, 'Çakışan kaydı aç', () => Nav.push(ActivityDetail, { id: c.id }));
  return true;
}

/** v0.45: birden fazla isim (tiyatroda oyuncular): yaz, Ekle; önceki kayıtlarda yazılanlar öneride çıkar; × ile silinir. */
function NamesInput({ f, value, onChange, typeId }) {
  const id = 'f-' + f.id, list = Array.isArray(value) ? value : (value ? [String(value)] : []);
  const [q, setQ] = useState(''), [open, setOpen] = useState(false);
  const seen = [];
  if (typeId) for (const a of Store.list('activities')) if (a.typeId === typeId && a.values && Array.isArray(a.values[f.id])) for (const n of a.values[f.id]) if (n && !seen.some((x) => suggestNorm(x) === suggestNorm(n))) seen.push(n);
  const nq = suggestNorm(q);
  const sugg = nq ? seen.filter((o) => suggestNorm(o).includes(nq) && !list.some((x) => suggestNorm(x) === suggestNorm(o))).slice(0, 8) : [];
  const add = (n) => { n = String(n || '').trim(); if (!n) return; if (!list.some((x) => suggestNorm(x) === suggestNorm(n))) onChange([...list, n]); setQ(''); };
  const del = (i) => { const n = list.filter((_, k) => k !== i); onChange(n.length ? n : null); };
  return html`<div class="field"><label for=${id}>${f.name}</label><div class="ctl" style=${{ display: 'flex', gap: '8px' }}>
      <input class="in" id=${id} value=${q} placeholder=${(f.addLabel || 'İsim') + ' adı yaz'} autocomplete="off" enterkeyhint="done"
        onFocus=${() => setOpen(true)} onBlur=${() => setTimeout(() => setOpen(false), 150)} onInput=${(e) => { setQ(e.target.value); setOpen(true); }}
        onKeyDown=${(e) => { if (e.key === 'Enter') { e.preventDefault(); add(q); } }} />
      <button type="button" class="btn small" id=${id + '-add'} onClick=${() => add(q)}>Ekle</button></div></div>
    ${open && sugg.length > 0 && html`<div class="sugg" id=${id + '-list'}>${sugg.map((o) => html`<button class="row tap" onPointerDown=${(e) => e.preventDefault()} onMouseDown=${(e) => e.preventDefault()} onClick=${() => add(o)}><span class="main">${o}</span></button>`)}</div>`}
    ${list.length > 0 && html`<div class="field names" id=${id + '-names'} style=${{ flexWrap: 'wrap', gap: '6px' }}>${list.map((n, i) => html`<span class="chip on" style=${{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>${n}<button type="button" aria-label=${n + ' sil'} style=${{ background: 'none', border: 0, color: 'inherit', fontSize: '15px', padding: 0 }} onClick=${() => del(i)}>×</button></span>`)}</div>`}`;
}

/** v0.49: tahlil sonuçları: her satır değer adı (hazır liste + önceden yazılanlar), sonuç ve birim. Sonuç boş bırakılıp sonradan girilebilir. */
// v0.49.3 (Ahmet): her değer İsim · Sonuç · Birim · Referans aralığı (alt–üst). İlk girilen birim ve referans sonraki tahlillerde kendiliğinden gelir.
/** [{n, u, lo, hi}]: hazır liste + önceki tahlillerde yazılanlar (en son girilen birim/referans geçerli). */
function labCatalog() {
  const out = LAB_TESTS.map(([n, u, lo, hi]) => ({ n, u, lo: lo ?? null, hi: hi ?? null }));
  const acts = Store.list('activities').filter((a) => a.values && Array.isArray(a.values.labs)).sort((a, b) => a.start - b.start);
  for (const a of acts) for (const r of a.values.labs) if (r && r.n) {
    let c = out.find((x) => suggestNorm(x.n) === suggestNorm(r.n)); if (!c) { c = { n: r.n, u: '', lo: null, hi: null }; out.push(c); }
    if (r.u) c.u = r.u; if (r.lo != null) c.lo = r.lo; if (r.hi != null) c.hi = r.hi;
  }
  return out;
}
/** Referans dışı mı: '↑' yüksek, '↓' düşük, '' normal/bilinmiyor. */
const labFlag = (r) => (!r || r.v == null ? '' : r.hi != null && r.v > r.hi ? '↑' : r.lo != null && r.v < r.lo ? '↓' : '');
/** v0.49.3: tahlil penceresi: tahlil/sonuç tarihi ve değerler; Tamam ile forma döner. */
function LabsSheet({ f, subs, values, onDone }) {
  const [v, setV] = useState(() => Object.fromEntries([f, ...subs].map((x) => [x.id, values[x.id] ?? null])));
  const done = () => { onDone(v); Nav.pop(); };
  return html`<${Sheet} title="🧪 Tahlil" left=${html`<button class="linkbtn" onClick=${() => Nav.pop()}>Vazgeç</button>`} right=${html`<button class="linkbtn" id="lab-done" onClick=${done}><b>Tamam</b></button>`}>
    ${subs.length > 0 && html`<div class="group">${subs.map((x) => html`<${FieldInput} f=${x} value=${v[x.id]} onChange=${(nv) => setV((o) => ({ ...o, [x.id]: nv }))} />`)}</div>`}
    <div class="group" style=${{ marginTop: '12px' }}><${LabsInput} f=${f} value=${v[f.id]} onChange=${(nv) => setV((o) => ({ ...o, [f.id]: nv }))} /></div>
    <button class="btn primary" style=${{ width: '100%', marginTop: '16px' }} onClick=${done}>Tamam</button>
  <//>`;
}
/** v0.49.5: liste penceresi (görüntüleme, v0.49.6 tedavi/işlem): her satır tür (dokun), bölge (hazır + önceden yazılanlar), tarih, [sonuç], not. Ayarlar LIST_CFG[f.id]. */
function ImagingSheet({ f, value, onDone }) {
  const c = LIST_CFG[f.id], P = c.pre;
  const [rows, setRows] = useState(() => (Array.isArray(value) && value.length ? value : [{}]));
  const upd = (i, patch) => setRows((o) => o.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  const areas = [...(c.areas || [])], kinds = [...c.kinds]; // v0.49.8: elle yazılan türler de hatırlanır
  for (const a of Store.list('activities')) for (const r of ((a.values || {})[f.id] || [])) {
    if (r && r.area && !areas.some((x) => suggestNorm(x) === suggestNorm(r.area))) areas.push(r.area);
    if (r && r.k && !kinds.some((x) => suggestNorm(x) === suggestNorm(r.k))) kinds.push(r.k);
  }
  const [other, setOther] = useState({});
  const done = () => { const n = rows.filter((r) => r && (r.k || r.area || r.note || r.days != null || r.dose != null)); onDone(n.length ? n : null); Nav.pop(); };
  return html`<${Sheet} title=${c.emoji + ' ' + c.title} left=${html`<button class="linkbtn" onClick=${() => Nav.pop()}>Vazgeç</button>`} right=${html`<button class="linkbtn" id=${P + '-done'} onClick=${done}><b>Tamam</b></button>`}>
    <datalist id=${P + '-areas'}>${areas.map((a) => html`<option value=${a} />`)}</datalist>
    ${rows.map((r, i) => html`<div class="group" style=${{ marginTop: i ? '12px' : 0 }} id=${P + '-row-' + i}>
      <div class="lab-card" style=${{ borderTop: 0 }}>
        <div class="lab-h"><b>${(i + 1) + '. ' + c.word}</b>${rows.length > 1 && html`<button type="button" class="linkbtn" onClick=${() => setRows((o) => o.filter((_, k) => k !== i))}>Sil</button>`}</div>
        <div class="chips" id=${P + '-k-' + i} style=${{ flexWrap: 'wrap', marginTop: '4px' }}>${[...kinds, ...(r.k && !kinds.includes(r.k) ? [r.k] : [])].map((k) => html`<button type="button" class=${'chip' + (r.k === k ? ' on' : '')} onClick=${() => upd(i, { k: r.k === k ? null : k })}>${k}</button>`)}
          <button type="button" class="chip" id=${P + '-other-' + i} onClick=${() => setOther((o) => ({ ...o, [i]: !o[i] }))}>+ Başka</button></div>
        ${other[i] && html`<div class="lab-line"><label for=${P + '-kin-' + i}>Tür</label><input class="in" id=${P + '-kin-' + i} placeholder="Listede yoksa yaz" autocomplete="off" value=${r.k && !kinds.includes(r.k) ? r.k : ''} onInput=${(e) => upd(i, { k: e.target.value || null })} /></div>`}
        ${c.days && html`<div class="lab-line"><label for=${P + '-days-' + i}>Süre</label><${NumInput} id=${P + '-days-' + i} value=${r.days} placeholder="gün" onChange=${(v) => upd(i, { days: v })} /><span class="unit">gün</span></div>`}
        ${c.dose && html`<div class="lab-line"><label for=${P + '-dose-' + i}>Doz no</label><${NumInput} id=${P + '-dose-' + i} value=${r.dose} placeholder="ör. 1" onChange=${(v) => upd(i, { dose: v })} /><span class="unit">. doz</span></div>`}
        ${!c.noArea && html`<div class="lab-line"><label for=${P + '-area-' + i}>Bölge</label><input class="in" id=${P + '-area-' + i} list=${P + '-areas'} value=${r.area || ''} placeholder=${c.areaPh} autocomplete="off" onInput=${(e) => upd(i, { area: e.target.value })} /></div>`}
        <div class="lab-line"><label for=${P + '-date-' + i}>${c.days ? 'Başlangıç' : 'Tarih'}</label><input class="in" type="date" id=${P + '-date-' + i} value=${r.date ? dayKey(r.date) : ''} onChange=${(e) => upd(i, { date: e.target.value ? new Date(e.target.value + 'T12:00:00').getTime() : null })} /></div>
        ${c.res && html`<div class="lab-line"><label>Sonuç</label><div class="chips" id=${P + '-res-' + i}>${['Normal', 'Anormal'].map((x) => html`<button type="button" class=${'chip' + (r.res === x ? ' on' : '')} onClick=${() => upd(i, { res: r.res === x ? null : x })}>${x}</button>`)}</div></div>`}
        <div class="lab-line"><label for=${P + '-note-' + i}>Not</label><input class="in" id=${P + '-note-' + i} value=${r.note || ''} placeholder=${c.notePh} onInput=${(e) => upd(i, { note: e.target.value })} /></div>
      </div></div>`)}
    <button class="btn" id=${P + '-add'} style=${{ width: '100%', marginTop: '12px' }} onClick=${() => setRows((o) => [...o, {}])}>+ ${c.Word} ekle</button>
    <p class="note">Tarih boşsa ziyaret günü sayılır.</p>
    <button class="btn primary" style=${{ width: '100%', marginTop: '8px' }} onClick=${done}>Tamam</button>
  <//>`;
}
/** v0.49.9: isim listesi penceresi (reçetedeki ilaçlar): yaz + Ekle, önceden yazılanlar öneride. */
function NamesSheet({ f, value, typeId, onDone }) {
  const [v, setV] = useState(value && value.length ? value : null);
  const done = () => { onDone(v && v.length ? v : null); Nav.pop(); };
  return html`<${Sheet} title=${f.sheet + ' ' + f.name} left=${html`<button class="linkbtn" onClick=${() => Nav.pop()}>Vazgeç</button>`} right=${html`<button class="linkbtn" id=${'f-' + f.id + '-done'} onClick=${done}><b>Tamam</b></button>`}>
    <div class="group"><${NamesInput} f=${{ ...f, name: f.addLabel + ' adı' }} value=${v} onChange=${setV} typeId=${typeId} /></div>
    <p class="note">Yalnızca reçeteye yazılan ilaçların adı. Eczane ücretini alışverişte girersin.</p>
    <button class="btn primary" style=${{ width: '100%', marginTop: '8px' }} onClick=${done}>Tamam</button>
  <//>`;
}
function LabsInput({ f, value, onChange }) {
  const rows = Array.isArray(value) ? value : [];
  const [q, setQ] = useState(''), [open, setOpen] = useState(false);
  const cat = labCatalog(), nq = suggestNorm(q);
  const sugg = cat.filter((c) => (!nq || suggestNorm(c.n).includes(nq)) && !rows.some((r) => suggestNorm(r.n) === suggestNorm(c.n))).slice(0, 8);
  const set = (n) => onChange(n.length ? n : null);
  const add = (n) => { n = String(n || '').trim(); if (!n) return; if (!rows.some((r) => suggestNorm(r.n) === suggestNorm(n))) { const c = cat.find((x) => suggestNorm(x.n) === suggestNorm(n)) || (() => { const m = cat.filter((x) => suggestNorm(x.n).startsWith(suggestNorm(n))); return m.length === 1 ? m[0] : null; })(); set([...rows, { n: c ? c.n : n, v: null, u: c ? c.u : '', lo: c ? c.lo : null, hi: c ? c.hi : null }]); } setQ(''); setOpen(false); };
  const upd = (i, patch) => set(rows.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  return html`<div class="field" style=${{ display: 'block' }}><span class="lbl">${f.name}</span>
      <p class="note" style=${{ margin: '4px 0 0' }}>Değerin adını seç ya da yaz. Sonuç çıkmadıysa boş bırak, sonra kaydı düzenleyip gir. Birim ve referans aralığını bir kez yazman yeter, sonraki tahlillerde kendiliğinden gelir.</p></div>
    ${rows.map((r, i) => { const fl = labFlag(r); return html`<div class="lab-card" id=${'lab-row-' + i}>
      <div class="lab-h"><b>${r.n}</b>${fl && html`<span class="lab-flag">${fl === '↑' ? '↑ Yüksek' : '↓ Düşük'}</span>`}<button type="button" aria-label=${r.n + ' sil'} class="linkbtn" onClick=${() => set(rows.filter((_, k) => k !== i))}>Sil</button></div>
      <div class="lab-line"><label for=${'lab-v-' + i}>Sonuç</label><${NumInput} id=${'lab-v-' + i} value=${r.v} placeholder="—" onChange=${(v) => upd(i, { v })} />
        <input class="in" id=${'lab-u-' + i} value=${r.u || ''} placeholder="Birim (mg/dL)" autocomplete="off" onInput=${(e) => upd(i, { u: e.target.value })} /></div>
      <div class="lab-line"><label for=${'lab-lo-' + i}>Referans</label><${NumInput} id=${'lab-lo-' + i} value=${r.lo} placeholder="alt" onChange=${(v) => upd(i, { lo: v })} /><span>–</span><${NumInput} id=${'lab-hi-' + i} value=${r.hi} placeholder="üst" onChange=${(v) => upd(i, { hi: v })} /></div>
    </div>`; })}
    <div class="field"><div class="ctl" style=${{ display: 'flex', gap: '8px', width: '100%' }}>
      <input class="in" id="lab-add" value=${q} placeholder="Değer ekle (ör. LDL, B12)" autocomplete="off" enterkeyhint="done" style=${{ textAlign: 'left' }}
        onFocus=${() => setOpen(true)} onBlur=${() => setTimeout(() => setOpen(false), 150)} onInput=${(e) => { setQ(e.target.value); setOpen(true); }}
        onKeyDown=${(e) => { if (e.key === 'Enter') { e.preventDefault(); add(q); } }} />
      <button type="button" class="btn small" id="lab-add-btn" onClick=${() => add(q)}>Ekle</button></div></div>
    ${open && sugg.length > 0 && html`<div class="sugg" id="lab-add-list">${sugg.map((c) => html`<button class="row tap" onPointerDown=${(e) => e.preventDefault()} onMouseDown=${(e) => e.preventDefault()} onClick=${() => add(c.n)}><span class="main">${c.n}</span><span class="muted">${c.u}${c.lo != null || c.hi != null ? ' · ' + (c.lo ?? '') + '–' + (c.hi ?? '') : ''}</span></button>`)}</div>`}`;
}

/** v0.46.1: iki alan yan yana tek satırda (spor müsabakasında Takımlar ve Skor). Metinde önceki takımlar öneride. */
function PairInput({ f, g, values, setVal, typeId }) {
  if (!g) return html`<${FieldInput} f=${f} typeId=${typeId} value=${values[f.id]} onChange=${(v) => setVal(f.id, v)} />`;
  const one = (x) => {
    if (x.kind === 'number') return html`<${NumInput} id=${'f-' + x.id} value=${values[x.id]} onChange=${(v) => setVal(x.id, v)} />`;
    return html`<input class="in" id=${'f-' + x.id} list=${'dl-' + f.id} value=${values[x.id] || ''} placeholder=${x.name} autocomplete="off" style=${{ textAlign: 'center' }} onInput=${(e) => setVal(x.id, e.target.value)} />`;
  };
  let seen = [];
  if (f.kind !== 'number') {
    for (const a of Store.list('activities')) if (a.typeId === typeId) for (const k of [f.id, g.id]) { const v = ((a.values || {})[k] || '').trim(); if (v && !seen.includes(v)) seen.push(v); }
    seen.sort((x, y) => x.localeCompare(y, 'tr'));
  }
  return html`<div class="field pair stack"><span class="lbl">${f.pairLabel || f.name}</span><div class="ctl" style=${{ gap: '8px', justifyContent: 'stretch' }}>${one(f)}<b>–</b>${one(g)}</div></div>
    ${seen.length > 0 && html`<datalist id=${'dl-' + f.id}>${seen.map((o) => html`<option value=${o} />`)}</datalist>`}`;
}

/** v0.47.3: uçak bileti satın alma yerleri: hazır liste + daha önce yazılanlar. */
function flightSellers(by = 'Uçak') {
  const out = [...(TRIP_SELLERS[by] || [])];
  for (const a of Store.list('activities')) { const x = a.ticket && a.ticket.seller; if (a.typeId === 'travel' && a.values && a.values.by === by && x && !out.some((o) => suggestNorm(o) === suggestNorm(x))) out.push(x); }
  return out;
}

// v0.87 (Ahmet): hazır/hatırlanan seçenekler açılır menü (⇕). '+ Yeni … ekle' seçilince aynı yerde yazı kutusu çıkar;
// yazılan değer kaydedilir ve sonraki kayıtlarda listede görünür. Liste boşsa doğrudan yazı kutusu.
const NEW_OPT = '__new__';
function PickOrAdd({ id, name, value, options, onChange, groups = null }) {
  const v = value == null ? '' : String(value);
  const inList = !v || options.some((o) => suggestNorm(o) === suggestNorm(v));
  const [typing, setTyping] = useState(false);
  const [focus, setFocus] = useState(false);
  if (typing || !options.length || (!inList && focus)) {
    return html`<div class="field"><label for=${id}>${name}</label><div class="ctl">
      <input class="in" id=${id} value=${v} placeholder=${'Yeni ' + name.toLocaleLowerCase(TR)} autocomplete="off" ref=${(el) => { if (el && typing && !el.dataset.f) { el.dataset.f = '1'; el.focus(); } }}
        onFocus=${() => setFocus(true)} onBlur=${() => { setFocus(false); setTyping(false); }} onInput=${(e) => onChange(e.target.value)} />
      ${options.length > 0 && html`<button type="button" class="linkbtn pick-back" id=${id + '-pick'} aria-label="Listeden seç" onPointerDown=${(e) => e.preventDefault()} onMouseDown=${(e) => e.preventDefault()} onClick=${() => { setTyping(false); setFocus(false); }}></button>`}</div></div>`;
  }
  const opts = inList ? options : [...options, v];
  const cur = v ? opts.find((o) => suggestNorm(o) === suggestNorm(v)) : '';
  return html`<div class="field"><label for=${id}>${name}</label><div class="ctl">
    <select class="in" id=${id} value=${cur} onChange=${(e) => { const x = e.target.value; if (x === NEW_OPT) { e.target.value = cur; setTyping(true); onChange(null); } else onChange(x || null); }}>
      <option value="">Seç</option><option value=${NEW_OPT}>+ Yeni ${name.toLocaleLowerCase(TR)} ekle</option>
      ${groups ? (() => { // v0.88.9: gruplu liste (giysi türleri); gruplarda olmayan (elle eklenenler) en sonda
        const inG = new Set(groups.flatMap((g) => g[1]).map(suggestNorm)), rest = opts.filter((o) => !inG.has(suggestNorm(o)));
        return html`${groups.map(([g, l]) => html`<optgroup label=${g}>${l.map((o) => html`<option value=${o}>${o}</option>`)}</optgroup>`)}${rest.length > 0 && html`<optgroup label="Eklediklerim">${rest.map((o) => html`<option value=${o}>${o}</option>`)}</optgroup>`}`; })()
        : opts.map((o) => html`<option value=${o}>${o}</option>`)}</select></div></div>`;
}

function FieldInput({ f, value, onChange, typeId, values, setVal, type }) {
  const id = 'f-' + f.id;
  const [open, setOpen] = useState(false);
  if (f.kind === 'place' && f.airport) return html`<${AirportInput} f=${f} value=${value} onChange=${onChange} />`;
  if (f.kind === 'names' && f.sheet) { // v0.49.9 (Ahmet): reçete de ayrı pencerede; formda ilaç adları özet
    const list = Array.isArray(value) ? value : (value ? [String(value)] : []);
    return html`<button class="row tap" id=${id + '-open'} onClick=${() => Nav.push(NamesSheet, { f, value: list, typeId, onDone: onChange })}>
      <span class="badge sm" style=${{ '--c': f.sheetColor || '#64748b' }}>${f.sheet}</span><div class="main"><div class="title">${f.name}</div><div class="sub">${list.length ? list.join(', ') : f.addLabel + ' ekle'}</div></div>
      <span class="chev"><${Icon} name="right" size=${18} /></span></button>`;
  }
  if (f.kind === 'names') return html`<${NamesInput} f=${f} value=${value} onChange=${onChange} typeId=${typeId} />`;
  if (f.titles) { // v0.49.1: doktor: solda akademik unvan, sağda isim; 'Uzm. Dr. Ali KOÇ' olarak saklanır
    const [t, n] = splitDocTitle(value), put = (tt, nn) => onChange([tt, nn].filter(Boolean).join(' ') || null);
    return html`<div class="field"><label for=${id}>${f.name}</label><div class="ctl" style=${{ display: 'flex', gap: '6px' }}>
      <select class="in" id=${id + '-title'} value=${t} style=${{ flex: '0 0 auto', width: 'auto' }} onChange=${(e) => put(e.target.value, n)}><option value="">Unvan</option>${f.titles.map((o) => html`<option value=${o}>${o}</option>`)}</select>
      <input class="in" id=${id} value=${n} placeholder="Ad Soyad" autocomplete="off" onInput=${(e) => put(t, e.target.value)} /></div></div>`;
  }
  if (f.kind === 'imaging') { // v0.49.5: görüntüleme (v0.49.6 tedavi/işlem de) ayrı pencerede; formda özet
    const c = LIST_CFG[f.id] || LIST_CFG.imgs;
    const rows = (Array.isArray(value) ? value : []).filter((r) => r && (r.k || r.area || r.days != null || r.dose != null)), bad = rows.filter((r) => r.res === 'Anormal').length;
    const sum = rows.length ? rows.map((r) => [r.k, r.area && '(' + r.area + ')', r.dose && r.dose + '. doz', r.days && r.days + ' gün'].filter(Boolean).join(' ')).join(', ') + (bad ? ' · ' + bad + ' anormal' : '') : c.Word + ' ekle';
    return html`<button class="row tap" id=${id} onClick=${() => Nav.push(ImagingSheet, { f, value, onDone: onChange })}>
      <span class="badge sm" style=${{ '--c': c.color }}>${c.emoji}</span><div class="main"><div class="title">${f.name}</div><div class=${'sub' + (bad ? ' lab-out' : '')}>${sum}</div></div>
      <span class="chev"><${Icon} name="right" size=${18} /></span></button>`;
  }
  if (f.kind === 'labs') { // v0.49.3 (Ahmet): tahlil ayrı pencerede; formda tek satır özet
    const rows = (Array.isArray(value) ? value : []).filter((r) => r && r.n), out = rows.filter((r) => labFlag(r)).length, wait = rows.filter((r) => r.v == null).length;
    const subs = ((type && type.fields) || []).filter((x) => x.sub === f.id);
    const sum = rows.length ? [rows.length + ' değer', out && out + ' referans dışı', wait && wait + ' sonuç bekleniyor'].filter(Boolean).join(' · ') : 'Değer ekle';
    const dates = subs.map((x) => (values || {})[x.id] && x.name + ' ' + F.shortDate(values[x.id])).filter(Boolean).join(' · ');
    return html`<button class="row tap" id=${id} onClick=${() => Nav.push(LabsSheet, { f, subs, values: values || {}, onDone: (patch) => { for (const [k, v] of Object.entries(patch)) (setVal ? setVal(k, v) : k === f.id && onChange(v)); } })}>
      <span class="badge sm" style=${{ '--c': '#e11d48' }}>🧪</span><div class="main"><div class="title">${f.name}</div><div class=${'sub' + (out ? ' lab-out' : '')}>${sum}${dates && html`<br/>${dates}`}</div></div>
      <span class="chev"><${Icon} name="right" size=${18} /></span></button>`;
  }
  if (f.kind === 'multi') { // v0.49: çoklu seçim (dokun: seç / kaldır)
    const cur = Array.isArray(value) ? value : (value ? [value] : []);
    const tog = (o) => { const n = cur.includes(o) ? cur.filter((x) => x !== o) : (f.options || []).filter((x) => x === o || cur.includes(x)); onChange(n.length ? n : null); };
    return html`<div class="field" style=${{ display: 'block' }}><span class="lbl">${f.name}</span>${f.hint && html` <small class="muted">· ${f.hint}</small>`}<div class="chips" id=${id} style=${{ marginTop: '6px', flexWrap: 'wrap' }}>
      ${(f.options || []).map((o) => html`<button type="button" class=${'chip' + (cur.includes(o) ? ' on' : '')} onClick=${() => tog(o)}>${cur.includes(o) ? '✓ ' : ''}${o}</button>`)}</div></div>`;
  }
  if (f.suggest && (!f.kind || f.kind === 'text')) {
    // Daha önce elle yazılanlar da öneride çıkar (arşiv öğeleri ve aktivite kayıtları; ör. yemekte "Nereden").
    // v0.46.2: suggestBy: başka alana göre liste (spor müsabakasında organizasyon branşa göre); elle yazılanlar da o branşta hatırlanır.
    const by = f.suggestBy && (values || {})[f.suggestBy[0]];
    const seen = typeId ? [...Store.list('items'), ...Store.list('activities')].filter((i) => i.typeId === typeId && (!f.suggestBy || ((i.values || {})[f.suggestBy[0]] || null) === (by || null))).map((i) => (i.values || {})[f.id]) : [];
    const all = [];
    for (const o of [...f.suggest, ...((f.suggestBy && f.suggestBy[1][by]) || []), ...seen]) if (o && String(o).trim() && !all.some((x) => suggestNorm(x) === suggestNorm(o))) all.push(String(o).trim());
    // v0.87 (Ahmet): seçilebilir listeler ⇕ açılır menü; en üstte '+ Yeni … ekle' seçilince elle yazılır.
    return html`<${PickOrAdd} id=${id} name=${f.name} value=${value} options=${all} groups=${f.groups || null} onChange=${onChange} />`;
  }
  let ctl;
  // v0.42: dizi izlemede sezon ve bölüm, dizinin arşivdeki sezonlarından seçilir (elle yazılmaz).
  if (f.numOpts) return html`<div class="field"><label for=${id}>${f.name}</label><div class="ctl"><select class="in" id=${id} value=${value == null ? '' : String(value)} onChange=${(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}>
      ${value == null && html`<option value="">Seç</option>`}${f.numOpts.map(([v, l]) => html`<option value=${String(v)}>${l}</option>`)}</select></div></div>`;
  switch (f.kind) {
    case 'date': ctl = html`<input class="in" id=${id} type="date" value=${value ? dayKey(value) : ''} onChange=${(e) => onChange(e.target.value ? new Date(e.target.value + 'T12:00:00').getTime() : null)} />`; break;
    case 'number': ctl = html`<${NumInput} id=${id} value=${value} onChange=${onChange} />${f.unit && html`<span class="unit">${f.unit}</span>`}`; break;
    case 'money': ctl = html`<${NumInput} id=${id} value=${value} onChange=${onChange} /><span class="unit">₺</span>`; break;
    case 'duration': ctl = html`<${DurationInput} value=${value} onChange=${onChange} />`; break;
    case 'rating': if (f.max > 5) { // v0.42: 10 üzerinden puan (dizi bölümü) kendi satırında, yıldızlar tam genişlik
        return html`<div class="field" style=${{ display: 'block' }}><div style=${{ display: 'flex', justifyContent: 'space-between' }}><span class="lbl">${f.name}</span><b class="num" id=${id + '-val'}>${value ? value + '/' + f.max : ''}</b></div>
          <div id=${id} style=${{ marginTop: '4px' }}><${Stars} value=${value} max=${f.max} onChange=${onChange} /></div></div>`;
      }
      ctl = html`<${Stars} value=${value} onChange=${onChange} />`; break;
    case 'choice': if (f.seg) { ctl = html`<${Seg} value=${value || ''} options=${(f.options || []).map((o) => [o, o])} onChange=${(v) => onChange(v === value ? null : v)} />`; break; }
      ctl = html`<select class="in" id=${id} value=${value || ''} onChange=${(e) => onChange(e.target.value || null)}>
      <option value="">Seçilmedi</option>${[...(f.options || []), ...(value && !(f.options || []).includes(value) ? [value] : [])].map((o) => html`<option value=${o}>${o}</option>`)}</select>`; break;
    case 'place': {
      const p = Store.get('places', value);
      ctl = html`<button class="linkbtn" id=${id} onClick=${() => Nav.push(PlacePicker, { value, onPick: onChange })}>${p ? p.name : 'Seç'}</button>`; break;
    }
    case 'item': {
      const it = Store.get('items', value);
      ctl = html`<button class="linkbtn" id=${id} onClick=${() => Nav.push(ItemPicker, { itemTypes: f.itemTypes || [], value, onPick: onChange })}>${it ? itemLabel(it) : 'Arşivden seç'}</button>`; break;
    }
    default: ctl = html`<input class="in" id=${id} value=${value || ''} placeholder=${f.name} onInput=${(e) => onChange(e.target.value)} />`;
  }
  return html`<div class="field"><label for=${id}>${f.name}</label><div class="ctl">${ctl}</div></div>`;
}

function ActivityDetail({ id }) {
  useStore();
  const a = Store.get('activities', id);
  if (!a) return html`<${Sheet} title="Aktivite"><${Empty} title="Kayıt bulunamadı">Silinmiş olabilir.<//><//>`;
  const t = Store.get('types', a.typeId);
  const place = Store.get('places', a.placeId);
  const d = Q.duration(a);
  const fields = ((t && t.fields) || []).map((f) => [f.name, fieldDisplay(f, a.values && a.values[f.id]), f]).filter((x) => x[1]);
  // Cinsel aktivite: gebelik riski adet takviminden (takvim değişirse kendiliğinden güncellenir).
  if (a.typeId === 'intimacy' && !a.approx && Cycle.riskAt(a.start)) fields.push(['Gebelik riski', Cycle.riskAt(a.start), { kind: 'text' }]);
  const del = () => askConfirm('Bu aktivite silinsin mi?', 'Sil', () => {
    Nav.pop(); Store.remove('activities', id);
    toast('Silindi');
  });
  return html`<${Sheet} title=${t ? t.name : 'Aktivite'} right=${t && html`<button class="linkbtn" onClick=${() => (t.visit || a.approx ? Nav.push(VisitEditor, { id }) : Nav.push(ActivityEditor, { typeId: a.typeId, id }))}>Düzenle</button>`}>
    <div class="hero"><${Badge} emoji=${t && t.emoji} color=${t && t.color} size="lg" /><div><h2>${Q.title(a)}</h2><div class="muted">${a.approx ? approxLabel(a.approx) : F.dayTitle(a.start)}${Q.planned(a) ? html` · <span class="tag plan">Planlı</span>` : ''}${(() => { // Tekrar izlenen film: kaçıncı izleyiş.
      const fi = ((t && t.fields) || []).find((f) => f.kind === 'item' && a.values && a.values[f.id]), it = fi && Store.get('items', a.values[fi.id]), it2 = it && Store.get('types', it.typeId);
      if (!it2 || !it2.useLabel || Q.planned(a)) return '';
      const uses = Q.itemUses(it.id).filter((x) => !Q.planned(x)), n = uses.length - uses.findIndex((x) => x.id === a.id);
      return uses.length > 1 && n <= uses.length ? html` · <span class="tag">${n}. ${it2.useLabel === 'Maç' ? 'maç (bu kramponla)' : 'izleyiş'}</span>` : '';
    })()}</div></div></div>
    <div class="section-h">Zaman</div>
    ${a.approx ? html`<div class="group"><div class="field"><span class="lbl">Tarih</span><div class="ctl">${approxLabel(a.approx)}</div></div></div>` : html`<div class="group">
      <div class="field"><span class="lbl">Başlangıç</span><div class="ctl">${F.dateTime(a.start)}</div></div>
      ${a.end && html`<div class="field"><span class="lbl">Bitiş</span><div class="ctl">${F.dateTime(a.end)}</div></div>`}
      ${d && html`<div class="field"><span class="lbl">Süre</span><div class="ctl num">${F.dur(d)}</div></div>`}
    </div>`}
    ${a.values && a.values.placeRate > 0 && html`<div class="group" id="det-placerate" style=${{ marginTop: '10px' }}><div class="field"><span class="lbl">Mekân puanı</span><div class="ctl">${'★'.repeat(a.values.placeRate) + '☆'.repeat(Math.max(0, 5 - a.values.placeRate))}</div></div></div>`}
    ${fields.length > 0 && html`<div class="section-h">Bilgiler</div><div class="group">${fields.map(([k, v, f]) => f.kind === 'item'
      ? html`<button class="row tap" onClick=${() => Nav.push(ItemDetail, { id: a.values[f.id] })}><div class="main"><div class="sub">${k}</div><div class="title">${v}</div></div><span class="chev"><${Icon} name="right" size=${18} /></span></button>`
      : html`<div class="field"><span class="lbl">${k}</span><div class="ctl" style=${{ textAlign: 'right' }}>${v}</div></div>`)}</div>`}
    ${moveOf(a) && (() => {
      const v = moveOf(a), f = Store.get('places', v.from), to = Store.get('places', v.to), veh = vehicleOf(v.by);
      if (!hasLoc(f) || !hasLoc(to) || f.id === to.id) return '';
      const fits = routeFits(a.route, v);
      return html`<div class="section-h">Rota <span class="right muted">${fits ? (a.route.mode === 'road' ? 'Yola oturan rota' : 'Elle çizilen rota') : 'Düz çizgi'}</span></div>
        <${RouteMini} pts=${routePts(a, f, to)} color=${veh ? veh[2] : null} dash=${veh ? veh[3] : null} />`;
    })()}
    ${t && t.tripTitle && (() => { const tk = tripKm(a.values, a.route); return tk && html`<div class="group" id="det-tripkm" style=${{ marginTop: '10px' }}><div class="field"><span class="lbl">${tk.road ? 'Mesafe' : 'Kuş uçuşu'}</span><div class="ctl num">${F.num(tk.km)} km <span class="muted small">${tk.how}</span></div></div></div>`; })()}
    ${a.ticket && html`<div class="section-h">Bilet</div><div class="group">
      <div class="field"><span class="lbl">Satın alındı</span><div class="ctl">${F.dateTime(a.ticket.boughtAt)}</div></div>
      ${a.ticket.seller && html`<div class="field"><span class="lbl">Satın alma yeri</span><div class="ctl">${a.ticket.seller}</div></div>`}
      ${TICKET_KEYS.filter(([k]) => a.ticket[k]).map(([k, l]) => html`<div class="field"><span class="lbl">${l}</span><div class="ctl">${a.ticket[k]}</div></div>`)}
      ${a.ticket.seat && html`<div class="field"><span class="lbl">Koltuk</span><div class="ctl">${a.ticket.seat}</div></div>`}
      ${a.ticket.code && html`<div class="field"><span class="lbl">${a.values && (a.values.by === 'Uçak' || TRAINS.includes(a.values.by)) ? 'PNR no' : 'Bilet / PNR no'}</span><div class="ctl">${a.ticket.code}</div></div>`}</div>`}
    ${a.values && Array.isArray(a.values.products) && a.values.products.length > 0 && html`<div class="section-h">Ürünler</div><div class="group" id="det-products">${a.values.products.map((l) => html`<div class="field"><span class="lbl">${prodName(l)}<div class="small muted">${[l.qty, l.count > 1 && l.count + ' adet', l.exp && 'SKT ' + F.shortDate(l.exp), l.catId && M.path(l.catId)].filter(Boolean).join(' · ')}</div></span><div class="ctl num">${l.price > 0 ? F.money(l.price) : ''}</div></div>`)}</div>`}
    ${a.values && Array.isArray(a.values.bought) && a.values.bought.some((x) => Store.get('items', x)) && html`<div class="section-h">Arşive eklenenler</div><div class="group" id="det-bought">${a.values.bought.map((x) => Store.get('items', x)).filter(Boolean).map((it) => html`<${ItemRow} it=${it} />`)}</div>`}
    ${a.cost && html`<div class="section-h">Ücret</div><div class="group">
      <div class="field"><span class="lbl">${a.cost.income ? 'Gelir' : 'Gider'}</span><div class=${'ctl num ' + (a.cost.income ? 'income' : 'expense')}>${F.money(a.cost.amount)}</div></div>
      ${a.cost.split ? a.cost.split.map((p) => html`<div class="field"><span class="lbl">${M.path(p.catId)}</span><div class="ctl num">${F.money(p.amount)}</div></div>`) : html`<div class="field"><span class="lbl">Kategori</span><div class="ctl">${M.path(M.resolve(a.cost, !!a.cost.income))}</div></div>`}
      ${a.cost.accountId && Store.get('accounts', a.cost.accountId) && html`<div class="field"><span class="lbl">Hesap</span><div class="ctl">${Store.get('accounts', a.cost.accountId).name}</div></div>`}</div>`}
    ${place && html`<div class="section-h">Mekân</div>
      ${hasLoc(place) && html`<${MiniMap} lat=${place.lat} lon=${place.lon} emoji=${t && t.emoji} color=${t && t.color} />`}
      <div class="group" style=${{ marginTop: '10px' }}><button class="row tap" onClick=${() => Nav.push(PlaceSummary, { id: place.id })}>
        <div class="main"><div class="title">${place.name}</div><div class="sub">${place.city || ''}</div></div><span class="chev"><${Icon} name="right" size=${18} /></span></button></div>`}
    ${a.note && html`<div class="section-h">Not</div><div class="group"><div class="field" style=${{ whiteSpace: 'pre-wrap' }}>${a.note}</div></div>`}
    <div style=${{ display: 'grid', gap: '10px', marginTop: '22px' }}>
      ${!(t && t.visit) && html`<button class="btn block" onClick=${() => Nav.push(ActivityEditor, { typeId: a.typeId, templateId: id, closeAll: true })}>Tekrarla (şimdi)</button>`}
      <button class="btn danger block" onClick=${del}>Aktiviteyi sil</button>
    </div>
  <//>`;
}

