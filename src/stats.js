/* İstatistikler: dönemler arası gezinme, grafikler, tablolar. */

const MONTHS_SHORT = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
const UNITS = [['week', 'Hafta'], ['month', 'Ay'], ['year', 'Yıl'], ['all', 'Tümü']];

/** Bir dönemin başı-sonu ve adı. off: 0 = içinde bulunduğumuz, -1 = bir önceki… */
function period(unit, off) {
  const now = new Date();
  if (unit === 'week') {
    const s = addDays(startOfWeek(now), 7 * off), e = addDays(s, 7);
    const l = off === 0 ? 'Bu hafta' : off === -1 ? 'Geçen hafta' : `${s.getDate()} ${MONTHS_SHORT[s.getMonth()]} – ${addDays(e, -1).getDate()} ${MONTHS_SHORT[addDays(e, -1).getMonth()]} ${addDays(e, -1).getFullYear()}`;
    return { s: s.getTime(), e: e.getTime(), label: l };
  }
  if (unit === 'month') {
    const s = addMonths(startOfMonth(now), off), e = addMonths(s, 1);
    return { s: s.getTime(), e: e.getTime(), label: F.monthTitle(s) };
  }
  if (unit === 'year') {
    const y = now.getFullYear() + off;
    return { s: new Date(y, 0, 1).getTime(), e: new Date(y + 1, 0, 1).getTime(), label: String(y) };
  }
  return { s: -Infinity, e: Infinity, label: 'Tüm zamanlar' };
}

function firstUseTime() {
  let t = Date.now();
  for (const a of Store.list('activities')) if (!a.approx && a.start < t) t = a.start;
  for (const m of Store.list('money')) if (m.date < t) t = m.date;
  for (const i of Store.list('items')) { const d = (i.buy && i.buy.date) || i.createdAt; if (d && d < t) t = d; }
  return t;
}

/** Grafik kovaları: hafta → gün, ay → gün, yıl → ay, tümü → ay (2 yıldan uzunsa yıl). */
function buckets(unit, p) {
  const out = [];
  if (unit === 'week') for (let i = 0; i < 7; i++) { const d = addDays(new Date(p.s), i); out.push({ s: d.getTime(), e: addDays(d, 1).getTime(), label: ['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz'][i], long: F.shortDate(d) }); }
  else if (unit === 'month') { for (let d = new Date(p.s); d.getTime() < p.e; d = addDays(d, 1)) out.push({ s: d.getTime(), e: addDays(d, 1).getTime(), label: String(d.getDate()), long: F.shortDate(d) }); }
  else if (unit === 'year') for (let m = 0; m < 12; m++) { const d = addMonths(new Date(p.s), m); out.push({ s: d.getTime(), e: addMonths(d, 1).getTime(), label: MONTHS_SHORT[m], long: F.monthTitle(d) }); }
  else {
    const f = startOfMonth(firstUseTime()), now = new Date();
    const months = (now.getFullYear() - f.getFullYear()) * 12 + now.getMonth() - f.getMonth() + 1;
    if (months <= 24) for (let i = 0; i < Math.max(months, 6); i++) { const d = addMonths(f, i - Math.max(0, 6 - months)); out.push({ s: d.getTime(), e: addMonths(d, 1).getTime(), label: MONTHS_SHORT[d.getMonth()], long: F.monthTitle(d) }); }
    else for (let y = f.getFullYear(); y <= now.getFullYear(); y++) out.push({ s: new Date(y, 0, 1).getTime(), e: new Date(y + 1, 0, 1).getTime(), label: String(y), long: String(y) });
  }
  return out;
}
function fill(bks, list, timeOf, valueOf) {
  const v = bks.map(() => 0);
  for (const x of list) { const t = timeOf(x); const i = bks.findIndex((b) => t >= b.s && t < b.e); if (i >= 0) v[i] += valueOf(x); }
  return bks.map((b, i) => ({ ...b, value: v[i] }));
}

/** Tek seriden sütun grafiği. Dokununca değeri gösterir. */
function BarChart({ data, fmt, label, height = 150 }) {
  const [sel, setSel] = useState(null);
  const W = 340, H = height, top = 8, bottom = 20, n = data.length;
  const max = Math.max(1, ...data.map((d) => d.value));
  const gap = n > 20 ? 2 : 4;
  const bw = Math.max(2, (W - gap * (n - 1)) / n);
  const step = Math.ceil(n / (n > 20 ? 8 : 12));
  const total = data.reduce((s, d) => s + d.value, 0);
  const pick = sel !== null && data[sel];
  const y = (v) => top + (H - top - bottom) * (1 - v / max);
  const r = Math.min(4, bw / 2);
  return html`<div class="chart">
    <div class="chart-h"><span>${pick ? pick.long : label}</span><b class="num">${fmt(pick ? pick.value : total)}</b></div>
    <svg viewBox=${`0 0 ${W} ${H}`} role="img" aria-label=${label + ': ' + fmt(total)} onMouseLeave=${() => setSel(null)}>
      <line x1="0" x2=${W} y1=${H - bottom} y2=${H - bottom} class="axis" />
      <line x1="0" x2=${W} y1=${y(max)} y2=${y(max)} class="grid" />
      <text x=${W} y=${y(max) - 2} class="tick" text-anchor="end">${fmt(max)}</text>
      ${data.map((d, i) => {
        const x = i * (bw + gap), yy = y(d.value), h = H - bottom - yy;
        return html`<g>
          ${d.value > 0 && html`<path class=${'bar' + (sel !== null && sel !== i ? ' dim' : '')}
            d=${`M${x},${H - bottom} V${yy + Math.min(r, h)} Q${x},${yy} ${x + Math.min(r, h)},${yy} H${x + bw - Math.min(r, h)} Q${x + bw},${yy} ${x + bw},${yy + Math.min(r, h)} V${H - bottom} Z`} />`}
          <rect x=${x - gap / 2} y="0" width=${bw + gap} height=${H} fill="transparent" onClick=${() => setSel(sel === i ? null : i)} onMouseEnter=${() => setSel(i)} />
          ${i % step === 0 && html`<text x=${x + bw / 2} y=${H - 5} class="tick" text-anchor="middle">${d.label}</text>`}
        </g>`;
      })}
    </svg>
  </div>`;
}

/** Yatay çubuk listesi (en büyükten küçüğe). */
function HBars({ rows, fmt, onPick, tone = 'neutral' }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return html`<div class=${'group hbars ' + tone}>${rows.map((r) => html`<button class=${'row' + (onPick ? ' tap' : '')} style=${{ display: 'block' }} onClick=${onPick ? () => onPick(r) : undefined}>
    <div style=${{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}><span>${r.icon ? r.icon + ' ' : ''}${r.name}</span><span class="num">${fmt(r.value)}${r.extra ? html` <span class="muted small">${r.extra}</span>` : ''}</span></div>
    <div class="bar"><i style=${{ width: Math.max(2, (r.value / max) * 100) + '%' }}></i></div></button>`)}</div>`;
}

function Delta({ cur, prev }) {
  if (prev === null || prev === undefined) return '';
  if (!prev && !cur) return html`<span class="delta">–</span>`;
  if (!prev) return html`<span class="delta up">yeni</span>`;
  const d = Math.round(((cur - prev) / prev) * 100);
  if (d === 0) return html`<span class="delta">=</span>`;
  return html`<span class=${'delta ' + (d > 0 ? 'up' : 'down')}>${d > 0 ? '▲' : '▼'}${Math.abs(d)}%</span>`;
}

const fmtHours = (m) => (m >= 600 ? F.num(Math.round(m / 60)) + ' sa' : F.dur(m));
const actSpent = (a) => (a.cost && !a.cost.income ? a.cost.amount : 0);

// v0.59 (Ahmet): Arşiv LİSTE. Üstte sabit genel bölümler, sonra + ekranının temel sırası (ADD_ORDER; + gibi değişmez).
// Sağlık tek satır, alt bölümleri içinde. Her türün kendi istatistiği var.
// v0.59.1 (Ahmet): Para Arşiv'den çıktı, Gelir-gider sekmesinde (MoneyStatsSheet).
// v0.61 (Ahmet): Arşiv içindeki 'Arşiv' bölümü KALKTI; her şey kendi adının içinde (film Film'de, dizi Dizi'de, fırça Diş fırçalama'da...).
// v0.88 (Ahmet): Genel, Gardırop, Eşyalar (eski Ürünler) Arşiv'in EN ALTINDA.
// v0.88.5 (Ahmet): Eşyalar ikiye ayrıldı: Ev eşyaları (kalıcı) ve Tüketilebilirler (gıda, temizlik, bakım + SKT, stok, fiyat geçmişi).
const ARCH_TOP = [['acts', '📊', 'Genel'], ['wardrobe', '👕', 'Gardırop'], ['products', '🛋️', 'Ev eşyaları'], ['consum', '🧺', 'Tüketilebilirler']];
const ARCH_HEALTH = [['health', '⚖️', 'Boy-kilo'], ['labs', '🧪', 'Tahliller'], ['imaging', '🩻', 'Görüntüleme'], ['treats', '🩹', 'Tedavi / işlem'], ['drugs', '💊', 'İlaçlar'], ['reports', '📄', 'Raporlar'], ['vaccines', '💉', 'Aşılar'], ['allergies', '⚠️', 'Alerjiler']];
// tür → [bölüm, emoji, ad, türler]
const ARCH_BY_TYPE = { sleep: ['sleep', '😴', 'Uyku'], brush: ['brush', '🪥', 'Diş fırçalama'], shower: ['shower', '🚿', 'Duş'], haircut: ['haircut', '💈', 'Tıraş'],
  intimacy: ['intimacy', '❤️', 'Cinsel aktivite'], food: ['food', '🍽️', 'Yemek'], football: ['football', '⚽', 'Futbol'], basketball: ['basketball', '🏀', 'Basketbol'],
  book: ['book', '📚', 'Kitap'], i_magazine: ['magazine', '📰', 'Dergi'], i_newspaper: ['newspaper', '🗞️', 'Gazete'], series_watch: ['series', '📺', 'Dizi'], film: ['film', '🎬', 'Film'], i_ps5: ['games', '🎮', 'Oyunlar'], theatre: ['theatre', '🎭', 'Tiyatro'], concert: ['concert', '🎤', 'Konser'],
  match: ['match', '🏟️', 'Spor müsabakası'], hospital: ['saglik', '🏥', 'Sağlık'], education: ['education', '🎓', 'Eğitim'], exam: ['exam', '✏️', 'Sınav'],
  travel: ['travel', '✈️', 'Seyahat'], shopping: ['shopping', '🛍️', 'Alışveriş'], visit: ['visit', '📍', 'Ziyaret'] };
// v0.67 (Ahmet): Sakal tıraşı ve Saç tıraşı arşivde AYRI bölüm (+ ekranındaki gibi). 'Saç + sakal' kaydı ikisinde de sayılır.
const GROOM_SEC = { Sakal: ['beard', '🪒', 'Sakal tıraşı'], 'Saç': ['hair', '💈', 'Saç tıraşı'] };
const GROOM_WHAT = { beard: 'Sakal', hair: 'Saç' };
/** Kayıt bu tıraş bölümüne mi giriyor? ('Ne yapıldı' boşsa Saç sayılır, kayıt kaybolmasın.) */
const groomIs = (a, w) => { const v = a.values && a.values.what; return v === w || v === 'Saç + sakal' || (!v && w === 'Saç'); };
// v0.69 (Ahmet): Kahvaltı, Öğle yemeği, Akşam yemeği arşivde AYRI bölüm (+ ekranındaki gibi). Ara öğün / öğünü boş kayıtlar varsa 'Ara öğün' bölümü (kayıt kaybolmasın).
const MEAL_SEC = { 'Kahvaltı': ['breakfast', '🍳', 'Kahvaltı'], 'Öğle yemeği': ['lunch', '🥗', 'Öğle yemeği'], 'Akşam yemeği': ['dinner', '🍽️', 'Akşam yemeği'] };
const MEAL_WHAT = { breakfast: 'Kahvaltı', lunch: 'Öğle yemeği', dinner: 'Akşam yemeği', snack: 'Ara öğün' };
const mealIs = (a, m) => { const v = a.values && a.values.meal; return v === m || (m === 'Ara öğün' && !MEAL_SEC[v]); };
const SEC_WHAT = { ...GROOM_WHAT, ...MEAL_WHAT };
const MEAL_NAMES = new Set(Object.values(MEAL_WHAT));
/** Kayıt bu bölüme mi giriyor? (tıraş: Sakal/Saç, yemek: öğün) */
const secIs = (a, w) => (MEAL_NAMES.has(w) ? a.typeId === 'food' && mealIs(a, w) : groomIs(a, w));
function archSections() {
  const out = [], seen = new Set();
  for (const [tid, o] of ADD_ORDER) {
    const g = tid === 'haircut' && o && o.init && GROOM_SEC[o.init.what];
    if (g) { if (!seen.has(g[0])) { seen.add(g[0]); out.push([g[0], g[1], g[2], tid]); } continue; }
    const m = tid === 'food' && o && o.init && MEAL_SEC[o.init.meal];
    if (m) { if (!seen.has(m[0])) { seen.add(m[0]); out.push([m[0], m[1], m[2], tid]); } continue; }
    const s = ARCH_BY_TYPE[tid];
    if (!s || seen.has(s[0])) continue;
    // v0.73 (Ahmet): ad ve emoji + ekranındaki düğmeyle AYNI (tür adı değişirse ikisi birlikte değişir). Sağlık bölümü (boy-kilo, tahlil… içinde) 'Sağlık' kalır.
    const t = Store.get('types', tid), same = t && s[0] !== 'saglik';
    seen.add(s[0]); out.push([s[0], same ? (o && o.emoji) || t.emoji : s[1], same ? (o && o.label) || t.name : s[2], tid]);
  }
  // + ekranında olmayanlar (dergi/gazete, oyunlar) yakın türün arkasına
  const AFTER = {}; // v0.73.1/v0.73.2 (Ahmet): Dergi, Gazete ve Oyunlar + ekranında olmadıkları için en altta
  if (seen.has('dinner') && Store.list('activities').some((a) => a.typeId === 'food' && mealIs(a, 'Ara öğün'))) {
    seen.add('food'); out.splice(out.findIndex((x) => x[0] === 'dinner') + 1, 0, ['snack', '🥨', 'Ara öğün', 'food']); }
  for (const [tid, s] of Object.entries(ARCH_BY_TYPE)) if (!seen.has(s[0]) && !(tid === 'haircut' && seen.has('hair')) && !(tid === 'food' && seen.has('dinner'))) {
    seen.add(s[0]); const at = AFTER[tid] ? out.findIndex((x) => x[3] === AFTER[tid]) : -1;
    if (at >= 0) out.splice(at + 1, 0, [s[0], s[1], s[2], tid]); else out.push([s[0], s[1], s[2], tid]);
  }
  return out;
}
const ARCH_PARENT = Object.fromEntries(ARCH_HEALTH.map((x) => [x[0], 'saglik']));
const ARCH_TYPES = { saglik: ['hospital', 'measure'] };

function archSummary(key, tid) {
  if (key === 'acts') { const n = Q.activities().filter((a) => !Q.planned(a)).length; return n ? n + ' kayıt' : 'Henüz kayıt yok'; }
  if (key === 'money') return 'Gelir, gider, hesaplar';
  const IT = { magazine: ['i_magazine'], newspaper: ['i_newspaper'], games: ['i_ps5', 'i_pc'] }[key];
  if (IT) { const n = Store.list('items').filter((i) => IT.includes(i.typeId)).length; return n ? n + ' öğe' : 'Henüz eklenmedi'; }
  if (key === 'wardrobe') { const n = wardrobeAll().filter((x) => !x.gone).length; return n ? n + ' parça' : 'Giysi, ayakkabı, aksesuar'; }
  if (key === 'products') { const n = Store.list('items').filter((i) => i.typeId === 'i_home' && i.status !== 'done').length + allProdLines().filter((x) => lineNature(x.l) === 'durable' && !x.l.gone).length; return n ? n + ' eşya' : 'Evindeki eşyalar'; }
  if (key === 'consum') { const n = allProdLines().filter((x) => lineNature(x.l) === 'cons').length; return (n ? n + ' ürün · ' : '') + 'gıda, temizlik, SKT, stok'; }
  if (key === 'saglik') return 'Boy-kilo, tahlil, ilaç, aşı…';
  if (ARCH_PARENT[key]) return '';
  if (key === 'visit') { const h = homeId(), n = new Set(Q.feedActivities().filter((a) => !Q.planned(a) && a.start <= Date.now()).map(actPlaceId).filter((x) => x && x !== h)).size; if (n) return n + ' farklı mekân'; } // v0.85: bütün mekânlar
  const ids = ARCH_TYPES[key] || [tid];
  const l = Store.list('activities').filter((a) => ids.includes(a.typeId) && !a.approx && a.start <= Date.now() && (!SEC_WHAT[key] || secIs(a, SEC_WHAT[key])));
  if (!l.length) return 'Henüz kayıt yok';
  const last = l.reduce((m, a) => Math.max(m, a.start), 0);
  return l.length + ' kayıt · son: ' + F.shortDate(last);
}

function ArchRow({ k, e, n, tid, onPick }) {
  const sub = archSummary(k, tid);
  return html`<button class="row tap" data-sec=${k} onClick=${() => onPick(k)}>
    <${Badge} emoji=${e} color="#64748b" size="sm" /><div class="main"><div class="title">${n}</div>${sub && html`<div class="sub">${sub}</div>`}</div>
    <span class="chev"><${Icon} name="right" size=${18} /></span></button>`;
}

function StatsScreen({ section = null, asTab = false }) {
  useStore();
  const [sec, setSec0] = useState(section);
  const [unit, setUnit] = useState('month');
  const [off, setOff] = useState(0);
  const setSec = (k) => { setSec0(k); const el = document.querySelector('.screen .wrap, .sheet .body'); if (el) el.scrollTop = 0; };
  const p = period(unit, off);
  // Önceki dönem, uygulamayı kullanmaya başlamadan önceyse karşılaştırma yapma.
  const pp = unit === 'all' ? null : period(unit, off - 1);
  const prev = pp && pp.e > firstUseTime() ? pp : null;
  const firstYear = new Date(firstUseTime()).getFullYear();
  const canBack = unit !== 'all' && p.s > firstUseTime() - 1;
  const changeUnit = (u) => { setUnit(u); setOff(0); };
  const list = archSections();
  const all = [...ARCH_TOP, ...list, ...ARCH_HEALTH];
  const cur = sec && all.some((x) => x[0] === sec) ? sec : null;
  const meta = cur && all.find((x) => x[0] === cur);
  const Body = { acts: ActStats, money: MoneyStats, items: ItemStats }[cur];
  const periodBar = html`<div class="period">
      <div class="chips">${UNITS.map(([k, l]) => html`<button class=${'chip' + (unit === k ? ' on' : '')} onClick=${() => changeUnit(k)}>${l}</button>`)}</div>
      ${unit !== 'all' && html`<div class="cal-h" style=${{ margin: '8px 0 0' }}>
        <button class="iconbtn" aria-label="Önceki dönem" disabled=${!canBack} onClick=${() => setOff(off - 1)}><${Icon} name="back" size=${16} /></button>
        <h2 style=${{ fontSize: '17px' }}>${p.label}</h2>
        <button class="iconbtn" aria-label="Sonraki dönem" disabled=${off >= 0} onClick=${() => setOff(off + 1)}><${Icon} name="right" size=${16} /></button>
      </div>`}
    </div>`;
  const pend = asTab ? Store.list('places').filter(placeIncomplete).length : 0;
  const S = {
    sleep: SleepStats, brush: () => html`<${BrushStats} /><${ItemShelf} types=${['i_toothbrush', 'i_brushhead']} title="Tüm fırça ve başlıklar" quiet=${true} />`, shower: ShowerStats, intimacy: IntimacyStats, haircut: HaircutStats,
    beard: () => html`<${RhythmStats} typeId="haircut" what="Sakal" />`, hair: () => html`<${RhythmStats} typeId="haircut" what="Saç" />`, football: FootballStats, basketball: BasketballStats, travel: TravelStats,
    book: BookStats, series: SeriesStats, health: HealthStats, labs: LabStats, imaging: ImagingStats, drugs: DrugStats, allergies: AllergyList, wardrobe: Wardrobe, products: () => html`<${HomeStats} mode="durable" />`, consum: () => html`<${HomeStats} mode="cons" /><${ProductStats} />`,
    treats: () => html`<${ImagingStats} fid="treats" />`, reports: () => html`<${ImagingStats} fid="reports" />`, vaccines: () => html`<${ImagingStats} fid="vaccines" />`,
    food: () => html`<${EventStats} typeId="food" />`, breakfast: () => html`<${MealStats} meal="Kahvaltı" />`, lunch: () => html`<${MealStats} meal="Öğle yemeği" />`,
    dinner: () => html`<${MealStats} meal="Akşam yemeği" />`, snack: () => html`<${MealStats} meal="Ara öğün" />`, film: () => html`<${FilmStats} /><${ItemShelf} types=${['i_film']} title="Bütün filmlerim" quiet=${true} /><div class="section-h">İzlemeler</div><${EventStats} typeId="film" />`, theatre: () => html`<${TheatreStats} /><div class="section-h">Gidişler</div><${EventStats} typeId="theatre" />`,
    concert: () => html`<${ConcertStats} /><div class="section-h">Gidişler</div><${EventStats} typeId="concert" />`, match: () => html`<${MatchStats} /><div class="section-h">Müsabakalar</div><${EventStats} typeId="match" />`, education: () => html`<${SchoolHistory} /><${EduStats} /><div class="section-h">Dersler</div><${EventStats} typeId="education" />`,
    exam: () => html`<${ExamStats} /><div class="section-h">Sınavlar</div><${EventStats} typeId="exam" />`,
    magazine: () => html`<${ItemBuyStats} types=${['i_magazine']} kind="magazine" /><${ItemShelf} types=${['i_magazine']} title="Dergilerim" />`, newspaper: () => html`<${ItemBuyStats} types=${['i_newspaper']} kind="newspaper" /><${ItemShelf} types=${['i_newspaper']} title="Gazetelerim" />`, games: () => html`<${ItemBuyStats} types=${['i_ps5', 'i_pc']} kind="games" /><${ItemShelf} types=${['i_ps5', 'i_pc']} title="Oyunlarım" />`, shopping: () => html`<${ShoppingStats} /><div class="section-h">Alışverişler</div><${EventStats} typeId="shopping" />`, visit: () => html`<${VisitStats} /><div class="section-h">Elle eklediğim ziyaretler</div><${EventStats} typeId="visit" />`,
  };
  let content;
  if (!cur) content = html`
    ${pend > 0 && html`<div class="group" style=${{ marginBottom: '12px' }}><button class="row tap" id="arch-pending" onClick=${() => Nav.push(PlacesScreen)}>
      <span class="badge sm" style=${{ '--c': '#ca8a04' }}>📍</span><div class="main"><div class="title">Bilgisi girilmemiş ${pend} mekân</div><div class="sub">Türünü ve haritadaki yerini gir</div></div>
      <span class="chev"><${Icon} name="right" size=${18} /></span></button></div>`}
    <div class="section-h">Aktiviteler</div>
    <div class="group archlist">${list.map(([k, e, n, tid]) => html`<${ArchRow} k=${k} e=${e} n=${n} tid=${tid} onPick=${setSec} />`)}</div>
    <div class="section-h">Genel</div>
    <div class="group archlist">${ARCH_TOP.map(([k, e, n]) => html`<${ArchRow} k=${k} e=${e} n=${n} onPick=${setSec} />`)}</div>`;
  else if (cur === 'saglik') content = html`
    <div class="group archlist" style=${{ marginTop: '12px' }}>${ARCH_HEALTH.map(([k, e, n]) => html`<${ArchRow} k=${k} e=${e} n=${n} onPick=${setSec} />`)}</div>
    <${HospitalStats} /><div class="section-h">Hastane ziyaretleri</div><${EventStats} typeId="hospital" />`;
  else if (S[cur]) { const C = S[cur]; content = html`<${C} />`; }
  else content = html`${periodBar}<${Body} unit=${unit} p=${p} prev=${prev} firstYear=${firstYear} />
    ${cur === 'acts' && html`<div class="section-h" style=${{ marginTop: '22px' }}>Arşive eklenen / biten</div><${ItemStats} unit=${unit} p=${p} prev=${prev} firstYear=${firstYear} />`}`;
  // v0.63.3 (Ahmet): her bölümün en altında 'Tüm … verilerimi göster' (uykuda kendi düğmesi var).
  const recTypes = !cur || cur === 'sleep' ? null : cur === 'acts' ? '*' : cur === 'health' ? ['measure'] : cur === 'saglik' ? ['hospital']
    : (() => { const x = list.find((y) => y[0] === cur); return x && Store.get('types', x[3]) && Store.get('types', x[3]).mode !== 'item' && !x[3].startsWith('i_') ? [x[3]] : null; })();
  if (recTypes) content = html`${content}<${AllRecordsBtn} types=${recTypes} what=${SEC_WHAT[cur]} name=${cur === 'acts' ? '' : meta[2]} emoji=${meta[1]} />`;
  const back = cur && html`<div class="arch-back"><button class="linkbtn" id="arch-back" onClick=${() => setSec(ARCH_PARENT[cur] || null)}><${Icon} name="back" size=${16} /> ${ARCH_PARENT[cur] ? 'Sağlık' : 'Arşiv'}</button>
    <h2 class="arch-title">${meta[1]} ${meta[2]}</h2></div>`;
  const body = html`${back}${content}`;
  const addBtn = html`<button class="linkbtn" onClick=${() => Nav.push(ItemTypePick)}>Arşive ekle</button>`;
  if (asTab) return html`<div class="screen"><${TopBar} title="Arşiv">${addBtn}<//><div class="wrap">${body}</div></div>`;
  return html`<${Sheet} title="Arşiv ve istatistik" right=${addBtn}>${body}<//>`;
}

// ---------- v0.59: Türlerin kendi istatistiği (Yemek, Film, Tiyatro, Konser, Müsabaka, Eğitim, Sınav, Alışveriş, Ziyaret, Hastane) ----------
const evItem = (id) => { const it = id && Store.get('items', id); return it ? it.title || 'Adsız' : null; };
const evHome = (a) => !a.placeId || a.placeId === homeId();
const EVENT_CFG = {
  food: { unit: 'öğün', by: [['Öğün', (v) => v.meal], ['Nasıl', (v, a) => (evHome(a) ? v.source || 'Ev yapımı' : 'Mekânda (dışarıda)')], ['Nereden sipariş / alındı', (v) => v.from]], places: 'En çok gidilen mekânlar', noHome: true },
  film: { unit: 'izleme', by: [['Platform', (v) => v.platform]], top: ['En çok izlenen filmler', (v) => evItem(v.film)], uniq: ['Farklı film', (v) => v.film] },
  theatre: { unit: 'oyun', by: [['Tür', (v) => v.genre], ['En sık izlediğim oyuncular', (v) => v.cast], ['Oyunlar', (v) => v.name]], places: 'En sık gidilen salonlar' },
  concert: { unit: 'konser', by: [['En sık dinlediğim sanatçılar', (v) => v.artist]], places: 'En sık gidilen salonlar' },
  match: { unit: 'müsabaka', by: [['Nerede', (v) => v.where], ['Branş', (v) => v.branch], ['Takımlar', (v) => [v.team1, v.team2]], ['Organizasyon', (v) => v.org], ['Kanal', (v) => v.channel]], places: 'Stadyum / salonlar' },
  education: { unit: 'ders', by: [['Eğitim şekli', (v) => v.mode], ['Sertifika', (v) => v.cert], ['Eğitimi veren kurum', (v) => v.inst], ['Platform', (v) => v.platform]], top: ['Eğitimler', (v) => v.name], uniq: ['Farklı eğitim', (v) => v.name], noHome: true },
  exam: { unit: 'sınav', by: [['Sınavı düzenleyen kurum', (v) => v.inst], ['Sınavı talep eden kurum', (v) => v.reqInst]], exams: true },
  shopping: { unit: 'alışveriş', by: [['Nereden', (v) => v.where], ['Site', (v) => v.site]], places: 'En çok alışveriş yaptığım yerler' },
  visit: { unit: 'ziyaret', places: 'En çok gittiğim yerler', cities: true, approx: true },
  hospital: { unit: 'ziyaret', by: [['Kurum', (v) => v.inst], ['Branş', (v) => v.branch], ['Doktor', (v) => v.doctor]], places: 'Hastaneler' },
};
function evCount(list, f) {
  const m = {};
  for (const a of list) { let k = f(a.values || {}, a); for (const x of (Array.isArray(k) ? k : [k])) { const s = typeof x === 'string' ? x.trim() : x; if (s) m[s] = (m[s] || 0) + 1; } }
  return Object.entries(m).sort((x, y) => y[1] - x[1]).map(([name, value]) => ({ name, value }));
}
function EventStats({ typeId }) {
  useStore();
  const C = EVENT_CFG[typeId] || { unit: 'kayıt' };
  const t = Store.get('types', typeId) || { name: 'Tür', emoji: '❔', color: '#475569', fields: [] };
  const all = Store.list('activities').filter((a) => a.typeId === typeId && (C.approx ? true : !a.approx) && (a.approx || a.start <= Date.now()))
    .sort((a, b) => (a.approx ? 1 : 0) - (b.approx ? 1 : 0) || b.start - a.start);
  if (!all.length) return html`<div class="group" style=${{ marginTop: '12px' }}><button class="row tap" id=${'ev-add-' + typeId} onClick=${() => Nav.push(ActivityEditor, { typeId })}>
    <${Badge} emoji=${t.emoji} color=${t.color} size="sm" /><div class="main"><div class="title">${t.name} ekle</div><div class="sub">Kayıt ekledikçe istatistikleri burada birikir</div></div>
    <span class="chev"><${Icon} name="right" size=${18} /></span></button></div>`;
  const y0 = new Date(new Date().getFullYear(), 0, 1).getTime();
  const dated = all.filter((a) => !a.approx);
  const thisYear = dated.filter((a) => a.start >= y0).length;
  const spent = all.reduce((s, a) => s + actSpent(a), 0);
  const durs = dated.map(Q.duration).filter(Boolean), dur = durs.reduce((s, x) => s + x, 0);
  const rf = (t.fields || []).find((f) => f.kind === 'rating');
  const rv = rf ? all.map((a) => a.values && a.values[rf.id]).filter((x) => typeof x === 'number' && x > 0) : [];
  const avgR = rv.length ? Math.round((rv.reduce((s, x) => s + x, 0) / rv.length) * 10) / 10 : null;
  const uniq = C.uniq ? new Set(all.map((a) => C.uniq[1](a.values || {})).filter(Boolean)).size : null;
  const tiles = [['Toplam', all.length + ' ' + C.unit], [String(new Date().getFullYear()), thisYear + ' ' + C.unit]];
  if (uniq !== null) tiles.push([C.uniq[0], uniq]);
  if (spent) tiles.push(['Harcama', F.money(spent)]);
  if (avgR !== null) tiles.push([rf.name === 'Puanım' ? 'Ortalama puanım' : 'Ortalama ' + rf.name.toLocaleLowerCase(TR), F.num(avgR) + ' / ' + (rf.max || 5)]);
  if (dur) tiles.push(['Toplam süre', fmtHours(dur)]);
  if (spent && all.filter(actSpent).length > 1) tiles.push(['Ortalama ücret', F.money(spent / all.filter(actSpent).length)]);
  const bars = (C.by || []).map(([l, f]) => [l, evCount(all, f)]).filter(([, r]) => r.length);
  const top = C.top ? evCount(all, C.top[1]).filter((r) => r.value > 1).slice(0, 10) : [];
  const pl = C.places ? evCount(all.filter((a) => !(C.noHome && evHome(a))), (v, a) => { const p = a.placeId && Store.get('places', a.placeId); return p ? p.id : null; }).slice(0, 8)
    .map((r) => ({ id: r.name, name: Store.get('places', r.name).name, value: r.value })) : [];
  const cities = C.cities ? evCount(all, (v, a) => { const p = a.placeId && Store.get('places', placeRootId ? placeRootId(a.placeId) : a.placeId); return p ? p.city || p.country : null; }).slice(0, 8) : [];
  const exams = C.exams ? all.filter((a) => a.values && (a.values.score != null || a.values.rank != null || a.values.name)) : [];
  const years = []; for (const a of all) { const k = a.approx ? 'Tarihi belirsiz' : String(new Date(a.start).getFullYear()); if (!years.length || years[years.length - 1].k !== k) years.push({ k, list: [] }); years[years.length - 1].list.push(a); }
  return html`<div class=${'evstats ev-' + typeId}>
    <div class="tiles" style=${{ marginTop: '12px', flexWrap: 'wrap' }}>${tiles.slice(0, 3).map(([k, v]) => html`<${Tile} k=${k} v=${v} />`)}</div>
    ${tiles.length > 3 && html`<div class="tiles" style=${{ marginTop: '8px' }}>${tiles.slice(3, 6).map(([k, v]) => html`<${Tile} k=${k} v=${v} />`)}</div>`}
    ${exams.length > 0 && html`<div class="section-h">Sınav sonuçlarım</div><div class="group tablewrap"><table class="tbl" id="exam-table">
      <thead><tr><th>Sınav</th><th>Tarih</th><th>Puan</th><th>Sıra</th></tr></thead>
      <tbody>${exams.map((a) => html`<tr class="tap" onClick=${() => Nav.push(ActivityDetail, { id: a.id })}><td>${a.values.name || Q.title(a)}</td><td>${a.approx ? approxLabel(a.approx) : F.shortDate(a.start)}</td>
        <td class="num">${a.values.score != null ? F.num(a.values.score) : '–'}</td><td class="num">${a.values.rank != null ? F.num(a.values.rank) : '–'}</td></tr>`)}</tbody></table></div>`}
    ${top.length > 0 && html`<div class="section-h">${C.top[0]}</div><${HBars} rows=${top} fmt=${(x) => x + ' kez'} />`}
    ${bars.map(([l, r]) => html`<div class="section-h">${l}</div><${HBars} rows=${r.slice(0, 8)} fmt=${(x) => x + ' kez'} />`)}
    ${pl.length > 0 && html`<div class="section-h">${C.places}</div><${HBars} rows=${pl} fmt=${(x) => x + ' kez'} onPick=${(r) => Nav.push(PlaceSummary, { id: r.id })} />`}
    ${cities.length > 0 && html`<div class="section-h">Şehirler</div><${HBars} rows=${cities} fmt=${(x) => x + ' kez'} />`}
    ${years.map((g) => html`<div class="section-h"><span>${g.k}</span><span class="right muted">${g.list.length} ${C.unit}</span></div>
      <div class="group">${g.list.slice(0, 100).map((a) => html`<${ActivityRow} a=${a} showDate=${true} />`)}</div>`)}
  </div>`;
}

// ---------- v0.84 (Ahmet): Arşiv › Alışveriş istatistikleri ----------
const shOnline = (a) => (a.values || {}).where === ONLINE;
const shStore = (a) => (shOnline(a) ? ((a.values || {}).site || '').trim() || 'Site belirtilmedi' : (Store.get('places', a.placeId) || {}).name || 'Mekân belirtilmedi');
const shLines = (a) => (Array.isArray((a.values || {}).products) ? a.values.products : []);
/** Alışverişin gideri kategori kategori: [{catId, amount}] (ürünlere bölündüyse bölüşüm). */
const shCats = (a) => { const c = a.cost; if (!c || c.income || !(c.amount > 0)) return [];
  return Array.isArray(c.split) && c.split.length > 1 ? c.split.map((p) => ({ catId: Store.get('cats', p.catId) ? p.catId : M.resolve(c, false), amount: p.amount })) : [{ catId: M.resolve(c, false), amount: c.amount }]; };
function ShoppingStats() {
  useStore();
  const [f, setF] = useState('all');
  const all0 = Store.list('activities').filter((a) => a.typeId === 'shopping' && !a.approx && a.start <= Date.now()).sort((a, b) => b.start - a.start);
  if (!all0.length) return null;
  const all = f === 'all' ? all0 : all0.filter((a) => (f === 'online' ? shOnline(a) : !shOnline(a)));
  const yr = new Date().getFullYear(), y0 = new Date(yr, 0, 1).getTime(), m0 = new Date(yr, new Date().getMonth(), 1).getTime();
  const paid = all.filter((a) => actSpent(a) > 0), spent = paid.reduce((t, a) => t + actSpent(a), 0);
  const yAll = all.filter((a) => a.start >= y0), ySpent = yAll.reduce((t, a) => t + actSpent(a), 0), mSpent = all.filter((a) => a.start >= m0).reduce((t, a) => t + actSpent(a), 0);
  const biggest = paid.reduce((b, a) => (!b || actSpent(a) > actSpent(b) ? a : b), null);
  const ago = (t) => { const d = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 86400e3); return d <= 0 ? 'bugün' : d + ' gün önce'; };
  // Mağazada / İnternetten
  const on = all0.filter(shOnline), off = all0.filter((a) => !shOnline(a));
  const sum = (l) => l.reduce((t, a) => t + actSpent(a), 0);
  // Mağazalar / siteler: sayı + harcama + son
  const sm = {}; for (const a of all) { const k = shOnline(a) ? 's:' + shStore(a).toLocaleLowerCase(TR) : 'p:' + (a.placeId || '-'); const r = sm[k] || (sm[k] = { name: shStore(a), n: 0, sum: 0, last: a, online: shOnline(a), placeId: a.placeId }); r.n++; r.sum += actSpent(a); }
  const stores = Object.values(sm).sort((x, y) => y.n - x.n || y.sum - x.sum);
  // AVM / üst mekân (mağaza bir AVM'nin içindeyse)
  const mm = {}; for (const a of all) if (!shOnline(a) && a.placeId && typeof placeRootId === 'function') { const r = placeRootId(a.placeId); if (r && r !== a.placeId && Store.get('places', r)) { const e = mm[r] || (mm[r] = { id: r, name: Store.get('places', r).name, value: 0 }); e.value++; } }
  const malls = Object.values(mm).sort((x, y) => y.value - x.value).slice(0, 8);
  // Kategoriler
  const cm = {}; for (const a of all) for (const p of shCats(a)) { const k = p.catId || '-'; cm[k] = (cm[k] || 0) + p.amount; }
  const cats = Object.entries(cm).map(([id, value]) => ({ name: id === '-' ? 'Kategorisiz' : M.path(id), value: Math.round(value * 100) / 100 })).sort((x, y) => y.value - x.value).slice(0, 10);
  // Ürünler
  const lines = all.flatMap((a) => shLines(a).map((l) => ({ l, a })));
  const pm = {}; for (const { l } of lines) { const k = prodKey(l); const r = pm[k] || (pm[k] = { name: prodName({ kind: l.kind, brand: l.brand, model: l.model, title: l.title }), value: 0 }); r.value += l.count || 1; }
  const prods = Object.values(pm).sort((x, y) => y.value - x.value).slice(0, 10);
  const itemsN = lines.reduce((t, x) => t + (x.l.count || 1), 0);
  const arch = lines.filter((x) => x.l.itemId && Store.get('items', x.l.itemId));
  // Süre (mağazada)
  const durL = all.filter((a) => !shOnline(a) && Q.duration(a) > 0), totalDur = durL.reduce((t, a) => t + Q.duration(a), 0);
  const longest = durL.reduce((b, a) => (!b || Q.duration(a) > Q.duration(b) ? a : b), null);
  // Günler / saatler
  const wd = DAY_NAMES.map((n) => ({ name: n, value: 0 })); for (const a of all) wd[(new Date(a.start).getDay() + 6) % 7].value++;
  const hr = [['Sabah (06–12)', 6, 12], ['Öğleden sonra (12–17)', 12, 17], ['Akşam (17–22)', 17, 22], ['Gece (22–06)', 22, 30]].map(([name, s, e]) => ({ name, value: all.filter((a) => { let h = new Date(a.start).getHours(); if (h < 6) h += 24; return h >= s && h < e; }).length })).filter((r) => r.value);
  // Mağaza puanları
  const rs = {}; for (const a of all) { const r = a.values && a.values.placeRate; if (!shOnline(a) && a.placeId && typeof r === 'number' && r > 0) (rs[a.placeId] = rs[a.placeId] || []).push(r); }
  const rate = Object.entries(rs).filter(([id]) => Store.get('places', id)).map(([id, l]) => ({ id, name: Store.get('places', id).name, value: Math.round((l.reduce((t, x) => t + x, 0) / l.length) * 10) / 10 })).sort((a, b) => b.value - a.value).slice(0, 8);
  const BTile = ({ k, a, title, sub, id }) => html`<button class="tile tap" id=${id} style=${{ textAlign: 'left', font: 'inherit', color: 'inherit', border: 'none' }} onClick=${a && (() => Nav.push(ActivityDetail, { id: a.id }))} disabled=${!a}><div class="k">${k}</div><div class="v" style=${{ fontSize: '15px' }}>${a ? html`<div style=${{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>${title}</div><small class="muted">${sub}</small>` : '–'}</div></button>`;
  const last = all[0], FL = [['all', 'Tümü'], ['store', '🏬 Mağazada'], ['online', '🌐 İnternetten']];
  const filt = html`<div class="chips" id="sh-filter" style=${{ marginTop: '12px' }}>${FL.map(([k, l]) => html`<button class=${'chip' + (f === k ? ' on' : '')} onClick=${() => setF(k)}>${l}</button>`)}</div>`;
  if (!all.length) return html`<div id="sh-stats">${filt}<p class="note">Bu türde alışveriş yok.</p></div>`;
  return html`<div id="sh-stats">
    ${filt}
    <div class="section-h">Alışverişlerim</div>
    <div class="tiles">
      <${Tile} k="Toplam alışveriş" v=${all.length} />
      <${Tile} k=${String(yr)} v=${yAll.length + ' alışveriş'} />
      <${Tile} k="Alınan ürün" v=${itemsN ? itemsN + ' adet' : '–'} />
    </div>
    <div class="tiles" style=${{ marginTop: '8px' }}>
      <${Tile} k="Toplam harcama" v=${spent ? F.money(spent) : '–'} cls=${spent ? 'expense' : ''} />
      <${Tile} k=${yr + ' harcama'} v=${ySpent ? F.money(ySpent) : '–'} cls=${ySpent ? 'expense' : ''} />
      <${Tile} k="Bu ay" v=${mSpent ? F.money(mSpent) : '–'} cls=${mSpent ? 'expense' : ''} />
    </div>
    <div class="tiles two" style=${{ marginTop: '8px' }}>
      <${BTile} k="Son alışverişim" a=${last} title=${shStore(last)} sub=${F.shortDate(last.start) + ' · ' + ago(last.start)} id="sh-last" />
      <${BTile} k="En büyük alışveriş" a=${biggest} title=${biggest && shStore(biggest)} sub=${biggest && F.money(actSpent(biggest)) + ' · ' + F.shortDate(biggest.start)} id="sh-biggest" />
    </div>
    <div class="tiles two" style=${{ marginTop: '8px' }}>
      <${Tile} k="Ortalama sepet" v=${paid.length ? F.money(spent / paid.length) : '–'} />
      <${Tile} k="Farklı mağaza / site" v=${stores.length} />
    </div>
    ${f === 'all' && on.length > 0 && off.length > 0 && html`<div class="section-h">Mağazada mı, internetten mi?</div><div id="sh-where"><${HBars} rows=${[{ name: '🏬 Mağazada', value: off.length, s: sum(off) }, { name: '🌐 İnternetten', value: on.length, s: sum(on) }]} fmt=${(x) => x + ' kez'} />
      <p class="note">Harcama: mağazada ${F.money(sum(off))}, internetten ${F.money(sum(on))}.</p></div>`}
    <${TheatreCount} all=${all} u="alışveriş" w=${['alışveriş harcaması', 'alışveriş sayısı']} idp="sh" whatL=${['Alışveriş sayısı', 'Harcama']} />
    ${cats.length > 0 && html`<div class="section-h">Neye harcadım (gider kategorileri)</div><div id="sh-cats"><${HBars} rows=${cats} fmt=${F.money} /></div>`}
    <div class="section-h">En çok alışveriş yaptığım yerler</div>
    <div class="group tablewrap" id="sh-stores"><table class="tbl"><thead><tr><th>Mağaza / site</th><th>Kez</th><th>Harcama</th><th>Son</th></tr></thead>
      <tbody>${stores.slice(0, 15).map((r) => html`<tr class="tap" onClick=${() => (!r.online && r.placeId && Store.get('places', r.placeId) ? Nav.push(PlaceSummary, { id: r.placeId }) : Nav.push(ActivityDetail, { id: r.last.id }))}><td>${r.online ? '🌐 ' : ''}${r.name}</td><td class="num">${r.n}</td><td class="num">${r.sum ? F.money(r.sum) : '–'}</td><td class="num">${F.shortDate(r.last.start)}</td></tr>`)}</tbody></table></div>
    ${malls.length > 0 && html`<div class="section-h">AVM'ler</div><div id="sh-malls"><${HBars} rows=${malls} fmt=${(x) => x + ' alışveriş'} onPick=${(r) => Nav.push(PlaceSummary, { id: r.id })} /></div>`}
    ${prods.length > 0 && html`<div class="section-h">En çok aldığım ürünler <span class="right muted">fiyatlar Ürünler'de</span></div><div id="sh-prods"><${HBars} rows=${prods} fmt=${(x) => x + ' adet'} /></div>`}
    ${arch.length > 0 && html`<div class="section-h">Arşive giren eşyalar</div><div class="group" id="sh-arch">${arch.slice(0, 20).map(({ l, a }) => { const it = Store.get('items', l.itemId), t = Store.get('types', it.typeId) || {}; return html`<button class="row tap" onClick=${() => Nav.push(ItemDetail, { id: it.id })}>
      <span class="badge sm" style=${{ '--c': t.color || '#059669' }}>${t.emoji || '🛒'}</span><div class="main"><div class="title">${it.title || prodName(l)}</div><div class="sub">${t.name || ''} · ${F.shortDate(a.start)} · ${shStore(a)}</div></div><div class="num">${l.price > 0 ? F.money(l.price) : ''}</div></button>`; })}</div>`}
    ${durL.length > 0 && html`<div class="section-h">Mağazada geçen süre</div>
    <div class="tiles">
      <${Tile} k="Toplam" v=${fmtHours(totalDur)} />
      <${Tile} k="Ortalama" v=${F.dur(Math.round(totalDur / durL.length))} />
      <${BTile} k="En uzun" a=${longest} title=${longest && F.dur(Q.duration(longest))} sub=${longest && shStore(longest)} id="sh-longest" />
    </div>`}
    <div class="section-h">Hangi gün alışveriş yapıyorum</div><div id="sh-days"><${HBars} rows=${wd} fmt=${(x) => x + ' kez'} /></div>
    ${hr.length > 0 && html`<div class="section-h">Günün hangi saatinde</div><div id="sh-hours"><${HBars} rows=${hr} fmt=${(x) => x + ' kez'} /></div>`}
    ${rate.length > 0 && html`<div class="section-h">Mağaza puanlarım</div><div id="sh-rate"><${HBars} rows=${rate} fmt=${(v) => F.num(v) + ' / 5 ⭐'} onPick=${(r) => Nav.push(PlaceSummary, { id: r.id })} /></div>`}
  </div>`;
}

// ---------- v0.86 (Ahmet): Arşiv › Dergi / Gazete / Oyunlar istatistikleri ----------
// Fiyat: eşyanın kendi ücreti ya da alışveriş kaydındaki ürün satırının ücreti. Tarih: satın alma / edinme tarihi.
function ibPrice(it) {
  if (it.buy && it.buy.amount > 0) return it.buy.amount;
  const sh = it.buy && it.buy.shopId && Store.get('activities', it.buy.shopId);
  const l = sh && shLines(sh).find((x) => x.itemId === it.id);
  return l && l.price > 0 ? l.price / (l.count > 0 ? l.count : 1) : 0;
}
const ibDate = (it) => (it.buy && it.buy.date) || it.gotAt || it.finishedAt || it.createdAt || 0;
function ibFrom(it) {
  const sh = it.buy && it.buy.shopId && Store.get('activities', it.buy.shopId);
  if (sh) return shStore(sh);
  return (it.buy && (it.buy.seller || '').trim()) || '';
}
const ibName = (it) => (it.title || '').trim() || 'Adsız';
function ibRank(list, keyOf, extra) {
  const m = {}; for (const it of list) { const n = keyOf(it); if (!n) continue; const k = String(n).toLocaleLowerCase(TR); const r = m[k] || (m[k] = { name: String(n), value: 0, sum: 0, last: it }); r.value++; r.sum += ibPrice(it); if (ibDate(it) > ibDate(r.last)) r.last = it; }
  return Object.values(m).sort((a, b) => b.value - a.value || b.sum - a.sum);
}
/** kind: 'magazine' | 'newspaper' | 'games' */
function ItemBuyStats({ types, kind }) {
  useStore();
  const [f, setF] = useState('all');
  const all0 = Store.list('items').filter((i) => types.includes(i.typeId)).sort((a, b) => ibDate(b) - ibDate(a));
  if (!all0.length) return null;
  const games = kind === 'games';
  const all = f === 'all' ? all0 : all0.filter((i) => i.typeId === f);
  const W = { magazine: ['dergi', 'Dergi'], newspaper: ['gazete', 'Gazete'], games: ['oyun', 'Oyun'] }[kind];
  const now = new Date(), yr = now.getFullYear(), y0 = new Date(yr, 0, 1).getTime(), m0 = new Date(yr, now.getMonth(), 1).getTime();
  const pr = all.map((i) => [i, ibPrice(i)]), paid = pr.filter((x) => x[1] > 0);
  const spent = paid.reduce((t, x) => t + x[1], 0);
  const yL = all.filter((i) => ibDate(i) >= y0), mL = all.filter((i) => ibDate(i) >= m0);
  const ySpent = yL.reduce((t, i) => t + ibPrice(i), 0);
  const dear = paid.reduce((b, x) => (!b || x[1] > b[1] ? x : b), null), cheap = paid.reduce((b, x) => (!b || x[1] < b[1] ? x : b), null);
  const names = ibRank(all, ibName);
  const top = names[0];
  const last = all[0], first = all[all.length - 1];
  // Aylık / Yıllık grafik: TheatreCount sahte kayıtlarla (start, cost)
  const pseudo = all.filter((i) => ibDate(i)).map((i) => ({ id: i.id, start: ibDate(i), cost: { amount: ibPrice(i), income: false } }));
  // Yıl yıl tablo
  const ym = {}; for (const i of all) { const t = ibDate(i); if (!t) continue; const y = new Date(t).getFullYear(); const r = ym[y] || (ym[y] = { y, n: 0, s: 0, top: {} }); r.n++; r.s += ibPrice(i); const k = ibName(i); r.top[k] = (r.top[k] || 0) + 1; }
  const years = Object.values(ym).sort((a, b) => b.y - a.y);
  const from = ibRank(all, ibFrom);
  const v = (i, k) => (i.values || {})[k];
  const pubs = kind === 'magazine' ? ibRank(all, (i) => v(i, 'publisher')) : games ? ibRank(all, (i) => v(i, 'pub')) : [];
  const genres = kind !== 'magazine' ? ibRank(all, (i) => v(i, 'genre')) : [];
  const devs = games ? ibRank(all, (i) => v(i, 'dev')) : [];
  const relY = games ? ibRank(all, (i) => v(i, 'year') || (v(i, 'release') ? new Date(v(i, 'release')).getFullYear() : null)).sort((a, b) => Number(b.name) - Number(a.name)) : [];
  const acq = games ? [['buy', '🛒 Satın aldım'], ['gift', '🎁 Hediye'], ['free', '🆓 Ücretsiz']].map(([k, n]) => ({ name: n, value: all.filter((i) => (i.acq || 'buy') === k).length })).filter((r) => r.value) : [];
  const ago = (t) => { const d = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 86400e3); return d <= 0 ? 'bugün' : d + ' gün önce'; };
  const open = (it) => it && Nav.push(ItemDetail, { id: it.id });
  const BTile = ({ k, it, title, sub, id }) => html`<button class="tile tap" id=${id} style=${{ textAlign: 'left', font: 'inherit', color: 'inherit', border: 'none' }} onClick=${it && (() => open(it))} disabled=${!it}><div class="k">${k}</div><div class="v" style=${{ fontSize: '15px' }}>${it ? html`<div style=${{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>${title}</div><small class="muted">${sub}</small>` : '–'}</div></button>`;
  const idp = { magazine: 'mg', newspaper: 'np', games: 'gm' }[kind];
  const filt = games && new Set(all0.map((i) => i.typeId)).size > 1 && html`<div class="chips" id="gm-filter" style=${{ marginTop: '12px' }}>${[['all', 'Tümü'], ['i_ps5', '🕹️ PS5'], ['i_pc', '💻 PC']].map(([k, l]) => html`<button class=${'chip' + (f === k ? ' on' : '')} onClick=${() => setF(k)}>${l}</button>`)}</div>`;
  if (!all.length) return html`<div id=${idp + '-stats'}>${filt}<p class="note">Bu türde oyun yok.</p></div>`;
  return html`<div id=${idp + '-stats'}>
    ${filt}
    <div class="section-h">${W[1]} istatistiklerim</div>
    <div class="tiles">
      <${Tile} k=${'Toplam ' + W[0]} v=${all.length} />
      <${Tile} k=${String(yr)} v=${yL.length + ' ' + W[0]} />
      <${Tile} k="Bu ay" v=${mL.length + ' ' + W[0]} />
    </div>
    <div class="tiles" style=${{ marginTop: '8px' }}>
      <${Tile} k="Toplam harcama" v=${spent ? F.money(spent) : '–'} cls=${spent ? 'expense' : ''} />
      <${Tile} k=${yr + ' harcama'} v=${ySpent ? F.money(ySpent) : '–'} cls=${ySpent ? 'expense' : ''} />
      <${Tile} k=${games ? 'Ortalama fiyat' : 'Farklı ' + W[0]} v=${games ? (paid.length ? F.money(spent / paid.length) : '–') : names.length} />
    </div>
    <div class="tiles two" style=${{ marginTop: '8px' }}>
      ${!games && html`<${Tile} k=${'En çok aldığım ' + W[0]} v=${top ? html`<span id=${idp + '-top'} style=${{ fontSize: '15px' }}>${top.name} <small class="muted">${top.value} kez</small></span>` : '–'} />`}
      <${BTile} k=${'En pahalı ' + W[0]} it=${dear && dear[0]} title=${dear && ibName(dear[0])} sub=${dear && F.money(dear[1]) + ' · ' + F.shortDate(ibDate(dear[0]))} id=${idp + '-dear'} />
      ${games && html`<${BTile} k="En ucuz oyun" it=${cheap && cheap[0]} title=${cheap && ibName(cheap[0])} sub=${cheap && F.money(cheap[1])} id="gm-cheap" />`}
    </div>
    <div class="tiles two" style=${{ marginTop: '8px' }}>
      <${BTile} k=${'Son aldığım ' + W[0]} it=${last} title=${ibName(last)} sub=${ibDate(last) ? F.shortDate(ibDate(last)) + ' · ' + ago(ibDate(last)) : ''} id=${idp + '-last'} />
      <${BTile} k=${'İlk ' + W[0]} it=${first} title=${ibName(first)} sub=${ibDate(first) ? F.shortDate(ibDate(first)) : ''} id=${idp + '-first'} />
    </div>
    ${pseudo.length > 0 && html`<${TheatreCount} all=${pseudo} u=${W[0]} w=${[W[0] + ' harcaması', W[0] + ' sayısı']} idp=${idp} defUnit="month" whatL=${[W[1] + ' sayısı', 'Harcama']} />`}
    ${years.length > 0 && html`<div class="section-h">Yıl yıl</div>
    <div class="group tablewrap" id=${idp + '-years'}><table class="tbl"><thead><tr><th>Yıl</th><th>${W[1]}</th><th>Harcama</th>${!games && html`<th>En çok</th>`}</tr></thead>
      <tbody>${years.map((r) => { const t = Object.entries(r.top).sort((a, b) => b[1] - a[1])[0]; return html`<tr><td>${r.y}</td><td class="num">${r.n}</td><td class="num">${r.s ? F.money(r.s) : '–'}</td>${!games && html`<td>${t ? t[0] + ' (' + t[1] + ')' : ''}</td>`}</tr>`; })}</tbody></table></div>`}
    ${!games && names.length > 0 && html`<div class="section-h">En çok aldığım ${W[0]}lar</div>
    <div class="group tablewrap" id=${idp + '-names'}><table class="tbl"><thead><tr><th>${W[1]}</th><th>Kez</th><th>Harcama</th><th>Son</th></tr></thead>
      <tbody>${names.slice(0, 20).map((r) => html`<tr class="tap" onClick=${() => open(r.last)}><td>${r.name}</td><td class="num">${r.value}</td><td class="num">${r.sum ? F.money(r.sum) : '–'}</td><td class="num">${ibDate(r.last) ? F.shortDate(ibDate(r.last)) : ''}</td></tr>`)}</tbody></table></div>`}
    ${games && paid.length > 0 && html`<div class="section-h">En pahalı oyunlarım</div><div id="gm-prices"><${HBars} rows=${paid.slice().sort((a, b) => b[1] - a[1]).slice(0, 10).map(([i, p]) => ({ name: ibName(i), value: p, it: i }))} fmt=${F.money} onPick=${(r) => open(r.it)} /></div>`}
    ${games && f === 'all' && new Set(all.map((i) => i.typeId)).size > 1 && html`<div class="section-h">PS5 mi, PC mi?</div><div id="gm-plat"><${HBars} rows=${[['i_ps5', '🕹️ PS5'], ['i_pc', '💻 PC']].map(([t, n]) => { const l = all.filter((i) => i.typeId === t); return { name: n, value: l.length, extra: F.money(l.reduce((s, i) => s + ibPrice(i), 0)) }; })} fmt=${(x) => x + ' oyun'} /></div>`}
    ${acq.length > 1 && html`<div class="section-h">Nasıl edindim</div><div id="gm-acq"><${HBars} rows=${acq} fmt=${(x) => x + ' oyun'} /></div>`}
    ${genres.length > 0 && html`<div class="section-h">Türler</div><div id=${idp + '-genres'}><${HBars} rows=${genres.slice(0, 10)} fmt=${(x) => x + ' ' + W[0]} /></div>`}
    ${devs.length > 0 && html`<div class="section-h">Geliştiriciler</div><div id="gm-devs"><${HBars} rows=${devs.slice(0, 10)} fmt=${(x) => x + ' oyun'} /></div>`}
    ${pubs.length > 0 && html`<div class="section-h">${games ? 'Dağıtıcılar' : 'Yayınevleri'}</div><div id=${idp + '-pubs'}><${HBars} rows=${pubs.slice(0, 10)} fmt=${(x) => x + ' ' + W[0]} /></div>`}
    ${relY.length > 0 && html`<div class="section-h">Çıkış yılları</div><div id="gm-rel"><${HBars} rows=${relY.slice(0, 15)} fmt=${(x) => x + ' oyun'} /></div>`}
    ${from.length > 0 && html`<div class="section-h">Nereden aldım</div><div id=${idp + '-from'}><${HBars} rows=${from.slice(0, 10).map((r) => ({ ...r, extra: r.sum ? F.money(r.sum) : '' }))} fmt=${(x) => x + ' kez'} /></div>`}
  </div>`;
}

// ---------- v0.85 (Ahmet): Arşiv › Ziyaret = BÜTÜN mekânların genel istatistiği (yalnız elle eklenen ziyaret kayıtları değil) ----------
// Mekân ziyareti = Akış'taki mekân kutusu (art arda aynı mekândaki kayıtlar tek ziyaret). Ev sıralamalara girmez.
// Taşıtlar km: Ulaşım kayıtları (Yaya dahil) + Şehirlerarası seyahat + kayıtsız iki mekân arası (Akış'taki gibi otomatik araba, yaklaşık km).
const vsVeh = (by) => (by === OWN_CAR || !by ? 'Araba' : by);
const vsVehEmoji = (by) => { const v = vehicleOf(by); return v ? v[1] : (TRAVEL_VE[by] || ['🧭'])[0]; };
/** İki mekân arası araba km'si: rota önbellekte varsa o, yoksa kuş uçuşu × 1,25 (internetten istek atmaz). */
function vsCarKm(a, b) {
  const d = distKm(a, b); if (d < 0.05 || d > TRIP_AUTO_MAX) return 0;
  const c = d <= AUTO_MAX_KM && autoCache[autoKey(a, b)];
  return c && !c.fail && c.km ? c.km : Math.round(d * 1.25 * 10) / 10;
}
function vsMoveKm(a) {
  const v = a.values || {}, P = (id) => Store.get('places', id);
  if (a.typeId === 'travel') { if (typeof v.km === 'number' && v.km > 0) return v.km; const t = tripKm(v, a.route); return t ? t.km : 0; }
  if (Number(v.km) > 0) return Number(v.km);
  if (a.route && a.route.km) return a.route.km;
  const f = P(v.from), t = P(v.to); return hasLoc(f) && hasLoc(t) ? Math.round(distKm(f, t) * 10) / 10 : 0;
}
/** Bütün mekân ziyaretleri ve yolculuklar (km). */
function placeVisits() {
  const now = Date.now(), ok = (a) => !a.approx && !Q.planned(a) && a.start <= now;
  const moves = [];
  const moveT = [];
  for (const a of Store.list('activities')) {
    if (!ok(a)) continue;
    const t = Store.get('types', a.typeId) || {};
    if (!(t.transport || a.typeId === 'travel')) continue;
    moveT.push(a.start);
    const km = vsMoveKm(a);
    if (km > 0) moves.push({ by: vsVeh((a.values || {}).by), km, t: a.start, id: a.id });
  }
  const acts = Q.feedActivities().filter(ok).sort((a, b) => a.start - b.start);
  const visits = []; let prev = null;
  for (const b of placeBlocks(acts)) {
    if (b.kind !== 'place') continue;
    const p = b.place, root = Store.get('places', placeRootId(p.id)) || p;
    visits.push({ p, start: b.start, end: b.end, dur: b.end > b.start ? (b.end - b.start) / 60000 : 0 });
    if (prev && prev.root.id !== root.id && b.start - prev.end <= 86400e3 && hasLoc(prev.root) && hasLoc(root) && !moveT.some((m) => m >= prev.start && m <= b.start)) {
      const km = vsCarKm(prev.root, root);
      if (km) moves.push({ by: 'Araba', km, t: b.start, auto: true });
    }
    prev = { root, start: b.start, end: Math.max(b.end, b.start) };
  }
  return { visits, moves };
}
const vsTop = (m) => Object.values(m).sort((x, y) => y.value - x.value || (y.dur || 0) - (x.dur || 0));
function vsGroup(visits, moves) {
  const pl = {}, kd = {}, vh = {};
  for (const v of visits) {
    const r = pl[v.p.id] || (pl[v.p.id] = { id: v.p.id, name: v.p.name, icon: placeEmoji(v.p) || '📍', value: 0, dur: 0 }); r.value++; r.dur += v.dur;
    const k = (v.p.kind || '').trim() || 'Türü girilmemiş';
    const q = kd[k] || (kd[k] = { name: k, icon: kindEmoji(k) || '📍', value: 0, dur: 0 }); q.value++; q.dur += v.dur;
  }
  for (const m of moves) { const r = vh[m.by] || (vh[m.by] = { name: m.by, icon: vsVehEmoji(m.by), value: 0, n: 0 }); r.value += m.km; r.n++; }
  return { places: vsTop(pl), kinds: vsTop(kd), veh: vsTop(vh).map((r) => ({ ...r, value: Math.round(r.value * 10) / 10 })) };
}
const fmtKm = (x) => F.num(Math.round(x)) + ' km';
function VisitStats() {
  useStore(); useAutoRoutes();
  const [unit, setUnit] = useState('month');
  const [off, setOff] = useState(0);
  const { visits: all0, moves: allM } = placeVisits();
  if (!all0.length && !allM.length) return null;
  const home = homeId();
  const allV = all0.filter((v) => v.p.id !== home);
  const p = period(unit, off);
  const inP = (t) => t >= p.s && t < p.e;
  const V = allV.filter((v) => inP(v.start)), Mv = allM.filter((m) => inP(m.t));
  const G = vsGroup(V, Mv);
  const first = {}; for (const v of allV) if (!first[v.p.id]) first[v.p.id] = v;
  const fresh = Object.values(first).filter((v) => inP(v.start)).sort((a, b) => b.start - a.start);
  const days = {}; for (const v of V) { const k = dayKey(v.start); (days[k] = days[k] || new Set()).add(v.p.id); }
  const busy = Object.entries(days).sort((a, b) => b[1].size - a[1].size || (a[0] < b[0] ? 1 : -1))[0];
  const totalKm = Mv.reduce((t, m) => t + m.km, 0), outDur = V.reduce((t, v) => t + v.dur, 0);
  const t0 = Math.min(...[...allV.map((v) => v.start), ...allM.map((m) => m.t)]);
  const canBack = unit !== 'all' && p.s > t0;
  const what = unit === 'month' ? 'bu ay' : unit === 'year' ? 'bu yıl' : 'tüm zamanlarda';
  // Ay ay (yıl seçiliyken) ya da yıl yıl (Tümü): en çok gidilen mekân / tür / taşıt
  let rows = [];
  if (unit !== 'month') {
    const bk = unit === 'year' ? buckets('year', p) : (() => { const o = []; for (let y = new Date(t0).getFullYear(); y <= new Date().getFullYear(); y++) o.push({ s: new Date(y, 0, 1).getTime(), e: new Date(y + 1, 0, 1).getTime(), long: String(y) }); return o; })();
    rows = bk.map((b) => { const g = vsGroup(V.filter((v) => v.start >= b.s && v.start < b.e), Mv.filter((m) => m.t >= b.s && m.t < b.e)); return { l: b.long, g }; }).filter((r) => r.g.places.length || r.g.veh.length).reverse();
  }
  const kmData = fill(buckets(unit, p), Mv, (m) => m.t, (m) => m.km).map((d) => ({ ...d, value: Math.round(d.value * 10) / 10 }));
  const cell = (r, f) => (r ? html`${r.icon} ${r.name} <span class="muted small">${f(r)}</span>` : '–');
  return html`<div class="vsstats" id="vs-stats">
    <div class="period" style=${{ marginTop: '12px' }}>
      <div class="chips" id="vs-units">${[['month', 'Aylık'], ['year', 'Yıllık'], ['all', 'Tümü']].map(([k, l]) => html`<button class=${'chip' + (unit === k ? ' on' : '')} onClick=${() => { setUnit(k); setOff(0); }}>${l}</button>`)}</div>
      ${unit !== 'all' && html`<div class="cal-h" style=${{ margin: '8px 0 0' }}>
        <button class="iconbtn" aria-label="Önceki dönem" disabled=${!canBack} onClick=${() => setOff(off - 1)}><${Icon} name="back" size=${16} /></button>
        <h2 style=${{ fontSize: '17px' }} id="vs-period">${p.label}</h2>
        <button class="iconbtn" aria-label="Sonraki dönem" disabled=${off >= 0} onClick=${() => setOff(off + 1)}><${Icon} name="right" size=${16} /></button>
      </div>`}
    </div>
    <div class="tiles" id="vs-tiles" style=${{ marginTop: '12px' }}>
      <${Tile} k="Farklı mekân" v=${G.places.length} />
      <${Tile} k="Mekân ziyareti" v=${V.length} />
      <${Tile} k="İlk kez gittiğim" v=${fresh.length} />
    </div>
    <div class="tiles" id="vs-tiles2" style=${{ marginTop: '8px' }}>
      <${Tile} k="Toplam yol" v=${totalKm ? fmtKm(totalKm) : '–'} />
      <${Tile} k="Dışarıda geçen" v=${outDur ? fmtHours(outDur) : '–'} />
      <${Tile} k="En çok gezdiğim gün" v=${busy ? busy[1].size + ' mekân' : '–'} />
    </div>
    ${busy && busy[1].size > 1 && html`<p class="note" id="vs-busy">En çok mekân gezdiğin gün: ${F.shortDate(new Date(busy[0] + 'T12:00:00'))}. Sıralamalarda Ev yok.</p>`}
    <div class="section-h">En çok gittiğim mekânlar <span class="right muted">${what}</span></div>
    ${G.places.length ? html`<div id="vs-places"><${HBars} rows=${G.places.slice(0, 10).map((r) => ({ ...r, extra: r.dur ? F.dur(Math.round(r.dur)) : '' }))} fmt=${(x) => x + ' kez'} onPick=${(r) => Nav.push(PlaceSummary, { id: r.id })} /></div>` : html`<p class="note">Bu dönemde Ev dışında mekân yok.</p>`}
    ${G.places.some((r) => r.dur > 0) && html`<div class="section-h">En çok vakit geçirdiğim mekânlar</div><div id="vs-time"><${HBars} rows=${[...G.places].filter((r) => r.dur > 0).sort((a, b) => b.dur - a.dur).slice(0, 8).map((r) => ({ ...r, value: Math.round(r.dur) }))} fmt=${(x) => fmtHours(x)} onPick=${(r) => Nav.push(PlaceSummary, { id: r.id })} /></div>`}
    ${G.kinds.length > 0 && html`<div class="section-h">En çok gittiğim mekân türleri</div><div id="vs-kinds"><${HBars} rows=${G.kinds.slice(0, 10)} fmt=${(x) => x + ' kez'} /></div>`}
    <div class="section-h">En çok kullandığım taşıtlar (km)</div>
    ${G.veh.length ? html`<div id="vs-veh"><${HBars} rows=${G.veh.map((r) => ({ ...r, extra: r.n + ' yol' }))} fmt=${fmtKm} /></div>
      <p class="note">Yürüyüş (Yaya) dahil. Kayıt girilmeyen iki mekân arası araba sayılır (yaklaşık km).</p>` : html`<p class="note">Bu dönemde yolculuk yok.</p>`}
    ${totalKm > 0 && html`<div id="vs-km"><${BarChart} data=${kmData} fmt=${fmtKm} label=${p.label + ' · yol'} /></div>`}
    ${rows.length > 0 && html`<div class="section-h">${unit === 'year' ? 'Ay ay' : 'Yıl yıl'} en çok</div>
      <div class="group tablewrap" id="vs-months"><table class="tbl"><thead><tr><th>${unit === 'year' ? 'Ay' : 'Yıl'}</th><th>Mekân</th><th>Tür</th><th>Taşıt</th></tr></thead>
      <tbody>${rows.map((r) => html`<tr><td>${r.l}</td><td>${cell(r.g.places[0], (x) => x.value + ' kez')}</td><td>${cell(r.g.kinds[0], (x) => x.value + ' kez')}</td><td>${cell(r.g.veh[0], (x) => fmtKm(x.value))}</td></tr>`)}</tbody></table></div>`}
    ${fresh.length > 0 && html`<div class="section-h">İlk kez gittiğim mekânlar <span class="right muted">${fresh.length}</span></div>
      <div class="group" id="vs-new">${fresh.slice(0, 20).map((v) => html`<button class="row tap" onClick=${() => Nav.push(PlaceSummary, { id: v.p.id })}>
        <span class="badge sm" style=${{ '--c': '#c2413a' }}>${placeEmoji(v.p) || '📍'}</span><div class="main"><div class="title">${v.p.name}</div><div class="sub">${[v.p.kind, v.p.city].filter(Boolean).join(' · ')}</div></div><div class="num muted">${F.shortDate(v.start)}</div></button>`)}</div>`}
  </div>`;
}

// ---------- v0.82 (Ahmet): Arşiv › Sınav (yalnız genel sınavlar: KPSS, ALES, YDS, ehliyet…) ----------
const exNum = (x) => (x === '' || x == null || isNaN(Number(x)) ? null : Number(x));
/** Net: elle girilmediyse Doğru − Yanlış/4 (Doğru girilmişse). */
const exNet = (v) => { const d = exNum(v.correct), y = exNum(v.wrong); return d == null ? null : Math.round((d - (y || 0) / 4) * 100) / 100; };
const exName = (a) => ((a.values && a.values.name) || '').trim() || 'Adsız sınav';
const exPending = (a) => (a.values || {}).resState === EXAM_PENDING;
function ExamCard({ g }) {
  const scored = g.list.filter((a) => exNum((a.values || {}).score) != null).slice().sort((a, b) => a.start - b.start);
  const best = scored.reduce((b, a) => (!b || exNum(a.values.score) > exNum(b.values.score) ? a : b), null);
  const hasNet = g.list.some((a) => exNet(a.values || {}) != null), hasRank = g.list.some((a) => exNum((a.values || {}).rank) != null), hasPass = g.list.some((a) => (a.values || {}).pass);
  return html`<div class="group exam-card" style=${{ padding: '10px 12px', marginBottom: '10px' }}>
    <div style=${{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '8px' }}><b style=${{ fontSize: '16px' }}>✏️ ${g.name}</b><span class="muted">${g.list.length} kez girdim</span></div>
    ${best && html`<div class="muted" style=${{ marginTop: '2px' }}>En iyi puan: <b>${F.num(exNum(best.values.score))}</b> (${new Date(best.start).getFullYear()})</div>`}
    <div class="tablewrap" style=${{ marginTop: '6px' }}><table class="tbl"><thead><tr><th>Tarih</th><th>Puan</th>${hasRank && html`<th>Sıra</th>`}${hasNet && html`<th>Net</th>`}${hasPass && html`<th>Durum</th>`}</tr></thead>
      <tbody>${g.list.map((a) => { const v = a.values || {}, n = exNet(v); return html`<tr class="tap" onClick=${() => Nav.push(ActivityDetail, { id: a.id })}><td>${F.shortDate(a.start)}</td>
        <td class="num">${exPending(a) ? html`<span class="muted">Bekleniyor</span>` : exNum(v.score) != null ? F.num(exNum(v.score)) : '–'}</td>
        ${hasRank && html`<td class="num">${exNum(v.rank) != null ? F.num(exNum(v.rank)) : '–'}</td>`}${hasNet && html`<td class="num">${n != null ? F.num(n) : '–'}</td>`}
        ${hasPass && html`<td>${v.pass === 'Geçti' ? '✅' : v.pass === 'Kaldı' ? '❌' : '–'}</td>`}</tr>`; })}</tbody></table></div>
    ${scored.length > 1 && html`<div class="exam-line" style=${{ marginTop: '8px' }}><div class="muted" style=${{ fontSize: '13px' }}>Puanımın değişimi</div><${LineChart} points=${scored.map((a) => ({ t: a.start, v: exNum(a.values.score) }))} fmt=${(x) => F.num(Math.round(x * 100) / 100)} title=${g.name + ' puanı'} /></div>`}
  </div>`;
}
function ExamStats() {
  useStore();
  const every = Store.list('activities').filter((a) => a.typeId === 'exam' && !a.approx).sort((a, b) => b.start - a.start);
  const all = every.filter((a) => a.start <= Date.now());
  if (!every.length) return null;
  const yr = new Date().getFullYear(), y0 = new Date(yr, 0, 1).getTime();
  const gm = {}; for (const a of all) { const k = exName(a).toLocaleLowerCase(TR); (gm[k] = gm[k] || { name: exName(a), list: [] }).list.push(a); }
  const groups = Object.values(gm).sort((x, y) => y.list[0].start - x.list[0].start);
  const spent = all.reduce((t, a) => t + actSpent(a), 0);
  const pending = every.filter(exPending);
  const passed = all.filter((a) => (a.values || {}).pass === 'Geçti').length, failed = all.filter((a) => (a.values || {}).pass === 'Kaldı').length;
  const ago = (t) => { const d = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 86400e3); return d <= 0 ? 'bugün' : d + ' gün önce'; };
  const last = all[0];
  return html`<div id="ex-stats">
    <div class="section-h">Sınavlarım</div>
    <div class="tiles">
      <${Tile} k="Toplam sınav" v=${all.length} />
      <${Tile} k=${String(yr)} v=${all.filter((a) => a.start >= y0).length + ' sınav'} />
      <${Tile} k="Farklı sınav" v=${groups.length} />
    </div>
    <div class="tiles two" style=${{ marginTop: '8px' }}>
      ${last ? html`<button class="tile tap" id="ex-last" style=${{ textAlign: 'left', font: 'inherit', color: 'inherit', border: 'none' }} onClick=${() => Nav.push(ActivityDetail, { id: last.id })}><div class="k">Son sınavım</div><div class="v" style=${{ fontSize: '15px' }}><div style=${{ overflow: 'hidden', textOverflow: 'ellipsis' }}>${exName(last)}</div><small class="muted">${F.shortDate(last.start)} · ${ago(last.start)}</small></div></button>` : html`<${Tile} k="Son sınavım" v="–" />`}
      <${Tile} k="Sınav ücreti" v=${spent ? F.money(spent) : '–'} cls=${spent ? 'expense' : ''} />
    </div>
    ${pending.length > 0 && html`<div class="section-h">⏳ Sonuç bekleniyor</div><div class="group" id="ex-pending">${pending.map((a) => html`<button class="row tap" onClick=${() => Nav.push(ActivityEditor, { typeId: 'exam', id: a.id })}>
      <span class="badge sm" style=${{ '--c': '#ca8a04' }}>✏️</span><div class="main"><div class="title">${exName(a)}</div><div class="sub">${F.shortDate(a.start)} · sonucu girmek için dokun</div></div><span class="chev"><${Icon} name="right" size=${18} /></span></button>`)}</div>`}
    ${passed + failed > 0 && html`<div class="section-h">Geçti / kaldı</div><div class="tiles" id="ex-pass">
      <${Tile} k="Geçtim" v=${passed} /><${Tile} k="Kaldım" v=${failed} /><${Tile} k="Başarı oranı" v=${'%' + Math.round((passed / (passed + failed)) * 100)} /></div>`}
    ${groups.length > 0 && html`<div class="section-h">Sınav kartlarım</div><div id="ex-cards">${groups.map((g) => html`<${ExamCard} g=${g} />`)}</div>`}
    ${all.length > 0 && html`<${TheatreCount} all=${all} u="sınav" w=${['sınav ücreti', 'sınav']} idp="ex" defUnit="year" whatL=${['Sınav sayısı', spent ? 'Ücret' : null]} />`}
  </div>`;
}

// ---------- v0.74 (Ahmet): Arşiv › Film izleme istatistikleri ----------
/** Filmin vizyon zamanı: vizyon tarihi, yoksa yıl (1 Temmuz). */
const filmRel = (it) => { const v = it.values || {}; if (v.release) return { t: v.release, y: new Date(v.release).getFullYear(), exact: true };
  const y = Number(v.year); return y > 1800 ? { t: new Date(y, 6, 1).getTime(), y, exact: false } : null; };
const filmRelLabel = (r) => (r.exact ? F.shortDate(r.t) : String(r.y));
/** İzleme sayısı grafiği: Tümü / Sinema, Aylık (yıl yıl) / Yıllık. */
function FilmCount({ all }) {
  const [unit, setUnit] = useState('month');
  const [what, setWhat] = useState('all');
  const [off, setOff] = useState(0);
  const list = what === 'cinema' ? all.filter((a) => a.values && a.values.platform === 'Sinema') : all;
  const p = period('year', off);
  const first = all.reduce((m, a) => Math.min(m, a.start), Infinity);
  const nowY = new Date().getFullYear();
  const y0 = Math.min(nowY - 4, isFinite(first) ? new Date(first).getFullYear() : nowY);
  const yb = []; for (let y = y0; y <= nowY; y++) yb.push({ s: new Date(y, 0, 1).getTime(), e: new Date(y + 1, 0, 1).getTime(), label: String(y), long: String(y) });
  const data = unit === 'year' ? fill(yb, list, (a) => a.start, () => 1) : fill(buckets('year', p), list, (a) => a.start, () => 1);
  const word = what === 'cinema' ? 'sinemaya gidiş' : 'film izleme';
  const fmt = (v) => v + (what === 'cinema' ? ' kez' : ' film');
  return html`<div class="section-h">${unit === 'year' ? 'Yıllık' : 'Aylık'} ${word} sayısı</div>
    <div class="chips" id="film-what">${[['all', 'Tümü'], ['cinema', '🍿 Sinema']].map(([k, l]) => html`<button class=${'chip' + (what === k ? ' on' : '')} onClick=${() => setWhat(k)}>${l}</button>`)}</div>
    <div class="chips" id="film-units" style=${{ marginTop: '6px' }}>${[['month', 'Aylık'], ['year', 'Yıllık']].map(([k, l]) => html`<button class=${'chip' + (unit === k ? ' on' : '')} onClick=${() => { setUnit(k); setOff(0); }}>${l}</button>`)}</div>
    ${unit === 'month' && html`<div class="cal-h" style=${{ margin: '8px 0 0' }}>
      <button class="iconbtn" aria-label="Önceki yıl" disabled=${!(first < p.s)} onClick=${() => setOff(off - 1)}><${Icon} name="back" size=${16} /></button>
      <h2 style=${{ fontSize: '16px' }}>${p.label}</h2>
      <button class="iconbtn" aria-label="Sonraki yıl" disabled=${off >= 0} onClick=${() => setOff(off + 1)}><${Icon} name="right" size=${16} /></button>
    </div>`}
    <div id="film-count"><${BarChart} data=${data} fmt=${fmt} label=${unit === 'year' ? 'Yıllara göre ' + word : p.label + ' · aylık ' + word} /></div>`;
}
/** Vizyon yıllarına göre: onyıllar çubuğu ya da yıl yıl tablo (dokununca o yılın filmleri). */
function FilmByRelease({ films }) {
  const [mode, setMode] = useState('decade');
  const [open, setOpen] = useState(null);
  const withR = films.map((it) => ({ it, r: filmRel(it) })).filter((x) => x.r);
  if (!withR.length) return null;
  const byY = {}; for (const x of withR) (byY[x.r.y] = byY[x.r.y] || []).push(x.it);
  const byD = {}; for (const x of withR) { const d = Math.floor(x.r.y / 10) * 10; byD[d] = (byD[d] || 0) + 1; }
  const years = Object.keys(byY).map(Number).sort((a, b) => b - a);
  return html`<div class="section-h"><span>Vizyon yıllarına göre</span><span class="right muted">${withR.length} film</span></div>
    <div class="chips" id="film-rel-mode">${[['decade', 'On yıllar'], ['year', 'Yıl yıl tablo']].map(([k, l]) => html`<button class=${'chip' + (mode === k ? ' on' : '')} onClick=${() => setMode(k)}>${l}</button>`)}</div>
    ${mode === 'decade' ? html`<div id="film-decades" style=${{ marginTop: '8px' }}><${HBars} rows=${Object.keys(byD).map(Number).sort((a, b) => b - a).map((d) => ({ name: d + "'ler", value: byD[d] }))} fmt=${(v) => v + ' film'} /></div>`
      : html`<div class="group tablewrap" style=${{ marginTop: '8px' }}><table class="tbl" id="film-years"><thead><tr><th>Vizyon yılı</th><th>Film</th></tr></thead>
        <tbody>${years.map((y) => html`<tr class="tap" onClick=${() => setOpen(open === y ? null : y)}><td>${open === y ? '▾ ' : '▸ '}${y}</td><td class="num">${byY[y].length}</td></tr>
          ${open === y && byY[y].sort((a, b) => (a.title || '').localeCompare(b.title || '', TR)).map((it) => html`<tr class="tap sub" onClick=${() => Nav.push(ItemDetail, { id: it.id })}><td colspan="2" style=${{ textAlign: 'left', paddingLeft: '26px' }}>🎬 ${it.title || 'Adsız'}</td></tr>`)}`)}</tbody></table></div>`}`;
}
function FilmStats() {
  useStore();
  const films = Store.list('items').filter((i) => i.typeId === 'i_film');
  const all = Store.list('activities').filter((a) => a.typeId === 'film' && !a.approx && a.start <= Date.now());
  if (!films.length && !all.length) return null;
  const yr = new Date().getFullYear(), y0 = new Date(yr, 0, 1).getTime();
  const cinema = all.filter((a) => a.values && a.values.platform === 'Sinema');
  const yAll = all.filter((a) => a.start >= y0), yCin = cinema.filter((a) => a.start >= y0);
  const yFilms = new Set(yAll.map((a) => a.values && a.values.film).filter(Boolean)).size;
  // Film süresi: o filmin en uzun izleyişi (yarıda kesilen izleyiş filmi kısa göstermesin).
  const len = {}; for (const a of all) { const f = a.values && a.values.film, d = Q.duration(a); if (f && d > 0) len[f] = Math.max(len[f] || 0, d); }
  const lens = Object.entries(len).filter(([id]) => Store.get('items', id)).map(([id, m]) => ({ it: Store.get('items', id), m }));
  const longest = lens.reduce((b, x) => (!b || x.m > b.m ? x : b), null), shortest = lens.reduce((b, x) => (!b || x.m < b.m ? x : b), null);
  const avgLen = lens.length ? lens.reduce((t, x) => t + x.m, 0) / lens.length : null;
  const totalDur = all.reduce((t, a) => t + (Q.duration(a) || 0), 0);
  const rel = films.map((it) => ({ it, r: filmRel(it) })).filter((x) => x.r).sort((a, b) => a.r.t - b.r.t);
  const oldest = rel[0], newest = rel[rel.length - 1];
  // Puan: filmin izleyişlerindeki puanlarımın ortalaması (10 üzerinden).
  const rs = {}; for (const a of all) { const f = a.values && a.values.film, r = a.values && a.values.rating; if (f && typeof r === 'number' && r > 0) (rs[f] = rs[f] || []).push(r); }
  const rated = Object.entries(rs).filter(([id]) => Store.get('items', id)).map(([id, l]) => ({ it: Store.get('items', id), r: l.reduce((t, x) => t + x, 0) / l.length }));
  const avgR = rated.length ? rated.reduce((t, x) => t + x.r, 0) / rated.length : null;
  const best = rated.slice().sort((a, b) => b.r - a.r || (a.it.title || '').localeCompare(b.it.title || '', TR)).slice(0, 10);
  const dist = Array.from({ length: 10 }, (_, i) => ({ name: '⭐ ' + (10 - i), value: rated.filter((x) => Math.round(x.r) === 10 - i).length })).filter((x) => x.value);
  const paid = cinema.filter((a) => a.cost && !a.cost.income && a.cost.amount > 0);
  const cinSpent = paid.reduce((t, a) => t + a.cost.amount, 0), yCinSpent = paid.filter((a) => a.start >= y0).reduce((t, a) => t + a.cost.amount, 0);
  const halls = evCount(cinema, (v, a) => a.placeId || null).filter((r) => Store.get('places', r.name)).slice(0, 8).map((r) => ({ id: r.name, name: Store.get('places', r.name).name, value: r.value }));
  const rew = evCount(all, (v) => v.film).filter((r) => r.value > 1 && Store.get('items', r.name)).length;
  const one = (x, sub) => x ? html`<div style=${{ overflow: 'hidden', textOverflow: 'ellipsis' }}>${x.it.title || 'Adsız'}</div><small class="muted">${sub}</small>` : '–';
  const tap = (x) => x && (() => Nav.push(ItemDetail, { id: x.it.id }));
  const BTile = ({ k, x, sub, id }) => html`<button class="tile tap" id=${id} style=${{ textAlign: 'left', font: 'inherit', color: 'inherit', border: 'none' }} onClick=${tap(x)} disabled=${!x}><div class="k">${k}</div><div class="v" style=${{ fontSize: '15px' }}>${one(x, sub)}</div></button>`;
  return html`<div id="film-stats">
    <div class="section-h">Filmlerim</div>
    <div class="tiles">
      <${Tile} k="Toplam film" v=${films.length} />
      <${Tile} k=${yr + ' izlenen film'} v=${yFilms} />
      <${Tile} k="Toplam izleme" v=${all.length} />
    </div>
    <div class="tiles" style=${{ marginTop: '8px' }}>
      <${Tile} k="Tekrar izlenen" v=${rew + ' film'} />
      <${Tile} k="Ortalama puanım" v=${avgR !== null ? F.num(Math.round(avgR * 10) / 10) + ' / 10' : '–'} />
      <${Tile} k="Toplam süre" v=${totalDur ? fmtHours(totalDur) : '–'} />
    </div>
    ${rel.length > 0 && html`<div class="section-h">Vizyon tarihine göre</div>
    <div class="tiles two">
      <${BTile} k="En eski film" x=${oldest} sub=${oldest && filmRelLabel(oldest.r)} id="film-oldest" />
      <${BTile} k="En yeni film" x=${newest} sub=${newest && filmRelLabel(newest.r)} id="film-newest" />
    </div>`}
    ${lens.length > 0 && html`<div class="section-h">Film süresi</div>
    <div class="tiles two">
      <${BTile} k="En uzun film" x=${longest} sub=${longest && F.dur(longest.m)} id="film-longest" />
      <${BTile} k="En kısa film" x=${shortest} sub=${shortest && F.dur(shortest.m)} id="film-shortest" />
    </div>
    <div class="tiles two" style=${{ marginTop: '8px' }}><${Tile} k="Ortalama film süresi" v=${F.dur(Math.round(avgLen))} /><${Tile} k="Süresi bilinen" v=${lens.length + ' film'} /></div>`}
    ${all.length > 0 && html`<${FilmCount} all=${all} />`}
    <div class="section-h">🍿 Sinema</div>
    <div class="tiles">
      <${Tile} k="Sinemaya gidiş" v=${cinema.length + ' kez'} />
      <${Tile} k=${String(yr)} v=${yCin.length + ' kez'} />
      <${Tile} k="Ort. bilet" v=${paid.length ? F.money(cinSpent / paid.length) : '–'} />
    </div>
    <div class="tiles two" style=${{ marginTop: '8px' }}>
      <${Tile} k="Sinemaya harcanan" v=${cinSpent ? F.money(cinSpent) : '–'} cls=${cinSpent ? 'expense' : ''} />
      <${Tile} k=${yr + ' harcanan'} v=${yCinSpent ? F.money(yCinSpent) : '–'} cls=${yCinSpent ? 'expense' : ''} />
    </div>
    ${halls.length > 0 && html`<div class="section-h">En çok gittiğim sinemalar</div><${HBars} rows=${halls} fmt=${(x) => x + ' kez'} onPick=${(r) => Nav.push(PlaceSummary, { id: r.id })} />`}
    <${FilmByRelease} films=${films} />
    ${best.length > 0 && html`<div class="section-h">En yüksek puan verdiğim filmler</div><div id="film-best"><${HBars} rows=${best.map((x) => ({ id: x.it.id, name: x.it.title || 'Adsız', value: Math.round(x.r * 10) / 10 }))} fmt=${(v) => F.num(v) + ' / 10'} onPick=${(r) => Nav.push(ItemDetail, { id: r.id })} /></div>`}
    ${dist.length > 1 && html`<div class="section-h">Puan dağılımı</div><${HBars} rows=${dist} fmt=${(v) => v + ' film'} />`}
  </div>`;
}

// ---------- v0.76: Arşiv › Tiyatro istatistikleri ----------
/** Tiyatro sayısı / harcaması grafiği: Aylık (yıl yıl) / Yıllık. */
function TheatreCount({ all, u = 'oyun', w = ['tiyatro harcaması', 'tiyatroya gidiş'], idp = 'th', defUnit = 'month', whatL = ['Gidiş sayısı', 'Harcama'], head = null }) {
  const [unit, setUnit] = useState(defUnit);
  const [what0, setWhat] = useState('count');
  const what = whatL[1] ? what0 : 'count';
  const [off, setOff] = useState(0);
  const p = period('year', off);
  const first = all.reduce((m, a) => Math.min(m, a.start), Infinity);
  const nowY = new Date().getFullYear();
  const y0 = Math.min(nowY - 4, isFinite(first) ? new Date(first).getFullYear() : nowY);
  const yb = []; for (let y = y0; y <= nowY; y++) yb.push({ s: new Date(y, 0, 1).getTime(), e: new Date(y + 1, 0, 1).getTime(), label: String(y), long: String(y) });
  const val = what === 'spent' ? actSpent : () => 1;
  const data = fill(unit === 'year' ? yb : buckets('year', p), all, (a) => a.start, val);
  const fmt = what === 'spent' ? F.money : (v) => v + ' ' + u;
  const word = what === 'spent' ? w[0] : w[1];
  return html`<div class="section-h">${unit === 'year' ? 'Yıllık' : 'Aylık'} ${word}</div>${head}
    <div class="chips" id=${idp + '-what'} style=${head ? { marginTop: '6px' } : null}>${[['count', whatL[0]], ['spent', whatL[1]]].filter((x) => x[1]).map(([k, l]) => html`<button class=${'chip' + (what === k ? ' on' : '')} onClick=${() => setWhat(k)}>${l}</button>`)}</div>
    <div class="chips" id=${idp + '-units'} style=${{ marginTop: '6px' }}>${[['month', 'Aylık'], ['year', 'Yıllık']].map(([k, l]) => html`<button class=${'chip' + (unit === k ? ' on' : '')} onClick=${() => { setUnit(k); setOff(0); }}>${l}</button>`)}</div>
    ${unit === 'month' && html`<div class="cal-h" style=${{ margin: '8px 0 0' }}>
      <button class="iconbtn" aria-label="Önceki yıl" disabled=${!(first < p.s)} onClick=${() => setOff(off - 1)}><${Icon} name="back" size=${16} /></button>
      <h2 style=${{ fontSize: '16px' }}>${p.label}</h2>
      <button class="iconbtn" aria-label="Sonraki yıl" disabled=${off >= 0} onClick=${() => setOff(off + 1)}><${Icon} name="right" size=${16} /></button>
    </div>`}
    <div id=${idp + '-count'}><${BarChart} data=${data} fmt=${fmt} label=${unit === 'year' ? 'Yıllara göre ' + word : p.label + ' · aylık ' + word} /></div>`;
}
function TheatreStats() {
  useStore();
  const all = Store.list('activities').filter((a) => a.typeId === 'theatre' && !a.approx && a.start <= Date.now()).sort((a, b) => b.start - a.start);
  if (!all.length) return null;
  const yr = new Date().getFullYear(), y0 = new Date(yr, 0, 1).getTime();
  const nm = (a) => ((a.values && a.values.name) || '').trim();
  const plays = new Set(all.map(nm).filter(Boolean).map((x) => x.toLocaleLowerCase(TR))).size;
  const yAll = all.filter((a) => a.start >= y0);
  const paid = all.filter((a) => actSpent(a) > 0), spent = paid.reduce((t, a) => t + actSpent(a), 0), ySpent = yAll.reduce((t, a) => t + actSpent(a), 0);
  const durL = all.filter((a) => Q.duration(a) > 0), totalDur = durL.reduce((t, a) => t + Q.duration(a), 0);
  const longest = durL.reduce((b, a) => (!b || Q.duration(a) > Q.duration(b) ? a : b), null), shortest = durL.reduce((b, a) => (!b || Q.duration(a) < Q.duration(b) ? a : b), null);
  const priciest = paid.reduce((b, a) => (!b || actSpent(a) > actSpent(b) ? a : b), null);
  const rew = evCount(all, (v) => (v.name || '').trim()).filter((r) => r.value > 1);
  const cast = evCount(all, (v) => v.cast).slice(0, 10);
  const castN = evCount(all, (v) => v.cast).length;
  const genres = evCount(all, (v) => v.genre);
  const out = all.filter((a) => !evHome(a));
  const halls = evCount(out, (v, a) => a.placeId || null).filter((r) => Store.get('places', r.name)).slice(0, 8).map((r) => ({ id: r.name, name: Store.get('places', r.name).name, value: r.value }));
  const rs = {}; for (const a of out) { const r = a.values && a.values.placeRate; if (a.placeId && typeof r === 'number' && r > 0) (rs[a.placeId] = rs[a.placeId] || []).push(r); }
  const hallR = Object.entries(rs).filter(([id]) => Store.get('places', id)).map(([id, l]) => ({ id, name: Store.get('places', id).name, value: Math.round((l.reduce((t, x) => t + x, 0) / l.length) * 10) / 10 })).sort((a, b) => b.value - a.value).slice(0, 8);
  const sellers = evCount(all, (v, a) => a.ticket && a.ticket.seller);
  const one = (a, sub) => a ? html`<div style=${{ overflow: 'hidden', textOverflow: 'ellipsis' }}>${nm(a) || 'Adsız oyun'}</div><small class="muted">${sub}</small>` : '–';
  const BTile = ({ k, a, sub, id }) => html`<button class="tile tap" id=${id} style=${{ textAlign: 'left', font: 'inherit', color: 'inherit', border: 'none' }} onClick=${a && (() => Nav.push(ActivityDetail, { id: a.id }))} disabled=${!a}><div class="k">${k}</div><div class="v" style=${{ fontSize: '15px' }}>${one(a, sub)}</div></button>`;
  return html`<div id="th-stats">
    <div class="section-h">Tiyatrom</div>
    <div class="tiles">
      <${Tile} k="Toplam gidiş" v=${all.length + ' oyun'} />
      <${Tile} k=${String(yr)} v=${yAll.length + ' oyun'} />
      <${Tile} k="Farklı oyun" v=${plays} />
    </div>
    <div class="tiles" style=${{ marginTop: '8px' }}>
      <${Tile} k="Tekrar izlenen" v=${rew.length + ' oyun'} />
      <${Tile} k="Farklı oyuncu" v=${castN} />
      <${Tile} k="Toplam süre" v=${totalDur ? fmtHours(totalDur) : '–'} />
    </div>
    <div class="tiles two" style=${{ marginTop: '8px' }}>
      <${BTile} k="İlk tiyatrom" a=${all[all.length - 1]} sub=${F.shortDate(all[all.length - 1].start)} id="th-first" />
      <${BTile} k="Son tiyatrom" a=${all[0]} sub=${F.shortDate(all[0].start)} id="th-last" />
    </div>
    ${durL.length > 0 && html`<div class="section-h">Oyun süresi</div>
    <div class="tiles two">
      <${BTile} k="En uzun oyun" a=${longest} sub=${longest && F.dur(Q.duration(longest))} id="th-longest" />
      <${BTile} k="En kısa oyun" a=${shortest} sub=${shortest && F.dur(Q.duration(shortest))} id="th-shortest" />
    </div>
    <div class="tiles two" style=${{ marginTop: '8px' }}><${Tile} k="Ortalama süre" v=${F.dur(Math.round(totalDur / durL.length))} /><${Tile} k="Süresi bilinen" v=${durL.length + ' oyun'} /></div>`}
    <${TheatreCount} all=${all} />
    <div class="section-h">🎟️ Bilet</div>
    <div class="tiles">
      <${Tile} k="Toplam harcama" v=${spent ? F.money(spent) : '–'} cls=${spent ? 'expense' : ''} />
      <${Tile} k=${yr + ' harcama'} v=${ySpent ? F.money(ySpent) : '–'} cls=${ySpent ? 'expense' : ''} />
      <${Tile} k="Ort. bilet" v=${paid.length ? F.money(spent / paid.length) : '–'} />
    </div>
    ${priciest && html`<div class="tiles two" style=${{ marginTop: '8px' }}><${BTile} k="En pahalı bilet" a=${priciest} sub=${F.money(actSpent(priciest))} id="th-priciest" /><${Tile} k="Ücretli gidiş" v=${paid.length + ' oyun'} /></div>`}
    ${sellers.length > 0 && html`<div class="section-h">Bileti nereden aldım</div><${HBars} rows=${sellers.slice(0, 8)} fmt=${(x) => x + ' kez'} />`}
    ${rew.length > 0 && html`<div class="section-h">Tekrar izlediğim oyunlar</div><div id="th-rew"><${HBars} rows=${rew.slice(0, 10)} fmt=${(x) => x + ' kez'} /></div>`}
    ${cast.length > 0 && html`<div class="section-h">En sık izlediğim oyuncular</div><div id="th-cast"><${HBars} rows=${cast} fmt=${(x) => x + ' oyun'} /></div>`}
    ${genres.length > 0 && html`<div class="section-h">Türlere göre</div><div id="th-genre"><${HBars} rows=${genres} fmt=${(x) => x + ' oyun'} /></div>`}
    ${halls.length > 0 && html`<div class="section-h">En çok gittiğim salonlar</div><div id="th-halls"><${HBars} rows=${halls} fmt=${(x) => x + ' kez'} onPick=${(r) => Nav.push(PlaceSummary, { id: r.id })} /></div>`}
    ${hallR.length > 0 && html`<div class="section-h">Salon puanlarım</div><div id="th-hallrate"><${HBars} rows=${hallR} fmt=${(v) => F.num(v) + ' / 5 ⭐'} onPick=${(r) => Nav.push(PlaceSummary, { id: r.id })} /></div>`}
  </div>`;
}

// ---------- v0.77: Arşiv › Konser istatistikleri ----------
function ConcertStats() {
  useStore();
  const all = Store.list('activities').filter((a) => a.typeId === 'concert' && !a.approx && a.start <= Date.now()).sort((a, b) => b.start - a.start);
  if (!all.length) return null;
  const yr = new Date().getFullYear(), y0 = new Date(yr, 0, 1).getTime();
  const art = (a) => ((a.values && a.values.artist) || '').trim();
  // Sanatçılar: büyük/küçük harf farkı aynı sanatçı; en yeni yazılış gösterilir.
  const am = {};
  for (const a of all) { const n = art(a); if (!n) continue; const k = n.toLocaleLowerCase(TR); const r = am[k] || (am[k] = { name: n, value: 0, last: a, first: a }); r.value++; r.first = a; }
  const artists = Object.values(am).sort((x, y) => y.value - x.value || y.last.start - x.last.start);
  const top = artists[0], rep = artists.filter((r) => r.value > 1);
  const yAll = all.filter((a) => a.start >= y0);
  const paid = all.filter((a) => actSpent(a) > 0), spent = paid.reduce((t, a) => t + actSpent(a), 0), ySpent = yAll.reduce((t, a) => t + actSpent(a), 0);
  const durL = all.filter((a) => Q.duration(a) > 0), totalDur = durL.reduce((t, a) => t + Q.duration(a), 0);
  const longest = durL.reduce((b, a) => (!b || Q.duration(a) > Q.duration(b) ? a : b), null), shortest = durL.reduce((b, a) => (!b || Q.duration(a) < Q.duration(b) ? a : b), null);
  const priciest = paid.reduce((b, a) => (!b || actSpent(a) > actSpent(b) ? a : b), null);
  const out = all.filter((a) => !evHome(a));
  const halls = evCount(out, (v, a) => a.placeId || null).filter((r) => Store.get('places', r.name)).slice(0, 8).map((r) => ({ id: r.name, name: Store.get('places', r.name).name, value: r.value }));
  const rs = {}; for (const a of out) { const r = a.values && a.values.placeRate; if (a.placeId && typeof r === 'number' && r > 0) (rs[a.placeId] = rs[a.placeId] || []).push(r); }
  const hallR = Object.entries(rs).filter(([id]) => Store.get('places', id)).map(([id, l]) => ({ id, name: Store.get('places', id).name, value: Math.round((l.reduce((t, x) => t + x, 0) / l.length) * 10) / 10 })).sort((a, b) => b.value - a.value).slice(0, 8);
  const sellers = evCount(all, (v, a) => a.ticket && a.ticket.seller);
  const ago = (t) => { const d = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 86400e3); return d <= 0 ? 'bugün' : d + ' gün önce'; };
  const one = (a, sub) => a ? html`<div style=${{ overflow: 'hidden', textOverflow: 'ellipsis' }}>${art(a) || 'Sanatçı yok'}</div><small class="muted">${sub}</small>` : '–';
  const BTile = ({ k, a, sub, id }) => html`<button class="tile tap" id=${id} style=${{ textAlign: 'left', font: 'inherit', color: 'inherit', border: 'none' }} onClick=${a && (() => Nav.push(ActivityDetail, { id: a.id }))} disabled=${!a}><div class="k">${k}</div><div class="v" style=${{ fontSize: '15px' }}>${one(a, sub)}</div></button>`;
  const last = all[0], first = all[all.length - 1];
  return html`<div id="co-stats">
    <div class="section-h">Konserlerim</div>
    <div class="tiles">
      <${Tile} k="Toplam konser" v=${all.length} />
      <${Tile} k=${String(yr)} v=${yAll.length + ' konser'} />
      <${Tile} k="Farklı sanatçı" v=${artists.length} />
    </div>
    <div class="tiles two" style=${{ marginTop: '8px' }}>
      <${BTile} k="Son konserim" a=${last} sub=${F.shortDate(last.start) + ' · ' + ago(last.start)} id="co-last" />
      <${BTile} k="İlk konserim" a=${first} sub=${F.shortDate(first.start)} id="co-first" />
    </div>
    ${top && html`<div class="tiles two" style=${{ marginTop: '8px' }}>
      <button class="tile tap" id="co-top" style=${{ textAlign: 'left', font: 'inherit', color: 'inherit', border: 'none' }} onClick=${() => Nav.push(ActivityDetail, { id: top.last.id })}><div class="k">En çok gittiğim sanatçı</div><div class="v" style=${{ fontSize: '15px' }}><div style=${{ overflow: 'hidden', textOverflow: 'ellipsis' }}>${top.name}</div><small class="muted">${top.value} konser</small></div></button>
      <${Tile} k="Tekrar gittiğim" v=${rep.length + ' sanatçı'} />
    </div>`}
    <${TheatreCount} all=${all} u="konser" w=${['konser harcaması', 'konsere gidiş']} idp="co" defUnit="year" />
    ${artists.length > 0 && html`<div class="section-h">En çok gittiğim sanatçılar</div><div id="co-artists"><${HBars} rows=${artists.slice(0, 10)} fmt=${(x) => x + ' kez'} /></div>
    <div class="section-h">Sanatçıya en son ne zaman gittim</div>
    <div class="group tablewrap" id="co-artlast"><table class="tbl"><thead><tr><th>Sanatçı</th><th>Kez</th><th>Son gidiş</th></tr></thead>
      <tbody>${[...artists].sort((x, y) => y.last.start - x.last.start).map((r) => html`<tr class="tap" onClick=${() => Nav.push(ActivityDetail, { id: r.last.id })}><td>${r.name}</td><td class="num">${r.value}</td><td class="num">${F.shortDate(r.last.start)}<br /><small class="muted">${ago(r.last.start)}</small></td></tr>`)}</tbody></table></div>`}
    ${durL.length > 0 && html`<div class="section-h">Konser süresi</div>
    <div class="tiles two">
      <${BTile} k="En uzun konser" a=${longest} sub=${longest && F.dur(Q.duration(longest))} id="co-longest" />
      <${BTile} k="En kısa konser" a=${shortest} sub=${shortest && F.dur(Q.duration(shortest))} id="co-shortest" />
    </div>
    <div class="tiles two" style=${{ marginTop: '8px' }}><${Tile} k="Ortalama süre" v=${F.dur(Math.round(totalDur / durL.length))} /><${Tile} k="Toplam süre" v=${fmtHours(totalDur)} /></div>`}
    <div class="section-h">🎟️ Bilet</div>
    <div class="tiles">
      <${Tile} k="Toplam harcama" v=${spent ? F.money(spent) : '–'} cls=${spent ? 'expense' : ''} />
      <${Tile} k=${yr + ' harcama'} v=${ySpent ? F.money(ySpent) : '–'} cls=${ySpent ? 'expense' : ''} />
      <${Tile} k="Ort. bilet" v=${paid.length ? F.money(spent / paid.length) : '–'} />
    </div>
    ${priciest && html`<div class="tiles two" style=${{ marginTop: '8px' }}><${BTile} k="En pahalı bilet" a=${priciest} sub=${F.money(actSpent(priciest))} id="co-priciest" /><${Tile} k="Ücretli gidiş" v=${paid.length + ' konser'} /></div>`}
    ${sellers.length > 0 && html`<div class="section-h">Bileti nereden aldım</div><${HBars} rows=${sellers.slice(0, 8)} fmt=${(x) => x + ' kez'} />`}
    ${halls.length > 0 && html`<div class="section-h">En çok gittiğim salonlar</div><div id="co-halls"><${HBars} rows=${halls} fmt=${(x) => x + ' kez'} onPick=${(r) => Nav.push(PlaceSummary, { id: r.id })} /></div>`}
    ${hallR.length > 0 && html`<div class="section-h">Salon puanlarım</div><div id="co-hallrate"><${HBars} rows=${hallR} fmt=${(v) => F.num(v) + ' / 5 ⭐'} onPick=${(r) => Nav.push(PlaceSummary, { id: r.id })} /></div>`}
  </div>`;
}

// ---------- v0.78: Arşiv › Spor müsabakası istatistikleri ----------
const MT_EMO = { Futbol: '⚽', Basketbol: '🏀', Voleybol: '🏐', Tenis: '🎾', 'Formula 1': '🏎️', Diğer: '🏟️' };
const mtNum = (x) => (x === '' || x == null || isNaN(Number(x)) ? null : Number(x));
const mtTotal = (a) => { const v = a.values || {}, x = mtNum(v.score1), y = mtNum(v.score2); return x == null || y == null ? null : x + y; };
const mtName = (a) => { const v = a.values || {}; return v.team1 && v.team2 ? v.team1 + ' - ' + v.team2 : (v.name || v.gp || v.org || 'Müsabaka'); };
const mtScore = (a) => { const v = a.values || {}; return mtNum(v.score1) + '-' + mtNum(v.score2); };
function MatchStats() {
  useStore();
  const [br, setBr] = useState('all');
  const [wh, setWh] = useState('stad');
  const every = Store.list('activities').filter((a) => a.typeId === 'match' && !a.approx && a.start <= Date.now()).sort((a, b) => b.start - a.start);
  if (!every.length) return null;
  // v0.78.1 (Ahmet): stadyumda izlenenle TV'de izlenen AYRI; istatistikler seçilene göre.
  const isTv = (a) => (a.values || {}).where === 'Evde / TV';
  const nStad = every.filter((a) => !isTv(a)).length, nTv = every.length - nStad;
  const all = every.filter((a) => (wh === 'tv' ? isTv(a) : !isTv(a)));
  const tvMode = wh === 'tv';
  const yr = new Date().getFullYear(), y0 = new Date(yr, 0, 1).getTime();
  const brOf = (a) => (a.values && a.values.branch) || 'Diğer';
  const branches = evCount(all, (v) => v.branch || 'Diğer').map((r) => ({ ...r, icon: MT_EMO[r.name] || '🏟️' }));
  const brChips = ['Futbol', 'Basketbol', ...branches.map((r) => r.name).filter((n) => n !== 'Futbol' && n !== 'Basketbol')];
  const shown = br === 'all' ? all : all.filter((a) => brOf(a) === br);
  const stad = tvMode ? [] : all;
  const channels = tvMode ? evCount(all, (v) => v.channel).slice(0, 10) : [];
  const yAll = all.filter((a) => a.start >= y0);
  const stadiums = evCount(stad, (v, a) => a.placeId || null).filter((r) => Store.get('places', r.name)).slice(0, 10).map((r) => ({ id: r.name, name: Store.get('places', r.name).name, value: r.value }));
  const orgs = evCount(all, (v) => v.org).slice(0, 10);
  const teams = evCount(all, (v) => [v.team1, v.team2]).slice(0, 10);
  const top = (b) => all.filter((a) => brOf(a) === b && mtTotal(a) != null).reduce((m, a) => (!m || mtTotal(a) > mtTotal(m) ? a : m), null);
  const fb = top('Futbol'), bb = top('Basketbol'), vb = top('Voleybol');
  const paid = stad.filter((a) => actSpent(a) > 0), spent = paid.reduce((t, a) => t + actSpent(a), 0);
  const one = (k, a, sub, id) => html`<button class="tile tap" id=${id} style=${{ textAlign: 'left', font: 'inherit', color: 'inherit', border: 'none' }} onClick=${a && (() => Nav.push(ActivityDetail, { id: a.id }))} disabled=${!a}><div class="k">${k}</div><div class="v" style=${{ fontSize: '15px' }}>${a ? html`<div style=${{ overflow: 'hidden', textOverflow: 'ellipsis' }}>${mtName(a)}</div><small class="muted">${sub}</small>` : '–'}</div></button>`;
  const big = (k, r, sub, id, onPick) => html`<button class="tile tap" id=${id} style=${{ textAlign: 'left', font: 'inherit', color: 'inherit', border: 'none' }} onClick=${r && onPick ? () => onPick(r) : undefined} disabled=${!r}><div class="k">${k}</div><div class="v" style=${{ fontSize: '15px' }}>${r ? html`<div style=${{ overflow: 'hidden', textOverflow: 'ellipsis' }}>${r.icon ? r.icon + ' ' : ''}${r.name}</div><small class="muted">${sub}</small>` : '–'}</div></button>`;
  const chips = html`<div class="chips" id="mt-br">${[['all', 'Tümü'], ...brChips.map((b) => [b, (MT_EMO[b] || '') + ' ' + b])].map(([k, l]) => html`<button class=${'chip' + (br === k ? ' on' : '')} onClick=${() => setBr(k)}>${l}</button>`)}</div>`;
  const sw = html`<div class="chips" id="mt-where">${[['stad', '🏟️ Stadyumda (' + nStad + ')'], ['tv', '📺 TV\'de (' + nTv + ')']].map(([k, l]) => html`<button class=${'chip' + (wh === k ? ' on' : '')} onClick=${() => { setWh(k); setBr('all'); }}>${l}</button>`)}</div>`;
  if (!all.length) return html`<div id="mt-stats">${sw}<p class="muted" style=${{ margin: '12px 4px' }}>${tvMode ? 'TV\'de izlediğin maç kaydı yok.' : 'Stadyumda izlediğin maç kaydı yok.'}</p></div>`;
  const stadN = new Set(stad.map((a) => a.placeId).filter(Boolean)).size;
  return html`<div id="mt-stats">
    ${sw}
    <div class="section-h">${tvMode ? 'TV\'de izlediklerim' : 'Stadyumda izlediklerim'}</div>
    <div class="tiles">
      <${Tile} k="Toplam" v=${all.length + ' maç'} />
      <${Tile} k=${String(yr)} v=${yAll.length + ' maç'} />
      ${tvMode ? html`<${Tile} k="Farklı kanal" v=${channels.length} />` : html`<${Tile} k="Farklı stadyum" v=${stadN} />`}
    </div>
    <div class="tiles two" style=${{ marginTop: '8px' }}>
      ${big('En çok izlediğim branş', branches[0], branches[0] && branches[0].value + ' maç', 'mt-topbr')}
      ${tvMode ? big('En çok izlediğim kanal', channels[0], channels[0] && channels[0].value + ' maç', 'mt-topch') : big('En çok gittiğim stadyum', stadiums[0], stadiums[0] && stadiums[0].value + ' kez', 'mt-topst', (r) => Nav.push(PlaceSummary, { id: r.id }))}
    </div>
    <div class="tiles two" style=${{ marginTop: '8px' }}>
      ${big(tvMode ? 'En çok izlediğim organizasyon' : 'En çok gittiğim organizasyon', orgs[0], orgs[0] && orgs[0].value + ' maç', 'mt-toporg')}
      ${big('En çok izlediğim takım', teams[0], teams[0] && teams[0].value + ' maç', 'mt-topteam')}
    </div>
    <${TheatreCount} all=${shown} u="maç" w=${['bilet harcaması', tvMode ? 'TV\'de maç' : 'stadyumda maç']} idp="mt" defUnit="year" whatL=${tvMode ? ['Maç sayısı'] : ['Maç sayısı', 'Harcama']} head=${chips} />
    ${(fb || bb || vb) && html`<div class="section-h">Rekor maçlar</div>
    <div class="tiles two">
      ${one('⚽ En gollü maç', fb, fb && mtScore(fb) + ' · ' + mtTotal(fb) + ' gol · ' + F.shortDate(fb.start), 'mt-goals')}
      ${one('🏀 En yüksek sayılı maç', bb, bb && mtScore(bb) + ' · ' + mtTotal(bb) + ' sayı · ' + F.shortDate(bb.start), 'mt-points')}
    </div>
    ${vb && html`<div class="tiles two" style=${{ marginTop: '8px' }}>${one('🏐 En çok setli maç', vb, mtScore(vb) + ' · ' + F.shortDate(vb.start), 'mt-sets')}</div>`}`}
    <div class="section-h">Branşlar</div><div id="mt-branch"><${HBars} rows=${branches} fmt=${(x) => x + ' maç'} onPick=${(r) => setBr(r.name)} /></div>
    ${stadiums.length > 0 && html`<div class="section-h">En çok gittiğim stadyum / salonlar</div><div id="mt-stadiums"><${HBars} rows=${stadiums} fmt=${(x) => x + ' kez'} onPick=${(r) => Nav.push(PlaceSummary, { id: r.id })} /></div>`}
    ${channels.length > 0 && html`<div class="section-h">Kanallar</div><div id="mt-channels"><${HBars} rows=${channels} fmt=${(x) => x + ' maç'} /></div>`}
    ${orgs.length > 0 && html`<div class="section-h">Organizasyonlar</div><div id="mt-orgs"><${HBars} rows=${orgs} fmt=${(x) => x + ' maç'} /></div>`}
    ${teams.length > 0 && html`<div class="section-h">En çok izlediğim takımlar</div><div id="mt-teams"><${HBars} rows=${teams} fmt=${(x) => x + ' maç'} /></div>`}
    ${spent > 0 && html`<div class="section-h">🎟️ Bilet</div><div class="tiles"><${Tile} k="Toplam harcama" v=${F.money(spent)} cls="expense" /><${Tile} k="Ücretli maç" v=${paid.length} /><${Tile} k="Ort. bilet" v=${F.money(spent / paid.length)} /></div>`}
  </div>`;
}

// ---------- Aktiviteler ----------
function ActStats({ unit, p, prev }) {
  const [metric, setMetric] = useState('count');
  const done = Q.activities().filter((a) => !Q.planned(a));
  const acts = done.filter((a) => a.start >= p.s && a.start < p.e);
  const pacts = prev ? done.filter((a) => a.start >= prev.s && a.start < prev.e) : null;
  const sum = (l, f) => l.reduce((s, a) => s + (f(a) || 0), 0);
  const val = { count: () => 1, dur: (a) => Q.duration(a) || 0, spent: actSpent }[metric];
  const fmt = { count: (v) => F.num(v) + ' kayıt', dur: fmtHours, spent: F.money }[metric];
  const series = fill(buckets(unit, p), acts, (a) => a.start, val);
  const byType = {};
  for (const a of acts) (byType[a.typeId] = byType[a.typeId] || []).push(a);
  const pByType = {};
  if (pacts) for (const a of pacts) pByType[a.typeId] = (pByType[a.typeId] || 0) + 1;
  const rows = Object.entries(byType).sort((a, b) => b[1].length - a[1].length);
  const byPlace = {};
  for (const a of acts) if (a.placeId && Store.get('places', a.placeId)) byPlace[a.placeId] = (byPlace[a.placeId] || 0) + 1;
  const places = Object.entries(byPlace).sort((a, b) => b[1] - a[1]).slice(0, 5);
  return html`
    <div class="tiles" style=${{ marginTop: '12px' }}>
      <${Tile} k=${html`Kayıt <${Delta} cur=${acts.length} prev=${pacts && pacts.length} />`} v=${acts.length} />
      <${Tile} k="Süre" v=${sum(acts, Q.duration) ? fmtHours(sum(acts, Q.duration)) : '–'} />
      <${Tile} k=${html`Harcama <${Delta} cur=${sum(acts, actSpent)} prev=${pacts && sum(pacts, actSpent)} />`} v=${F.money(sum(acts, actSpent))} cls=${sum(acts, actSpent) ? 'expense' : ''} />
    </div>
    <div class="chips" style=${{ marginTop: '14px' }}>${[['count', 'Kayıt'], ['dur', 'Süre'], ['spent', 'Harcama']].map(([k, l]) => html`<button class=${'chip' + (metric === k ? ' on' : '')} onClick=${() => setMetric(k)}>${l}</button>`)}</div>
    <${BarChart} data=${series} fmt=${fmt} label=${{ count: 'Toplam kayıt', dur: 'Toplam süre', spent: 'Toplam harcama' }[metric]} />
    ${rows.length > 0 ? html`<div class="section-h">Türlere göre <span class="right muted">dokun: ayrıntı</span></div>
      <div class="group tablewrap"><table class="tbl">
        <thead><tr><th>Tür</th><th>Kayıt</th><th>Süre</th><th>Harcama</th></tr></thead>
        <tbody>${rows.map(([tid, list]) => {
          const t = Store.get('types', tid) || { name: 'Silinmiş tür', emoji: '❔' };
          return html`<tr class="tap" onClick=${() => Nav.push(TypeStats, { typeId: tid })}>
            <td><span class="tname">${t.emoji} ${t.name}</span></td>
            <td class="num">${list.length} ${pacts ? html`<${Delta} cur=${list.length} prev=${pByType[tid] || 0} />` : ''}</td>
            <td class="num">${sum(list, Q.duration) ? fmtHours(sum(list, Q.duration)) : '–'}</td>
            <td class="num">${sum(list, actSpent) ? F.money(sum(list, actSpent)) : '–'}</td></tr>`;
        })}</tbody></table></div>
      ${prev && html`<p class="note">Oklar bir önceki döneme (${prev.label}) göre değişimi gösterir.</p>`}`
    : html`<${Empty} title="Bu dönemde kayıt yok">Okla önceki dönemlere bakabilir veya Tümü'nü seçebilirsin.<//>`}
    ${places.length > 0 && html`<div class="section-h">En çok gidilen mekânlar</div>
      <${HBars} rows=${places.map(([pid, n]) => ({ id: pid, name: Store.get('places', pid).name, value: n }))} fmt=${(v) => v + ' kez'} onPick=${(r) => Nav.push(PlaceSummary, { id: r.id })} />`}
    <${GenelExtra} acts=${acts} done=${done} p=${p} unit=${unit} />
  `;
}

// v0.88 (Ahmet: 'Genel'de kafana göre istatistik, aktivitelerin genel analizi'): seçili dönemin genel analizi + bütün zamanlar.
const DAY_PARTS = [['Sabah (05–12)', 5, 12], ['Öğleden sonra (12–17)', 12, 17], ['Akşam (17–22)', 17, 22], ['Gece (22–05)', 22, 29]];
function GenelExtra({ acts, done, p, unit }) {
  if (!done.length) return null;
  const DAY = 86400000, now = Date.now();
  const dk = (t) => dayKey(new Date(t));
  const s0 = unit === 'all' ? Math.min(...done.map((a) => a.start)) : p.s, e0 = Math.min(p.e, now);
  const nDays = Math.max(1, Math.ceil((e0 - s0) / DAY));
  const perDay = {}; for (const a of acts) { const k = dk(a.start); perDay[k] = (perDay[k] || 0) + 1; }
  const busy = Object.entries(perDay).sort((a, b) => b[1] - a[1])[0];
  // En uzun seri (üst üste kayıt girilen gün), bütün zamanlar
  const allDays = [...new Set(done.map((a) => dk(a.start)))].sort();
  let best = 0, run = 0, prevT = null;
  for (const k of allDays) { const t = new Date(k + 'T12:00:00').getTime(); run = prevT && Math.round((t - prevT) / DAY) === 1 ? run + 1 : 1; best = Math.max(best, run); prevT = t; }
  const has = new Set(allDays); let cur = 0, d = new Date(); if (!has.has(dk(d.getTime()))) d = addDays(d, -1);
  while (has.has(dk(d.getTime())) && cur < 20000) { cur++; d = addDays(d, -1); }
  const wd = Array(7).fill(0); for (const a of acts) wd[(new Date(a.start).getDay() + 6) % 7]++;
  const parts = DAY_PARTS.map(([n, h0, h1]) => ({ name: n, value: acts.filter((a) => { const h = new Date(a.start).getHours(); const hh = h < 5 ? h + 24 : h; return hh >= h0 && hh < h1; }).length }));
  const durBy = {}, spendBy = {};
  for (const a of acts) { const t = Store.get('types', a.typeId) || { name: 'Silinmiş tür', emoji: '❔' }, n = t.emoji + ' ' + t.name;
    const d = Q.duration(a) || 0; if (d > 0 && a.typeId !== 'sleep') durBy[n] = (durBy[n] || 0) + d; const sp = actSpent(a); if (sp) spendBy[n] = (spendBy[n] || 0) + sp; }
  const h = homeId(); let inM = 0, outM = 0;
  for (const a of acts) { const d = Q.duration(a) || 0; if (!d || a.typeId === 'transport') continue; const pid = actPlaceId(a); if (pid && pid === h) inM += d; else if (pid) outM += d; }
  const first = done.reduce((m, a) => (a.start < m.start ? a : m), done[0]);
  const types = new Set(acts.map((a) => a.typeId)).size;
  const rows = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([name, value]) => ({ name, value }));
  return html`<div class="section-h" style=${{ marginTop: '22px' }}>Genel analiz <span class="right muted">${p.label || ''}</span></div>
    <div class="tiles" id="gen-tiles">
      <${Tile} k="Kayıtlı gün" v=${html`${Object.keys(perDay).length} <small class="muted">/ ${nDays}</small>`} />
      <${Tile} k=${acts.length / nDays >= 1 ? 'Günde ortalama' : 'Haftada ortalama'} v=${(Math.round((acts.length / nDays) * (acts.length / nDays >= 1 ? 10 : 70)) / 10).toLocaleString('tr-TR') + ' kayıt'} />
      <${Tile} k="Farklı tür" v=${types} />
    </div>
    <div class="tiles" style=${{ marginTop: '8px' }}>
      <${Tile} k="En yoğun gün" v=${busy ? html`${F.shortDate(new Date(busy[0] + 'T12:00:00').getTime())} <small class="muted">${busy[1]} kayıt</small>` : '–'} />
      <${Tile} k="En uzun seri" v=${best + ' gün'} />
      <${Tile} k="Şu anki seri" v=${cur + ' gün'} />
    </div>
    ${(inM > 0 || outM > 0) && html`<div class="section-h">Evde / dışarıda (kayıtlı süre)</div><${HBars} rows=${[{ name: '🏠 Evde', value: inM }, { name: '📍 Dışarıda', value: outM }]} fmt=${fmtHours} />`}
    ${Object.keys(durBy).length > 0 && html`<div class="section-h">Zamanım nereye gitti <span class="right muted">uyku hariç</span></div><div id="gen-dur"><${HBars} rows=${rows(durBy).slice(0, 10)} fmt=${fmtHours} /></div>`}
    ${Object.keys(spendBy).length > 0 && html`<div class="section-h">Harcama türlere göre</div><${HBars} rows=${rows(spendBy).slice(0, 10)} fmt=${F.money} tone="expense" />`}
    ${acts.length > 0 && html`<div class="section-h">Haftanın günleri</div><div id="gen-wd"><${HBars} rows=${DAY_NAMES.map((n, i) => ({ name: n, value: wd[i] }))} fmt=${(v) => v + ' kayıt'} /></div>
      <div class="section-h">Günün saatleri <span class="right muted">başlangıç saati</span></div><${HBars} rows=${parts} fmt=${(v) => v + ' kayıt'} />`}
    <p class="note">İlk kaydın: ${F.shortDate(first.start)} (${(Store.get('types', first.typeId) || {}).name || ''}) · toplam ${F.num(done.length)} kayıt, ${allDays.length} gün.</p>`;
}

/** Bir türün bütün geçmişi: 12 aylık grafik, alan toplamları, kayıt listesi. */
function TypeStats({ typeId }) {
  useStore();
  if (typeId === 'sleep') return html`<${Sheet} title="😴 Uyku" left=${html`<${Back} />`}><${SleepStats} /><//>`;
  if (typeId === 'book') return html`<${Sheet} title="📖 Kitap okuma" left=${html`<${Back} />`}><${BookStats} /><//>`;
  if (typeId === 'series_watch') return html`<${Sheet} title="📺 Dizi izleme" left=${html`<${Back} />`}><${SeriesStats} /><//>`;
  if (typeId === 'measure') return html`<${Sheet} title="🩺 Sağlık ölçümleri" left=${html`<${Back} />`}><${HealthStats} /><//>`;
  if (typeId === 'basketball') return html`<${Sheet} title="🏀 Basketbol oynama" left=${html`<${Back} />`}><${BasketballStats} /><//>`;
  if (typeId === 'football') return html`<${Sheet} title="⚽ Futbol oynama" left=${html`<${Back} />`}><${FootballStats} /><//>`;
  if (typeId === 'haircut') return html`<${Sheet} title="💈 Saç / sakal tıraşı" left=${html`<${Back} />`}><${HaircutStats} /><//>`;
  if (typeId === 'intimacy') return html`<${Sheet} title="❤️ Cinsel aktivite" left=${html`<${Back} />`}><${IntimacyStats} /><//>`;
  if (typeId === 'shower') return html`<${Sheet} title="🚿 Duş" left=${html`<${Back} />`}><${ShowerStats} /><//>`;
  if (typeId === 'brush') return html`<${Sheet} title="🪥 Diş fırçalama" left=${html`<${Back} />`}><${BrushStats} /><//>`;
  if (EVENT_CFG[typeId]) { const tt = Store.get('types', typeId) || { name: 'Tür', emoji: '❔' }; return html`<${Sheet} title=${tt.emoji + ' ' + tt.name} left=${html`<${Back} />`}><${EventStats} typeId=${typeId} /><//>`; }
  const [metric, setMetric] = useState('count');
  const t = Store.get('types', typeId) || { name: 'Tür', emoji: '❔', fields: [] };
  const all = Q.activities().filter((a) => a.typeId === typeId && !Q.planned(a));
  const now = new Date();
  const p = { s: addMonths(startOfMonth(now), -11).getTime(), e: addMonths(startOfMonth(now), 1).getTime() };
  const bks = []; for (let i = 0; i < 12; i++) { const d = addMonths(new Date(p.s), i); bks.push({ s: d.getTime(), e: addMonths(d, 1).getTime(), label: MONTHS_SHORT[d.getMonth()], long: F.monthTitle(d) }); }
  const val = { count: () => 1, dur: (a) => Q.duration(a) || 0, spent: actSpent }[metric];
  const fmt = { count: (v) => F.num(v) + ' kayıt', dur: fmtHours, spent: F.money }[metric];
  const durs = all.map(Q.duration).filter(Boolean);
  const rows = [['Toplam kayıt', all.length]];
  if (durs.length) { const tot = durs.reduce((a, b) => a + b, 0); rows.push(['Toplam süre', fmtHours(tot)], ['Ortalama süre', F.dur(tot / durs.length)]); }
  const spent = all.reduce((s, a) => s + actSpent(a), 0);
  if (spent) rows.push(['Toplam harcama', F.money(spent)], ['Kayıt başına', F.money(spent / all.filter(actSpent).length)]);
  for (const f of t.fields || []) {
    const vals = all.map((a) => a.values && a.values[f.id]).filter((v) => v !== undefined && v !== null && v !== '');
    if (!vals.length) continue;
    if (f.kind === 'number' && !/sezon|bölüm|yıl|puan|sıra/i.test(f.name)) rows.push([`${f.name} (toplam)`, F.num(vals.reduce((a, b) => a + b, 0)) + (f.unit ? ' ' + f.unit : '')]);
    else if (f.kind === 'number') rows.push([`${f.name} (ortalama)`, F.num(vals.reduce((a, b) => a + b, 0) / vals.length)]);
    else if (f.kind === 'rating') rows.push([`${f.name} (ortalama)`, F.num(Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10) + ' / ' + (f.max || 5)]);
    else if (f.kind === 'choice' || f.kind === 'item') {
      const c = {}; vals.forEach((v) => { const k = fieldDisplay(f, v); if (k) c[k] = (c[k] || 0) + 1; });
      const top = Object.entries(c).sort((a, b) => b[1] - a[1])[0];
      if (top) rows.push([`En sık ${f.name.toLocaleLowerCase(TR)}`, `${top[0]} (${top[1]})`]);
    } else if (f.kind === 'names') { // v0.45: tiyatroda en çok izlenen oyuncu
      const c = {}; vals.forEach((v) => (Array.isArray(v) ? v : [v]).forEach((n) => { c[n] = (c[n] || 0) + 1; }));
      const top = Object.entries(c).sort((a, b) => b[1] - a[1])[0];
      if (top) rows.push([`En sık ${f.name.toLocaleLowerCase(TR)}`, `${top[0]} (${top[1]})`]);
    }
  }
  if (all.length) rows.push(['İlk kayıt', F.shortDate(all[all.length - 1].start)], ['Son kayıt', F.shortDate(all[0].start)]);
  const groups = [];
  for (const a of all.slice(0, 200)) {
    const k = F.monthTitle(a.start);
    if (!groups.length || groups[groups.length - 1].k !== k) groups.push({ k, items: [] });
    groups[groups.length - 1].items.push(a);
  }
  return html`<${Sheet} title=${t.emoji + ' ' + t.name} left=${html`<${Back} />`}>
    <div class="chips">${[['count', 'Kayıt'], ['dur', 'Süre'], ['spent', 'Harcama']].map(([k, l]) => html`<button class=${'chip' + (metric === k ? ' on' : '')} onClick=${() => setMetric(k)}>${l}</button>`)}</div>
    <${BarChart} data=${fill(bks, all, (a) => a.start, val)} fmt=${fmt} label="Son 12 ay" />
    <div class="section-h">Tüm zamanlar</div>
    <div class="group">${rows.map(([k, v]) => html`<div class="field"><span class="lbl">${k}</span><div class="ctl num" style=${{ textAlign: 'right' }}>${v}</div></div>`)}</div>
    ${groups.map((g) => html`<div class="section-h"><span>${g.k}</span><span class="right muted">${g.items.length} kayıt</span></div><div class="group">${g.items.map((a) => html`<${ActivityRow} a=${a} showDate=${true} />`)}</div>`)}
    ${all.length === 0 && html`<${Empty} title="Henüz kayıt yok">Bu türden kayıt ekledikçe geçmişi burada birikir.<//>`}
  <//>`;
}

// ---------- Para ----------
function MoneyStats({ unit, p, prev }) {
  const [kind, setKind] = useState('expense');
  const moves = Q.moneyMoves().filter((m) => m.kind !== 'transfer' && M.cur(m.accountId) === 'TRY');
  const inP = moves.filter((m) => m.date >= p.s && m.date < p.e);
  const inPrev = prev ? moves.filter((m) => m.date >= prev.s && m.date < prev.e) : null;
  const tot = (l, inc) => l.filter((m) => m.income === inc).reduce((s, m) => s + m.amount, 0);
  const inc = tot(inP, true), exp = tot(inP, false);
  const series = fill(buckets(unit, p), inP.filter((m) => m.income === (kind === 'income')), (m) => m.date, (m) => m.amount);
  const byMain = {};
  for (const m of inP) if (m.income === (kind === 'income')) { const k = M.main(m.catId) || 'none'; byMain[k] = (byMain[k] || 0) + m.amount; }
  const pByMain = {};
  if (inPrev) for (const m of inPrev) if (m.income === (kind === 'income')) { const k = M.main(m.catId) || 'none'; pByMain[k] = (pByMain[k] || 0) + m.amount; }
  const cats = Object.entries(byMain).sort((a, b) => b[1] - a[1]);
  // Ay ay tablo (yıl ve tümü için).
  const table = unit === 'year' || unit === 'all' ? fill(buckets(unit, p), inP, (m) => m.date, () => 0).map((b) => {
    const l = inP.filter((m) => m.date >= b.s && m.date < b.e);
    return { ...b, inc: tot(l, true), exp: tot(l, false) };
  }).filter((r) => r.s <= Date.now() && r.e > firstUseTime()).reverse() : null;
  return html`
    <div class="tiles" style=${{ marginTop: '12px' }}>
      <${Tile} k=${html`Gelir <${Delta} cur=${inc} prev=${inPrev && tot(inPrev, true)} />`} v=${F.money(inc)} cls="income" />
      <${Tile} k=${html`Gider <${Delta} cur=${exp} prev=${inPrev && tot(inPrev, false)} />`} v=${F.money(exp)} cls="expense" />
      <${Tile} k="Net" v=${F.money(inc - exp)} cls=${inc - exp >= 0 ? 'income' : 'expense'} />
    </div>
    <div style=${{ marginTop: '14px' }}><${Seg} value=${kind} options=${[['expense', 'Gider'], ['income', 'Gelir']]} onChange=${setKind} /></div>
    <${BarChart} data=${series} fmt=${F.money} label=${kind === 'income' ? 'Toplam gelir' : 'Toplam gider'} />
    ${cats.length > 0 && html`<div class="section-h">${kind === 'income' ? 'Gelir' : 'Gider'} kategorileri</div>
      <${HBars} rows=${cats.map(([cid, v]) => { const c = Store.get('cats', cid); return { name: c ? c.name : 'Kategorisiz', icon: c && c.emoji, value: v, extra: pByMain[cid] !== undefined || inPrev ? html`<${Delta} cur=${v} prev=${inPrev ? pByMain[cid] || 0 : null} />` : '' }; })} fmt=${F.money} tone=${kind === 'income' ? 'income' : 'expense'} />`}
    ${table && table.length > 0 && html`<div class="section-h">${unit === 'year' ? 'Aylara göre' : 'Dönemlere göre'}</div>
      <div class="group tablewrap"><table class="tbl">
        <thead><tr><th>Dönem</th><th>Gelir</th><th>Gider</th><th>Net</th></tr></thead>
        <tbody>${table.map((r) => html`<tr><td>${r.long}</td><td class="num income">${r.inc ? F.money(r.inc) : '–'}</td><td class="num expense">${r.exp ? F.money(r.exp) : '–'}</td>
          <td class=${'num ' + (r.inc - r.exp >= 0 ? 'income' : 'expense')}>${r.inc || r.exp ? F.money(r.inc - r.exp) : '–'}</td></tr>`)}</tbody></table></div>`}
    <p class="note">Transferler ve döviz hesapları bu toplamlara katılmaz.</p>
  `;
}

/** v0.59.1 (Ahmet): Gelir-gider istatistiği Gelir-gider sekmesinden açılır (eskiden Arşiv › Para). */
function MoneyStatsSheet() {
  useStore();
  const [unit, setUnit] = useState('month');
  const [off, setOff] = useState(0);
  const p = period(unit, off);
  const pp = unit === 'all' ? null : period(unit, off - 1);
  const prev = pp && pp.e > firstUseTime() ? pp : null;
  const canBack = unit !== 'all' && p.s > firstUseTime() - 1;
  return html`<${Sheet} title="💰 İstatistik" left=${html`<${Back} />`}>
    <div class="period" id="money-period">
      <div class="chips">${UNITS.map(([k, l]) => html`<button class=${'chip' + (unit === k ? ' on' : '')} onClick=${() => { setUnit(k); setOff(0); }}>${l}</button>`)}</div>
      ${unit !== 'all' && html`<div class="cal-h" style=${{ margin: '8px 0 0' }}>
        <button class="iconbtn" aria-label="Önceki dönem" disabled=${!canBack} onClick=${() => setOff(off - 1)}><${Icon} name="back" size=${16} /></button>
        <h2 style=${{ fontSize: '17px' }}>${p.label}</h2>
        <button class="iconbtn" aria-label="Sonraki dönem" disabled=${off >= 0} onClick=${() => setOff(off + 1)}><${Icon} name="right" size=${16} /></button>
      </div>`}
    </div>
    <${MoneyStats} unit=${unit} p=${p} prev=${prev} />
  <//>`;
}

// ---------- Arşiv ----------
function ItemStats({ unit, p }) {
  const items = Store.list('items');
  const added = items.filter((i) => { const d = Q.itemGot(i); return d >= p.s && d < p.e; });
  const finishedAt = (i) => i.status === 'done' ? i.finishedAt || (i.past ? null : i.updatedAt) : null;
  const finished = items.filter((i) => { const d = finishedAt(i); return d && d >= p.s && d < p.e; }).sort((a, b) => finishedAt(b) - finishedAt(a));
  const spent = added.reduce((s, i) => s + (i.buy && i.buy.amount > 0 ? i.buy.amount : 0), 0);
  // Arşive bağlı kullanım kayıtları (okuma, izleme, oynama).
  const uses = [];
  for (const a of Q.activities()) {
    if (Q.planned(a) || a.start < p.s || a.start >= p.e) continue;
    const t = Store.get('types', a.typeId);
    for (const f of (t && t.fields) || []) if (f.kind === 'item' && a.values && a.values[f.id] && Store.get('items', a.values[f.id])) uses.push({ a, itemId: a.values[f.id] });
  }
  const byItem = {};
  for (const u of uses) { const r = byItem[u.itemId] = byItem[u.itemId] || { n: 0, dur: 0 }; r.n++; r.dur += Q.duration(u.a) || 0; }
  const top = Object.entries(byItem).sort((a, b) => b[1].dur - a[1].dur || b[1].n - a[1].n).slice(0, 6);
  const types = Q.itemTypes(true).map((t) => {
    const ad = added.filter((i) => i.typeId === t.id), fi = finished.filter((i) => i.typeId === t.id);
    const us = uses.filter((u) => Store.get('items', u.itemId).typeId === t.id);
    return { t, ad: ad.length, fi: fi.length, sp: ad.reduce((s, i) => s + (i.buy && i.buy.amount > 0 ? i.buy.amount : 0), 0), dur: us.reduce((s, u) => s + (Q.duration(u.a) || 0), 0), all: items.filter((i) => i.typeId === t.id).length };
  }).filter((r) => r.all > 0);
  const series = fill(buckets(unit, p), uses, (u) => u.a.start, (u) => Q.duration(u.a) || 0);
  return html`
    <div class="tiles" style=${{ marginTop: '12px' }}>
      <${Tile} k="Eklenen" v=${added.length} />
      <${Tile} k="Biten" v=${finished.length} />
      <${Tile} k="Harcanan" v=${F.money(spent)} cls=${spent ? 'expense' : ''} />
    </div>
    ${uses.length > 0 && html`<${BarChart} data=${series} fmt=${fmtHours} label="Okuma, izleme, oynama süresi" />`}
    ${types.length > 0 && html`<div class="section-h">Türlere göre</div>
      <div class="group tablewrap"><table class="tbl">
        <thead><tr><th>Tür</th><th>Eklenen</th><th>Biten</th><th>Süre</th><th>Harcanan</th></tr></thead>
        <tbody>${types.map((r) => html`<tr><td><span class="tname">${r.t.emoji} ${r.t.name}</span></td><td class="num">${r.ad}</td><td class="num">${r.fi}</td>
          <td class="num">${r.dur ? fmtHours(r.dur) : '–'}</td><td class="num">${r.sp ? F.money(r.sp) : '–'}</td></tr>`)}</tbody></table></div>`}
    ${top.length > 0 && html`<div class="section-h">En çok vakit ayırdıkların</div>
      <${HBars} rows=${top.map(([id, r]) => { const it = Store.get('items', id), t = Store.get('types', it.typeId); return { id, icon: t && t.emoji, name: it.title, value: r.dur || r.n, extra: r.n + ' kez' }; })}
        fmt=${(v) => (top.some(([, r]) => r.dur) ? fmtHours(v) : v + ' kez')} onPick=${(r) => Nav.push(ItemDetail, { id: r.id })} />`}
    ${finished.length > 0 && html`<div class="section-h">Bu dönemde bitenler</div>
      <div class="group">${finished.map((it) => html`<${ItemRow} it=${it} />`)}</div>`}
    ${added.length > 0 && html`<div class="section-h">Bu dönemde eklenenler</div>
      <div class="group">${added.sort((a, b) => ((b.buy && b.buy.date) || b.createdAt) - ((a.buy && a.buy.date) || a.createdAt)).map((it) => html`<${ItemRow} it=${it} />`)}</div>`}
    ${!added.length && !finished.length && !uses.length && html`<${Empty} title="Bu dönemde arşiv hareketi yok">Arşive kitap, oyun, dizi ekledikçe ve onları kullandıkça burada görünür.<//>`}
  `;
}

// ---------- Uyku ----------
/** Her gün için toplam uyku (dakika). Uyku, uyanılan güne yazılır. */
function sleepNights() {
  const m = {};
  for (const a of Store.list('activities')) {
    if (a.typeId !== 'sleep' || !a.end || a.end <= a.start || a.end > Date.now()) continue;
    const k = dayKey(a.end);
    m[k] = (m[k] || 0) + (a.end - a.start) / 60000;
  }
  return m;
}
/** Her günün ana uykusunun (en uzun; tamamı gündüz olanlar hariç) yatış ve kalkış saatlerinin ortalaması. Saatler gece yarısını aşabildiği için dairesel ortalama alınır. */
function sleepClock(s, e) {
  const main = {};
  for (const a of Store.list('activities')) {
    if (a.typeId !== 'sleep' || !a.end || a.end <= a.start || a.end > Date.now() || a.end < s || a.end >= e) continue;
    const b = new Date(a.start), h = b.getHours();
    if (h >= 8 && h < 19 && dayKey(a.start) === dayKey(a.end)) continue; // gündüz uykusu: süreye eklenir, yatış saatini bozmaz
    const k = dayKey(a.end);
    if (!main[k] || a.end - a.start > main[k].end - main[k].start) main[k] = a;
  }
  const v = Object.values(main);
  if (!v.length) return null;
  const circ = (mins) => {
    let x = 0, y = 0;
    for (const m of mins) { const r = (m / 1440) * 2 * Math.PI; x += Math.cos(r); y += Math.sin(r); }
    const m = Math.round(((Math.atan2(y, x) / (2 * Math.PI)) * 1440 + 1440)) % 1440;
    return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  };
  const hm = (t) => { const d = new Date(t); return d.getHours() * 60 + d.getMinutes(); };
  return { bed: circ(v.map((a) => hm(a.start))), wake: circ(v.map((a) => hm(a.end))), n: v.length };
}
function sleepAvg(nights, s, e) {
  const v = Object.entries(nights).filter(([k]) => { const t = new Date(k + 'T12:00:00').getTime(); return t >= s && t < e; }).map((x) => x[1]);
  return v.length ? { avg: v.reduce((a, b) => a + b, 0) / v.length, n: v.length } : null;
}
function sleepExtreme(nights, s, e, dir) {
  let best = null;
  for (const [k, v] of Object.entries(nights)) {
    const t = new Date(k + 'T12:00:00').getTime();
    if (t < s || t >= e) continue;
    if (!best || (dir > 0 ? v > best.v : v < best.v)) best = { k, v };
  }
  return best;
}

function SleepStats() {
  useStore();
  const [off, setOff] = useState(0);
  const nights = sleepNights();
  const now = new Date();
  const ms = addMonths(startOfMonth(now), off), me = addMonths(ms, 1);
  const y0 = new Date(ms.getFullYear(), 0, 1), y1 = new Date(ms.getFullYear() + 1, 0, 1);
  // Hafta: içinde bulunulan ay ise bu hafta, geçmiş ay ise o ayın son haftası.
  const wEnd = off === 0 ? now : addDays(me, -1);
  const ws = startOfWeek(wEnd), we = addDays(ws, 7);
  const w = sleepAvg(nights, ws.getTime(), we.getTime()), mo = sleepAvg(nights, ms.getTime(), me.getTime()), yr = sleepAvg(nights, y0.getTime(), y1.getTime());
  const lo = sleepExtreme(nights, y0.getTime(), y1.getTime(), -1), hi = sleepExtreme(nights, y0.getTime(), y1.getTime(), 1);
  const cM = sleepClock(ms.getTime(), me.getTime()), cY = sleepClock(y0.getTime(), y1.getTime());
  const first = Object.keys(nights).sort()[0];
  const canBack = first && new Date(first + 'T12:00:00') < ms;
  const days = [];
  for (let d = new Date(ms); d < me; d = addDays(d, 1)) days.push({ d, v: nights[dayKey(d)] || 0 });
  const list = Q.activities().filter((a) => a.typeId === 'sleep' && a.end && a.end >= ms.getTime() && a.end < me.getTime());
  const avgTxt = (x) => (x ? F.dur(x.avg) : '–');
  const dShort = (k) => { const d = new Date(k + 'T12:00:00'); return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`; };
  return html`
    <div class="cal-h" style=${{ margin: '12px 0 0' }}>
      <button class="iconbtn" aria-label="Önceki ay" disabled=${!canBack} onClick=${() => setOff(off - 1)}><${Icon} name="back" size=${16} /></button>
      <h2 style=${{ fontSize: '17px' }}>${F.monthTitle(ms)}</h2>
      <button class="iconbtn" aria-label="Sonraki ay" disabled=${off >= 0} onClick=${() => setOff(off + 1)}><${Icon} name="right" size=${16} /></button>
    </div>
    <div class="tiles" style=${{ marginTop: '10px' }}>
      <${Tile} k=${off === 0 ? 'Bu hafta ort.' : 'Ayın son haftası'} v=${avgTxt(w)} />
      <${Tile} k="Aylık ort." v=${avgTxt(mo)} />
      <${Tile} k=${ms.getFullYear() + ' ort.'} v=${avgTxt(yr)} />
    </div>
    <div class="tiles two" style=${{ marginTop: '8px' }}>
      <${Tile} k=${'En uzun uyku · ' + ms.getFullYear()} v=${hi ? html`${F.dur(hi.v)} <small class="muted">${dShort(hi.k)}</small>` : '–'} />
      <${Tile} k=${'En kısa uyku · ' + ms.getFullYear()} v=${lo ? html`${F.dur(lo.v)} <small class="muted">${dShort(lo.k)}</small>` : '–'} />
    </div>
    <div class="tiles two" id="sl-clock" style=${{ marginTop: '8px' }}>
      <${Tile} k=${'Ort. yatış · ' + MONTHS_SHORT[ms.getMonth()]} v=${cM ? html`${cM.bed}${cY ? html` <small class="muted">${ms.getFullYear()}: ${cY.bed}</small>` : ''}` : '–'} />
      <${Tile} k=${'Ort. uyanma · ' + MONTHS_SHORT[ms.getMonth()]} v=${cM ? html`${cM.wake}${cY ? html` <small class="muted">${ms.getFullYear()}: ${cY.wake}</small>` : ''}` : '–'} />
    </div>
    <${SleepTrend} nights=${nights} />
    <${SleepSchedule} />
    <p class="note">Uyku, uyandığın güne yazılır. Gündüz uyuduysan o günün toplam uykusuna eklenir. Ortalama yatış ve uyanma saati gece uykusundan hesaplanır. Ortalamalar sadece kayıt olan günlerden hesaplanır.</p>
    <${SleepAllBtn} />
  `;
}

/** Ayın günleri boyunca tek seri sütun grafik; hedefte kesik çizgi. v ham değer, scale ile eksen birimine çevrilir. */
function DayChart({ days, title, yMin, step, scale = 1, target, targetLabel, fmt, avgLabel = 'ort.', cls = '' }) {
  const [sel, setSel] = useState(null);
  const W = 340, H = 210, L = 24, B = 20, T = 10;
  const maxY = Math.max(yMin, Math.ceil(Math.max(0, ...days.map((d) => d.v / scale)) / step) * step);
  const n = days.length, cw = (W - L) / n, bw = Math.max(3, cw - 3);
  const y = (h) => T + (H - T - B) * (1 - h / maxY);
  const ticks = []; for (let h = 0; h <= maxY; h += step) ticks.push(h);
  const pick = sel !== null && days[sel];
  const withV = days.filter((d) => d.v);
  const avg = withV.length ? withV.reduce((s, d) => s + d.v, 0) / withV.length : 0;
  return html`<div class="chart">
    <div class="chart-h"><span>${pick ? pick.long || F.shortDate(pick.d) : title}</span><b class="num">${pick ? (pick.v ? fmt(pick.v) : 'kayıt yok') : avg ? avgLabel + ' ' + fmt(avg) : ''}</b></div>
    <svg viewBox=${`0 0 ${W} ${H}`} role="img" aria-label=${title} onMouseLeave=${() => setSel(null)}>
      ${ticks.map((h) => html`<g><line x1=${L} x2=${W} y1=${y(h)} y2=${y(h)} class=${h === 0 ? 'axis' : 'grid-soft'} />
        <text x=${L - 5} y=${y(h) + 3.5} class="tick" text-anchor="end">${h}</text></g>`)}
      ${days.map((d, i) => {
        const x = L + i * cw + (cw - bw) / 2, yy = y(d.v / scale), r = Math.min(3, bw / 2, (H - B - yy) / 2);
        return html`<g>
          ${d.v > 0 && html`<path class=${'bar ' + cls + (sel !== null && sel !== i ? ' dim' : '')}
            d=${`M${x},${H - B} V${yy + r} Q${x},${yy} ${x + r},${yy} H${x + bw - r} Q${x + bw},${yy} ${x + bw},${yy + r} V${H - B} Z`} />`}
          <rect x=${L + i * cw} y="0" width=${cw} height=${H} fill="transparent" onClick=${() => setSel(sel === i ? null : i)} onMouseEnter=${() => setSel(i)} />
          ${d.lab ? html`<text x=${L + i * cw + cw / 2} y=${H - 5} class="tick" text-anchor="middle">${d.lab}</text>`
            : (i === 0 || (i + 1) % 5 === 0) && html`<text x=${L + i * cw + cw / 2} y=${H - 5} class="tick" text-anchor="middle">${i + 1}</text>`}
        </g>`;
      })}
      ${target && html`<line x1=${L} x2=${W} y1=${y(target)} y2=${y(target)} class="target" />
      <text x=${W} y=${y(target) - 4} class="tick strong" text-anchor="end">${targetLabel}</text>`}
    </svg>
  </div>`;
}
/** v0.62 (Ahmet): uyku grafiği Hafta / Ay / Yıl; hafta ve ayda günlük uyku, yılda ayların ortalaması; 8 saatte kesik çizgi. */
function SleepTrend({ nights }) {
  const [unit, setUnit] = useState('month');
  const [off, setOff] = useState(0);
  const now = new Date();
  let days, title, label, s0;
  if (unit === 'week') {
    const ws = addDays(startOfWeek(now), off * 7); s0 = ws;
    days = Array.from({ length: 7 }, (_, i) => { const d = addDays(ws, i); return { d, v: d > now ? 0 : nights[dayKey(d)] || 0, lab: DAY_NAMES[i].slice(0, 3) }; });
    const we = addDays(ws, 6); label = off === 0 ? 'Bu hafta' : `${we.getDate() === ws.getDate() ? '' : ws.getDate() + ' ' + MONTHS_SHORT[ws.getMonth()] + ' – '}${we.getDate()} ${MONTHS_SHORT[we.getMonth()]}`;
    title = label + ' · günlük uyku';
  } else if (unit === 'month') {
    const ms = addMonths(startOfMonth(now), off), me = addMonths(ms, 1); s0 = ms; days = [];
    for (let d = new Date(ms); d < me; d = addDays(d, 1)) days.push({ d, v: d > now ? 0 : nights[dayKey(d)] || 0 });
    label = F.monthTitle(ms); title = label + ' · günlük uyku';
  } else {
    const yr = now.getFullYear() + off; s0 = new Date(yr, 0, 1);
    days = Array.from({ length: 12 }, (_, m) => { const a = new Date(yr, m, 1), b = addMonths(a, 1), x = sleepAvg(nights, a.getTime(), b.getTime());
      return { d: a, v: x ? x.avg : 0, lab: MONTHS_SHORT[m].slice(0, 3), long: F.monthTitle(a) + ' ortalaması' }; });
    label = String(yr); title = yr + ' · aylık ortalama uyku';
  }
  const first = Object.keys(nights).sort()[0];
  const canBack = first && new Date(first + 'T12:00:00') < s0;
  return html`<div class="section-h">Ortalama uyku süresi</div>
    <div class="chips" id="sl-units">${[['week', 'Haftalık'], ['month', 'Aylık'], ['year', 'Yıllık']].map(([k, l]) => html`<button class=${'chip' + (unit === k ? ' on' : '')} onClick=${() => { setUnit(k); setOff(0); }}>${l}</button>`)}</div>
    <div class="cal-h" style=${{ margin: '8px 0 0' }}>
      <button class="iconbtn" aria-label="Önceki" disabled=${!canBack} onClick=${() => setOff(off - 1)}><${Icon} name="back" size=${16} /></button>
      <h2 style=${{ fontSize: '16px' }}>${label}</h2>
      <button class="iconbtn" aria-label="Sonraki" disabled=${off >= 0} onClick=${() => setOff(off + 1)}><${Icon} name="right" size=${16} /></button>
    </div>
    <${DayChart} days=${days} title=${title} yMin=${12} step=${2} scale=${60} target=${8} targetLabel="8 sa" fmt=${F.dur} cls="sleep" />`;
}
/** v0.63.1 (Ahmet): yatış–kalkış grafiği. Her gün bir sütun (uyandığı gün), dikey eksen 22:00 → ertesi 22:00; her uyku başlangıçtan bitişe çubuk. */
function SleepSchedule() {
  const [unit, setUnit] = useState('month');
  const [off, setOff] = useState(0);
  const [sel, setSel] = useState(null);
  const now = new Date(), H0 = 22, hr = 3600e3;
  let s0, n, label;
  if (unit === 'week') { s0 = addDays(startOfWeek(now), off * 7); n = 7; const we = addDays(s0, 6);
    label = off === 0 ? 'Bu hafta' : `${s0.getDate()} ${MONTHS_SHORT[s0.getMonth()]} – ${we.getDate()} ${MONTHS_SHORT[we.getMonth()]}`; }
  else { s0 = addMonths(startOfMonth(now), off); n = Math.round((addMonths(s0, 1) - s0) / 864e5); label = F.monthTitle(s0); }
  // Sütun i'nin penceresi: (i. günden önceki gün 22:00, i. gün 22:00]
  const win = (i) => { const d = addDays(s0, i); return new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1, H0).getTime(); };
  const sleeps = Q.activities().filter((a) => a.typeId === 'sleep' && a.end && a.end > a.start);
  const cols = Array.from({ length: n }, (_, i) => { const w = win(i);
    return { d: addDays(s0, i), segs: sleeps.filter((a) => a.end > w && a.end <= w + 24 * hr).sort((a, b) => a.start - b.start)
      .map((a) => ({ a, y0: Math.max(0, (a.start - w) / hr), y1: (a.end - w) / hr })) }; });
  const all = sleeps.map((a) => a.end).sort((a, b) => a - b);
  const canBack = all.length && all[0] <= win(0);
  const W = 340, Hh = 260, L = 34, B = 20, T = 8, cw = (W - L) / n, bw = Math.max(3, Math.min(18, cw - 3));
  const y = (h) => T + (Hh - T - B) * (h / 24);
  const clock = (t) => { const d = new Date(t); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  const pick = sel !== null && cols[sel];
  return html`<div class="section-h">Yatış ve kalkış saatleri</div>
    <div class="chips" id="sl-sch-units">${[['week', 'Haftalık'], ['month', 'Aylık']].map(([k, l]) => html`<button class=${'chip' + (unit === k ? ' on' : '')} onClick=${() => { setUnit(k); setOff(0); setSel(null); }}>${l}</button>`)}</div>
    <div class="cal-h" style=${{ margin: '8px 0 0' }}>
      <button class="iconbtn" aria-label="Önceki dönem" disabled=${!canBack} onClick=${() => { setOff(off - 1); setSel(null); }}><${Icon} name="back" size=${16} /></button>
      <h2 style=${{ fontSize: '16px' }}>${label}</h2>
      <button class="iconbtn" aria-label="Sonraki dönem" disabled=${off >= 0} onClick=${() => { setOff(off + 1); setSel(null); }}><${Icon} name="right" size=${16} /></button>
    </div>
    <div class="chart" id="sl-sched">
      <div class="chart-h"><span>${pick ? F.shortDate(pick.d) : 'Ne zaman uyudum'}</span><b class="num" style=${{ fontSize: '14px' }}>${pick ? (pick.segs.length ? pick.segs.map((x) => clock(x.a.start) + '–' + clock(x.a.end)).join(', ') : 'kayıt yok') : ''}</b></div>
      <svg viewBox=${`0 0 ${W} ${Hh}`} role="img" aria-label="Yatış ve kalkış saatleri" onMouseLeave=${() => setSel(null)}>
        ${[0, 4, 8, 12, 16, 20, 24].map((h) => html`<g><line x1=${L} x2=${W} y1=${y(h)} y2=${y(h)} class=${h === 0 || h === 24 ? 'axis' : 'grid-soft'} />
          <text x=${L - 5} y=${y(h) + 3.5} class="tick" text-anchor="end">${String((H0 + h) % 24).padStart(2, '0')}:00</text></g>`)}
        ${cols.map((c, i) => html`<g>
          ${c.segs.map((x) => { const x0 = L + i * cw + (cw - bw) / 2, a = y(x.y0), b = Math.max(a + 2, y(x.y1)), r = Math.min(3, bw / 2, (b - a) / 2);
            return html`<path class=${'bar sleep seg' + (sel !== null && sel !== i ? ' dim' : '')} d=${`M${x0},${a + r} Q${x0},${a} ${x0 + r},${a} H${x0 + bw - r} Q${x0 + bw},${a} ${x0 + bw},${a + r} V${b - r} Q${x0 + bw},${b} ${x0 + bw - r},${b} H${x0 + r} Q${x0},${b} ${x0},${b - r} Z`} />`; })}
          <rect x=${L + i * cw} y="0" width=${cw} height=${Hh} fill="transparent" onClick=${() => setSel(sel === i ? null : i)} onMouseEnter=${() => setSel(i)} />
          ${unit === 'week' ? html`<text x=${L + i * cw + cw / 2} y=${Hh - 5} class="tick" text-anchor="middle">${DAY_NAMES[i].slice(0, 3)}</text>`
            : (i === 0 || (i + 1) % 5 === 0) && html`<text x=${L + i * cw + cw / 2} y=${Hh - 5} class="tick" text-anchor="middle">${i + 1}</text>`}
        </g>`)}
      </svg>
    </div>`;
}
/** v0.63.3: bir bölümün bütün kayıtları (en son üstte, 30'ar) ayrı sayfada. types '*' ise hepsi. */
const recsOf = (types, what) => Store.list('activities').filter((a) => (types === '*' || types.includes(a.typeId)) && (!what || secIs(a, what)) && !Q.planned(a) && (a.approx || a.start <= Date.now()))
  .sort((a, b) => (a.approx ? 1 : 0) - (b.approx ? 1 : 0) || b.start - a.start);
function AllRecordsBtn({ types, what, name, emoji }) {
  useStore();
  const n = recsOf(types, what).length;
  return html`<button class="btn primary" id="all-recs" style=${{ width: '100%', margin: '16px 0 8px' }} onClick=${() => Nav.push(AllRecordsSheet, { types, what, name, emoji })}>Tüm ${name ? name.toLocaleLowerCase(TR) + ' ' : ''}verilerimi göster${n ? ' (' + n + ')' : ''}</button>`;
}
function AllRecordsSheet({ types, what, name, emoji }) {
  useStore();
  const [n, setN] = useState(30);
  const all = recsOf(types, what);
  return html`<${Sheet} title=${(emoji ? emoji + ' ' : '') + 'Tüm ' + (name ? name.toLocaleLowerCase(TR) + ' ' : '') + 'kayıtları'} left=${html`<${Back} />`}>
    ${all.length ? html`<div class="section-h"><span>En son en üstte</span><span class="right muted">${all.length} kayıt</span></div>
      <div class="group" id="all-log">${all.slice(0, n).map((a) => html`<${ActivityRow} a=${a} showDate=${true} />`)}</div>
      ${all.length > n && html`<button class="btn" id="all-more" style=${{ width: '100%', marginTop: '8px' }} onClick=${() => setN(n + 30)}>Daha fazla göster (${all.length - n})</button>`}`
    : html`<${Empty} title="Henüz kayıt yok">+ ekranından ekleyebilirsin.<//>`}
  <//>`;
}
/** v0.63.2 (Ahmet): sayfanın en altında 'Tüm uyku verilerimi göster' düğmesi; liste ayrı sayfada açılır. */
function SleepAllBtn() {
  const n = Q.activities().filter((a) => a.typeId === 'sleep' && a.end && a.end <= Date.now()).length;
  return html`<button class="btn primary" id="sl-all" style=${{ width: '100%', margin: '12px 0 8px' }} onClick=${() => Nav.push(SleepLogSheet)}>Tüm uyku verilerimi göster${n ? ' (' + n + ')' : ''}</button>`;
}
function SleepLogSheet() { useStore(); return html`<${Sheet} title="😴 Tüm uyku kayıtları" left=${html`<${Back} />`}><${SleepLog} /><//>`; }
/** v0.62: bütün uyku kayıtları, en son en üstte; 30'ar 30'ar açılır. */
function SleepLog() {
  const [n, setN] = useState(30);
  const all = Q.activities().filter((a) => a.typeId === 'sleep' && a.end && a.end <= Date.now()).sort((a, b) => b.end - a.end);
  if (!all.length) return html`<${Empty} title="Henüz uyku kaydı yok">+ → Uyku ile başlangıç saatini ve süreyi gir.<//>`;
  return html`<div class="section-h"><span>Uyku kayıtları</span><span class="right muted">${all.length} kayıt</span></div>
    <div class="group" id="sl-log">${all.slice(0, n).map((a) => html`<${ActivityRow} a=${a} showDate=${true} />`)}</div>
    ${all.length > n && html`<button class="btn" id="sl-more" style=${{ width: '100%', marginTop: '8px' }} onClick=${() => setN(n + 30)}>Daha fazla göster (${all.length - n})</button>`}`;
}
const SleepChart = ({ days, title }) => html`<${DayChart} days=${days} title=${title + ' · günlük uyku'} yMin=${12} step=${2} scale=${60} target=${8} targetLabel="8 sa" fmt=${F.dur} cls="sleep" />`;

// ---------- Diş fırçalama ----------
/** "2 dk 15 sn" gibi. */
const fmtMS = (m) => { const t = Math.round(m * 60), mm = Math.floor(t / 60), ss = t % 60; return mm ? (ss ? `${mm} dk ${ss} sn` : `${mm} dk`) : `${ss} sn`; };
/** Şu an kullanılan fırça/başlık kartı: ne zamandan beri, 6 aya ne kadar kaldı. */
function WearCard({ typeId, label }) {
  const t = Store.get('types', typeId);
  const it = Store.list('items').filter((i) => i.typeId === typeId && i.status === 'active').sort((a, b) => Q.itemSince(b) - Q.itemSince(a))[0];
  if (!t) return null;
  if (!it) return html`<button class="row tap" onClick=${() => Nav.push(ItemEditor, { typeId })}><${Badge} emoji=${t.emoji} color=${t.color} size="sm" />
    <div class="main"><div class="title">${label}</div><div class="sub">Kullandığın ${t.name.toLocaleLowerCase(TR)} yok. Eklemek için dokun.</div></div><span class="chev"><${Icon} name="right" size=${18} /></span></button>`;
  const age = Q.itemAgeDays(it), lim = Q.replaceDays(it);
  // Elektrikli fırçanın gövdesi ömür boyu: sayaç yok, sadece ne zamandan beri.
  if (!lim) return html`<button class="row tap" onClick=${() => Nav.push(ItemDetail, { id: it.id })}><${Badge} emoji=${t.emoji} color=${t.color} size="sm" />
    <div class="main"><div class="title">${label}: ${it.title}</div><div class="sub">${F.age(age)} oldu · ${Q.itemUses(it.id).length} fırçalama · gövde ömür boyu</div></div><span class="chev"><${Icon} name="right" size=${18} /></span></button>`;
  const pct = Math.min(1, age / lim), left = lim - age;
  return html`<button class="row tap" style=${{ display: 'block' }} onClick=${() => Nav.push(ItemDetail, { id: it.id })}>
    <div style=${{ display: 'flex', alignItems: 'center', gap: '10px' }}><${Badge} emoji=${t.emoji} color=${t.color} size="sm" />
      <div class="main"><div class="title">${label}: ${it.title}</div><div class="sub">${F.age(age)} oldu · ${Q.itemUses(it.id).length} fırçalama · değiştir: ${F.shortDate(Q.replaceDue(it))}</div></div>
      <b class=${'num' + (left <= 0 ? ' expense' : '')}>${left > 0 ? left + ' gün kaldı' : 'Değiştir'}</b></div>
    <div class="wear" aria-label=${Math.round(lim / 30) + ' ayın %' + Math.round(pct * 100) + 'i doldu'}><i class=${left <= 0 ? 'over' : ''} style=${{ width: Math.round(pct * 100) + '%' }}></i></div>
  </button>`;
}

/** v0.64 (Ahmet): fırçalama saatleri grafiği (uykudaki yatış-kalkış gibi). Her gün bir sütun, dikey eksen 04:00 → ertesi 04:00; her fırçalama bir nokta. */
function BrushSchedule({ list = null, head = 'Fırçalama saatleri', q = 'Ne zaman fırçaladım', none = 'fırçalama yok', id = 'br-sched', cls = 'brush', unitsId = 'br-sch-units' } = {}) {
  const [unit, setUnit] = useState('month');
  const [off, setOff] = useState(0);
  const [sel, setSel] = useState(null);
  const now = new Date(), H0 = 4, hr = 3600e3;
  let s0, n, label;
  if (unit === 'week') { s0 = addDays(startOfWeek(now), off * 7); n = 7; const we = addDays(s0, 6);
    label = off === 0 ? 'Bu hafta' : `${s0.getDate()} ${MONTHS_SHORT[s0.getMonth()]} – ${we.getDate()} ${MONTHS_SHORT[we.getMonth()]}`; }
  else { s0 = addMonths(startOfMonth(now), off); n = Math.round((addMonths(s0, 1) - s0) / 864e5); label = F.monthTitle(s0); }
  // Sütun i: i. gün 04:00 → ertesi gün 04:00 (gece yarısından sonraki fırçalama o güne sayılır).
  const win = (i) => { const d = addDays(s0, i); return new Date(d.getFullYear(), d.getMonth(), d.getDate(), H0).getTime(); };
  const all = list || Store.list('activities').filter((a) => a.typeId === 'brush' && !a.approx && a.start <= Date.now());
  const cols = Array.from({ length: n }, (_, i) => { const w = win(i);
    return { d: addDays(s0, i), pts: all.filter((a) => a.start >= w && a.start < w + 24 * hr).sort((a, b) => a.start - b.start).map((a) => ({ a, h: (a.start - w) / hr })) }; });
  const first = all.reduce((m, a) => Math.min(m, a.start), Infinity);
  const canBack = first < win(0);
  const W = 340, Hh = 260, L = 34, B = 20, T = 8, cw = (W - L) / n, r = Math.max(2.5, Math.min(5, cw / 2 - 0.5));
  const y = (h) => T + (Hh - T - B) * (h / 24);
  const clock = (t) => { const d = new Date(t); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  const pick = sel !== null && cols[sel];
  const durTxt = (a) => (a.end && a.end > a.start ? ' (' + fmtMS((a.end - a.start) / 60000) + ')' : '');
  return html`<div class="section-h">${head}</div>
    <div class="chips" id=${unitsId}>${[['week', 'Haftalık'], ['month', 'Aylık']].map(([k, l]) => html`<button class=${'chip' + (unit === k ? ' on' : '')} onClick=${() => { setUnit(k); setOff(0); setSel(null); }}>${l}</button>`)}</div>
    <div class="cal-h" style=${{ margin: '8px 0 0' }}>
      <button class="iconbtn" aria-label="Önceki dönem" disabled=${!canBack} onClick=${() => { setOff(off - 1); setSel(null); }}><${Icon} name="back" size=${16} /></button>
      <h2 style=${{ fontSize: '16px' }}>${label}</h2>
      <button class="iconbtn" aria-label="Sonraki dönem" disabled=${off >= 0} onClick=${() => { setOff(off + 1); setSel(null); }}><${Icon} name="right" size=${16} /></button>
    </div>
 <div class="chart" id=${id}>
      <div class="chart-h"><span>${pick ? F.shortDate(pick.d) : q}</span><b class="num" style=${{ fontSize: '14px' }}>${pick ? (pick.pts.length ? pick.pts.map((x) => clock(x.a.start) + durTxt(x.a)).join(', ') : none) : ''}</b></div>
      <svg viewBox=${`0 0 ${W} ${Hh}`} role="img" aria-label=${head} onMouseLeave=${() => setSel(null)}>
        ${[0, 4, 8, 12, 16, 20, 24].map((h) => html`<g><line x1=${L} x2=${W} y1=${y(h)} y2=${y(h)} class=${h === 0 || h === 24 ? 'axis' : 'grid-soft'} />
          <text x=${L - 5} y=${y(h) + 3.5} class="tick" text-anchor="end">${String((H0 + h) % 24).padStart(2, '0')}:00</text></g>`)}
        ${cols.map((c, i) => html`<g>
          ${c.pts.map((x) => html`<circle class=${'bar ' + cls + (sel !== null && sel !== i ? ' dim' : '')} cx=${L + i * cw + cw / 2} cy=${y(x.h)} r=${r} />`)}
          <rect x=${L + i * cw} y="0" width=${cw} height=${Hh} fill="transparent" onClick=${() => setSel(sel === i ? null : i)} onMouseEnter=${() => setSel(i)} />
          ${unit === 'week' ? html`<text x=${L + i * cw + cw / 2} y=${Hh - 5} class="tick" text-anchor="middle">${DAY_NAMES[i].slice(0, 3)}</text>`
            : (i === 0 || (i + 1) % 5 === 0) && html`<text x=${L + i * cw + cw / 2} y=${Hh - 5} class="tick" text-anchor="middle">${i + 1}</text>`}
        </g>`)}
      </svg>
    </div>`;
}
/** v0.64 (Ahmet): fırça ve başlık istatistiği: kaç tane, ortalama/en uzun kullanım, ne kadar fırçalama, neden bıraktım. */
function BrushGear() {
  const items = Store.list('items').filter((i) => i.typeId === 'i_toothbrush' || i.typeId === 'i_brushhead');
  if (!items.length) return null;
  const used = (i) => { const s = Q.itemSince(i); return s ? Math.max(0, Math.floor((((i.status === 'done' && i.finishedAt) || Date.now()) - s) / 86400000)) : null; };
  const done = items.filter((i) => i.status === 'done' && used(i) !== null);
  const avg = (arr) => (arr.length ? Math.round(arr.reduce((t, i) => t + used(i), 0) / arr.length) : null);
  const avgB = avg(done.filter((i) => i.typeId === 'i_toothbrush')), avgH = avg(done.filter((i) => i.typeId === 'i_brushhead'));
  const longest = items.filter((i) => used(i) !== null).reduce((b, i) => (!b || used(i) > used(b) ? i : b), null);
  const most = items.map((i) => ({ i, n: Q.itemUses(i.id).length })).reduce((b, x) => (!b || x.n > b.n ? x : b), null);
  const spent = items.reduce((t, i) => t + ((i.buy && i.buy.amount) || 0), 0);
  const reasons = {};
  for (const i of items) if (i.status === 'done' && i.endReason) reasons[i.endReason] = (reasons[i.endReason] || 0) + 1;
  const nB = items.filter((i) => i.typeId === 'i_toothbrush').length, nH = items.length - nB;
  return html`<div class="section-h">Fırça istatistikleri</div>
    <div class="tiles" id="br-gear">
      <${Tile} k="Fırça" v=${nB} />
      <${Tile} k="Başlık" v=${nH} />
      <${Tile} k="Harcanan" v=${spent ? F.money(spent) : '–'} />
    </div>
    <div class="tiles two" style=${{ marginTop: '8px' }}>
      <${Tile} k="Ort. fırça ömrü" v=${avgB !== null ? F.age(avgB) : '–'} />
      <${Tile} k="Ort. başlık ömrü" v=${avgH !== null ? F.age(avgH) : '–'} />
      <${Tile} k="En uzun kullanılan" v=${longest ? html`${F.age(used(longest))} <small class="muted">${longest.title || ''}</small>` : '–'} />
      <${Tile} k="En çok fırçalanan" v=${most && most.n ? html`${most.n} kez <small class="muted">${most.i.title || ''}</small>` : '–'} />
    </div>
    ${Object.keys(reasons).length > 0 && html`<div class="section-h">Neden bıraktım?</div><${HBars} rows=${Object.entries(reasons).sort((a, b) => b[1] - a[1]).map(([name, value]) => ({ name, value }))} fmt=${(v) => v + ' tane'} />`}
    <p class="note">Bir fırçaya dokununca düzenleyebilir, silebilir ya da kullanımını sonlandırabilirsin (ömrünü tamamladı, bozuldu, kırıldı…).</p>`;
}

/** v0.64.1 (Ahmet): tikli takvim. Fırçalanan günde her fırçalama için ✓ (2+ yeşil, 1 sarı), fırçalanmayan geçmiş günde kırmızı ✗. */
function BrushTicks({ ms, countOn, firstK }) {
  const today = dayKey(new Date());
  const lead = (ms.getDay() + 6) % 7, n = Math.round((addMonths(ms, 1) - ms) / 864e5);
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push(html`<div></div>`);
  for (let i = 0; i < n; i++) {
    const k = dayKey(addDays(ms, i)), c = countOn(k), future = k > today || (k === today && !c), before = !firstK || k < firstK; // bugün henüz fırçalanmadıysa ✗ değil
    const cls = future || before ? '' : c >= 2 ? ' ok' : c === 1 ? ' half' : ' miss';
    cells.push(html`<div class=${'tk' + cls + (k === today ? ' today' : '')} title=${c + ' kez'}><span class="d">${i + 1}</span><span class="m">${future || before ? '' : c ? '✓'.repeat(Math.min(c, 3)) : '✗'}</span></div>`);
  }
  return html`<div class="cal ticks" id="br-ticks" style=${{ marginTop: '12px' }}>
    <div class="chart-h"><span>${F.monthTitle(ms)} · hangi gün fırçaladım</span></div>
    <div class="cal-g">${DAY_NAMES.map((d) => html`<div class="wd">${d}</div>`)}${cells}</div>
    <div class="small muted" style=${{ marginTop: '8px' }}>✓ her fırçalama · <span class="income">yeşil</span> 2+ kez · sarı 1 kez · <span class="expense">✗</span> fırçalanmadı</div>
  </div>`;
}

function BrushStats() {
  useStore();
  const [off, setOff] = useState(0);
  const now = new Date();
  const all = Store.list('activities').filter((a) => a.typeId === 'brush' && a.start <= Date.now());
  const sess = all.filter((a) => a.end && a.end > a.start).map((a) => ({ a, m: (a.end - a.start) / 60000 }));
  const avgIn = (s, e) => { const v = sess.filter((x) => x.a.start >= s && x.a.start < e); return v.length ? v.reduce((t, x) => t + x.m, 0) / v.length : null; };
  const ms = addMonths(startOfMonth(now), off), me = addMonths(ms, 1);
  const y0 = new Date(ms.getFullYear(), 0, 1).getTime(), y1 = new Date(ms.getFullYear() + 1, 0, 1).getTime();
  const wEnd = off === 0 ? now : addDays(me, -1);
  const ws = startOfWeek(wEnd).getTime(), we = addDays(startOfWeek(wEnd), 7).getTime();
  const yearS = sess.filter((x) => x.a.start >= y0 && x.a.start < y1);
  const hi = yearS.reduce((b, x) => (!b || x.m > b.m ? x : b), null), lo = yearS.reduce((b, x) => (!b || x.m < b.m ? x : b), null);
  const perDay = {};
  for (const a of all) { const k = dayKey(a.start); perDay[k] = (perDay[k] || 0) + 1; }
  const countOn = (k) => perDay[k] || 0;
  const firstK = Object.keys(perDay).sort()[0];
  // Son 30 gün (bugün dahil), kullanmaya başlamadan önceki günler sayılmaz.
  const last30 = Array.from({ length: 30 }, (_, i) => dayKey(addDays(now, -i))).filter((k) => firstK && k >= firstK);
  const missed = last30.filter((k) => !countOn(k)).length;
  const goal = last30.filter((k) => countOn(k) >= 2).length;
  const perDayAvg = last30.length ? last30.reduce((t, k) => t + countOn(k), 0) / last30.length : 0;
  const recent = sess.filter((x) => x.a.start >= addDays(now, -30).getTime());
  const short = recent.filter((x) => x.m < 2).length;
  const parts = [['🌅 Sabah', 5, 12], ['☀️ Öğle', 12, 17], ['🌆 Akşam', 17, 22], ['🌙 Gece', 22, 29]];
  const part = (h) => parts.find(([, a, b]) => (h >= a && h < b) || (h + 24 >= a && h + 24 < b));
  const byPart = parts.map(([n]) => ({ name: n, value: 0 }));
  for (const a of all) if (a.start >= addDays(now, -30).getTime()) { const p = part(new Date(a.start).getHours()); if (p) byPart[parts.indexOf(p)].value++; }
  const days = [];
  for (let d = new Date(ms); d < me; d = addDays(d, 1)) days.push({ d, v: d > now ? 0 : countOn(dayKey(d)) });
  // v0.64.1 (Ahmet): günde kaç dakika fırçaladım (o günkü fırçalamaların toplam süresi).
  const minOn = {};
  for (const x of sess) { const k = dayKey(x.a.start); minOn[k] = (minOn[k] || 0) + x.m; }
  const minDays = days.map((x) => ({ d: x.d, v: x.d > now ? 0 : minOn[dayKey(x.d)] || 0 }));
  const canBack = firstK && new Date(firstK + 'T12:00:00') < ms;
  const list = all.filter((a) => a.start >= ms.getTime() && a.start < me.getTime()).sort((a, b) => b.start - a.start);
  const dShort = (t) => { const d = new Date(t); return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`; };
  const past = Store.list('items').filter((i) => (i.typeId === 'i_toothbrush' || i.typeId === 'i_brushhead') && i.status === 'done').sort((a, b) => (b.finishedAt || 0) - (a.finishedAt || 0));
  return html`
    <${WearWarn} />
    <div class="cal-h" style=${{ margin: '12px 0 0' }}>
      <button class="iconbtn" aria-label="Önceki ay" disabled=${!canBack} onClick=${() => setOff(off - 1)}><${Icon} name="back" size=${16} /></button>
      <h2 style=${{ fontSize: '17px' }}>${F.monthTitle(ms)}</h2>
      <button class="iconbtn" aria-label="Sonraki ay" disabled=${off >= 0} onClick=${() => setOff(off + 1)}><${Icon} name="right" size=${16} /></button>
    </div>
    <div class="section-h">Ortalama fırçalama süresi</div>
    <div class="tiles">
      <${Tile} k=${off === 0 ? 'Bu hafta' : 'Ayın son haftası'} v=${avgIn(ws, we) ? fmtMS(avgIn(ws, we)) : '–'} />
      <${Tile} k="Bu ay" v=${avgIn(ms.getTime(), me.getTime()) ? fmtMS(avgIn(ms.getTime(), me.getTime())) : '–'} />
      <${Tile} k=${String(ms.getFullYear())} v=${avgIn(y0, y1) ? fmtMS(avgIn(y0, y1)) : '–'} />
    </div>
    <div class="tiles two" style=${{ marginTop: '8px' }}>
      <${Tile} k=${'En uzun · ' + ms.getFullYear()} v=${hi ? html`${fmtMS(hi.m)} <small class="muted">${dShort(hi.a.start)}</small>` : '–'} />
      <${Tile} k=${'En kısa · ' + ms.getFullYear()} v=${lo ? html`${fmtMS(lo.m)} <small class="muted">${dShort(lo.a.start)}</small>` : '–'} />
    </div>
    <div class="section-h"><span>Son 30 gün</span><span class="right muted">${last30.length} gün</span></div>
    <div class="tiles">
      <${Tile} k="Fırçalanmayan gün" v=${last30.length ? missed : '–'} cls=${missed ? 'expense' : 'income'} />
      <${Tile} k="Günde ortalama" v=${last30.length ? F.num(Math.round(perDayAvg * 10) / 10) + ' kez' : '–'} />
      <${Tile} k="2+ kez olan gün" v=${last30.length ? '%' + Math.round((goal / last30.length) * 100) : '–'} />
    </div>
    ${recent.length > 0 && html`<p class="note">Son 30 günde süresi girilen ${recent.length} fırçalamanın ${short} tanesi 2 dakikadan kısa sürdü (diş hekimleri en az 2 dakika öneriyor).</p>`}
    <${BrushTicks} ms=${ms} countOn=${countOn} firstK=${firstK} />
    <${PeriodTrend} perDay=${minOn} head="Günde kaç dakika" what="günde kaç dakika" id="br-min-units" yMin=${6} step=${2} target=${4} targetLabel="hedef 4 dk" fmt=${fmtMS} cls="brush" />
    <${BrushSchedule} />
    ${byPart.some((x) => x.value) && html`<div class="section-h">Günün hangi saatinde? <span class="right muted">son 30 gün</span></div>
      <${HBars} rows=${byPart} fmt=${(v) => v + ' kez'} />`}
    ${list.length > 0 && html`<div class="section-h"><span>Bu ayki kayıtlar</span><span class="right muted">${list.length}</span></div>
      <div class="group">${list.slice(0, 60).map((a) => html`<${ActivityRow} a=${a} showDate=${true} />`)}</div>`}
    <div class="section-h">Fırçalarım</div>
    <div class="group"><${WearCard} typeId="i_toothbrush" label="Fırça" />${(() => { const cur = Store.list('items').filter((i) => i.typeId === 'i_toothbrush' && i.status === 'active').sort((a, b) => Q.itemSince(b) - Q.itemSince(a))[0]; return !cur || (cur.values || {}).kind === 'Elektrikli' || Store.list('items').some((i) => i.typeId === 'i_brushhead' && i.status === 'active'); })() && html`<${WearCard} typeId="i_brushhead" label="Başlık" />`}</div>
    <${BrushGear} />
    ${past.length > 0 && html`<div class="section-h"><span>Eskiler</span><span class="right muted">${past.length}</span></div>
      <div class="group">${past.map((it) => html`<${ItemRow} it=${it} />`)}</div>`}
    <p class="note">Manuel fırça 4 ayda, elektrikli fırçanın başlığı 6 ayda bir değişir; elektriklinin gövdesi ömür boyu kullanılır. 7 gün kala ve günü gelince Akış'ta uyarı çıkar.</p>
  `;
}

// ---------- Duş ----------
const DAY_NAMES = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
/** Gün listesindeki ardışık iki duş günü arasındaki ortalama gün. */
function avgGap(keys) {
  if (keys.length < 2) return null;
  const t = keys.map((k) => new Date(k + 'T12:00:00').getTime());
  return Math.round((t[t.length - 1] - t[0]) / 86400000) / (keys.length - 1);
}
const fmtGap = (g) => (g === null ? '–' : g <= 1.05 ? 'her gün' : F.num(Math.round(g * 10) / 10) + ' günde 1');

const RHYTHM = {
  shower: { avg: 'Ortalama duş süresi', since: 'Son duştan beri', chart: 'duş alınan günler', total: 'Duşta geçen', month: (n, t) => `Bu ay ${n} gün duş alındı, toplam ${t}. Sütun olan günler duş alınan günler; yüksekliği o günkü süre.`, none: 'Bu ay duş kaydı yok.', cls: 'shower' },
  hair: { avg: 'Ortalama saç tıraşı süresi', since: 'Son saç tıraşından beri', chart: 'saç tıraşı olunan günler', total: 'Saç tıraşında geçen', month: (n, t) => `Bu ay ${n} gün saç tıraşı olundu, toplam ${t}. Sütun olan günler tıraş günleri; yüksekliği o günkü süre.`, none: 'Bu ay saç tıraşı kaydı yok.', cls: 'haircut' },
  beard: { avg: 'Ortalama sakal tıraşı süresi', since: 'Son sakal tıraşından beri', chart: 'sakal tıraşı olunan günler', total: 'Sakal tıraşında geçen', month: (n, t) => `Bu ay ${n} gün sakal tıraşı olundu, toplam ${t}. Sütun olan günler tıraş günleri; yüksekliği o günkü süre.`, none: 'Bu ay sakal tıraşı kaydı yok.', cls: 'haircut' },
  haircut: { avg: 'Ortalama tıraş süresi', since: 'Son tıraştan beri', chart: 'tıraş olunan günler', total: 'Tıraşta geçen', month: (n, t) => `Bu ay ${n} gün tıraş olundu, toplam ${t}. Sütun olan günler tıraş günleri; yüksekliği o günkü süre.`, none: 'Bu ay tıraş kaydı yok.', cls: 'haircut' },
  book: { avg: 'Ortalama okuma süresi', since: 'Son okumadan beri', chart: 'okuma yapılan günler', total: 'Okumaya ayrılan', month: (n, t) => `Bu ay ${n} gün kitap okundu, toplam ${t}. Sütun olan günler okuma günleri; yüksekliği o günkü süre.`, none: 'Bu ay okuma kaydı yok.', cls: 'book', yMin: 2, step: 1, scale: 60 },
  series_watch: { avg: 'Ortalama izleme süresi', since: 'Son izlemeden beri', chart: 'dizi izlenen günler', total: 'Dizi izlemeye ayrılan', month: (n, t) => `Bu ay ${n} gün dizi izlendi, toplam ${t}. Sütun olan günler izleme günleri; yüksekliği o günkü süre.`, none: 'Bu ay dizi izleme kaydı yok.', cls: 'series', yMin: 2, step: 1, scale: 60 },
  basketball: { avg: 'Ortalama maç süresi', since: 'Son maçtan beri', chart: 'maç yapılan günler', total: 'Sahada geçen', month: (n, t) => `Bu ay ${n} gün basketbol oynandı, toplam ${t}. Sütun olan günler maç günleri; yüksekliği o günkü süre.`, none: 'Bu ay basketbol kaydı yok.', cls: 'football', yMin: 2, step: 1, scale: 60 },
  football: { avg: 'Ortalama maç süresi', since: 'Son maçtan beri', chart: 'maç yapılan günler', total: 'Sahada geçen', month: (n, t) => `Bu ay ${n} gün maç yapıldı, toplam ${t}. Sütun olan günler maç günleri; yüksekliği o günkü süre.`, none: 'Bu ay maç kaydı yok.', cls: 'football', yMin: 2, step: 1, scale: 60 },
  intimacy: { avg: 'Ortalama süre', since: 'Sonuncudan beri', chart: 'cinsel aktivite olan günler', total: 'Toplam süre', month: (n, t) => `Bu ay ${n} gün cinsel aktivite oldu, toplam ${t}. Sütun olan günler o günler; yüksekliği o günkü süre.`, none: 'Bu ay kayıt yok.', cls: 'intimacy' },
};
/** Korunma alanı girilmiş kayıtlarda "Var" oranı. */
function protPct(list) {
  const v = list.map((a) => a.values && a.values.protection).filter(Boolean);
  return v.length ? '%' + Math.round((v.filter((x) => x === 'Var').length / v.length) * 100) : '–';
}
const ShowerStats = () => html`<${RhythmStats} typeId="shower" />`;
const HaircutStats = () => html`<${RhythmStats} typeId="haircut" />`;
const FootballStats = () => html`<${RhythmStats} typeId="football" />`;
const BasketballStats = () => html`<${RhythmStats} typeId="basketball" />`;
const BookStats = () => { const has = Store.list('items').some((i) => i.typeId === 'i_book');
  return html`<${BookLibrary} />${has && html`<div class="section-h">Kitaplarım</div><${ItemsList} only="i_book" />`}<div class="section-h">Okuma</div><${RhythmStats} typeId="book" />`; };
const SeriesStats = () => html`<${SeriesLibrary} /><div class="section-h">İzleme</div><${RhythmStats} typeId="series_watch" />`;
/** v0.61: arşiv öğeleri kendi bölümünde (arama, durum, liste). quiet: hiç öğe yoksa hiçbir şey gösterme. */
function ItemShelf({ types, title, quiet = false }) {
  useStore();
  const has = Store.list('items').some((i) => types.includes(i.typeId));
  if (!has) return quiet ? null : html`<div class="group" style=${{ marginTop: '12px' }}>${types.map((tid) => { const t = Store.get('types', tid) || { name: tid, emoji: '❔' };
    return html`<button class="row tap" onClick=${() => Nav.push(ItemEditor, { typeId: tid })}><${Badge} emoji=${t.emoji} color=${t.color} size="sm" /><div class="main"><div class="title">${t.name} ekle</div></div><span class="chev"><${Icon} name="right" size=${18} /></span></button>`; })}</div>`;
  return html`${title && html`<div class="section-h">${title}</div>`}<${ItemsList} only=${types} />`;
}
const IntimacyStats = () => html`<${CycleEntry} /><${RhythmStats} typeId="intimacy" />`;

/** Süreli, ara sıra yapılan türler (duş, cinsel aktivite): ortalama süre, kaç günde bir, aylık grafik. */
/** v0.65 (Ahmet): süre grafiği Haftalık / Aylık / Yıllık; hafta ve ayda o günkü toplam süre, yılda ayların ortalaması (kayıt olan günlerden).
 * v0.65.1 (Ahmet: 'uyku, diş fırçalama ve diğerlerinde de olsun'): bütün tür bölümlerinde ortak. */
function PeriodTrend({ perDay, head, what, id, yMin = 20, step = 5, scale = 1, target, targetLabel, fmt = F.dur, cls }) {
  const [unit, setUnit] = useState('month');
  const [off, setOff] = useState(0);
  const now = new Date();
  const v = (d) => (d > now ? 0 : perDay[dayKey(d)] || 0);
  let days, title, label, s0;
  if (unit === 'week') {
    const ws = addDays(startOfWeek(now), off * 7); s0 = ws;
    days = Array.from({ length: 7 }, (_, i) => { const d = addDays(ws, i); return { d, v: v(d), lab: DAY_NAMES[i].slice(0, 3) }; });
    const we = addDays(ws, 6); label = off === 0 ? 'Bu hafta' : `${ws.getDate()} ${MONTHS_SHORT[ws.getMonth()]} – ${we.getDate()} ${MONTHS_SHORT[we.getMonth()]}`;
    title = label + ' · ' + what;
  } else if (unit === 'month') {
    const ms = addMonths(startOfMonth(now), off), me = addMonths(ms, 1); s0 = ms; days = [];
    for (let d = new Date(ms); d < me; d = addDays(d, 1)) days.push({ d, v: v(d) });
    label = F.monthTitle(ms); title = label + ' · ' + what;
  } else {
    const yr = now.getFullYear() + off; s0 = new Date(yr, 0, 1);
    days = Array.from({ length: 12 }, (_, m) => { const a = new Date(yr, m, 1), b = addMonths(a, 1);
      const vals = []; for (let d = new Date(a); d < b && d <= now; d = addDays(d, 1)) { const x = perDay[dayKey(d)]; if (x) vals.push(x); }
      return { d: a, v: vals.length ? vals.reduce((t, x) => t + x, 0) / vals.length : 0, lab: MONTHS_SHORT[m].slice(0, 3), long: F.monthTitle(a) + ' ortalaması' }; });
    label = String(yr); title = yr + ' · aylık ortalama';
  }
  const first = Object.keys(perDay).sort()[0];
  const canBack = first && new Date(first + 'T12:00:00') < s0;
  return html`<div class="section-h">${head}</div>
    <div class="chips" id=${id || null} data-trend="1">${[['week', 'Haftalık'], ['month', 'Aylık'], ['year', 'Yıllık']].map(([k, l]) => html`<button class=${'chip' + (unit === k ? ' on' : '')} onClick=${() => { setUnit(k); setOff(0); }}>${l}</button>`)}</div>
    <div class="cal-h" style=${{ margin: '8px 0 0' }}>
      <button class="iconbtn" aria-label="Önceki" disabled=${!canBack} onClick=${() => setOff(off - 1)}><${Icon} name="back" size=${16} /></button>
      <h2 style=${{ fontSize: '16px' }}>${label}</h2>
      <button class="iconbtn" aria-label="Sonraki" disabled=${off >= 0} onClick=${() => setOff(off + 1)}><${Icon} name="right" size=${16} /></button>
    </div>
    <${DayChart} days=${days} title=${title} yMin=${yMin} step=${step} scale=${scale} target=${target} targetLabel=${targetLabel} fmt=${fmt} cls=${cls} />`;
}
/** v0.65 (Ahmet): duş tikli takvimi. Duş alınan günde her duş için ✓; duş alınmayan gün boş (✗ yok). */
function ShowerTicks({ ms, all, id = 'sh-ticks', q = 'hangi gün duş aldım', unit = 'duş' }) {
  const today = dayKey(new Date()), cnt = {};
  for (const a of all) { const k = dayKey(a.start); cnt[k] = (cnt[k] || 0) + 1; }
  const lead = (ms.getDay() + 6) % 7, n = Math.round((addMonths(ms, 1) - ms) / 864e5), cells = [];
  for (let i = 0; i < lead; i++) cells.push(html`<div></div>`);
  for (let i = 0; i < n; i++) { const k = dayKey(addDays(ms, i)), c = cnt[k] || 0;
    cells.push(html`<div class=${'tk' + (c ? ' ok' : '') + (k === today ? ' today' : '')} title=${c + ' kez'}><span class="d">${i + 1}</span><span class="m">${c ? '✓'.repeat(Math.min(c, 3)) : ''}</span></div>`); }
  return html`<div class="cal ticks" id=${id} style=${{ marginTop: '12px' }}>
    <div class="chart-h"><span>${F.monthTitle(ms)} · ${q}</span></div>
    <div class="cal-g">${DAY_NAMES.map((d) => html`<div class="wd">${d}</div>`)}${cells}</div>
    <div class="small muted" style=${{ marginTop: '8px' }}>✓ her ${unit} (günde 2 kez ise ✓✓)</div>
  </div>`;
}
/** v0.68 (Ahmet): cinsel aktivite tikli aylık takvimi. Tik yerine korunma (v0.68.2 Ahmet): 🔒 korunmalı, 💦 korunmasız (girilmemişse ✓).
 * Eşinin adet günleri kırmızı (tahmini açık kırmızı): o günlerde olmayacağını gösterir. */
function IntimacyTicks({ ms, all }) {
  const today = dayKey(new Date()), by = {};
  for (const a of all) { const k = dayKey(a.start); (by[k] = by[k] || []).push(a); }
  const hasC = Cycle.has(), m = hasC ? Cycle.model() : null, pred = hasC ? Cycle.predDays(m) : new Set();
  const lead = (ms.getDay() + 6) % 7, n = Math.round((addMonths(ms, 1) - ms) / 864e5), cells = [];
  const mark = (a) => { const p = a.values && a.values.protection; return p === 'Var' ? '🔒' : p === 'Yok' ? '💦' : '✓'; };
  for (let i = 0; i < lead; i++) cells.push(html`<div></div>`);
  for (let i = 0; i < n; i++) { const k = dayKey(addDays(ms, i)), l = (by[k] || []).sort((x, y) => x.start - y.start);
    const inf = hasC ? Cycle.info(dn(k), m) : {}, per = inf.period === 'real' ? ' per' : (inf.period === 'pred' || pred.has(dn(k))) ? ' perp' : '';
    const prot = l.filter((a) => a.values && a.values.protection === 'Var').length, unp = l.filter((a) => a.values && a.values.protection === 'Yok').length;
    cells.push(html`<div class=${'tk' + (l.length ? ' ok' : '') + per + (k === today ? ' today' : '')} data-k=${k} title=${l.length + ' kez' + (prot ? ` · ${prot} korunmalı` : '') + (unp ? ` · ${unp} korunmasız` : '')}><span class="d">${i + 1}</span><span class="m">${l.slice(0, 3).map(mark).join('')}</span></div>`); }
  return html`<div class="cal ticks" id="int-ticks" style=${{ marginTop: '12px' }}>
    <div class="chart-h"><span>${F.monthTitle(ms)} · cinsel aktivite olan günler</span></div>
    <div class="cal-g">${DAY_NAMES.map((d) => html`<div class="wd">${d}</div>`)}${cells}</div>
    <div class="small muted" style=${{ marginTop: '8px', lineHeight: 1.6 }}>🔒 korunmalı · 💦 korunmasız${all.some((a) => !(a.values && a.values.protection)) ? ' · ✓ korunma girilmemiş' : ''}${hasC ? html`<br /><span class="legsq per"></span> eşimin adet günleri <span class="legsq perp"></span> tahmini adet` : ''}</div>
  </div>`;
}
function RhythmStats({ typeId, what }) {
  useStore();
  const L = RHYTHM[what ? (what === 'Sakal' ? 'beard' : 'hair') : typeId];
  const [off, setOff] = useState(0);
  const now = new Date();
  const all = Store.list('activities').filter((a) => a.typeId === typeId && !a.approx && a.start <= Date.now() && (!what || groomIs(a, what)));
  const sess = all.filter((a) => a.end && a.end > a.start).map((a) => ({ a, m: (a.end - a.start) / 60000 }));
  const avgIn = (s, e) => { const v = sess.filter((x) => x.a.start >= s && x.a.start < e); return v.length ? v.reduce((t, x) => t + x.m, 0) / v.length : null; };
  const sumIn = (s, e) => sess.filter((x) => x.a.start >= s && x.a.start < e).reduce((t, x) => t + x.m, 0);
  const ms = addMonths(startOfMonth(now), off), me = addMonths(ms, 1);
  const y0 = new Date(ms.getFullYear(), 0, 1).getTime(), y1 = new Date(ms.getFullYear() + 1, 0, 1).getTime();
  const wEnd = off === 0 ? now : addDays(me, -1);
  const ws = startOfWeek(wEnd).getTime(), we = addDays(startOfWeek(wEnd), 7).getTime();
  const yearS = sess.filter((x) => x.a.start >= y0 && x.a.start < y1);
  const hi = yearS.reduce((b, x) => (!b || x.m > b.m ? x : b), null), lo = yearS.reduce((b, x) => (!b || x.m < b.m ? x : b), null);
  const perDay = {};
  for (const x of all) { const k = dayKey(x.start); perDay[k] = (perDay[k] || 0) + (x.end && x.end > x.start ? (x.end - x.start) / 60000 : 0.001); }
  const keys = Object.keys(perDay).sort();
  const firstK = keys[0], lastK = keys[keys.length - 1];
  // Kaç günde bir: son 30 gün, bu ay ve seçili yıl içindeki duş günlerinden.
  const keysIn = (s, e) => keys.filter((k) => { const t = new Date(k + 'T12:00:00').getTime(); return t >= s && t < e; });
  const k30 = keysIn(addDays(startOfDay(now), -29).getTime(), addDays(startOfDay(now), 1).getTime());
  const last30 = Array.from({ length: 30 }, (_, i) => dayKey(addDays(now, -i))).filter((k) => firstK && k >= firstK);
  const gap30 = last30.length >= 2 && k30.length ? last30.length / k30.length : null;
  const yearGap = avgGap(keysIn(y0, y1));
  const sinceLast = lastK ? Math.round((startOfDay(now) - new Date(lastK + 'T00:00:00')) / 86400000) : null;
  // Yıl içindeki en uzun duşsuz ara.
  let maxGap = null;
  const yk = keysIn(y0, y1);
  for (let i = 1; i < yk.length; i++) { const g = Math.round((new Date(yk[i] + 'T12:00:00') - new Date(yk[i - 1] + 'T12:00:00')) / 86400000) - 1; if (!maxGap || g > maxGap.g) maxGap = { g, from: yk[i - 1], to: yk[i] }; }
  const parts = [['🌅 Sabah', 5, 12], ['☀️ Öğle', 12, 17], ['🌆 Akşam', 17, 22], ['🌙 Gece', 22, 29]];
  const part = (h) => parts.find(([, a, b]) => (h >= a && h < b) || (h + 24 >= a && h + 24 < b));
  const byPart = parts.map(([n]) => ({ name: n, value: 0 }));
  const byDow = DAY_NAMES.map((n) => ({ name: n, value: 0 }));
  for (const a of all) if (a.start >= y0 && a.start < y1) {
    const p = part(new Date(a.start).getHours()); if (p) byPart[parts.indexOf(p)].value++;
    byDow[(new Date(a.start).getDay() + 6) % 7].value++;
  }
  const days = [];
  for (let d = new Date(ms); d < me; d = addDays(d, 1)) days.push({ d, v: d > now ? 0 : perDay[dayKey(d)] || 0 });
  const monthDays = days.filter((x) => x.v > 0).length;
  const canBack = firstK && new Date(firstK + 'T12:00:00') < ms;
  const list = all.filter((a) => a.start >= ms.getTime() && a.start < me.getTime()).sort((a, b) => b.start - a.start);
  const dShort = (t) => { const d = new Date(t); return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`; };
  const yr = ms.getFullYear();
  const ySum = sumIn(y0, y1), mSum = sumIn(ms.getTime(), me.getTime());
  return html`
    <div class="cal-h" style=${{ margin: '12px 0 0' }}>
      <button class="iconbtn" aria-label="Önceki ay" disabled=${!canBack} onClick=${() => setOff(off - 1)}><${Icon} name="back" size=${16} /></button>
      <h2 style=${{ fontSize: '17px' }}>${F.monthTitle(ms)}</h2>
      <button class="iconbtn" aria-label="Sonraki ay" disabled=${off >= 0} onClick=${() => setOff(off + 1)}><${Icon} name="right" size=${16} /></button>
    </div>
    ${what !== 'Saç' && html`<div class="section-h">${L.avg}</div>
    <div class="tiles">
      <${Tile} k=${off === 0 ? 'Bu hafta' : 'Ayın son haftası'} v=${avgIn(ws, we) ? F.dur(avgIn(ws, we)) : '–'} />
      <${Tile} k="Bu ay" v=${avgIn(ms.getTime(), me.getTime()) ? F.dur(avgIn(ms.getTime(), me.getTime())) : '–'} />
      <${Tile} k=${String(yr)} v=${avgIn(y0, y1) ? F.dur(avgIn(y0, y1)) : '–'} />
    </div>
    <div class="tiles two" style=${{ marginTop: '8px' }}>
      <${Tile} k=${'En uzun · ' + yr} v=${hi ? html`${F.dur(hi.m)} <small class="muted">${dShort(hi.a.start)}</small>` : '–'} />
      <${Tile} k=${'En kısa · ' + yr} v=${lo ? html`${F.dur(lo.m)} <small class="muted">${dShort(lo.a.start)}</small>` : '–'} />
    </div>`}
    <div class="section-h">Kaç günde bir?</div>
    <div class="tiles">
      <${Tile} k="Son 30 gün" v=${fmtGap(gap30)} />
      <${Tile} k=${String(yr)} v=${fmtGap(yearGap)} />
      <${Tile} k=${L.since} v=${sinceLast === null ? '–' : sinceLast === 0 ? 'bugün' : sinceLast + ' gün'} />
    </div>
    <div class="tiles two" style=${{ marginTop: '8px' }}>
      <${Tile} k=${'En uzun ara · ' + yr} v=${maxGap && maxGap.g > 0 ? html`${maxGap.g} gün <small class="muted">${dShort(new Date(maxGap.from + 'T12:00:00'))}–${dShort(new Date(maxGap.to + 'T12:00:00'))}</small>` : '–'} />
      ${what === 'Saç' ? html`<${Tile} k=${'Saç tıraşı · ' + yr} v=${keysIn(y0, y1).length + ' kez'} />` : html`<${Tile} k=${L.total + ' · ' + yr} v=${ySum ? fmtHours(ySum) : '–'} />`}
    </div>
    ${typeId === 'book' && html`<${BookExtra} all=${all} y0=${y0} y1=${y1} ms=${ms} me=${me} yr=${yr} />`}
    ${typeId === 'series_watch' && html`<${SeriesExtra} all=${all} y0=${y0} y1=${y1} ms=${ms} me=${me} yr=${yr} />`}
    ${typeId === 'basketball' && html`<${FootballExtra} basket=${true} all=${all} y0=${y0} y1=${y1} ms=${ms} me=${me} yr=${yr} />`}
    ${typeId === 'football' && html`<${FootballExtra} all=${all} y0=${y0} y1=${y1} ms=${ms} me=${me} yr=${yr} />`}
    ${typeId === 'haircut' && html`<${GroomExtra} what=${what} all=${all} y0=${y0} y1=${y1} ms=${ms} me=${me} yr=${yr} />`}
    ${typeId === 'intimacy' && html`<div class="section-h">Kaç kez, korunma</div>
    <div class="tiles">
      <${Tile} k="Bu ay" v=${all.filter((a) => a.start >= ms.getTime() && a.start < me.getTime()).length + ' kez'} />
      <${Tile} k=${String(yr)} v=${all.filter((a) => a.start >= y0 && a.start < y1).length + ' kez'} />
      <${Tile} k=${'Korunmalı · ' + yr} v=${protPct(all.filter((a) => a.start >= y0 && a.start < y1))} />
    </div>
    ${Cycle.has() && html`<div class="tiles two" id="risk-tiles" style=${{ marginTop: '8px' }}>
      <${Tile} k=${'Riskli günde · ' + yr} v=${all.filter((a) => a.start >= y0 && a.start < y1 && isRisky(a)).length + ' kez'} />
      <${Tile} k=${'Riskli günde korunmasız · ' + yr} v=${all.filter((a) => a.start >= y0 && a.start < y1 && isRisky(a) && a.values && a.values.protection === 'Yok').length + ' kez'} />
    </div>`}`}
    ${what === 'Saç' ? html`<${HairCharts} all=${all} />` : typeId === 'football' || typeId === 'basketball' ? html`<${FootballMonthly} all=${all} id=${typeId === 'basketball' ? 'bb-monthly' : 'fb-monthly'} />` : what === 'Sakal' ? html`<div class="section-h">Hangi gün sakal tıraşı oldum?</div><${ShowerTicks} ms=${ms} all=${all} id="beard-ticks" q="sakal tıraşı olunan günler" unit="sakal tıraşı" />` : html`<${PeriodTrend} perDay=${perDay} head=${L.avg.replace('Ortalama ', '').replace(/^./, (c) => c.toLocaleUpperCase(TR))} what=${L.chart} id=${typeId === 'shower' ? 'sh-units' : 'rh-units'} yMin=${L.yMin || 20} step=${L.step || 5} scale=${L.scale || 1} cls=${L.cls} />
    <p class="note">${monthDays ? L.month(monthDays, F.dur(mSum)) : L.none}</p>`}
    ${typeId === 'shower' && html`<${ShowerTicks} ms=${ms} all=${all} />`}
    ${typeId === 'intimacy' && html`<div class="section-h">Hangi gün? Korunmalı mı?</div><${IntimacyTicks} ms=${ms} all=${all} />`}
    ${byPart.some((x) => x.value) && html`<div class="section-h">Günün hangi saatinde? <span class="right muted">${yr}</span></div>
      <${HBars} rows=${byPart} fmt=${(v) => v + ' kez'} />`}
    ${byDow.some((x) => x.value) && html`<div class="section-h">Haftanın hangi günü? <span class="right muted">${yr}</span></div>
      <${HBars} rows=${byDow} fmt=${(v) => v + ' kez'} />`}
    ${list.length > 0 && html`<div class="section-h"><span>Bu ayki kayıtlar</span><span class="right muted">${list.length}</span></div>
      <div class="group">${list.slice(0, 60).map((a) => html`<${ActivityRow} a=${a} showDate=${true} />`)}</div>`}
  `;
}

// ---------- v0.69 (Ahmet): Kahvaltı / Öğle yemeği / Akşam yemeği ayrı bölüm + istatistik ----------
const MEAL_HOW = [['Ev yapımı', '🏠'], ['Dışarıdan alındı', '🥡'], ['Sipariş edildi', '🛵'], ['Dışarıda yedim', '🍴']];
/** Öğün nasıldı: Ev'de 'Nasıl' alanı (boşsa Ev yapımı), Ev dışında 'Dışarıda yedim'. */
const mealHow = (a) => (evHome(a) ? (a.values && a.values.source) || 'Ev yapımı' : 'Dışarıda yedim');
const mealIcon = (a) => (MEAL_HOW.find((x) => x[0] === mealHow(a)) || ['', '✓'])[1];
const MEAL_WORD = { 'Kahvaltı': ['kahvaltı', 'kahvaltı yapılan günler', 'Son kahvaltıdan beri'], 'Öğle yemeği': ['öğle yemeği', 'öğle yemeği yenen günler', 'Son öğle yemeğinden beri'],
  'Akşam yemeği': ['akşam yemeği', 'akşam yemeği yenen günler', 'Son akşam yemeğinden beri'], 'Ara öğün': ['ara öğün', 'ara öğün yapılan günler', 'Son ara öğünden beri'] };
// Saatler 04:00'ten başlar (gece yarısından sonraki akşam yemeği o güne sayılır).
const mealMin = (t) => { const d = new Date(t); return ((d.getHours() + 20) % 24) * 60 + d.getMinutes(); };
const fmtMealMin = (m) => { const x = Math.round(m) + 240; return String(Math.floor(x / 60) % 24).padStart(2, '0') + ':' + String(x % 60).padStart(2, '0'); };
/** Tikli aylık takvim: o öğünün yendiği günler, nasıl yendiğinin simgesiyle. */
function MealTicks({ ms, all, q }) {
  const today = dayKey(new Date()), by = {};
  for (const a of all) { const k = dayKey(a.start); (by[k] = by[k] || []).push(a); }
  const lead = (ms.getDay() + 6) % 7, n = Math.round((addMonths(ms, 1) - ms) / 864e5), cells = [];
  for (let i = 0; i < lead; i++) cells.push(html`<div></div>`);
  for (let i = 0; i < n; i++) { const k = dayKey(addDays(ms, i)), l = (by[k] || []).sort((x, y) => x.start - y.start);
    cells.push(html`<div class=${'tk' + (l.length ? ' ok' : '') + (k === today ? ' today' : '')} data-k=${k} title=${l.map(mealHow).join(', ')}><span class="d">${i + 1}</span><span class="m">${l.slice(0, 3).map(mealIcon).join('')}</span></div>`); }
  const used = MEAL_HOW.filter(([h]) => all.some((a) => mealHow(a) === h));
  return html`<div class="cal ticks" id="meal-ticks" style=${{ marginTop: '12px' }}>
    <div class="chart-h"><span>${F.monthTitle(ms)} · ${q}</span></div>
    <div class="cal-g">${DAY_NAMES.map((d) => html`<div class="wd">${d}</div>`)}${cells}</div>
    <div class="small muted" style=${{ marginTop: '8px', lineHeight: 1.6 }}>${(used.length ? used : MEAL_HOW).map(([h, e]) => e + ' ' + h.toLocaleLowerCase(TR)).join(' · ')}</div>
  </div>`;
}
/** Harcama grafiği: Haftalık (gün gün) / Aylık (gün gün) / Yıllık (ay ay) toplam. */
function MealSpend({ all, what }) {
  const [unit, setUnit] = useState('month');
  const [off, setOff] = useState(0);
  const p = period(unit, off);
  const paid = all.filter(actSpent);
  const first = paid.reduce((m, a) => Math.min(m, a.start), Infinity);
  const data = fill(buckets(unit, p), paid, (a) => a.start, actSpent);
  return html`<div class="section-h">Harcama</div>
    <div class="chips" id="meal-spend-units">${[['week', 'Haftalık'], ['month', 'Aylık'], ['year', 'Yıllık']].map(([k, l]) => html`<button class=${'chip' + (unit === k ? ' on' : '')} onClick=${() => { setUnit(k); setOff(0); }}>${l}</button>`)}</div>
    <div class="cal-h" style=${{ margin: '8px 0 0' }}>
      <button class="iconbtn" aria-label="Önceki" disabled=${!(first < p.s)} onClick=${() => setOff(off - 1)}><${Icon} name="back" size=${16} /></button>
      <h2 style=${{ fontSize: '16px' }}>${p.label}</h2>
      <button class="iconbtn" aria-label="Sonraki" disabled=${off >= 0} onClick=${() => setOff(off + 1)}><${Icon} name="right" size=${16} /></button>
    </div>
    <div id="meal-spend"><${BarChart} data=${data} fmt=${F.money} label=${p.label + ' · ' + what + ' harcaması'} /></div>`;
}
function MealStats({ meal }) {
  useStore();
  const W = MEAL_WORD[meal];
  const [off, setOff] = useState(0);
  const now = new Date();
  const all = Store.list('activities').filter((a) => a.typeId === 'food' && !a.approx && a.start <= Date.now() && mealIs(a, meal));
  const t = Store.get('types', 'food') || { name: 'Yemek', emoji: '🍽️', color: '#b45309' };
  if (!all.length) return html`<div class="group" style=${{ marginTop: '12px' }}><button class="row tap" id="meal-add" onClick=${() => Nav.push(ActivityEditor, { typeId: 'food', initValues: { meal } })}>
    <${Badge} emoji=${(Object.values(MEAL_SEC).find((x) => x[2] === meal) || [0, t.emoji])[1]} color=${t.color} size="sm" /><div class="main"><div class="title">${meal} ekle</div><div class="sub">Kayıt ekledikçe istatistikleri burada birikir</div></div>
    <span class="chev"><${Icon} name="right" size=${18} /></span></button></div>`;
  const ms = addMonths(startOfMonth(now), off), me = addMonths(ms, 1), yr = ms.getFullYear();
  const y0 = new Date(yr, 0, 1).getTime(), y1 = new Date(yr + 1, 0, 1).getTime();
  const inM = all.filter((a) => a.start >= ms.getTime() && a.start < me.getTime()), inY = all.filter((a) => a.start >= y0 && a.start < y1);
  const days = (l) => new Set(l.map((a) => dayKey(a.start))).size;
  const mDays = off === 0 ? now.getDate() : Math.round((me - ms) / 864e5);
  const keys = [...new Set(all.map((a) => dayKey(a.start)))].sort(), firstK = keys[0], lastK = keys[keys.length - 1];
  const sinceLast = lastK ? Math.round((startOfDay(now) - new Date(lastK + 'T00:00:00')) / 864e5) : null;
  // Atladığım günler: kullanmaya başladığım günden bu yana o öğünün olmadığı günler (bu ay).
  const mStart = firstK && firstK > dayKey(ms) ? new Date(firstK + 'T12:00:00') : ms;
  const mSpan = Math.max(0, Math.round((startOfDay(off === 0 ? now : addDays(me, -1)) - startOfDay(mStart)) / 864e5) + 1);
  const skipped = Math.max(0, mSpan - days(inM));
  const avgClock = (l) => (l.length ? fmtMealMin(l.reduce((s, a) => s + mealMin(a.start), 0) / l.length) : '–');
  const early = inY.reduce((b, a) => (!b || mealMin(a.start) < mealMin(b.start) ? a : b), null), late = inY.reduce((b, a) => (!b || mealMin(a.start) > mealMin(b.start) ? a : b), null);
  const dShort = (x) => { const d = new Date(x); return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`; };
  const durOf = (a) => (a.end && a.end > a.start ? (a.end - a.start) / 60000 : 0);
  const avgDur = (l) => { const v = l.map(durOf).filter(Boolean); return v.length ? F.dur(v.reduce((s, x) => s + x, 0) / v.length) : '–'; };
  const sum = (l) => l.reduce((s, a) => s + actSpent(a), 0);
  const paidY = inY.filter(actSpent);
  const how = MEAL_HOW.map(([name, icon]) => ({ name, icon, value: inY.filter((a) => mealHow(a) === name).length })).filter((r) => r.value);
  const from = evCount(inY.filter((a) => evHome(a) && mealHow(a) !== 'Ev yapımı'), (v) => v.from).slice(0, 8);
  const pl = evCount(inY.filter((a) => !evHome(a)), (v, a) => (a.placeId && Store.get('places', a.placeId) ? a.placeId : null)).slice(0, 8)
    .map((r) => ({ id: r.name, name: Store.get('places', r.name).name, value: r.value }));
  const rv = inY.map((a) => a.values && a.values.rating).filter((x) => typeof x === 'number' && x > 0);
  const pr = inY.filter((a) => !evHome(a)).map((a) => a.values && a.values.placeRate).filter((x) => typeof x === 'number' && x > 0);
  const avg1 = (v) => F.num(Math.round((v.reduce((s, x) => s + x, 0) / v.length) * 10) / 10) + ' / 5';
  const byDow = DAY_NAMES.map((n) => ({ name: n, value: 0 }));
  for (const a of inY) byDow[(new Date(a.start).getDay() + 6) % 7].value++;
  const perDay = {}; for (const a of all) { const k = dayKey(a.start); perDay[k] = (perDay[k] || 0) + (durOf(a) || 0.001); }
  const canBack = firstK && new Date(firstK + 'T12:00:00') < ms;
  return html`<div class=${'mealstats meal-' + (Object.keys(MEAL_WHAT).find((k) => MEAL_WHAT[k] === meal))}>
    <div class="cal-h" style=${{ margin: '12px 0 0' }}>
      <button class="iconbtn" aria-label="Önceki ay" disabled=${!canBack} onClick=${() => setOff(off - 1)}><${Icon} name="back" size=${16} /></button>
      <h2 style=${{ fontSize: '17px' }}>${F.monthTitle(ms)}</h2>
      <button class="iconbtn" aria-label="Sonraki ay" disabled=${off >= 0} onClick=${() => setOff(off + 1)}><${Icon} name="right" size=${16} /></button>
    </div>
    <div class="section-h">Kaç kez?</div>
    <div class="tiles" id="meal-count">
      <${Tile} k="Bu ay" v=${html`${days(inM)} <small class="muted">/ ${mDays} gün</small>`} />
      <${Tile} k=${String(yr)} v=${inY.length + ' kez'} />
      <${Tile} k=${W[2]} v=${sinceLast === null ? '–' : sinceLast === 0 ? 'bugün' : sinceLast + ' gün'} />
    </div>
    <div class="tiles two" style=${{ marginTop: '8px' }}>
      <${Tile} k="Atladığım gün · bu ay" v=${skipped + ' gün'} />
      <${Tile} k="Toplam" v=${all.length + ' kez'} />
    </div>
    <div class="section-h">Hangi gün ${W[0]}?</div>
    <${MealTicks} ms=${ms} all=${all} q=${W[1]} />
    <div class="section-h">Saat kaçta?</div>
    <div class="tiles" id="meal-clock">
      <${Tile} k="Ortalama · bu ay" v=${avgClock(inM)} />
      <${Tile} k=${'Ortalama · ' + yr} v=${avgClock(inY)} />
      <${Tile} k="Ortalama süre" v=${avgDur(inY)} />
    </div>
    <div class="tiles two" style=${{ marginTop: '8px' }}>
      <${Tile} k=${'En erken · ' + yr} v=${early ? html`${fmtMealMin(mealMin(early.start))} <small class="muted">${dShort(early.start)}</small>` : '–'} />
      <${Tile} k=${'En geç · ' + yr} v=${late ? html`${fmtMealMin(mealMin(late.start))} <small class="muted">${dShort(late.start)}</small>` : '–'} />
    </div>
    <${BrushSchedule} list=${all} head=${(meal === 'Ara öğün' ? 'Ara öğün' : meal) + ' saatleri'} q=${'Ne zaman ' + W[0]} none=${W[0] + ' yok'} id="meal-sched" cls="food" unitsId="meal-sch-units" />
    <div class="section-h">Nasıl? <span class="right muted">${yr}</span></div>
    ${how.length ? html`<div id="meal-how"><${HBars} rows=${how} fmt=${(v) => v + ' kez · %' + Math.round((v / inY.length) * 100)} /></div>` : html`<p class="note">${yr} yılında kayıt yok.</p>`}
    <div class="section-h">Ne kadar harcadım?</div>
    <div class="tiles" id="meal-money">
      <${Tile} k="Bu ay" v=${F.money(sum(inM))} cls=${sum(inM) ? 'expense' : ''} />
      <${Tile} k=${String(yr)} v=${F.money(sum(inY))} cls=${sum(inY) ? 'expense' : ''} />
      <${Tile} k="Ücretli öğün başına" v=${paidY.length ? F.money(sum(paidY) / paidY.length) : '–'} />
    </div>
    ${all.some(actSpent) && html`<${MealSpend} all=${all} what=${W[0]} />`}
    ${(rv.length > 0 || pr.length > 0) && html`<div class="tiles two" style=${{ marginTop: '8px' }}>
      ${rv.length > 0 && html`<${Tile} k=${'Sipariş / dışarıdan puanım · ' + yr} v=${avg1(rv)} />`}
      ${pr.length > 0 && html`<${Tile} k=${'Mekân puanım · ' + yr} v=${avg1(pr)} />`}
    </div>`}
    ${from.length > 0 && html`<div class="section-h">Nereden sipariş / aldım <span class="right muted">${yr}</span></div><${HBars} rows=${from} fmt=${(x) => x + ' kez'} />`}
    ${pl.length > 0 && html`<div class="section-h">En çok gittiğim mekânlar <span class="right muted">${yr}</span></div><${HBars} rows=${pl} fmt=${(x) => x + ' kez'} onPick=${(r) => Nav.push(PlaceSummary, { id: r.id })} />`}
    <${PeriodTrend} perDay=${perDay} head="Süre" what=${W[0] + ' süresi'} id="meal-units" yMin=${30} step=${10} cls="food" />
    ${byDow.some((x) => x.value) && html`<div class="section-h">Haftanın hangi günü? <span class="right muted">${yr}</span></div><${HBars} rows=${byDow} fmt=${(v) => v + ' kez'} />`}
  </div>`;
}

/** v0.47 (Ahmet): Arşiv › Seyahat: şehirlerarası yolculuklar (Seyahat kaydı). Şehir içi Ulaşım burada yok.
 * v0.83 (Ahmet, 'hepsi olabilir'): gittiğim iller/ülkeler haritası (il sınırlı, src/trprov.js), kutular, araç türü km/ücret, Aylık/Yıllık grafik (araç süzgeçli),
 * şehirler (ilk/son, dokununca yolculuklar), en sık güzergâh, rekorlar, firmalar (ort. bilet), istasyonlar, uçuşlar, bilet nereden, gün/ay, yolculuk haritası.
 * Özel araç + ekranına GERİ GELMEDİ (Ahmet): arabayla şehirlerarası gidişler Akış'taki art arda iki mekândan (farklı il) otomatik sayılır; Ulaşım kaydı il değiştiriyorsa o da sayılır. */
const TRAVEL_VE = { 'Uçak': ['✈️', '#0369a1'], 'Otobüs': ['🚌', '#ea580c'], 'Hızlı Tren': ['🚄', '#be123c'], 'Tren': ['🚆', '#0f766e'], 'Deniz Otobüsü': ['🛥️', '#0284c7'], 'Vapur': ['⛴️', '#0284c7'], 'Arabalı Vapur': ['🚢', '#0e7490'], 'Gemi / Feribot': ['⛴️', '#0284c7'], [OWN_CAR]: ['🚗', '#2563eb'] };
const veIcon = (by) => (TRAVEL_VE[by] || ['🧳'])[0], veColor = (by) => (TRAVEL_VE[by] || [0, '#475569'])[1];
const TRIP_AUTO_MAX = 1500; // km: daha uzak iki mekân arası arabayla sayılmaz (kayıtsız uçuş olabilir)
/** Bir mekânın ili ve ülkesi. */
function placeCityOf(p) {
  if (!p) return null;
  const country = hasLoc(p) ? placeCountry(p) : p.country || 'TR';
  const city = (p.city || '').trim() || (country === 'TR' && hasLoc(p) ? nearestCity(p.lat, p.lon) : '');
  return { name: p.name, city: city || p.name, country, lat: hasLoc(p) ? p.lat : null, lon: hasLoc(p) ? p.lon : null, place: p };
}
function textEnd(t) {
  const c = cityByName(t); if (!t && !c) return null;
  return c ? { name: String(t).trim(), city: c[0], country: 'TR', lat: c[2], lon: c[3] } : { name: String(t).trim(), city: String(t).trim(), country: null, lat: null, lon: null };
}
/** Bütün şehirlerarası yolculuklar: Seyahat kayıtları + il değiştiren Ulaşım kayıtları + otomatik araba (art arda iki mekân farklı ilde). */
function travelTrips() {
  const now = Date.now(), P = (id) => Store.get('places', id);
  const trips = [];
  const ok = (a) => !Q.planned(a) && (a.approx || a.start <= now);
  for (const a of Store.list('activities')) {
    if (!ok(a)) continue;
    const v = a.values || {};
    if (a.typeId === 'travel') {
      const h = TRIP_HUBS[v.by];
      const f = (h && P(v[h[0]]) && placeCityOf(P(v[h[0]]))) || textEnd(v.from), t = (h && P(v[h[1]]) && placeCityOf(P(v[h[1]]))) || textEnd(v.to);
      const tk = tripKm(v, a.route);
      const km = typeof v.km === 'number' ? v.km : tk ? tk.km : 0;
      trips.push({ id: a.id, a, start: a.start, approx: a.approx, by: v.by || 'Diğer', from: f, to: t, km, road: typeof v.km === 'number' || !!(tk && tk.road), cost: actSpent(a) || 0,
        co: (v.airline || v.busCo || v.rail || v.seaCo || v.company || '').trim(), seller: ((a.ticket && a.ticket.seller) || '').trim(), dur: Q.duration(a),
        line: a.route && a.route.line ? decodeLine(a.route.line) : null, hubs: h ? [P(v[h[0]]), P(v[h[1]])] : [] });
      continue;
    }
    const t = Store.get('types', a.typeId);
    if (t && t.transport && !a.approx) {
      const f = placeCityOf(P(v.from)), to = placeCityOf(P(v.to));
      if (!f || !to || f.city === to.city) continue;
      const km = a.route && a.route.km ? a.route.km : f.lat != null && to.lat != null ? distKm(f, to) : 0;
      trips.push({ id: a.id, a, start: a.start, by: v.by === 'Araba' || !v.by ? OWN_CAR : v.by, from: f, to, km: Math.round(km), road: !!(a.route && a.route.km), cost: actSpent(a) || 0,
        co: '', seller: '', dur: Q.duration(a), line: a.route && a.route.line ? decodeLine(a.route.line) : null, hubs: [], viaTransport: true });
    }
  }
  // Otomatik araba: mekânlı kayıtlar sırayla; arada seyahat/ulaşım kaydı yoksa ve il değiştiyse.
  const moves = Store.list('activities').filter((a) => ok(a) && !a.approx && (a.typeId === 'travel' || moveOf(a))).map((a) => a.start).sort((x, y) => x - y);
  const stops = Q.feedActivities().filter((a) => actPlaceId(a) && a.start <= now && !Q.planned(a) && !moveOf(a) && a.typeId !== 'travel').sort((x, y) => x.start - y.start);
  let prev = null;
  for (const a of stops) {
    const pid = actPlaceId(a), p = P(placeRootId(pid) || pid); if (!hasLoc(p)) continue;
    const cur = { a, p, c: placeCityOf(p) };
    if (prev && prev.p.id !== p.id && prev.c.city !== cur.c.city) {
      const s = (prev.a.end && prev.a.end > prev.a.start ? prev.a.end : prev.a.start), e = a.start;
      const moved = moves.some((m) => m >= prev.a.start && m <= e);
      const d = distKm(prev.p, p);
      if (!moved && d <= TRIP_AUTO_MAX) {
        const r = autoRoute(prev.p, p);
        trips.push({ id: 'auto-' + prev.a.id + '-' + a.id, auto: true, start: s, end: e, by: OWN_CAR, from: prev.c, to: cur.c, km: Math.round(r ? r.km : d * 1.25), road: !!r, cost: 0, co: '', seller: '',
          dur: e > s ? (e - s) / 60000 : null, line: r ? r.line : null, hubs: [], prevStop: { end: s, place: prev.p }, nextStop: { start: e, place: p } });
      }
    }
    prev = cur;
  }
  return trips.sort((x, y) => (x.approx ? 1 : 0) - (y.approx ? 1 : 0) || y.start - x.start);
}
const tripOpen = (t) => (t.auto ? openAutoTrip(t.prevStop, t.nextStop) : Nav.push(ActivityDetail, { id: t.id }));
const tripTitle = (t) => ((t.from && t.from.name) || '?') + ' → ' + ((t.to && t.to.name) || '?');

// ---- Gittiğim yerler haritası ----
/* v0.83 (Ahmet): gittiğim iller / ülkeler. v0.83.2: yalnız GECE KALDIĞIM iller (yoldan geçilen, yemek molası verilen iller sayılmaz).
 * Otomatik: o ilde uyku kaydı, gece yarısını geçen bir kayıt ya da bir günün son mekânı ile ertesi günün ilk mekânı aynı ilde (arada yolculuk yok).
 * Elle: bölgeye dokunup 'Konakladım, say' / 'Sayma' (meta/provs: on, off), otomatiği ezer.
 * v0.83.3 (Ahmet): Şehir ve dünya TEK haritada (Leaflet, kaydırılır/yakınlaşır): ülkeye dokununca yakınlaşır, il/eyalet sınırları açılır.
 * İl sınırları bilinen ülkeler: Türkiye (il), Fransa (département), Almanya (eyalet), Belçika (province), Hollanda (provincie); src/trprov.js, src/euregions.js. */
const REG_CC = ['TR', 'FR', 'DE', 'BE', 'NL'];
const REG_WORD = { TR: ['il', 'il'], FR: ['département', 'département'], DE: ['eyalet', 'eyalet'], BE: ['province', 'province'], NL: ['provincie', 'provincie'] };
const TR_REGIONS = { 'Marmara': 'Balıkesir,Bilecik,Bursa,Çanakkale,Edirne,İstanbul,Kırklareli,Kocaeli,Sakarya,Tekirdağ,Yalova', 'Ege': 'Afyonkarahisar,Aydın,Denizli,İzmir,Kütahya,Manisa,Muğla,Uşak',
  'Akdeniz': 'Adana,Antalya,Burdur,Hatay,Isparta,Kahramanmaraş,Mersin,Osmaniye', 'İç Anadolu': 'Aksaray,Ankara,Çankırı,Eskişehir,Karaman,Kayseri,Kırıkkale,Kırşehir,Konya,Nevşehir,Niğde,Sivas,Yozgat',
  'Karadeniz': 'Amasya,Artvin,Bartın,Bayburt,Bolu,Çorum,Düzce,Giresun,Gümüşhane,Karabük,Kastamonu,Ordu,Rize,Samsun,Sinop,Tokat,Trabzon,Zonguldak',
  'Doğu Anadolu': 'Ağrı,Ardahan,Bingöl,Bitlis,Elazığ,Erzincan,Erzurum,Hakkari,Iğdır,Kars,Malatya,Muş,Tunceli,Van', 'Güneydoğu Anadolu': 'Adıyaman,Batman,Diyarbakır,Gaziantep,Kilis,Mardin,Siirt,Şanlıurfa,Şırnak' };
/** Ülkenin bölgeleri: [[ad, MultiPolygon], …] ya da null. */
function regionsOf(cc) {
  if (cc === 'TR') return (window.LZ_PROV || []).map((x) => [x[0], x[2]]);
  return (window.LZ_REG && window.LZ_REG[cc]) || null;
}
const rk = (cc, n) => (cc === 'TR' ? n : cc + '|' + n); // TR anahtarı yalnız ad (v0.83.2'deki elle işaretler korunur)
const rkSplit = (k) => { const i = k.indexOf('|'); return i < 0 ? ['TR', k] : [k.slice(0, i), k.slice(i + 1)]; };
const _rgBox = {};
function regionAt(cc, lat, lon) {
  const list = regionsOf(cc); if (!list) return null;
  if (!_rgBox[cc]) _rgBox[cc] = list.map(([n, g]) => { let a = 180, b = -180, c = 90, d = -90; for (const p of g) for (const [x, y] of p[0]) { a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); d = Math.max(d, y); } return [n, g, a, b, c, d]; });
  const inRing = (r) => { let o = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) o = !o; } return o; };
  for (const [n, g, a, b, c, d] of _rgBox[cc]) if (lon >= a && lon <= b && lat >= c && lat <= d && g.some((p) => inRing(p[0]))) return n;
  return null;
}
/** Mekânın bölge anahtarı (TR: il adı; FR/DE/BE/NL: 'CC|bölge'); bölgesi bilinmeyen ülkede null. */
function regionKeyOf(p) {
  if (!hasLoc(p)) return null;
  const c = placeCityOf(p); if (!c) return null;
  if (c.country === 'TR') return (window.LZ_PROV || []).some((x) => x[0] === c.city) ? c.city : regionAt('TR', p.lat, p.lon);
  const n = REG_CC.includes(c.country) ? regionAt(c.country, p.lat, p.lon) : null;
  return n ? rk(c.country, n) : null;
}
/** Konaklanan bölgeler: { auto: Map(anahtar → { first, last, why, nights:Set }), seen: Map(anahtar → son gidiş), on, off, final:Set } */
function stayRegions() {
  const m = Store.get('meta', 'provs') || {}, on = new Set(m.on || []), off = new Set(m.off || []);
  const auto = new Map(), seen = new Map(), now = Date.now(), P = (id) => Store.get('places', id), cache = {};
  const keyOf = (a) => { const pid = actPlaceId(a); if (!pid) return null; const rid = placeRootId(pid) || pid; if (!(rid in cache)) cache[rid] = regionKeyOf(P(rid)); return cache[rid]; };
  const add = (k, t, why, night) => { if (!k) return; let x = auto.get(k); if (!x) auto.set(k, x = { first: t, last: t, why, nights: new Set() }); x.first = Math.min(x.first, t); if (t >= x.last) { x.last = t; x.why = why; } x.nights.add(night); };
  const moves = Store.list('activities').filter((a) => !a.approx && !Q.planned(a) && (a.typeId === 'travel' || moveOf(a))).map((a) => a.start);
  const stops = Q.feedActivities().filter((a) => a.start <= now && !Q.planned(a) && !moveOf(a) && a.typeId !== 'travel').sort((x, y) => x.start - y.start);
  let prev = null;
  for (const a of stops) {
    const k = keyOf(a); if (!k) continue;
    seen.set(k, Math.max(seen.get(k) || 0, a.start));
    if (a.typeId === 'sleep') add(k, a.start, 'uyku', dayKey(a.start - 12 * 3600e3));
    else if (a.end && dayKey(a.end) !== dayKey(a.start)) add(k, a.start, 'gece', dayKey(a.start));
    if (prev && prev.k === k && dayKey(prev.a.start) !== dayKey(a.start) && !moves.some((t) => t >= prev.a.start && t <= a.start)) add(k, prev.a.start, 'gece', dayKey(prev.a.start));
    prev = { a, k };
  }
  // Yolculuk uçları (havalimanı, otogar…) 'uğradım' sayılır.
  for (const a of Q.mapActivities()) { const mv = !Q.planned(a) && a.start <= now && moveOf(a); if (mv) for (const id of [mv.from, mv.to]) if (id && P(id)) { const rid = placeRootId(id) || id; if (!(rid in cache)) cache[rid] = regionKeyOf(P(rid)); const k = cache[rid]; if (k) seen.set(k, Math.max(seen.get(k) || 0, a.start)); } }
  // Tarihi belirsiz geçmiş ziyaretler yalnız 'gidildi' sayılır (gece bilgisi yok).
  for (const a of Q.allActivities()) if (a.approx) { const k = keyOf(a); if (k && !seen.has(k)) seen.set(k, 0); }
  const final = new Set([...auto.keys(), ...on].filter((k) => !off.has(k)));
  return { auto, seen, on, off, final };
}
/** Şehirler sekmesi (tmap.js) için: Türkiye'de konaklanan iller. */
function stayProvinces() { const s = stayRegions(); return { ...s, final: new Set([...s.final].filter((k) => !k.includes('|'))) }; }
function setProvStay(k, val) {
  const m = Store.get('meta', 'provs') || { id: 'provs' }, on = new Set(m.on || []), off = new Set(m.off || []);
  on.delete(k); off.delete(k); if (val === true) on.add(k); else if (val === false) off.add(k);
  Store.save('meta', { ...m, id: 'provs', on: [...on], off: [...off] });
}
function VisitedMap({ trips }) {
  useStore();
  const [sel, setSel] = useState(null); // { kind: 'country'|'region', cc, n }
  const idx = visitedIndex();
  const stay = stayRegions();
  const countries = new Map([...idx.countries.values()].filter((g) => g.key && g.key !== '??').map((g) => [g.key, g]));
  const ref = useRef(null), mapRef = useRef(null), layRef = useRef(null), zRef = useRef(null);
  const [zoom, setZoom] = useState(0);
  const sig = [...stay.final].sort().join(',') + '#' + [...stay.seen.keys()].sort().join(',') + '#' + [...countries.keys()].join(',') + '#' + JSON.stringify(sel);
  useEffect(() => {
    if (!ref.current || typeof L === 'undefined') return;
    let map = mapRef.current;
    if (!map) {
      map = mapRef.current = L.map(ref.current, { attributionControl: false, zoomSnap: 0.25, minZoom: 1.5, maxZoom: 10, worldCopyJump: true });
      map.on('zoomend', () => setZoom(map.getZoom()));
      const pts = [...countries.keys()].map((c) => (window.LZ_WORLD || []).find((w) => w.c === c)).filter(Boolean);
      const b = pts.length > 1 ? L.latLngBounds(pts.map((w) => w.p)) : null;
      if (b) map.fitBounds(b.pad(0.4), { maxZoom: 5 }); else map.setView([39, 35], 5);
      window.__vmap = map;
      setTimeout(() => { if (mapRef.current) { mapRef.current.invalidateSize(); } }, 60);
    }
    if (layRef.current) layRef.current.remove();
    const g = layRef.current = L.layerGroup().addTo(map), detail = map.getZoom() >= 4.5;
    // Ülkeler
    L.geoJSON({ type: 'FeatureCollection', features: (window.LZ_WORLD || []).map((c) => ({ type: 'Feature', properties: { c: c.c }, geometry: { type: 'MultiPolygon', coordinates: c.g } })) }, {
      style: (f) => { const c = f.properties.c, has = regionsOf(c) && detail, v = countries.has(c);
        return { className: 'vm-ctry c-' + c + (v ? ' on' : '') + (sel && sel.kind === 'country' && sel.cc === c ? ' sel' : ''), weight: has ? 1.6 : 0.8, color: '#94a3b8', fillColor: v ? '#16a34a' : '#e5e7eb', fillOpacity: has ? 0 : v ? 0.55 : 1 }; },
      onEachFeature: (f, l) => l.on('click', () => { const c = f.properties.c, R = regionsOf(c);
        if (R && detail) return; // yakında il/eyaletler üstte, dokunuş onlara gider
        if (R) map.fitBounds(L.latLngBounds(R.flatMap(([, gg]) => gg.flatMap((p) => p[0].map(([x, y]) => [y, x])))).pad(0.05));
        setSel({ kind: 'country', cc: c }); }),
    }).addTo(g);
    // İl / eyalet sınırları (yakınlaşınca)
    if (detail) for (const cc of REG_CC) {
      const R = regionsOf(cc); if (!R) continue;
      L.geoJSON({ type: 'FeatureCollection', features: R.map(([n, gg], i) => ({ type: 'Feature', properties: { n, cc, i }, geometry: { type: 'MultiPolygon', coordinates: gg } })) }, {
        style: (f) => { const k = rk(cc, f.properties.n), st = stay.final.has(k), sn = stay.seen.has(k);
          return { className: 'vm-rg rg-' + cc + '-' + f.properties.i + (st ? ' on' : sn ? ' pass' : '') + (sel && sel.kind === 'region' && sel.cc === cc && sel.n === f.properties.n ? ' sel' : ''), weight: 0.8, color: '#ffffff', fillColor: st ? '#16a34a' : sn ? '#bbf7d0' : '#e5e7eb', fillOpacity: 1 }; },
        onEachFeature: (f, l) => l.on('click', (e) => { L.DomEvent.stop(e); setSel({ kind: 'region', cc, n: f.properties.n }); }),
      }).addTo(g);
    }
  }, [sig, zoom >= 4.5]);
  useEffect(() => () => { if (mapRef.current) { mapRef.current.remove(); mapRef.current = null; } }, []);
  let info = null;
  if (sel && sel.kind === 'region') {
    const k = rk(sel.cc, sel.n), au = stay.auto.get(k), isOn = stay.final.has(k), sn = stay.seen.has(k);
    const g = sel.cc === 'TR' ? idx.cities.get('TR|' + sel.n) : null, n = sel.cc === 'TR' ? trips.filter((t) => (t.to && t.to.city === sel.n) || (t.from && t.from.city === sel.n)).length : 0;
    const state = stay.on.has(k) ? 'Konakladım (elle işaretledin)' : stay.off.has(k) ? 'Sayılmıyor (elle işaretledin)' : au ? (au.why === 'uyku' ? 'Konakladım (orada uyku kaydı var)' : 'Konakladım (gece orada kaldın)') + ' · ' + au.nights.size + ' gece' : sn ? 'Gece kalmadın, sayılmıyor' : 'Henüz gidilmedi';
    info = html`<div class="vmap-info" id="vmap-info"><b>${flagOf(sel.cc)} ${sel.n}</b>${g ? ' · ' + [g.places.length ? g.places.length + ' mekân' : null, g.visits ? g.visits + ' kayıt' : null, n ? n + ' yolculuk' : null, g.last ? 'son: ' + F.shortDate(g.last) : null].filter(Boolean).join(' · ') : ''}
      <div class="small muted" id="vmap-state" style=${{ marginTop: '4px' }}>${state}</div>
      <div style=${{ display: 'flex', gap: '8px', marginTop: '6px', flexWrap: 'wrap' }}>
        ${isOn ? html`<button class="chip" id="vmap-off" onClick=${() => setProvStay(k, au ? false : null)}>Sayma (konaklamadım)</button>`
          : html`<button class="chip" id="vmap-on" onClick=${() => setProvStay(k, au ? null : true)}>Konakladım, say</button>`}</div></div>`;
  } else if (sel && sel.kind === 'country') {
    const g = countries.get(sel.cc), R = regionsOf(sel.cc), st = [...stay.final].filter((k) => rkSplit(k)[0] === sel.cc).length;
    info = html`<div class="vmap-info" id="vmap-info"><b>${flagOf(sel.cc)} ${countryName(sel.cc)}</b> · ${g ? [g.cities + ' şehir', g.places.length + ' mekân', g.last ? 'son: ' + F.shortDate(g.last) : null].filter(Boolean).join(' · ') : 'henüz gidilmedi'}
      ${R && html`<div class="small muted" style=${{ marginTop: '4px' }}>${R.length} ${REG_WORD[sel.cc][0]}den ${st} tanesinde konakladım</div>`}</div>`;
  }
  const trN = [...stay.final].filter((k) => !k.includes('|')).length;
  return html`<div class="section-h">Gittiğim yerler <span class="right muted">${trN}/81 il · ${countries.size} ülke</span></div>
    <div class="chart vmap-box" style=${{ padding: '0', overflow: 'hidden' }}>
      <div ref=${ref} class="vmap-leaf" id="vmap"></div>
      <div style=${{ padding: '8px 12px 10px' }}>
        <div class="small muted" id="vmap-count">${sel ? '' : 'Ülkeye dokun, yakınlaşsın; il ve eyaletler açılır. Koyu yeşil: konakladım, açık yeşil: uğradım.'}</div>
        ${info}
        ${zoom >= 4.5 && html`<button class="linkbtn" id="vmap-world" style=${{ paddingLeft: 0 }} onClick=${() => { const m = mapRef.current; if (m) m.setView([45, 20], 2.5); setSel(null); }}>🌍 Dünyaya dön</button>`}
      </div></div>`;
}

/** Gittiğim yerler istatistikleri (v0.83.3, Ahmet: 'çeşitli istatistikler koy'). */
function PlaceStats() {
  useStore();
  const stay = stayRegions(), idx = visitedIndex();
  const yr = new Date().getFullYear(), y0 = new Date(yr, 0, 1).getTime();
  const tr = [...stay.final].filter((k) => !k.includes('|'));
  const countries = [...idx.countries.values()].filter((g) => g.key && g.key !== '??');
  const firstOf = (k) => (stay.auto.get(k) || {}).first || null;
  const newThisYear = tr.filter((k) => firstOf(k) && firstOf(k) >= y0 && !stay.on.has(k));
  const home = homeId() && Store.get('places', homeId()), homeKey = home ? regionKeyOf(home) : null;
  const nights = [...stay.auto.entries()].filter(([k]) => stay.final.has(k) && k !== homeKey).map(([k, x]) => { const [cc, n] = rkSplit(k); return { name: (cc === 'TR' ? '' : flagOf(cc) + ' ') + n, value: x.nights.size }; }).sort((a, b) => b.value - a.value).slice(0, 10);
  const byReg = Object.entries(TR_REGIONS).map(([r, l]) => { const all = l.split(','), got = all.filter((n) => stay.final.has(n)); return { name: r, value: got.length, extra: '/ ' + all.length, pct: got.length / all.length }; });
  const eu = REG_CC.filter((c) => c !== 'TR').map((c) => ({ c, n: [...stay.final].filter((k) => rkSplit(k)[0] === c).length, all: (regionsOf(c) || []).length })).filter((x) => x.n || idx.countries.has(x.c));
  // Yıl yıl ilk kez konakladığım iller
  const firstY = {}; for (const k of stay.final) { const f = firstOf(k); if (!f) continue; const y = new Date(f).getFullYear(); (firstY[y] = firstY[y] || []).push(k); }
  const yrs = Object.keys(firstY).sort((a, b) => b - a);
  // Uç noktalar ve evden en uzak yer
  const pl = idx.places.map((x) => x.p);
  const ext = pl.length ? [['En kuzey', (a, b) => b.lat - a.lat], ['En güney', (a, b) => a.lat - b.lat], ['En doğu', (a, b) => b.lon - a.lon], ['En batı', (a, b) => a.lon - b.lon]].map(([k, f]) => [k, [...pl].sort(f)[0]]) : [];
  const far = home && hasLoc(home) ? pl.reduce((b, p) => (!b || distKm(home, p) > distKm(home, b) ? p : b), null) : null;
  const PTile = ({ k, p, sub }) => html`<button class="tile tap" style=${{ textAlign: 'left', font: 'inherit', color: 'inherit', border: 'none' }} onClick=${p && (() => Nav.push(PlaceSummary, { id: p.id }))} disabled=${!p}><div class="k">${k}</div><div class="v" style=${{ fontSize: '15px' }}>${p ? html`<div style=${{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>${p.name}</div><small class="muted">${sub(p)}</small>` : '–'}</div></button>`;
  const cityOf = (p) => { const c = placeCityOf(p); return c ? (c.country === 'TR' ? c.city : flagOf(c.country) + ' ' + (c.city || countryName(c.country))) : ''; };
  return html`<div id="place-stats">
    <div class="tiles" style=${{ marginTop: '10px' }}>
      <${Tile} k="Konakladığım il" v=${tr.length + ' / 81'} />
      <${Tile} k="Türkiye'nin" v=${'%' + Math.round((tr.length / 81) * 100)} />
      <${Tile} k="Ülke" v=${countries.length} />
    </div>
    <div class="tiles" style=${{ marginTop: '8px' }}>
      <${Tile} k="Bu yıl yeni il" v=${newThisYear.length} />
      <${Tile} k="Uğradığım il" v=${[...stay.seen.keys()].filter((k) => !k.includes('|') && !stay.final.has(k)).length} />
      <${Tile} k="Yurt dışı bölge" v=${[...stay.final].filter((k) => k.includes('|')).length} />
    </div>
    <div class="section-h">Türkiye'nin bölgeleri</div><${HBars} rows=${byReg} fmt=${(x) => x + ' il'} />
    ${eu.length > 0 && html`<div class="section-h">Diğer ülkelerde</div><div class="group">${eu.map((x) => html`<div class="row"><div class="main"><div class="title">${flagOf(x.c)} ${countryName(x.c)}</div></div><div class="end">${x.n} / ${x.all} ${REG_WORD[x.c][0]}</div></div>`)}</div>`}
    ${nights.length > 0 && html`<div class="section-h">En çok gece kaldığım yerler <span class="right muted">ev hariç</span></div><${HBars} rows=${nights} fmt=${(x) => x + ' gece'} />`}
    ${yrs.length > 0 && html`<div class="section-h">İlk kez konakladığım yerler</div><div class="group" id="first-stays">${yrs.map((y) => html`<div class="row"><div class="main"><div class="title">${y}</div><div class="sub">${firstY[y].map((k) => { const [cc, n] = rkSplit(k); return (cc === 'TR' ? '' : flagOf(cc) + ' ') + n; }).join(', ')}</div></div><div class="end">${firstY[y].length}</div></div>`)}</div>`}
    ${countries.length > 0 && html`<div class="section-h">Ülkelerim</div><div class="group">${countries.sort((a, b) => b.visits - a.visits).map((g) => html`<div class="row"><div class="main"><div class="title">${flagOf(g.key)} ${g.name}</div><div class="sub">${g.cities} şehir · ${g.places.length} mekân${g.last ? ' · son ' + F.shortDate(g.last) : ''}</div></div><div class="end">${g.visits} kayıt</div></div>`)}</div>`}
    ${ext.length > 0 && html`<div class="section-h">Uç noktalarım</div>
      <div class="tiles two">${ext.slice(0, 2).map(([k, p]) => html`<${PTile} k=${k} p=${p} sub=${cityOf} />`)}</div>
      <div class="tiles two" style=${{ marginTop: '8px' }}>${ext.slice(2).map(([k, p]) => html`<${PTile} k=${k} p=${p} sub=${cityOf} />`)}</div>
      ${far && html`<div class="tiles two" style=${{ marginTop: '8px' }}><${PTile} k="Evden en uzak" p=${far} sub=${(p) => F.num(Math.round(distKm(home, p))) + ' km · ' + cityOf(p)} /></div>`}`}
  </div>`;
}

/** Yolculuk sayısı / km / harcama grafiği: Aylık (yıl yıl) / Yıllık, araç türü süzgeci. */
function TravelTrend({ trips }) {
  const [unit, setUnit] = useState('month'), [what, setWhat] = useState('count'), [by, setBy] = useState(''), [off, setOff] = useState(0);
  const list = trips.filter((t) => !t.approx && (!by || t.by === by));
  const kinds = [...new Set(trips.map((t) => t.by))];
  const p = period('year', off), nowY = new Date().getFullYear();
  const first = trips.filter((t) => !t.approx).reduce((m, t) => Math.min(m, t.start), Infinity);
  const y0 = Math.min(nowY - 4, isFinite(first) ? new Date(first).getFullYear() : nowY);
  const yb = []; for (let y = y0; y <= nowY; y++) yb.push({ s: new Date(y, 0, 1).getTime(), e: new Date(y + 1, 0, 1).getTime(), label: String(y), long: String(y) });
  const val = what === 'km' ? (t) => t.km || 0 : what === 'spent' ? (t) => t.cost || 0 : () => 1;
  const data = fill(unit === 'year' ? yb : buckets('year', p), list, (t) => t.start, val);
  const fmt = what === 'km' ? (v) => F.num(Math.round(v)) + ' km' : what === 'spent' ? F.money : (v) => v + ' yolculuk';
  const word = what === 'km' ? 'km' : what === 'spent' ? 'seyahat harcaması' : 'yolculuk';
  return html`<div class="section-h">${unit === 'year' ? 'Yıllık' : 'Aylık'} ${word}</div>
    <div class="chips" id="trv-what">${[['count', 'Yolculuk'], ['km', 'Km'], ['spent', 'Harcama']].map(([k, l]) => html`<button class=${'chip' + (what === k ? ' on' : '')} onClick=${() => setWhat(k)}>${l}</button>`)}</div>
    ${kinds.length > 1 && html`<div class="chips" id="trv-by" style=${{ marginTop: '6px' }}>${[['', 'Tümü'], ...kinds.map((k) => [k, veIcon(k) + ' ' + k])].map(([k, l]) => html`<button class=${'chip' + (by === k ? ' on' : '')} onClick=${() => setBy(k)}>${l}</button>`)}</div>`}
    <div class="chips" id="trv-units" style=${{ marginTop: '6px' }}>${[['month', 'Aylık'], ['year', 'Yıllık']].map(([k, l]) => html`<button class=${'chip' + (unit === k ? ' on' : '')} onClick=${() => { setUnit(k); setOff(0); }}>${l}</button>`)}</div>
    ${unit === 'month' && html`<div class="cal-h" style=${{ margin: '8px 0 0' }}>
      <button class="iconbtn" aria-label="Önceki yıl" disabled=${!(first < p.s)} onClick=${() => setOff(off - 1)}><${Icon} name="back" size=${16} /></button>
      <h2 style=${{ fontSize: '16px' }}>${p.label}</h2>
      <button class="iconbtn" aria-label="Sonraki yıl" disabled=${off >= 0} onClick=${() => setOff(off + 1)}><${Icon} name="right" size=${16} /></button></div>`}
    <div id="trv-chart"><${BarChart} data=${data} fmt=${fmt} label=${unit === 'year' ? 'Yıllara göre ' + word : p.label + ' · aylık ' + word} /></div>`;
}

function TripRow({ t }) {
  const sub = [t.approx ? approxLabel(t.approx) : F.shortDate(t.start), veIcon(t.by) + ' ' + t.by + (t.auto ? ' (otomatik)' : ''), t.co, t.km ? (t.road ? F.num(t.km) + ' km' : '≈' + F.num(t.km) + ' km' + (t.auto ? '' : ' kuş uçuşu')) : ''].filter(Boolean).join(' · ');
  return html`<button class="row tap" onClick=${() => tripOpen(t)}><${Badge} emoji=${t.auto ? '🚗' : '✈️'} color=${t.auto ? '#2563eb' : '#0284c7'} />
    <div class="main"><div class="title">${tripTitle(t)}</div><div class="sub">${sub}</div></div>
    ${t.cost > 0 && html`<div class="end expense">−${F.money(t.cost)}</div>`}</button>`;
}

function TravelStats() {
  useStore(); useAutoRoutes();
  const recs = Store.list('activities').filter((a) => a.typeId === 'travel' && (a.approx || a.start <= Date.now())).sort((a, b) => (a.approx ? 1 : 0) - (b.approx ? 1 : 0) || b.start - a.start);
  const trips = travelTrips();
  const [openCity, setOpenCity] = useState(null);
  if (!trips.length) return html`<${VisitedMap} trips=${[]} /><${PlaceStats} /><div class="group" style=${{ marginTop: '12px' }}><button class="row tap" id="travel-add" onClick=${() => Nav.push(ActivityEditor, { typeId: 'travel' })}><${Badge} emoji="✈️" color="#0284c7" size="sm" /><div class="main"><div class="title">Seyahat ekle</div><div class="sub">Şehirlerarası yolculukların burada listelenir</div></div><span class="chev"><${Icon} name="right" size=${18} /></span></button></div>`;
  const v = (a) => a.values || {};
  const tkOf = (a) => tripKm(v(a), a.route), bird = (a) => { const tk = tkOf(a); return tk ? tk.km : 0; };
  const km = trips.reduce((t, x) => t + (x.km || 0), 0);
  const cost = trips.reduce((t, x) => t + (x.cost || 0), 0);
  const yr = new Date().getFullYear(), y0 = new Date(yr, 0, 1).getTime();
  const dated = trips.filter((t) => !t.approx), last = dated[0];
  const ago = (t) => { const d = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 86400e3); return d <= 0 ? 'bugün' : d + ' gün önce'; };
  const cnt = (list, f) => { const m = {}; for (const t of list) { const k = (f(t) || '').trim(); if (k) (m[k] = m[k] || []).push(t); } return Object.entries(m).map(([name, l]) => ({ name, list: l, value: l.length })).sort((x, y) => y.value - x.value); };
  // 2. araç türü: kaç kez, km, ücret
  const byVeh = cnt(trips, (t) => t.by).map((r) => ({ ...r, name: veIcon(r.name) + ' ' + r.name, extra: [F.num(Math.round(r.list.reduce((s, t) => s + (t.km || 0), 0))) + ' km', r.list.some((t) => t.cost) ? F.money(r.list.reduce((s, t) => s + t.cost, 0)) : null].filter(Boolean).join(' · ') }));
  // 4. gittiğim şehirler (varış ili; dönüşler kendi şehrine sayılmaz → iki uç da sayılır, ev ili hariç değil)
  const cities = cnt(trips, (t) => t.to && t.to.city).map((r) => { const ds = r.list.filter((t) => !t.approx).map((t) => t.start); return { ...r, first: ds.length ? Math.min(...ds) : null, last: ds.length ? Math.max(...ds) : null }; });
  // 5. güzergâh (gidiş-dönüş birlikte)
  const routes = cnt(trips, (t) => t.from && t.to && t.from.city !== t.to.city ? [t.from.city, t.to.city].sort((a, b) => a.localeCompare(b, TR)).join(' ⇄ ') : '').slice(0, 8);
  // 6. rekorlar
  const pick = (l, f, dir) => l.reduce((b, t) => (f(t) > 0 && (!b || (dir > 0 ? f(t) > f(b) : f(t) < f(b))) ? t : b), null);
  const longKm = pick(trips, (t) => t.km, 1), shortKm = pick(trips, (t) => t.km, -1), longDur = pick(trips.filter((t) => !t.auto), (t) => t.dur || 0, 1), priciest = pick(trips, (t) => t.cost, 1);
  const RTile = ({ k, t, sub, id }) => html`<button class="tile tap" id=${id} style=${{ textAlign: 'left', font: 'inherit', color: 'inherit', border: 'none' }} onClick=${t && (() => tripOpen(t))} disabled=${!t}><div class="k">${k}</div><div class="v" style=${{ fontSize: '15px' }}>${t ? html`<div style=${{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>${(t.from ? t.from.city : '?') + ' → ' + (t.to ? t.to.city : '?')}</div><small class="muted">${sub(t)}</small>` : '–'}</div></button>`;
  // 7. firmalar
  const cos = cnt(trips, (t) => t.co).slice(0, 10).map((r) => { const paid = r.list.filter((t) => t.cost > 0); return { ...r, name: veIcon(r.list[0].by) + ' ' + r.name, extra: paid.length ? 'ort. ' + F.money(Math.round(paid.reduce((s, t) => s + t.cost, 0) / paid.length)) : '' }; });
  // 8. havalimanı / otogar / gar / iskele
  const hubM = {}; for (const t of trips) for (const p of t.hubs || []) if (p) { const k = p.id; hubM[k] = hubM[k] || { name: p.name, value: 0, by: t.by }; hubM[k].value++; }
  const hubs = Object.values(hubM).sort((a, b) => b.value - a.value).slice(0, 10).map((r) => ({ ...r, name: veIcon(r.by) + ' ' + r.name }));
  // 9. uçuşlar
  const fl = trips.filter((t) => t.by === 'Uçak'), flMin = fl.reduce((s, t) => s + (t.dur || 0), 0), topAir = cnt(fl, (t) => t.co)[0];
  // 10. bilet nereden
  const sellers = cnt(trips, (t) => t.seller);
  // 11. gün / ay
  const dow = DAY_NAMES.map((n, i) => ({ name: n, value: dated.filter((t) => (new Date(t.start).getDay() + 6) % 7 === i).length }));
  const mon = MONTHS.map((n, i) => ({ name: n, value: dated.filter((t) => new Date(t.start).getMonth() === i).length })).filter((r) => r.value);
  const autos = trips.filter((t) => t.auto || t.viaTransport);
  const years = []; for (const a of recs) { const k = a.approx ? 'Tarihi belirsiz' : String(new Date(a.start).getFullYear()); if (!years.length || years[years.length - 1].k !== k) years.push({ k, list: [] }); years[years.length - 1].list.push(a); }
  const ap = (id) => Store.get('places', id);
  const ends = (a) => { const x = v(a), h = TRIP_HUBS[x.by], f = h && ap(x[h[0]]), t = h && ap(x[h[1]]); return [f ? f.name : x.from, t ? t.name : x.to]; };
  return html`
    <${VisitedMap} trips=${trips} /><${PlaceStats} />
    <div class="section-h">Yolculuklarım</div>
    <div class="tiles" id="trv-tiles">
      <${Tile} k="Yolculuk" v=${trips.length} />
      <${Tile} k="Toplam km" v=${km ? F.num(Math.round(km)) + ' km' : '–'} />
      <${Tile} k="Toplam ücret" v=${cost ? F.money(cost) : '–'} />
    </div>
    <div class="tiles" style=${{ marginTop: '8px' }}>
      <${Tile} k=${String(yr)} v=${dated.filter((t) => t.start >= y0).length + ' yolculuk'} />
      <${Tile} k="Farklı şehir" v=${cities.length} />
      <${Tile} k="Son seyahat" v=${last ? ago(last.start) : '–'} />
    </div>
    ${autos.length > 0 && html`<p class="note" id="trv-auto-note">🚗 ${autos.length} araba yolculuğu Akış'tan otomatik sayıldı (art arda iki mekân farklı ilde).</p>`}
    ${byVeh.length > 0 && html`<div class="section-h">Araç türü</div><${HBars} rows=${byVeh} fmt=${(x) => x + ' kez'} />`}
    <${TravelTrend} trips=${trips} />
    ${cities.length > 0 && html`<div class="section-h">Gittiğim şehirler <span class="right muted">${cities.length} şehir</span></div>
      <div class="group" id="trv-cities">${cities.map((c) => html`<button class="row tap" onClick=${() => setOpenCity(openCity === c.name ? null : c.name)}>
        <div class="main"><div class="title">${c.name}</div><div class="sub">${c.first ? (c.first === c.last ? F.shortDate(c.first) : 'ilk ' + F.shortDate(c.first) + ' · son ' + F.shortDate(c.last)) : 'tarihi belirsiz'}</div></div>
        <div class="end">${c.value} kez</div></button>
        ${openCity === c.name && html`<div class="group" style=${{ margin: '0 0 0 12px' }}>${c.list.map((t) => html`<${TripRow} t=${t} />`)}</div>`}`)}</div>`}
    ${routes.length > 0 && html`<div class="section-h">En sık güzergâh</div><${HBars} rows=${routes} fmt=${(x) => x + ' kez'} />`}
    <div class="section-h">Rekorlar</div>
    <div class="tiles two" id="trv-records">
      <${RTile} k="En uzun yolculuk" t=${longKm} sub=${(t) => F.num(t.km) + ' km · ' + veIcon(t.by)} />
      <${RTile} k="En kısa yolculuk" t=${shortKm} sub=${(t) => F.num(t.km) + ' km · ' + veIcon(t.by)} />
    </div>
    <div class="tiles two" style=${{ marginTop: '8px' }}>
      <${RTile} k="En uzun süren" t=${longDur} sub=${(t) => F.dur(t.dur) + ' · ' + veIcon(t.by)} />
      <${RTile} k="En pahalı bilet" t=${priciest} sub=${(t) => F.money(t.cost) + ' · ' + veIcon(t.by)} />
    </div>
    ${fl.length > 0 && html`<div class="section-h">✈️ Uçuşlarım</div><div class="tiles" id="trv-flights">
      <${Tile} k="Uçuş" v=${fl.length} />
      <${Tile} k="Havada" v=${flMin ? fmtHours(flMin) : '–'} />
      <${Tile} k="En çok havayolu" v=${topAir ? topAir.name : '–'} />
    </div>`}
    ${cos.length > 0 && html`<div class="section-h">Firmalar</div><${HBars} rows=${cos} fmt=${(x) => x + ' kez'} />`}
    ${hubs.length > 0 && html`<div class="section-h">Havalimanı, otogar, gar, iskele</div><${HBars} rows=${hubs} fmt=${(x) => x + ' kez'} />`}
    ${sellers.length > 0 && html`<div class="section-h">Bileti nereden aldım</div><${HBars} rows=${sellers} fmt=${(x) => x + ' bilet'} />`}
    ${dated.length > 1 && html`<div class="section-h">Haftanın hangi günü?</div><${HBars} rows=${dow} fmt=${(x) => x + ' yolculuk'} />
      <div class="section-h">Hangi ayda?</div><${HBars} rows=${mon} fmt=${(x) => x + ' yolculuk'} />`}
    ${years.map((g) => html`<div class="section-h"><span>${g.k}</span><span class="right muted">${g.list.length} yolculuk</span></div>
      <div class="group travel-list">${g.list.map((a) => { const x = v(a), s = Q.signed(a);
        const [fr, to] = ends(a), sub = [a.approx ? approxLabel(a.approx) : F.shortDate(a.start), x.by && (veIcon(x.by) + ' ' + x.by), x.airline, x.busCo, x.rail, x.seaCo, x.company, typeof x.km === 'number' ? x.km + ' km' : bird(a) ? (tkOf(a).road ? F.num(bird(a)) + ' km' : '≈' + F.num(bird(a)) + ' km kuş uçuşu') : ''].filter(Boolean).join(' · ');
        return html`<button class="row tap" onClick=${() => Nav.push(ActivityDetail, { id: a.id })}><${Badge} emoji="✈️" color="#0284c7" />
          <div class="main"><div class="title">${(fr || '?') + ' → ' + (to || '?')}</div><div class="sub">${sub}</div></div>
          ${s !== null && html`<div class=${'end ' + (s < 0 ? 'expense' : 'income')}>${(s < 0 ? '−' : '+') + F.money(Math.abs(s))}</div>`}</button>`; })}</div>`)}
    ${autos.length > 0 && html`<div class="section-h"><span>🚗 Arabayla (Akış'tan)</span><span class="right muted">${autos.length} yolculuk</span></div>
      <div class="group travel-auto">${autos.map((t) => html`<${TripRow} t=${t} />`)}</div>`}`;
}

/** v0.67.3 (Ahmet: 'saç tıraşında süre önemli değil'): süre grafiği yerine tıraş arası gün ve berber ücreti grafikleri (son 12 tıraş). */
/** v0.67.3 (Ahmet: 'saç tıraşında süre önemli değil'): süre grafiği yerine tıraş arası gün grafiği.
 * v0.67.4 (Ahmet): ücret grafiği ve uyma oranı KALKTI; son tıraştan bu yana soldan sağa dolan çizgi, 21. günde kesik çizgi;
 * 21'e kadar yeşil, 21–28 sarı, 28 sonrası kırmızı. v0.67.5 (Ahmet): 21'de küçük, 28'de büyük kesik çizgi. (Saç uzayan figür fikri: sonraya bırakıldı.) */
const HAIR_RULE = 21, HAIR_LATE = 28;
const hairColor = (d) => (d <= HAIR_RULE ? '#16a34a' : d <= HAIR_LATE ? '#eab308' : '#dc2626');
function HairProgress({ last }) {
  if (!last) return html`<p class="note" id="hair-progress">Henüz saç tıraşı kaydı yok.</p>`;
  const d = window.__hairDemo ?? Math.max(0, Math.round((startOfDay(new Date()) - startOfDay(last.start)) / 864e5));
  const max = Math.max(35, d + 3), pc = (x) => Math.min(100, (x / max) * 100) + '%';
  const due = addDays(startOfDay(last.start), HAIR_RULE), left = HAIR_RULE - d;
  return html`<div class="chart" id="hair-progress" style=${{ padding: "14px 16px" }}>
    <div style=${{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
      <b style=${{ fontSize: '20px', color: hairColor(d) }}>${d === 0 ? 'Bugün' : d + '. gün'}</b>
      <span class="small muted">${left > 0 ? `21. gün: ${due.getDate()} ${MONTHS_SHORT[due.getMonth()]} · ${left} gün kaldı` : left === 0 ? 'Bugün 21. gün' : `21. günü ${-left} gün geçti`}</span>
    </div>
    <div style=${{ position: 'relative', height: '14px', borderRadius: '7px', background: 'var(--line, #e5e7eb)', margin: '12px 0 6px', overflow: 'visible' }}>
      <div class="hair-fill" style=${{ width: pc(d), height: '100%', borderRadius: '7px', background: hairColor(d), transition: 'width .4s' }}></div>
      <div class="mark21" style=${{ position: 'absolute', left: pc(HAIR_RULE), top: '-3px', bottom: '-3px', borderLeft: '2px dashed #334155' }}></div>
      <div class="mark28" style=${{ position: 'absolute', left: pc(HAIR_LATE), top: '-9px', bottom: '-9px', borderLeft: '3px dashed #0f172a' }}></div>
    </div>
    <div style=${{ position: 'relative', height: '16px' }} class="small muted">
      <span style=${{ position: 'absolute', left: 0 }}>0</span>
      <span style=${{ position: 'absolute', left: pc(HAIR_RULE), transform: 'translateX(-50%)', fontWeight: 600 }}>21</span>
      <span style=${{ position: 'absolute', left: pc(HAIR_LATE), transform: 'translateX(-50%)', fontWeight: 700, color: 'var(--text, #0f172a)' }}>28</span>
      <span style=${{ position: 'absolute', right: 0 }}>${max}</span>
    </div>
    <div class="small muted" style=${{ marginTop: '6px' }}>Son saç tıraşı: ${F.shortDate(last.start)} · 🟢 21 güne kadar · 🟡 21–28 · 🔴 28 sonrası</div>
  </div>`;
}
function HairCharts({ all }) {
  const l = [...all].sort((a, b) => a.start - b.start);
  const lab = (t) => { const d = new Date(t); return d.getDate() + '.' + (d.getMonth() + 1); };
  const gaps = l.slice(1).map((a, i) => ({ d: new Date(a.start), v: Math.max(1, Math.round((startOfDay(a.start) - startOfDay(l[i].start)) / 864e5)), lab: lab(a.start) })).slice(-12);
  const nice = (m) => { const r = m / 4, p = Math.pow(10, Math.floor(Math.log10(r || 1))); return [1, 2, 5, 10].map((k) => k * p).find((k) => k >= r) || p * 10; };
  const gMax = Math.max(0, ...gaps.map((x) => x.v));
  return html`<div class="section-h">Son saç tıraşından bu yana</div>
    <${HairProgress} last=${l[l.length - 1]} />
    <div class="section-h">Kaç gün arayla saç kestirdim?</div>
    <div id="hair-gaps">${gaps.length ? html`<${DayChart} days=${gaps} title="Son tıraşlar · önceki tıraştan bu yana" yMin=${30} step=${nice(Math.max(30, gMax))} target=${HAIR_RULE} targetLabel="21 gün" fmt=${(v) => Math.round(v) + ' gün'} cls="haircut" />`
      : html`<p class="note">Grafik için en az 2 saç tıraşı kaydı gerekir.</p>`}</div>`;
}
/** Tıraşa özel: saç ve sakal ayrı ayrı kaç günde bir, evde/berberde, berber harcaması. */
function GroomExtra({ what, all, y0, y1, ms, me, yr }) {
  const now = new Date();
  const has = (a, w) => { const v = a.values && a.values.what; return v === w || v === 'Saç + sakal'; };
  const one = (w) => {
    const ks = [...new Set(all.filter((a) => has(a, w)).map((a) => dayKey(a.start)))].sort();
    const yk = ks.filter((k) => { const t = new Date(k + 'T12:00:00').getTime(); return t >= y0 && t < y1; });
    const last = ks[ks.length - 1];
    return { gap: avgGap(yk.length >= 2 ? yk : ks), since: last ? Math.round((startOfDay(now) - new Date(last + 'T00:00:00')) / 86400000) : null, n: yk.length };
  };
  const hair = one('Saç'), beard = one('Sakal');
  const yAll = all.filter((a) => a.start >= y0 && a.start < y1);
  const home = yAll.filter((a) => a.values && a.values.where === 'Evde').length, shop = yAll.filter((a) => a.values && a.values.where === 'Berberde').length;
  // v0.67: 'Saç + sakal' ücreti yalnız Saç tıraşı bölümünde sayılır (iki kez sayılmasın).
  const paid = (l) => l.filter((a) => a.cost && !a.cost.income && a.cost.amount > 0 && !(what === 'Sakal' && a.values && a.values.what === 'Saç + sakal'));
  const ySpend = paid(yAll).reduce((t, a) => t + a.cost.amount, 0);
  const mSpend = paid(all.filter((a) => a.start >= ms.getTime() && a.start < me.getTime())).reduce((t, a) => t + a.cost.amount, 0);
  const shopPaid = paid(yAll.filter((a) => a.values && a.values.where === 'Berberde'));
  const avgPrice = shopPaid.length ? shopPaid.reduce((t, a) => t + a.cost.amount, 0) / shopPaid.length : null;
  const byPlace = {};
  for (const a of yAll) if (a.placeId && Store.get('places', a.placeId)) { const p = Store.get('places', a.placeId); byPlace[p.id] = byPlace[p.id] || { name: p.name, value: 0 }; byPlace[p.id].value++; }
  const places = Object.values(byPlace).sort((a, b) => b.value - a.value).slice(0, 5);
  const sinceTxt = (d) => (d === null ? '–' : d === 0 ? 'bugün' : d + ' gün önce');
  return html`
    ${!what && html`<div class="section-h">Saç ve sakal</div>
    <div class="tiles two">
      <${Tile} k="✂️ Saç kaç günde bir" v=${fmtGap(hair.gap)} />
      <${Tile} k="🧔 Sakal kaç günde bir" v=${fmtGap(beard.gap)} />
      <${Tile} k="Son saç kesimi" v=${sinceTxt(hair.since)} />
      <${Tile} k="Son sakal tıraşı" v=${sinceTxt(beard.since)} />
    </div>`}
    <div class="section-h"><span>Evde mi, berberde mi?</span><span class="right muted">${yr}</span></div>
    <div class="tiles">
      <${Tile} k="🏠 Evde" v=${home + ' kez'} />
      <${Tile} k="💈 Berberde" v=${shop + ' kez'} />
      <${Tile} k="Berber oranı" v=${home + shop ? '%' + Math.round((shop / (home + shop)) * 100) : '–'} />
    </div>
    <div class="section-h">Harcama</div>
    <div class="tiles">
      <${Tile} k="Bu ay" v=${mSpend ? F.money(mSpend) : '–'} cls=${mSpend ? 'expense' : ''} />
      <${Tile} k=${String(yr)} v=${ySpend ? F.money(ySpend) : '–'} cls=${ySpend ? 'expense' : ''} />
      <${Tile} k="Ort. berber ücreti" v=${avgPrice ? F.money(avgPrice) : '–'} />
    </div>
    ${places.length > 0 && html`<div class="section-h"><span>En çok gidilen yerler</span><span class="right muted">${yr}</span></div>
      <${HBars} rows=${places} fmt=${(v) => v + ' kez'} />`}
  `;
}

/** v0.70 (Ahmet): futbolda tek grafik: aylık maç sayısı (yıl yıl gezilir). v0.71 (Ahmet): basketbolda da.
 * v0.71.1 (Ahmet): Aylık / Yıllık seçici; Yıllık'ta her yıl bir sütun (ilk maçın yılından bu yıla, en az 5 yıl). */
function FootballMonthly({ all, id }) {
  const [unit, setUnit] = useState('month');
  const [off, setOff] = useState(0);
  const p = period('year', off);
  const first = all.reduce((m, a) => Math.min(m, a.start), Infinity);
  const nowY = new Date().getFullYear();
  const y0 = Math.min(nowY - 4, isFinite(first) ? new Date(first).getFullYear() : nowY);
  const yb = []; for (let y = y0; y <= nowY; y++) yb.push({ s: new Date(y, 0, 1).getTime(), e: new Date(y + 1, 0, 1).getTime(), label: String(y), long: String(y) });
  const data = unit === 'year' ? fill(yb, all, (a) => a.start, () => 1) : fill(buckets('year', p), all, (a) => a.start, () => 1);
  const cid = id || 'fb-monthly';
  return html`<div class="section-h">${unit === 'year' ? 'Yıllık' : 'Aylık'} maç sayısı</div>
    <div class="chips" id=${cid + '-units'}>${[['month', 'Aylık'], ['year', 'Yıllık']].map(([k, l]) => html`<button class=${'chip' + (unit === k ? ' on' : '')} onClick=${() => { setUnit(k); setOff(0); }}>${l}</button>`)}</div>
    ${unit === 'month' && html`<div class="cal-h" style=${{ margin: '8px 0 0' }}>
      <button class="iconbtn" aria-label="Önceki yıl" disabled=${!(first < p.s)} onClick=${() => setOff(off - 1)}><${Icon} name="back" size=${16} /></button>
      <h2 style=${{ fontSize: '16px' }}>${p.label}</h2>
      <button class="iconbtn" aria-label="Sonraki yıl" disabled=${off >= 0} onClick=${() => setOff(off + 1)}><${Icon} name="right" size=${16} /></button>
    </div>`}
    <div id=${cid}><${BarChart} data=${data} fmt=${(v) => v + ' maç'} label=${unit === 'year' ? 'Yıllara göre maç sayısı' : p.label + ' · aylık maç sayısı'} /></div>`;
}

/** Futbola özel: galibiyet/beraberlik/mağlubiyet, son maçlar, goller, saha ücreti. */
function FootballExtra({ all, y0, y1, ms, me, yr, basket }) {
  const G = 'Gol'; // basketbolda skor/sayı yok (v0.39.1), krampon yok
  const distOf = (l) => Math.round(l.reduce((t, a) => t + (a.values && a.values.dist > 0 ? a.values.dist : 0), 0) * 10) / 10;
  const res = (a) => a.values && a.values.result;
  const inY = all.filter((a) => a.start >= y0 && a.start < y1), inM = all.filter((a) => a.start >= ms.getTime() && a.start < me.getTime());
  const tally = (l) => ({ w: l.filter((a) => res(a) === 'Galibiyet').length, d: l.filter((a) => res(a) === 'Beraberlik').length, l: l.filter((a) => res(a) === 'Mağlubiyet').length });
  const ty = tally(inY), tm = tally(inM);
  const played = ty.w + ty.d + ty.l;
  const wl = (t) => (basket ? `${t.w}G ${t.l}M` : `${t.w}G ${t.d}B ${t.l}M`);
  const sorted = all.filter((a) => res(a)).sort((a, b) => b.start - a.start);
  const form = sorted.slice(0, 10); // v0.70 (Ahmet): son 10 maç
  let unbeaten = 0; for (const a of sorted) { if (res(a) === 'Mağlubiyet') break; unbeaten++; }
  const goalsOf = (l) => l.reduce((t, a) => t + (a.values && typeof a.values.goals === 'number' ? a.values.goals : 0), 0);
  const withGoals = inY.filter((a) => a.values && typeof a.values.goals === 'number');
  const paid = (l) => l.filter((a) => a.cost && !a.cost.income && a.cost.amount > 0);
  const ySpend = paid(inY).reduce((t, a) => t + a.cost.amount, 0), mSpend = paid(inM).reduce((t, a) => t + a.cost.amount, 0);
  const avgFee = paid(inY).length ? ySpend / paid(inY).length : null;
  const byPlace = {};
  for (const a of inY) { const p = a.placeId && Store.get('places', a.placeId); if (p) { byPlace[p.id] = byPlace[p.id] || { name: p.name, value: 0 }; byPlace[p.id].value++; } }
  const places = Object.values(byPlace).sort((a, b) => b.value - a.value).slice(0, 5);
  const boots = Store.list('items').filter((i) => i.typeId === 'i_cleats').map((it) => {
    const used = all.filter((a) => a.values && a.values.boots === it.id);
    return { it, n: used.length, goals: goalsOf(used), wins: used.filter((a) => res(a) === 'Galibiyet').length };
  }).sort((a, b) => (a.it.status === 'active' ? -1 : 0) - (b.it.status === 'active' ? -1 : 0) || b.n - a.n);
  const badge = { Galibiyet: ['G', 'win'], Beraberlik: ['B', 'draw'], Mağlubiyet: ['M', 'loss'] };
  const resRows = [{ name: '✅ Galibiyet', value: ty.w }, ...(basket ? [] : [{ name: '🤝 Beraberlik', value: ty.d }]), { name: '❌ Mağlubiyet', value: ty.l }];
  return html`
    ${!basket && html`<div class="section-h">Sonuçlar</div>`}
    ${!basket && html`<div>
    <div class="tiles">
      <${Tile} k="Bu ay" v=${tm.w + tm.d + tm.l ? wl(tm) : '–'} />
      <${Tile} k=${String(yr)} v=${played ? wl(ty) : '–'} />
      <${Tile} k=${'Galibiyet oranı · ' + yr} v=${played ? '%' + Math.round((ty.w / played) * 100) : '–'} cls=${played ? 'income' : ''} />
    </div>
    ${form.length > 0 && html`<div class="group" style=${{ marginTop: '8px' }}><div class="field" style=${{ flexDirection: 'column', alignItems: 'stretch', gap: '8px' }}><span class="lbl">Son ${form.length} maç <small class="muted">(soldaki en yeni)</small></span>
      <div class="form-strip" id="fb-form" style=${{ justifyContent: 'flex-start', flexWrap: 'wrap' }}>${form.map((a) => html`<b class=${'res ' + badge[res(a)][1]} title=${F.shortDate(a.start)}>${badge[res(a)][0]}</b>`)}</div></div>
      <div class="field"><span class="lbl">Yenilmezlik serisi</span><div class="ctl num">${unbeaten} maç</div></div></div>`}
    ${played > 0 && html`<${HBars} rows=${resRows} fmt=${(v) => v + ' maç'} />`}</div>`}
    <div class="section-h">${basket ? 'Mesafe' : 'Goller'} ve ücret</div>
    <div class="tiles">
      ${!basket && html`<${Tile} k=${G + ' · ' + yr} v=${withGoals.length ? goalsOf(inY) : '–'} />
      <${Tile} k=${'Maç başı ' + G.toLocaleLowerCase(TR)} v=${withGoals.length ? F.num(Math.round((goalsOf(withGoals) / withGoals.length) * 10) / 10) : '–'} />`}
      ${basket && html`<${Tile} k=${'Mesafe · ' + yr} v=${distOf(inY) ? F.num(distOf(inY)) + ' km' : '–'} />`}
      <${Tile} k="Ort. saha ücreti" v=${avgFee ? F.money(avgFee) : '–'} />
    </div>
    ${!basket && distOf(inY) > 0 && html`<div class="tiles two" style=${{ marginTop: '8px' }}>
      <${Tile} k=${'Mesafe · ' + yr} v=${F.num(distOf(inY)) + ' km'} />
      <${Tile} k="Maç başı mesafe" v=${F.num(Math.round((distOf(inY) / inY.filter((a) => a.values && a.values.dist > 0).length) * 10) / 10) + ' km'} />
    </div>`}
    <div class="tiles two" style=${{ marginTop: '8px' }}>
      <${Tile} k="Bu ay harcanan" v=${mSpend ? F.money(mSpend) : '–'} cls=${mSpend ? 'expense' : ''} />
      <${Tile} k=${yr + ' harcanan'} v=${ySpend ? F.money(ySpend) : '–'} cls=${ySpend ? 'expense' : ''} />
    </div>
    ${!basket && html`<div class="section-h">Kramponlarım</div>`}
    ${basket ? '' : boots.length ? html`<div class="group">${boots.map(({ it, n, goals, wins }) => html`<button class="row tap" onClick=${() => Nav.push(ItemDetail, { id: it.id })}>
      <${Badge} emoji="👟" color="#15803d" size="sm" />
      <div class="main"><div class="title">${it.title}${it.status === 'active' ? html` <span class="tag">kullanılıyor</span>` : ''}</div>
        <div class="sub">${[n + ' maç', goals ? goals + ' gol' : null, n ? '%' + Math.round((wins / n) * 100) + ' galibiyet' : null, Q.itemSince(it) ? F.shortDate(Q.itemSince(it)) + ' başladın · ' + F.age(Math.floor((((it.status === 'done' && it.finishedAt) || Date.now()) - Q.itemSince(it)) / 86400000)) : null].filter(Boolean).join(' · ')}</div></div>
      <span class="chev"><${Icon} name="right" size=${18} /></span></button>`)}</div>`
      : html`<div class="group"><button class="row tap" onClick=${() => Nav.push(ItemEditor, { typeId: 'i_cleats' })}><${Badge} emoji="👟" color="#15803d" size="sm" /><div class="main"><div class="title">Krampon ekle</div><div class="sub">Maç eklerken seçersin; hangi kramponla kaç maç, kaç gol yaptığın birikir.</div></div><span class="chev"><${Icon} name="right" size=${18} /></span></button></div>`}
    ${places.length > 0 && html`<div class="section-h"><span>En çok oynanan sahalar</span><span class="right muted">${yr}</span></div>
      <${HBars} rows=${places} fmt=${(v) => v + ' maç'} />`}
  `;
}

// ---------- Kitap ----------
/** Kitaplığın tamamı: kaç kitap, kaçı okundu, okunuyor, sırada; nasıl edinildi. */
function BookLibrary() {
  const books = Store.list('items').filter((i) => i.typeId === 'i_book');
  if (!books.length) return html`<div class="group" style=${{ marginTop: '12px' }}><button class="row tap" onClick=${() => Nav.push(ItemEditor, { typeId: 'i_book' })}><${Badge} emoji="📚" color="#d97706" size="sm" /><div class="main"><div class="title">Kitaplığına kitap ekle</div><div class="sub">Satın aldığın, hediye gelen ya da ücretsiz edindiğin kitaplar</div></div><span class="chev"><${Icon} name="right" size=${18} /></span></button></div>`;
  const n = (st) => books.filter((b) => (b.status || 'queue') === st).length;
  const gift = books.filter((b) => b.acq === 'gift').length, free = books.filter((b) => b.acq === 'free').length;
  const spent = books.reduce((t, b) => t + (b.buy && b.buy.amount > 0 ? b.buy.amount : 0), 0);
  const pages = books.filter((b) => b.status === 'done').reduce((t, b) => t + (b.values && typeof b.values.pages === 'number' ? b.values.pages : 0), 0);
  const reading = books.filter((b) => b.status === 'active');
  return html`
    <div class="section-h">Kitaplığım</div>
    <div class="tiles">
      <${Tile} k="Kitaplıkta" v=${books.length} />
      <${Tile} k="Okudum" v=${n('done')} cls="income" />
      <${Tile} k="Okunacak" v=${n('queue')} />
    </div>
    <div class="tiles" style=${{ marginTop: '8px' }}>
      <${Tile} k="Kitaplara harcanan" v=${spent ? F.money(spent) : '–'} cls=${spent ? 'expense' : ''} />
      <${Tile} k="Hediye / ücretsiz" v=${gift + ' / ' + free} />
      <${Tile} k="Okunan toplam sayfa" v=${pages ? F.num(pages) : '–'} />
    </div>
    ${reading.length > 0 && html`<div class="section-h">Şu an okuduklarım</div>
      <div class="group">${reading.map((b) => { const pr = Q.progress(b); return html`<button class="row tap" style=${{ display: 'block' }} onClick=${() => Nav.push(ItemDetail, { id: b.id })}>
        <div style=${{ display: 'flex', alignItems: 'center', gap: '10px' }}><${Badge} emoji="📖" color="#d97706" size="sm" />
          <div class="main"><div class="title">${b.title}</div><div class="sub">${[b.values && b.values.author, pr.total ? `${F.num(pr.read)} / ${F.num(pr.total)} sayfa` : null].filter(Boolean).join(' · ')}</div></div>
          <b class="num">${pr.pct !== null ? '%' + pr.pct : ''}</b></div>
        ${pr.total > 0 && html`<div class="wear"><i style=${{ width: pr.pct + '%' }}></i></div>`}</button>`; })}</div>`}
  `;
}

/** Ay ve yıl içindeki okuma: biten kitap, okunan sayfa, okuma hızı, aylık biten kitap grafiği. */
function BookExtra({ all, y0, y1, ms, me, yr }) {
  const books = Store.list('items').filter((i) => i.typeId === 'i_book');
  const doneIn = (s, e) => books.filter((b) => b.status === 'done' && b.finishedAt >= s && b.finishedAt < e);
  const pagesIn = (s, e) => all.filter((a) => a.start >= s && a.start < e).reduce((t, a) => t + (a.values && typeof a.values.pages === 'number' ? a.values.pages : 0), 0);
  const addedIn = (s, e) => books.filter((b) => { const d = Q.itemGot(b); return d >= s && d < e; }).length;
  const both = all.filter((a) => a.start >= y0 && a.start < y1 && a.end > a.start && a.values && typeof a.values.pages === 'number');
  const hrs = both.reduce((t, a) => t + (a.end - a.start) / 3600000, 0), pg = both.reduce((t, a) => t + a.values.pages, 0);
  const speed = hrs > 0 ? Math.round(pg / hrs) : null;
  const mDone = doneIn(ms.getTime(), me.getTime()), yDone = doneIn(y0, y1);
  const months = Array.from({ length: 12 }, (_, m) => { const s = new Date(yr, m, 1), e = new Date(yr, m + 1, 1); return { label: MONTHS_SHORT[m], long: F.monthTitle(s), value: doneIn(s.getTime(), e.getTime()).length }; });
  return html`
    <div class="section-h">Kitaplar</div>
    <div class="tiles">
      <${Tile} k="Bu ay biten" v=${mDone.length} />
      <${Tile} k=${yr + ' biten'} v=${yDone.length} cls=${yDone.length ? 'income' : ''} />
      <${Tile} k=${yr + ' eklenen'} v=${addedIn(y0, y1)} />
    </div>
    <div class="tiles" style=${{ marginTop: '8px' }}>
      <${Tile} k="Bu ay okunan" v=${pagesIn(ms.getTime(), me.getTime()) ? F.num(pagesIn(ms.getTime(), me.getTime())) + ' sayfa' : '–'} />
      <${Tile} k=${yr + ' okunan'} v=${pagesIn(y0, y1) ? F.num(pagesIn(y0, y1)) + ' sayfa' : '–'} />
      <${Tile} k="Okuma hızı" v=${speed ? speed + ' sayfa/sa' : '–'} />
    </div>
    ${yDone.length > 0 && html`<${BarChart} data=${months} fmt=${(v) => v + ' kitap'} label=${yr + ' · ay ay biten kitap'} />
      <div class="section-h"><span>${yr} yılında okuduklarım</span><span class="right muted">${yDone.length}</span></div>
      <div class="group">${yDone.sort((a, b) => b.finishedAt - a.finishedAt).map((b) => html`<${ItemRow} it=${b} />`)}</div>`}
  `;
}

// ---------- Dizi ----------
/** Bütün diziler: kaç dizi, biten, izlenen, izlenecek; şu an izlediklerim ve yüzdeleri. */
function SeriesLibrary() {
  const list = Store.list('items').filter((i) => i.typeId === 'i_series');
  if (!list.length) return html`<div class="group" style=${{ marginTop: '12px' }}><button class="row tap" onClick=${() => Nav.push(ItemEditor, { typeId: 'i_series' })}><${Badge} emoji="🎞️" color="#7c3aed" size="sm" /><div class="main"><div class="title">Dizi ekle</div><div class="sub">İzlediğin ya da izleyeceğin diziler</div></div><span class="chev"><${Icon} name="right" size=${18} /></span></button></div>`;
  const n = (st) => list.filter((b) => (b.status || 'queue') === st).length;
  const eps = list.reduce((t, it) => t + Q.series(it).watched, 0);
  const spent = list.reduce((t, i) => t + (i.buy && i.buy.amount > 0 ? i.buy.amount : 0), 0);
  return html`
    <div class="section-h">Dizilerim</div>
    <div class="tiles">
      <${Tile} k="Biten" v=${n('done')} cls=${n('done') ? 'income' : ''} />
      <${Tile} k="İzliyorum" v=${n('active')} />
      <${Tile} k="İzlenecek" v=${n('queue')} />
    </div>
    <div class=${'tiles' + (spent > 0 ? '' : ' two')} style=${{ marginTop: '8px' }}>
      <${Tile} k="Toplam dizi" v=${list.length} />
      <${Tile} k="İzlenen bölüm" v=${F.num(eps)} />
      ${spent > 0 && html`<${Tile} k="Harcanan" v=${F.money(spent)} cls="expense" />`}
    </div>
    <${SeriesWatchlist} list=${list} />
  `;
}

/** v0.72 (Ahmet): izleme listesi gibi dizi listesi. Sekmeler İzliyorum / İzlenecek / Biten / Hepsi; satırda yüzde çubuğu ve sıradaki bölüm. Dokununca dizi sayfası (sezon kutucukları). */
function SeriesWatchlist({ list }) {
  const [tab, setTab] = useState(list.some((b) => b.status === 'active') ? 'active' : list.some((b) => (b.status || 'queue') === 'queue') ? 'queue' : 'all');
  const [q, setQ] = useState('');
  const cnt = (st) => list.filter((b) => (b.status || 'queue') === st).length;
  const rank = { active: 0, queue: 1, done: 2 };
  const last = (it) => { const u = Q.itemUses(it.id)[0]; return u ? u.start : it.createdAt || 0; };
  const rows = list.filter((b) => (tab === 'all' || (b.status || 'queue') === tab) && (!q || (b.title || '').toLocaleLowerCase(TR).includes(q.toLocaleLowerCase(TR))))
    .sort((a, b) => (rank[a.status || 'queue'] - rank[b.status || 'queue']) || (last(b) - last(a)));
  return html`
    <div class="section-h"><span>İzleme listem</span><button class="linkbtn" id="series-add" onClick=${() => Nav.push(ItemEditor, { typeId: 'i_series' })}>+ Dizi ekle</button></div>
    <div class="chips" id="series-tabs">
      ${[['active', 'İzliyorum'], ['queue', 'İzlenecek'], ['done', 'Biten'], ['all', 'Hepsi']].map(([k, l]) => html`<button class=${'chip' + (tab === k ? ' on' : '')} data-k=${k} onClick=${() => setTab(k)}>${l} <span class="num">${k === 'all' ? list.length : cnt(k)}</span></button>`)}
    </div>
    ${list.length > 6 && html`<div class="group" style=${{ marginTop: '10px' }}><div class="field"><span class="muted"><${Icon} name="search" size=${18} /></span>
      <input class="in" id="series-q" style=${{ textAlign: 'left' }} placeholder="Dizi ara" value=${q} onInput=${(e) => setQ(e.target.value)} /></div></div>`}
    ${rows.length ? html`<div class="group" id="series-list" style=${{ marginTop: '10px' }}>${rows.map((it) => { const pr = Q.series(it); const done = it.status === 'done' || pr.pct === 100;
      const sub = done ? ['Bitti', pr.total ? pr.total + ' bölüm' : null, it.finishedAt ? F.shortDate(it.finishedAt) : null] : [pr.next && pr.watched ? 'Sıradaki: ' + epLabel(pr.next.s, pr.next.e, 1, true) : null, !pr.watched ? (pr.seasons.length && !pr.flat ? pr.seasons.length + ' sezon' : null) : null, pr.total ? pr.watched + '/' + pr.total + ' bölüm' : pr.watched ? pr.watched + ' bölüm' : 'Başlanmadı'];
      return html`<button class="row tap series-row" style=${{ display: 'block' }} onClick=${() => Nav.push(ItemDetail, { id: it.id })}>
        <div style=${{ display: 'flex', alignItems: 'center', gap: '10px' }}><${Badge} emoji=${done ? '✅' : '📺'} color="#7c3aed" size="sm" />
          <div class="main"><div class="title">${it.title || 'Adsız'}</div><div class="sub">${sub.filter(Boolean).join(' · ')}</div></div>
          <b class=${'num' + (done ? ' income' : '')}>${pr.pct !== null ? '%' + pr.pct : ''}</b></div>
        ${pr.pct !== null && html`<div class="wear"><i class=${pr.pct >= 100 ? 'done' : ''} style=${{ width: pr.pct + '%' }}></i></div>`}</button>`; })}</div>`
      : html`<p class="note">${q ? 'Eşleşen dizi yok.' : 'Bu listede dizi yok.'}</p>`}
  `;
}

/** Ay ve yıl içinde izlenen bölüm, biten dizi, platformlar, aylık bölüm grafiği. */
function SeriesExtra({ all: dated, y0, y1, ms, me, yr }) {
  const list = Store.list('items').filter((i) => i.typeId === 'i_series');
  // v0.43: geçmişte izlenenler yılı/ayı biliniyorsa o yılın istatistiğinde sayılır (dönem ve bilinmiyor yalnız toplamda).
  const all = [...dated, ...Store.list('activities').filter((a) => Q.isPast(a) && a.approx && (a.approx.p === 'year' || a.approx.p === 'month'))];
  const epsOf = (a) => { const it = Store.get('items', a.values && a.values.series); return it ? epKeys(a, it).length : 0; };
  const epsIn = (s, e) => all.filter((a) => a.start >= s && a.start < e).reduce((t, a) => t + epsOf(a), 0);
  const doneIn = (s, e) => list.filter((b) => b.status === 'done' && b.finishedAt >= s && b.finishedAt < e);
  const yDone = doneIn(y0, y1);
  const plat = {}, bySeries = {};
  for (const a of all) if (a.start >= y0 && a.start < y1) {
    const k = epsOf(a); if (!k) continue;
    const pf = (a.values && a.values.platform) || 'Belirtilmedi'; plat[pf] = (plat[pf] || 0) + k;
    const it = Store.get('items', a.values.series); bySeries[it.title || 'Adsız'] = (bySeries[it.title || 'Adsız'] || 0) + k;
  }
  const months = Array.from({ length: 12 }, (_, m) => { const s = new Date(yr, m, 1), e = new Date(yr, m + 1, 1); return { label: MONTHS_SHORT[m], long: F.monthTitle(s), value: epsIn(s.getTime(), e.getTime()) }; });
  const top = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([name, value]) => ({ name, value }));
  return html`
    <div class="section-h">Bölümler</div>
    <div class="tiles">
      <${Tile} k="Bu ay izlenen" v=${epsIn(ms.getTime(), me.getTime()) + ' bölüm'} />
      <${Tile} k=${yr + ' izlenen'} v=${epsIn(y0, y1) + ' bölüm'} />
      <${Tile} k=${yr + ' biten dizi'} v=${yDone.length} cls=${yDone.length ? 'income' : ''} />
    </div>
    ${months.some((m) => m.value) && html`<${BarChart} data=${months} fmt=${(v) => v + ' bölüm'} label=${yr + ' · ay ay izlenen bölüm'} />`}
    ${Object.keys(plat).length > 0 && html`<div class="section-h">Platformlar <span class="right muted">${yr}</span></div><${HBars} rows=${top(plat)} fmt=${(v) => v + ' bölüm'} />`}
    ${Object.keys(bySeries).length > 1 && html`<div class="section-h">En çok izlediğim diziler <span class="right muted">${yr}</span></div><${HBars} rows=${top(bySeries).slice(0, 8)} fmt=${(v) => v + ' bölüm'} />`}
    ${yDone.length > 0 && html`<div class="section-h"><span>${yr} yılında bitirdiklerim</span><span class="right muted">${yDone.length}</span></div>
      <div class="group">${yDone.sort((a, b) => b.finishedAt - a.finishedAt).map((b) => html`<${ItemRow} it=${b} />`)}</div>`}
  `;
}

// ---------- Sağlık ölçümleri ----------
/** Zamana göre çizgi grafik: noktaya dokununca tarih ve değer. bands: [alt, üst] normal aralığı (soluk şerit). */
function LineChart({ points, fmt, title, color = 'var(--accent)', band, dotColor }) {
  const [sel, setSel] = useState(null);
  const W = 340, H = 170, L = 30, R = 8, T = 12, B = 20;
  const vs = points.map((p) => p.v);
  let lo = Math.min(...vs, ...(band ? [band[0]] : [])), hi = Math.max(...vs, ...(band ? [band[1]] : []));
  const pad = (hi - lo) * 0.12 || Math.max(1, Math.abs(hi) * 0.02); lo -= pad; hi += pad;
  const t0 = points[0].t, t1 = points[points.length - 1].t, span = t1 - t0 || 1;
  const x = (t) => (points.length === 1 ? (L + W - R) / 2 : L + ((t - t0) / span) * (W - L - R));
  const y = (v) => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
  const d = points.map((p, i) => (i ? 'L' : 'M') + x(p.t).toFixed(1) + ',' + y(p.v).toFixed(1)).join(' ');
  const pick = sel !== null && points[sel], last = points[points.length - 1];
  const dShort = (t) => { const q = new Date(t); return `${q.getDate()} ${MONTHS_SHORT[q.getMonth()]}${q.getFullYear() !== new Date().getFullYear() ? " '" + String(q.getFullYear()).slice(2) : ''}`; };
  const ticks = [lo + pad, (lo + hi) / 2, hi - pad];
  // v0.79 (Ahmet): 2 yıldan uzun aralıkta altta yıllar (en çok 6 etiket; adım 1, 2, 5, 10…).
  let yrs = null;
  if (span > 2 * 365.25 * 864e5) {
    const y0 = new Date(t0).getFullYear() + 1, y1 = new Date(t1).getFullYear(), n = y1 - y0 + 1;
    const step = [1, 2, 5, 10, 20, 25, 50].find((k) => Math.ceil(n / k) <= 6) || 100;
    yrs = []; for (let yy = Math.ceil(y0 / step) * step; yy <= y1; yy += step) yrs.push(yy);
    if (!yrs.length) yrs = null;
  }
  return html`<div class="chart">
    <div class="chart-h"><span>${pick ? F.shortDate(pick.t) : title}</span><b class="num">${fmt((pick || last).v)}</b></div>
    <svg viewBox=${`0 0 ${W} ${H}`} role="img" aria-label=${title} onMouseLeave=${() => setSel(null)}>
      ${band && html`<rect x=${L} y=${y(band[1])} width=${W - L - R} height=${Math.max(0, y(band[0]) - y(band[1]))} class="band" />`}
      ${ticks.map((v) => html`<g><line x1=${L} x2=${W - R} y1=${y(v)} y2=${y(v)} class="grid-soft" /><text x=${L - 4} y=${y(v) + 3.5} class="tick" text-anchor="end">${F.num(Math.round(v * 10) / 10)}</text></g>`)}
      <line x1=${L} x2=${W - R} y1=${H - B} y2=${H - B} class="axis" />
      ${points.length > 1 && html`<path d=${d} fill="none" stroke=${color} stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" />`}
      ${points.map((p, i) => html`<g><circle cx=${x(p.t)} cy=${y(p.v)} r=${sel === i ? 5 : points.length > 40 ? 2 : 3.2} fill=${(dotColor && dotColor(p)) || color} />
        <circle cx=${x(p.t)} cy=${y(p.v)} r="13" fill="transparent" onClick=${() => setSel(sel === i ? null : i)} onMouseEnter=${() => setSel(i)} /></g>`)}
      ${yrs ? yrs.map((yy) => { const xx = x(new Date(yy, 0, 1).getTime()); return html`<g><line x1=${xx} x2=${xx} y1=${T} y2=${H - B} class="grid-soft" /><text x=${xx} y=${H - 5} class="tick" text-anchor="middle">${yy}</text></g>`; }) : html`
      <text x=${L} y=${H - 5} class="tick">${dShort(t0)}</text>
      ${points.length > 1 && html`<text x=${W - R} y=${H - 5} class="tick" text-anchor="end">${dShort(t1)}</text>`}`}
    </svg>
  </div>`;
}

const HEALTH = [
  ['weight', '⚖️ Kilo', (v) => F.num(v) + ' kg', '#0f766e'],
  ['bmi', '📐 Vücut kitle endeksi', (v) => F.num(v), '#7c3aed', [18.5, 25]],
  ['height', '📏 Boy', (v) => F.num(v) + ' cm', '#2563eb'],
  ['temp', '🌡️ Ateş', (v) => F.num(v) + ' °C', '#dc2626', [36, 37.5]],
  ['spo2', '🫁 SpO₂', (v) => '%' + F.num(v), '#0284c7', [95, 100]],
  ['pulse', '❤️ Nabız', (v) => F.num(v) + ' atım/dk', '#db2777', [60, 100]],
  ['sys', '🩸 Büyük tansiyon', (v) => F.num(v) + ' mmHg', '#b45309', [90, 120]],
  ['dia', '🩸 Küçük tansiyon', (v) => F.num(v) + ' mmHg', '#a16207', [60, 80]],
];
function HealthStats() {
  useStore();
  const [range, setRange] = useState('all');
  const all = Store.list('activities').filter((a) => a.typeId === 'measure' && a.start <= Date.now() && a.values).sort((a, b) => a.start - b.start);
  const from = range === '3m' ? addMonths(new Date(), -3).getTime() : range === '1y' ? addMonths(new Date(), -12).getTime() : 0;
  // VKİ: her kilo ölçümünde o günkü, yoksa bilinen son boy kullanılır.
  let h = (all.find((a) => a.values.height > 0) || { values: {} }).values.height || null;
  const series = Object.fromEntries(HEALTH.map((x) => [x[0], []]));
  for (const a of all) {
    if (a.values.height > 0) h = a.values.height;
    for (const [k] of HEALTH) if (k !== 'bmi' && typeof a.values[k] === 'number') series[k].push({ t: a.start, v: a.values[k], id: a.id });
    const b = bmiOf(a.values.weight, h); if (b) series.bmi.push({ t: a.start, v: b, id: a.id });
  }
  const lastB = series.bmi[series.bmi.length - 1];
  const shown = HEALTH.filter(([k]) => series[k].length > 0 && !(k === 'height' && new Set(series.height.map((p) => p.v)).size < 2));
  if (!all.length) return html`<${Empty} title="Henüz ölçüm yok">+ ile “Sağlık ölçümü” ekle: kilo, boy, ateş, SpO₂, nabız, tansiyon.<//>`;
  return html`
    <div class="chips" style=${{ marginTop: '12px' }}>${[['3m', 'Son 3 ay'], ['1y', 'Son 1 yıl'], ['all', 'Tümü']].map(([k, l]) => html`<button class=${'chip' + (range === k ? ' on' : '')} onClick=${() => setRange(k)}>${l}</button>`)}</div>
    ${lastB && html`<div class="tiles" style=${{ marginTop: '12px' }}>
      <${Tile} k="Kilo" v=${F.num(series.weight[series.weight.length - 1].v) + ' kg'} />
      <${Tile} k="Boy" v=${h ? F.num(h) + ' cm' : '–'} />
      <${Tile} k="VKİ" v=${html`${F.num(lastB.v)} <small class="muted">${bmiLabel(lastB.v)}</small>`} />
    </div>`}
    ${shown.map(([k, label, fmt, color, band]) => {
      const pts = series[k].filter((p) => p.t >= from);
      const allP = series[k], last = allP[allP.length - 1];
      if (!pts.length) return html`<div class="section-h">${label}</div><div class="group"><div class="row muted">Bu aralıkta ölçüm yok. Son ölçüm: ${fmt(last.v)} (${F.shortDate(last.t)})</div></div>`;
      const vs = pts.map((p) => p.v), diff = Math.round((pts[pts.length - 1].v - pts[0].v) * 10) / 10;
      const avg = Math.round((vs.reduce((t, v) => t + v, 0) / vs.length) * 10) / 10;
      return html`<div class="section-h"><span>${label}</span><span class="right muted">${pts.length} ölçüm</span></div>
        <div class="tiles">
          <${Tile} k="Son" v=${fmt(last.v)} />
          <${Tile} k="En düşük / yüksek" v=${F.num(Math.min(...vs)) + ' / ' + F.num(Math.max(...vs))} />
          <${Tile} k=${k === 'weight' ? 'Değişim' : 'Ortalama'} v=${k === 'weight' ? (pts.length > 1 ? (diff > 0 ? '+' : diff < 0 ? '−' : '') + F.num(Math.abs(diff)) + ' kg' : '–') : fmt(avg)} />
        </div>
        <${LineChart} points=${pts} fmt=${fmt} title=${label.replace(/^\S+ /, '') + ' · son ölçüm'} color=${color} band=${band} />
        ${band && html`<p class="note">Soluk şerit yetişkinler için genel kabul gören aralık: ${F.num(band[0])}–${F.num(band[1])}. Bilgi amaçlıdır, değerlendirmeyi doktorun yapar.</p>`}`;
    })}
    <div class="section-h"><span>Ölçümler</span><span class="right muted">${all.length}</span></div>
    <div class="group">${[...all].reverse().slice(0, 40).map((a) => html`<${ActivityRow} a=${a} showDate=${true} />`)}</div>
  `;
}

// ---------- Tahliller (v0.49, Ahmet) ----------
/** Hastane ziyaretlerindeki tahlil sonuçları: iki tahlili yan yana karşılaştırma (fark), her değerin grafiği ve tablosu. */
const labDiff = (a, b) => { if (a == null || b == null) return ''; const d = Math.round((b - a) * 100) / 100; return d === 0 ? '=' : (d > 0 ? '▲ +' : '▼ −') + F.num(Math.abs(d)); };
/** v0.49.3: tahlilin tarihi (Tahlil tarihi girildiyse o, yoksa ziyaret günü). */
const labTime = (a) => a.values.labDate || a.start;
// v0.80 (Ahmet): aynı addaki değerin geçmişle kıyası: özet tablo (son/önceki/değişim/eğilim/durum), referans çubuğu, eğilim cümlesi.
const LAB_GROUPS = [['Kan sayımı', 'Hemoglobin (HGB)'], ['Şeker', 'Glukoz (açlık kan şekeri)'], ['Kolesterol', 'Kolesterol (total)'], ['Karaciğer, kas, pankreas', 'ALT'], ['Böbrek', 'Kreatinin'],
  ['Elektrolitler', 'Sodyum'], ['Demir, vitaminler', 'Demir'], ['Tiroit', 'TSH'], ['Diğer', 'CRP']];
const LAB_ALIAS = { Folat: 'folik asit folat', 'B12 vitamini': 'kobalamin', 'D vitamini (25-OH)': 'd vitamini', 'Glukoz (açlık kan şekeri)': 'şeker', 'Trigliserit': 'trigliserid', 'Sedimantasyon': 'sedim' };
const labGroupOf = (() => { const m = {}; let g = 'Diğer'; for (const [n] of LAB_TESTS) { const x = LAB_GROUPS.find((y) => y[1] === n); if (x) g = x[0]; m[n] = g; } return (n) => m[n] || 'Diğer'; })();
const labOrder = (n) => { const i = LAB_TESTS.findIndex((x) => x[0] === n); return i < 0 ? 999 : i; };
/** Son (en çok 3) sonucun doğrusal eğilimi: 1 artıyor, -1 azalıyor, 0 sabit; ölçek referans aralığı (yoksa ortalama). */
function labTrend(vs, lo, hi) {
  if (vs.length < 2) return null;
  const q = vs.slice(-3), n = q.length, mx = (n - 1) / 2, my = q.reduce((t, v) => t + v, 0) / n;
  let num = 0, den = 0; q.forEach((v, i) => { num += (i - mx) * (v - my); den += (i - mx) ** 2; });
  const ch = (num / den) * (n - 1), sc = lo != null && hi != null && hi > lo ? hi - lo : Math.abs(my) || 1;
  return Math.abs(ch / sc) < 0.05 ? 0 : ch > 0 ? 1 : -1;
}
const LAB_TR = { 1: ['↗', 'Artıyor'], '-1': ['↘', 'Azalıyor'], 0: ['→', 'Sabit'] };
const labPct = (a, b) => (a ? (b - a) / Math.abs(a) * 100 : null);
const pctTxt = (x) => (x == null || !isFinite(x) ? '' : (x > 0 ? '+%' : x < 0 ? '−%' : '%') + F.num(Math.round(Math.abs(x))));
/** Son sonucun referans aralığındaki yeri (yeşil şerit = aralık). */
function LabBar({ v, lo, hi }) {
  if (v == null || lo == null || hi == null || !(hi > lo)) return null;
  const w = hi - lo, a = lo - w * 0.5, b = hi + w * 0.5, X = (t) => 2 + (Math.min(b, Math.max(a, t)) - a) / (b - a) * 60, out = v < lo || v > hi;
  return html`<svg class="labbar" width="64" height="10" viewBox="0 0 64 10" aria-hidden="true"><rect x="2" y="3.5" width="60" height="3" rx="1.5" class="lb-bg" /><rect x=${X(lo)} y="3" width=${X(hi) - X(lo)} height="4" rx="2" class="lb-ok" /><circle cx=${X(v)} cy="5" r="3.6" class=${out ? 'lb-out' : 'lb-in'} /></svg>`;
}

function LabStats() {
  useStore();
  const tests = Store.list('activities').filter((a) => a.start <= Date.now() && !a.approx && a.values && Array.isArray(a.values.labs) && a.values.labs.some((r) => r && r.n)).sort((a, b) => labTime(a) - labTime(b));
  const [ia, setA] = useState(null), [ib, setB] = useState(null), [sel, setSel] = useState(null);
  const [q, setQ] = useState(''), [grp, setGrp] = useState(''), [rng, setRng] = useState('all');
  if (!tests.length) return html`<${Empty} title="Henüz tahlil yok">+ › Hastane ziyareti › Neler yapıldı: Tahlil. Sonuçları o kayda girersin.<//>`;
  const names = [];
  for (const a of tests) for (const r of a.values.labs) if (r && r.n && !names.includes(r.n)) names.push(r.n);
  const lastOf = (n, k) => { for (const a of [...tests].reverse()) { const r = a.values.labs.find((x) => x.n === n); if (r && r[k] != null && r[k] !== '') return r[k]; } return k === 'u' ? '' : null; };
  const row = (a, n) => a && a.values.labs.find((x) => x.n === n);
  const val = (a, n) => { const r = row(a, n); return r && r.v != null ? r.v : null; };
  const cell = (a, n) => { const r = row(a, n), v = val(a, n); if (v == null) return '–'; const fl = labFlag({ ...r, lo: r.lo ?? lastOf(n, 'lo'), hi: r.hi ?? lastOf(n, 'hi') }); return html`<span class=${fl ? 'lab-out' : ''}>${F.num(v)}${fl ? ' ' + fl : ''}</span>`; };
  const refTxt = (n) => { const lo = lastOf(n, 'lo'), hi = lastOf(n, 'hi'); return lo != null || hi != null ? (lo != null ? F.num(lo) : '') + '–' + (hi != null ? F.num(hi) : '') : ''; };
  const lbl = (a) => F.shortDate(labTime(a)) + (a.values.inst ? ' · ' + a.values.inst : '');
  const A = tests[ia ?? Math.max(0, tests.length - 2)], B = tests[ib ?? tests.length - 1];
  const cmpNames = names.filter((n) => val(A, n) != null || val(B, n) != null);
  const cur = names.includes(sel) ? sel : names[0];
  const ptsAll = tests.filter((a) => val(a, cur) != null).map((a) => ({ t: labTime(a), v: val(a, cur), id: a.id }));
  const u = lastOf(cur, 'u'), fmt = (v) => F.num(v) + (u ? ' ' + u : '');
  const lo = lastOf(cur, 'lo'), hi = lastOf(cur, 'hi'), band = lo != null && hi != null ? [lo, hi] : null;
  // v0.80: grafik dönemi (Tümü / Son 5 yıl / Son 1 yıl), yalnız sonuçlar 1 yıldan uzun aralıktaysa seçilir.
  const longSpan = ptsAll.length > 1 && ptsAll[ptsAll.length - 1].t - ptsAll[0].t > 365 * 864e5;
  const rFrom = !longSpan || rng === 'all' ? 0 : addMonths(new Date(), rng === '5y' ? -60 : -12).getTime();
  const pts = ptsAll.filter((p) => p.t >= rFrom).length ? ptsAll.filter((p) => p.t >= rFrom) : ptsAll;
  const outOf = (v, l, h) => (h != null && v > h ? 1 : l != null && v < l ? -1 : 0);
  // v0.80: özet tablo satırları
  const sumRows = names.map((n) => {
    const vs = tests.map((a) => val(a, n)).filter((v) => v != null), l = lastOf(n, 'lo'), h = lastOf(n, 'hi');
    const last = vs.length ? vs[vs.length - 1] : null, prev = vs.length > 1 ? vs[vs.length - 2] : null;
    return { n, vs, last, prev, l, h, g: labGroupOf(n), st: last == null ? 0 : outOf(last, l, h), tr: labTrend(vs, l, h) };
  }).sort((x, y) => labOrder(x.n) - labOrder(y.n));
  const ql = q.trim().toLocaleLowerCase('tr');
  const shown = sumRows.filter((r) => (!ql || (r.n + ' ' + (LAB_ALIAS[r.n] || '')).toLocaleLowerCase('tr').includes(ql)) && (!grp || (grp === 'out' ? r.st : r.g === grp)));
  const groups = [...new Set(sumRows.map((r) => r.g))], nOut = sumRows.filter((r) => r.st).length;
  const pick = (n) => { setSel(n); setTimeout(() => { const e = document.getElementById('lab-chart'); if (e && e.scrollIntoView) e.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 50); };
  const stTxt = (st) => (st > 0 ? 'Yüksek' : st < 0 ? 'Düşük' : '');
  // v0.80: seçili değerin özeti ve eğilim cümlesi
  const cv = ptsAll.map((p) => p.v), cTr = labTrend(cv, lo, hi), cLast = cv[cv.length - 1], cSt = cLast == null ? 0 : outOf(cLast, lo, hi);
  const nOutCur = cv.filter((v) => outOf(v, lo, hi)).length;
  const trendLine = cv.length > 1 && [
    'Eğilim (son ' + Math.min(3, cv.length) + ' sonuç): ' + LAB_TR[cTr][0] + ' ' + LAB_TR[cTr][1].toLocaleLowerCase('tr') + '.',
    'İlk sonuçtan (' + F.shortDate(ptsAll[0].t) + ') bu yana ' + labDiff(cv[0], cLast).replace(/^[▲▼] /, '') + (pctTxt(labPct(cv[0], cLast)) ? ' (' + pctTxt(labPct(cv[0], cLast)) + ')' : '') + '.',
    cSt && cTr ? (cSt === -cTr ? 'Referans aralığına yaklaşıyor.' : 'Referans aralığından uzaklaşıyor.') : '',
  ].filter(Boolean).join(' ');
  return html`
    <div class="tiles" style=${{ marginTop: '12px' }}><${Tile} k="Tahlil" v=${tests.length} /><${Tile} k="Değer" v=${names.length} /><${Tile} k="Son tahlil" v=${F.shortDate(labTime(tests[tests.length - 1]))} /></div>
    <div class="section-h"><span>Değerlerin özeti</span><span class="right muted">${shown.length}</span></div>
    <div class="group"><div class="field"><label for="lab-q">Ara</label><div class="ctl"><input class="in" id="lab-q" value=${q} placeholder="ör. folik asit, D vitamini" autocomplete="off" onInput=${(e) => setQ(e.target.value)} /></div></div></div>
    <div class="chips" id="lab-groups" style=${{ marginTop: '8px' }}><button class=${'chip' + (!grp ? ' on' : '')} onClick=${() => setGrp('')}>Hepsi</button>
      ${nOut > 0 && html`<button class=${'chip' + (grp === 'out' ? ' on' : '')} onClick=${() => setGrp(grp === 'out' ? '' : 'out')}>Referans dışı · ${nOut}</button>`}
      ${groups.length > 1 && groups.map((g) => html`<button class=${'chip' + (grp === g ? ' on' : '')} onClick=${() => setGrp(grp === g ? '' : g)}>${g}</button>`)}</div>
    <div class="group"><table class="ltab labsum" id="lab-sum"><thead><tr><th>Değer</th><th>Son</th><th>Değişim</th><th>Eğilim</th></tr></thead>
      <tbody>${shown.map((r, i) => html`${!grp && !ql && (i === 0 || shown[i - 1].g !== r.g) && groups.length > 1 ? html`<tr class="lab-grp"><td colspan="4">${r.g}</td></tr>` : null}
        <tr class=${'tap' + (cur === r.n ? ' on' : '')} onClick=${() => pick(r.n)}><td>${r.n}<br/><${LabBar} v=${r.last} lo=${r.l} hi=${r.h} /> <small class="muted">${[stTxt(r.st), r.vs.length > 1 ? r.vs.length + ' sonuç' : null].filter(Boolean).join(' · ')}</small></td>
          <td class="num">${r.last == null ? '–' : html`<span class=${r.st ? 'lab-out' : ''}>${F.num(r.last)}${r.st > 0 ? ' ↑' : r.st < 0 ? ' ↓' : ''}</span>`}${r.prev != null && html`<br/><small class="muted">önce ${F.num(r.prev)}</small>`}</td>
          <td class="num">${r.prev != null ? html`${labDiff(r.prev, r.last)}<br/><small class="muted">${pctTxt(labPct(r.prev, r.last))}</small>` : '–'}</td>
          <td class="num">${r.tr == null ? '–' : html`<span title=${LAB_TR[r.tr][1]}>${LAB_TR[r.tr][0]}</span>`}</td></tr>`)}</tbody></table></div>
    <p class="note">Satıra dokununca o değerin grafiği ve geçmişi açılır. Çubukta yeşil kısım referans aralığı, nokta son sonuç.</p>
    ${tests.length > 1 && html`<div class="section-h">İki tahlili karşılaştır</div>
      <div class="group"><div class="field"><label for="lab-a">Önceki</label><div class="ctl"><select class="in" id="lab-a" value=${String(tests.indexOf(A))} onChange=${(e) => setA(Number(e.target.value))}>${tests.map((a, i) => html`<option value=${String(i)}>${lbl(a)}</option>`)}</select></div></div>
        <div class="field"><label for="lab-b">Sonraki</label><div class="ctl"><select class="in" id="lab-b" value=${String(tests.indexOf(B))} onChange=${(e) => setB(Number(e.target.value))}>${tests.map((a, i) => html`<option value=${String(i)}>${lbl(a)}</option>`)}</select></div></div></div>
      <div class="group"><table class="ltab" id="lab-cmp"><thead><tr><th>Değer</th><th>${F.shortDate(labTime(A))}</th><th>${F.shortDate(labTime(B))}</th><th>Fark</th></tr></thead>
        <tbody>${cmpNames.map((n) => html`<tr><td>${n}<br/><small class="muted">${[lastOf(n, 'u'), refTxt(n) && 'ref. ' + refTxt(n)].filter(Boolean).join(' · ')}</small></td><td class="num">${cell(A, n)}</td><td class="num">${cell(B, n)}</td><td class="num">${labDiff(val(A, n), val(B, n))}</td></tr>`)}</tbody></table></div>`}
    <div class="section-h">Değerler</div>
    <div class="chips" id="lab-names" style=${{ flexWrap: 'wrap' }}>${names.map((n) => html`<button class=${'chip' + (cur === n ? ' on' : '')} onClick=${() => setSel(n)}>${n}</button>`)}</div>
    <div id="lab-chart"></div>
    ${ptsAll.length > 0 && html`<div class="tiles" id="lab-cur-tiles" style=${{ marginTop: '10px' }}><${Tile} k="Son sonuç" v=${html`<span class=${cSt ? 'lab-out' : ''}>${F.num(cLast)}${cSt > 0 ? ' ↑' : cSt < 0 ? ' ↓' : ''}</span>`} />
      <${Tile} k="En düşük / yüksek" v=${F.num(Math.min(...cv)) + ' / ' + F.num(Math.max(...cv))} /><${Tile} k=${band ? 'Referans dışı' : 'Sonuç'} v=${band ? nOutCur + ' / ' + cv.length : cv.length} /></div>`}
    ${trendLine && html`<p class="note" id="lab-trend">${trendLine}</p>`}
    ${longSpan && html`<div class="chips" id="lab-range" style=${{ marginTop: '8px' }}>${[['all', 'Tümü'], ['5y', 'Son 5 yıl'], ['1y', 'Son 1 yıl']].map(([k, t]) => html`<button class=${'chip' + (rng === k ? ' on' : '')} onClick=${() => setRng(k)}>${t}</button>`)}</div>`}
    ${pts.length ? html`<${LineChart} points=${pts} fmt=${fmt} title=${cur + ' · son sonuç'} color="#e11d48" band=${band} dotColor=${(p) => (outOf(p.v, lo, hi) ? '#dc2626' : band ? '#16a34a' : null)} />
      ${refTxt(cur) && html`<p class="note">Referans aralığı (senin girdiğin): ${refTxt(cur)}${u ? ' ' + u : ''}${band ? '. Soluk şerit bu aralık.' : ''}</p>`}
      <div class="group"><table class="ltab" id="lab-hist"><thead><tr><th>Tarih</th><th>Sonuç</th><th>Önceki tahlile göre</th></tr></thead>
        <tbody>${[...ptsAll].reverse().map((p, i, arr) => html`<tr><td>${F.shortDate(p.t)}</td><td class="num">${cell(tests.find((a) => a.id === p.id), cur)}${u ? ' ' + u : ''}</td><td class="num">${arr[i + 1] ? html`${labDiff(arr[i + 1].v, p.v)}${pctTxt(labPct(arr[i + 1].v, p.v)) && html`<br/><small class="muted">${pctTxt(labPct(arr[i + 1].v, p.v))}</small>`}` : '–'}</td></tr>`)}</tbody></table></div>`
      : html`<div class="group"><div class="row muted">${cur} için henüz sonuç girilmedi.</div></div>`}
    <div class="section-h"><span>Tahliller</span><span class="right muted">${tests.length}</span></div>
    <div class="group">${[...tests].reverse().map((a) => html`<${ActivityRow} a=${a} showDate=${true} />`)}</div>
  `;
}

// ---------- v0.80 (Ahmet): hastane başvuru istatistikleri: aylık/yıllık başvuru, yazılan ilaç, tahlil; en çok kurum/branş/hekim ----------
function HospitalStats() {
  useStore();
  const [what, setWhat] = useState('visit');
  const all = Store.list('activities').filter((a) => a.typeId === 'hospital' && !a.approx && a.start <= Date.now()).sort((a, b) => b.start - a.start);
  if (!all.length) return null;
  const yr = new Date().getFullYear(), y0 = new Date(yr, 0, 1).getTime();
  const drugsOf = (a) => (Array.isArray(a.values && a.values.drugs) ? a.values.drugs.filter(Boolean) : []);
  const labsOf = (a) => Array.isArray(a.values && a.values.labs) && a.values.labs.some((r) => r && r.n);
  const inst = (a) => { const v = a.values || {}; if (v.inst && String(v.inst).trim()) return String(v.inst).trim(); const p = a.placeId && Store.get('places', a.placeId); return p && p.id !== homeId() ? p.name : null; };
  const drugEv = all.flatMap((a) => drugsOf(a).map(() => ({ start: a.start })));
  const labEv = all.filter(labsOf).map((a) => ({ start: labTime(a) }));
  const ago = (t) => { const d = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 86400e3); return d <= 0 ? 'bugün' : d + ' gün önce'; };
  const topOf = (f) => evCount(all, f)[0];
  const tops = [['En çok gidilen kurum', topOf((v, a) => inst(a))], ['En çok gidilen branş', topOf((v) => v.branch)], ['En çok gidilen hekim', topOf((v) => v.doctor)], ['En sık tanı', topOf((v) => v.diag)]].filter((x) => x[1]);
  const done = evCount(all, (v) => (Array.isArray(v.done) ? v.done : v.done ? [v.done] : []));
  const drugN = evCount(all, (v) => (Array.isArray(v.drugs) ? v.drugs.map((x) => String(x).trim()) : [])).slice(0, 8);
  const ys = [...new Set(all.map((a) => new Date(a.start).getFullYear()))].sort((a, b) => b - a);
  const yRow = (y) => { const l = all.filter((a) => new Date(a.start).getFullYear() === y); return [y, l.length, l.reduce((t, a) => t + drugsOf(a).length, 0), l.filter(labsOf).length, l.reduce((t, a) => t + actSpent(a), 0)]; };
  const W = { visit: [all, 'başvuru', ['hastane harcaması', 'hastaneye başvuru'], ['Başvuru sayısı', 'Harcama']], drug: [drugEv, 'ilaç', ['', 'yazılan ilaç'], ['İlaç sayısı', null]], lab: [labEv, 'tahlil', ['', 'tahlil'], ['Tahlil sayısı', null]] }[what];
  const head = html`<div class="chips" id="hs-kind">${[['visit', 'Başvuru'], ['drug', 'Yazılan ilaç'], ['lab', 'Tahlil']].map(([k, l]) => html`<button class=${'chip' + (what === k ? ' on' : '')} onClick=${() => setWhat(k)}>${l}</button>`)}</div>`;
  return html`<div id="hs-stats">
    <div class="section-h">Başvurular</div>
    <div class="tiles"><${Tile} k="Toplam başvuru" v=${all.length} /><${Tile} k=${String(yr)} v=${all.filter((a) => a.start >= y0).length + ' başvuru'} /><${Tile} k="Son başvuru" v=${ago(all[0].start)} /></div>
    <div class="tiles" style=${{ marginTop: '8px' }}><${Tile} k="Yazılan ilaç" v=${drugEv.length} /><${Tile} k=${yr + ' ilaç'} v=${drugEv.filter((x) => x.start >= y0).length} /><${Tile} k="Tahlil" v=${labEv.length} /></div>
    ${tops.length > 0 && html`<div class="group" id="hs-tops" style=${{ marginTop: '10px' }}>${tops.map(([k, r]) => html`<div class="row"><div class="main"><div class="sub">${k}</div><div class="title">${r.name}</div></div><span class="muted">${r.value} kez</span></div>`)}</div>`}
    <${TheatreCount} key=${what} all=${W[0]} u=${W[1]} w=${W[2]} whatL=${W[3]} idp="hs" defUnit="year" head=${head} />
    ${ys.length > 0 && html`<div class="section-h">Yıl yıl</div><div class="group"><table class="ltab" id="hs-years"><thead><tr><th>Yıl</th><th>Başvuru</th><th>İlaç</th><th>Tahlil</th><th>Harcama</th></tr></thead>
      <tbody>${ys.map(yRow).map(([y, n, d, l, m]) => html`<tr><td>${y}</td><td class="num">${n}</td><td class="num">${d}</td><td class="num">${l}</td><td class="num">${m ? F.money(m) : '–'}</td></tr>`)}</tbody></table></div>`}
    ${done.length > 0 && html`<div class="section-h">Ne yapıldı</div><${HBars} rows=${done.slice(0, 9)} fmt=${(x) => x + ' kez'} />`}
    ${drugN.length > 0 && html`<div class="section-h">En sık yazılan ilaçlar</div><${HBars} rows=${drugN} fmt=${(x) => x + ' kez'} />`}
  </div>`;
}

// ---------- Görüntüleme (v0.49.5), Tedavi / işlem (v0.49.6) ----------
function ImagingStats({ fid = 'imgs' }) {
  useStore();
  const c = LIST_CFG[fid];
  const [kind, setKind] = useState(null);
  const all = [];
  for (const a of Store.list('activities')) if (a.values && Array.isArray(a.values[fid]) && !a.approx && a.start <= Date.now()) for (const r of a.values[fid]) if (r && (r.k || r.area || r.days != null || r.dose != null)) all.push({ ...r, t: r.date || a.start, a });
  all.sort((x, y) => y.t - x.t);
  if (!all.length) return html`<${Empty} title=${'Henüz ' + c.title.toLocaleLowerCase('tr') + ' yok'}>+ › Hastane ziyareti › Neler yapıldı: ${c.title}.<//>`;
  const kinds = {}; for (const r of all) kinds[r.k || 'Diğer'] = (kinds[r.k || 'Diğer'] || 0) + 1;
  const list = kind ? all.filter((r) => (r.k || 'Diğer') === kind) : all;
  return html`
    <div class="tiles" style=${{ marginTop: '12px' }}><${Tile} k=${c.Word} v=${all.length} />${c.res ? html`<${Tile} k="Anormal" v=${all.filter((r) => r.res === 'Anormal').length} />` : c.days ? html`<${Tile} k="Toplam gün" v=${all.reduce((t, r) => t + (r.days || 0), 0)} />` : html`<${Tile} k="Tür" v=${Object.keys(kinds).length} />`}<${Tile} k=${'Son ' + c.word} v=${F.shortDate(all[0].t)} /></div>
    <div class="section-h">Türler</div>
    <div class="chips" id=${c.pre + '-kinds'} style=${{ flexWrap: 'wrap' }}><button class=${'chip' + (!kind ? ' on' : '')} onClick=${() => setKind(null)}>Hepsi</button>${Object.entries(kinds).sort((a, b) => b[1] - a[1]).map(([k, n]) => html`<button class=${'chip' + (kind === k ? ' on' : '')} onClick=${() => setKind(k)}>${k} · ${n}</button>`)}</div>
    <div class="section-h"><span>${c.plural}</span><span class="right muted">${list.length}</span></div>
    <div class="group" id=${c.pre + '-list'}>${list.map((r) => html`<button class="row tap" onClick=${() => Nav.push(ActivityDetail, { id: r.a.id })}>
      <span class="badge sm" style=${{ '--c': c.color }}>${c.emoji}</span><div class="main"><div class="title">${[r.k || c.Word, r.area && '(' + r.area + ')', r.dose && '· ' + r.dose + '. doz', r.days && '· ' + r.days + ' gün'].filter(Boolean).join(' ')}${r.res && html` · <span class=${r.res === 'Anormal' ? 'lab-out' : 'muted'}>${r.res}</span>`}</div>
      <div class="sub">${[F.shortDate(r.t), r.a.values.inst, r.a.values.branch, r.note].filter(Boolean).join(' · ')}</div></div><span class="chev"><${Icon} name="right" size=${18} /></span></button>`)}</div>
  `;
}

// ---------- Reçetedeki ilaçlar (v0.49.9) ----------
function DrugStats() {
  useStore();
  const by = {};
  for (const a of Store.list('activities')) if (a.values && Array.isArray(a.values.drugs) && !a.approx && a.start <= Date.now()) for (const n of a.values.drugs) if (n) {
    const k = String(n).trim(); (by[k] = by[k] || []).push(a);
  }
  const rows = Object.entries(by).map(([n, l]) => [n, l.sort((x, y) => y.start - x.start)]).sort((x, y) => y[1][0].start - x[1][0].start);
  if (!rows.length) return html`<${Empty} title="Henüz reçete yok">+ › Hastane ziyareti › Ne yapıldı: Reçete. İlaç adlarını yazarsın.<//>`;
  const visits = new Set(rows.flatMap(([, l]) => l.map((a) => a.id))).size;
  return html`
    <div class="tiles" style=${{ marginTop: '12px' }}><${Tile} k="İlaç" v=${rows.length} /><${Tile} k="Reçete" v=${visits} /><${Tile} k="Son reçete" v=${F.shortDate(rows[0][1][0].start)} /></div>
    <div class="section-h"><span>İlaçlar</span><span class="right muted">son yazılan üstte</span></div>
    <div class="group" id="drug-list">${rows.map(([n, l]) => html`<button class="row tap" onClick=${() => Nav.push(ActivityDetail, { id: l[0].id })}>
      <span class="badge sm" style=${{ '--c': '#db2777' }}>💊</span><div class="main"><div class="title">${n}</div>
      <div class="sub">${[l.length > 1 ? l.length + ' kez yazıldı' : null, 'son: ' + F.shortDate(l[0].start), l[0].values.doctor, l[0].values.diag].filter(Boolean).join(' · ')}</div></div><span class="chev"><${Icon} name="right" size=${18} /></span></button>`)}</div>
  `;
}

// ---------- Alerjiler (v0.49.10, Ahmet): tarihsiz liste, meta/allergies ----------
function AllergyList() {
  useStore();
  const list = (Store.get('meta', 'allergies') || {}).list || [];
  const [n, setN] = useState(''), [note, setNote] = useState('');
  const save = (l) => Store.save('meta', { id: 'allergies', list: l });
  const add = () => { const x = n.trim(); if (!x) return; save([...list, { n: x, note: note.trim() || null }]); setN(''); setNote(''); };
  return html`
    <p class="note" style=${{ marginTop: '12px' }}>Bilinen alerjilerin. Tarih gerekmez; akışa, takvime ve haritaya düşmez.</p>
    ${list.length > 0 && html`<div class="group" id="allergy-list">${list.map((a, i) => html`<div class="row"><span class="badge sm" style=${{ '--c': '#dc2626' }}>⚠️</span>
      <div class="main"><div class="title">${a.n}</div>${a.note && html`<div class="sub">${a.note}</div>`}</div>
      <button class="linkbtn" aria-label=${a.n + ' sil'} onClick=${() => askConfirm(a.n + ' silinsin mi?', 'Sil', () => save(list.filter((_, k) => k !== i)))}>Sil</button></div>`)}</div>`}
    <div class="section-h">Alerji ekle</div>
    <div class="group">
      <div class="field"><label for="allergy-n">Neye</label><div class="ctl"><input class="in" id="allergy-n" value=${n} placeholder="ör. Penisilin, Polen, Fıstık" autocomplete="off" onInput=${(e) => setN(e.target.value)} /></div></div>
      <div class="field"><label for="allergy-note">Tepki</label><div class="ctl"><input class="in" id="allergy-note" value=${note} placeholder="ör. Kaşıntı, nefes darlığı" autocomplete="off" onInput=${(e) => setNote(e.target.value)} /></div></div>
    </div>
    <button class="btn primary" id="allergy-add" style=${{ width: '100%', marginTop: '12px' }} disabled=${!n.trim()} onClick=${add}>Ekle</button>
  `;
}

// ---------- Gardırop ----------
// v0.88 (Ahmet): satın aldığım giysiler, ayakkabılar, giyim aksesuarları: elle eklenen giysiler + kramponlar + alışverişte Giyim kategorisindeki ürünler.
const WEAR_SUB = { 'Ayakkabı': 'Ayakkabı', 'Aksesuar': 'Aksesuar', 'İç Giyim': 'İç giyim / Çorap' };
// v0.88.2 (Ahmet): kategori kategori; dolapta alttan üste: ayakkabı, çorap, alt iç giyim, üst iç giyim, alt giyim, üst giyim, dış giyim (aksesuar en üst rafta).
const WEAR_LAYERS = [['acc', 'Aksesuar', '🧢'], ['outer', 'Dış giyim', '🧥'], ['top', 'Üst giyim', '👕'], ['bottom', 'Alt giyim', '👖'], ['utop', 'Üst iç giyim', '🎽'], ['ubot', 'Alt iç giyim', '🩲'], ['socks', 'Çorap', '🧦'], ['shoes', 'Ayakkabı', '👟']];
const KIND_LAYER = { 'Mont / Ceket': 'outer', 'Takım elbise': 'outer', 'Pantolon': 'bottom', 'Şort': 'bottom', 'Eşofman': 'bottom', 'Atlet / İç tişört': 'utop', 'Boxer / Külot': 'ubot', 'Çorap': 'socks', 'İç giyim / Çorap': 'socks', 'Ayakkabı': 'shoes', 'Aksesuar': 'acc' };
const wearLayer = (k) => KIND_LAYER[k] || WEAR_CAT_LAYER[k] || 'top';
const LAYER_ORDER = Object.fromEntries(WEAR_LAYERS.map((x, i) => [x[0], i]));
// Alışverişteki ürün cinsinden tür tahmini
const WEAR_WORDS = [['çorap', 'Çorap'], ['boxer', 'Boxer / Külot'], ['külot', 'Boxer / Külot'], ['slip', 'Boxer / Külot'], ['atlet', 'Atlet / İç tişört'], ['fanila', 'Atlet / İç tişört'], ['iç tişört', 'Atlet / İç tişört'], ['mont', 'Mont / Ceket'], ['ceket', 'Mont / Ceket'],
  ['kaban', 'Mont / Ceket'], ['yağmurluk', 'Mont / Ceket'], ['pantolon', 'Pantolon'], ['jean', 'Pantolon'], ['şort', 'Şort'], ['eşofman', 'Eşofman'], ['tişört', 'Tişört'], ['gömlek', 'Gömlek'], ['kazak', 'Kazak'], ['hırka', 'Kazak'], ['sweat', 'Sweatshirt'], ['forma', 'Spor forması'],
  ['ayakkabı', 'Ayakkabı'], ['sneaker', 'Ayakkabı'], ['terlik', 'Ayakkabı'], ['çizme', 'Ayakkabı'], ['şapka', 'Aksesuar'], ['bere', 'Aksesuar'], ['kemer', 'Aksesuar'], ['atkı', 'Aksesuar'], ['eldiven', 'Aksesuar']];
const wearGroup = (k) => { const L = wearLayer(k); return L === 'shoes' ? 'shoes' : L === 'acc' ? 'acc' : 'clothes'; };
const wearEmoji = (k) => (!KIND_LAYER[k] && WEAR_CAT_LAYER[k] ? ({ shoes: /terlik|panduf/i.test(k) ? '🩴' : '👟', socks: '🧦', ubot: '🩲', utop: '🎽', bottom: /şort/i.test(k) ? '🩳' : '👖', top: '👕', outer: '🧥', acc: /saat/i.test(k) ? '⌚' : /gözlü/i.test(k) ? '🕶️' : /eldiven/i.test(k) ? '🧤' : /kravat|papyon/i.test(k) ? '👔' : /cüzdan/i.test(k) ? '👛' : /kaşkol/i.test(k) ? '🧣' : '🧢' })[WEAR_CAT_LAYER[k]] : 0) || (k === 'Atlet / İç tişört' ? '🎽' : k === 'Boxer / Külot' ? '🩲' : k === 'Çorap' ? '🧦' : 0) || (k === 'Ayakkabı' ? '👟' : k === 'Pantolon' || k === 'Şort' || k === 'Eşofman' ? '👖' : k === 'Mont / Ceket' ? '🧥' : k === 'Aksesuar' ? '🧢' : k === 'İç giyim / Çorap' ? '🧦' : '👕');
/** Eşyanın fiyatı: kendi alış tutarı, yoksa bağlı alışverişin ürün satırından. */
function itemPrice(i) {
  if (i.buy && i.buy.amount > 0) return i.buy.amount;
  const a = i.buy && i.buy.shopId && Store.get('activities', i.buy.shopId);
  const l = a && a.values && Array.isArray(a.values.products) && a.values.products.find((x) => x.itemId === i.id);
  return l && l.price > 0 ? l.price : 0;
}
/** Satın alma yeri: elle yazılan, yoksa bağlı alışverişin mağazası/sitesi. */
function itemWhere(i) {
  if (i.buy && i.buy.seller) return i.buy.seller;
  const a = i.buy && i.buy.shopId && Store.get('activities', i.buy.shopId);
  return a ? placeOrSite(a) : '';
}
// v0.88.1 (Ahmet: 'renkli, gerçekçi, güzel bir şey'): DOLAP görünümü. Parçalar askıda/rafta, kaydın rengine boyalı.
const WEAR_COLORS = [['açık mavi', '#7cb7f0'], ['lacivert', '#1e3a8a'], ['bordo', '#7f1d1d'], ['haki', '#6b7a3a'], ['kahverengi', '#7c4a1e'], ['kahve', '#7c4a1e'], ['siyah', '#1f2328'], ['beyaz', '#f7f7f2'],
  ['gri', '#9ca3af'], ['füme', '#4b5563'], ['antrasit', '#374151'], ['mavi', '#2563eb'], ['kot', '#3b5b8c'], ['kırmızı', '#dc2626'], ['yeşil', '#16a34a'], ['sarı', '#facc15'], ['turuncu', '#f97316'],
  ['mor', '#7c3aed'], ['pembe', '#ec4899'], ['bej', '#d6c3a0'], ['krem', '#efe4cc'], ['ekru', '#ece3cf'], ['camel', '#c19a6b'], ['vizon', '#a8937c'], ['turkuaz', '#14b8a6'], ['altın', '#d4a017'], ['gümüş', '#c0c0c0']];
function wearColor(c, key) {
  const t = String(c || '').toLocaleLowerCase(TR);
  const m = t && WEAR_COLORS.find(([n]) => t.includes(n));
  if (m) return m[1];
  if (!t) return '#cbd5e1';
  let h = 0; for (const ch of String(key || t)) h = (h * 31 + ch.charCodeAt(0)) % 360; return `hsl(${h} 45% 60%)`;
}
/** Açık renk mi (yazı rengi seçmek için)? */
function lightColor(c) { const m = /^#([0-9a-f]{6})$/i.exec(c); if (!m) return true; const n = parseInt(m[1], 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 150; }
let wearPid = 0;
/** v0.88.3: desen dolgusu (<defs> + fill). */
function wearFill(it) {
  const c = wearColor(it.color, it.title), pt = it.pattern && it.pattern !== 'Düz' ? it.pattern : null;
  if (!pt) return { fill: c, defs: null, c };
  const c2 = it.color2 ? wearColor(it.color2, it.color2) : lightColor(c) ? '#1f2328' : '#f7f7f2', id = 'wp' + ++wearPid;
  const body = pt === 'Yatay çizgili' ? html`<rect width="8" height="8" fill=${c} /><rect width="8" height="3" fill=${c2} />`
    : pt === 'Dikey çizgili' ? html`<rect width="8" height="8" fill=${c} /><rect width="3" height="8" fill=${c2} />`
    : pt === 'Kareli' ? html`<rect width="8" height="8" fill=${c} /><rect width="8" height="3" fill=${c2} opacity=".55" /><rect width="3" height="8" fill=${c2} opacity=".55" />`
    : pt === 'Puantiyeli' ? html`<rect width="8" height="8" fill=${c} /><circle cx="4" cy="4" r="1.6" fill=${c2} />` : null;
  if (pt === 'İki renkli') return { fill: `url(#${id})`, c, defs: html`<defs><linearGradient id=${id} x1="0" y1="0" x2="0" y2="1"><stop offset="0.5" stop-color=${c} /><stop offset="0.5" stop-color=${c2} /></linearGradient></defs>` };
  return { fill: `url(#${id})`, c, defs: html`<defs><pattern id=${id} width="8" height="8" patternUnits="userSpaceOnUse">${body}</pattern></defs>` };
}
const isEmojiLogo = (t) => /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(t || '');
/** Logo ve yazı (göğüste logo, ortada yazı/numara). */
function wearMarks(it, c, at) {
  const ink = it.color2 && (!it.pattern || it.pattern === 'Düz') ? wearColor(it.color2, it.color2) : lightColor(c) ? '#1f2328' : '#ffffff';
  const lg = (it.logo || '').trim(), pr = (it.print || '').trim();
  return html`${lg && html`<text class="wd-logo" x=${at.lx} y=${at.ly} font-size=${isEmojiLogo(lg) ? 9 : 6} font-weight="800" text-anchor="middle" fill=${ink}>${[...lg].slice(0, isEmojiLogo(lg) ? 2 : 6).join('')}</text>`}
    ${pr && at.px && html`<text class="wd-print" x=${at.px} y=${at.py} font-size=${pr.length <= 3 ? 16 : 8} font-weight="800" text-anchor="middle" fill=${ink} stroke=${lightColor(ink) ? 'rgba(0,0,0,.25)' : 'rgba(255,255,255,.25)'} stroke-width=".4">${pr.slice(0, 10)}</text>`}`;
}
const shade = (hex) => (hex.startsWith('#') && ['#1f2328', '#1e3a8a', '#374151', '#4b5563', '#7f1d1d'].includes(hex) ? 'rgba(255,255,255,.18)' : 'rgba(0,0,0,.14)');
// Silüetler (80×110 askı alanında; askı kancası ayrı çizilir)
const WEAR_SHAPE = {
  tee: 'M22 18 L32 12 Q40 18 48 12 L58 18 L72 34 L62 42 L58 38 L58 96 L22 96 L22 38 L18 42 L8 34 Z',
  shirt: 'M24 16 L33 11 L40 22 L47 11 L56 16 L70 40 L70 92 L62 92 L60 46 L58 100 L22 100 L20 46 L18 92 L10 92 L10 40 Z',
  sweater: 'M22 16 L33 11 Q40 17 47 11 L58 16 L70 38 L71 94 L62 94 L59 46 L59 98 L21 98 L21 46 L18 94 L9 94 L10 38 Z',
  coat: 'M22 14 L33 9 L40 20 L47 9 L58 14 L72 40 L72 102 L62 102 L60 48 L61 108 L19 108 L20 48 L18 102 L8 102 L8 40 Z',
  pants: 'M20 16 L60 16 L62 106 L46 106 L40 46 L34 106 L18 106 Z',
  shorts: 'M20 16 L60 16 L63 66 L45 66 L40 40 L35 66 L17 66 Z',
};
const shapeOf = (k) => ({ 'Tişört': 'tee', 'Spor forması': 'tee', 'Gömlek': 'shirt', 'Kazak': 'sweater', 'Sweatshirt': 'sweater', 'Mont / Ceket': 'coat', 'Takım elbise': 'coat', 'Pantolon': 'pants', 'Eşofman': 'pants', 'Şort': 'shorts' }[k] || (() => {
  const t = String(k || '').toLocaleLowerCase(TR); // v0.88.9: Ahmet'in listesindeki türler addan
  return /şort|kısa pijama altı/.test(t) ? 'shorts' : /pantolon|pantalon|pijama altı|eşofman/.test(t) ? 'pants' : /mont|palto|trençkot|takım/.test(t) ? 'coat' : /gömlek/.test(t) ? 'shirt' : /kazak|sweat|hırka|uzun pijama üstü/.test(t) ? 'sweater' : 'tee'; })());
function HangItem({ it, onPick }) {
  const sh = shapeOf(it.kind), F0 = wearFill(it), c = F0.c;
  const at = sh === 'pants' ? { lx: 28, ly: 32 } : sh === 'shorts' ? { lx: 28, ly: 32, px: 40, py: 30 } : { lx: 50, ly: 34, px: 40, py: 66 };
  return html`<button class="wd-hang" title=${it.title} onClick=${() => onPick(it)}>
    <svg viewBox="0 0 80 112" width="62" height="88" aria-hidden="true">
      <path d="M40 2 q5 0 5 5 q0 4 -5 6 L40 14 M18 18 L40 13 L62 18" fill="none" stroke="#6b5a45" stroke-width="2.2" stroke-linecap="round" />
      ${F0.defs}<path d=${WEAR_SHAPE[sh]} fill=${F0.fill} stroke="rgba(0,0,0,.28)" stroke-width="1.2" stroke-linejoin="round" />
      ${sh === 'shirt' || sh === 'coat' ? html`<path d="M40 22 L40 ${sh === 'coat' ? 106 : 98}" stroke=${shade(c)} stroke-width="1.6" />` : ''}
      ${sh === 'pants' || sh === 'shorts' ? html`<path d="M20 22 L60 22" stroke=${shade(c)} stroke-width="2" />` : ''}
      ${wearMarks(it, c, at)}
    </svg><span class="wd-lbl">${it.brand || it.kind}</span></button>`;
}
function ShelfItem({ it, onPick }) {
  const L = wearLayer(it.kind), shoe = L === 'shoes', sock = L === 'socks', F0 = wearFill(it), c = F0.fill;
  return html`<button class="wd-shelf-it" title=${it.title} onClick=${() => onPick(it)}>
    <svg viewBox="0 0 80 44" width="58" height="32" aria-hidden="true">${F0.defs}${shoe
      ? html`<path d="M6 30 Q6 14 16 12 L30 12 Q36 22 52 24 Q72 26 74 34 L74 38 L6 38 Z" fill=${c} stroke="rgba(0,0,0,.3)" stroke-width="1.2" /><path d="M6 36 L74 36" stroke=${it.cleats ? '#111' : '#f1f1f1'} stroke-width="3" />${it.cleats ? html`<path d="M14 40 v3 M28 40 v3 M50 40 v3 M64 40 v3" stroke="#111" stroke-width="2.5" />` : ''}`
      : sock ? html`<path d="M30 4 L46 4 L46 26 Q46 36 36 38 L20 40 Q12 40 12 34 Q12 28 22 27 L30 26 Z" fill=${c} stroke="rgba(0,0,0,.3)" stroke-width="1.2" />`
      : L === 'utop' ? html`<path d="M26 4 L32 4 Q40 12 48 4 L54 4 L56 16 L58 42 L22 42 L24 16 Z" fill=${c} stroke="rgba(0,0,0,.3)" stroke-width="1.2" />`
      : L === 'ubot' ? html`<path d="M14 8 L66 8 L68 20 L66 36 L46 36 L40 24 L34 36 L14 36 L12 20 Z" fill=${c} stroke="rgba(0,0,0,.3)" stroke-width="1.2" /><path d="M14 13 L66 13" stroke=${shade(c)} stroke-width="3" />`
      : html`<path d="M14 32 Q14 8 40 8 Q66 8 66 32 Z" fill=${c} stroke="rgba(0,0,0,.3)" stroke-width="1.2" /><path d="M10 32 L74 32 Q74 38 60 38 L10 38 Z" fill=${c} stroke="rgba(0,0,0,.3)" stroke-width="1.2" />`}${(it.logo || it.print) && wearMarks({ ...it, print: L === 'utop' ? it.print : '' }, F0.c, shoe ? { lx: 44, ly: 30 } : L === 'acc' ? { lx: 40, ly: 26 } : sock ? { lx: 38, ly: 18 } : L === 'utop' ? { lx: 40, ly: 26, px: 40, py: 36 } : { lx: 40, ly: 26 })}
    </svg><span class="wd-lbl">${it.brand || it.kind}</span></button>`;
}
/** Gardırop dolabı (v0.88.2): üstten alta aksesuar rafı, dış giyim / üst giyim / alt giyim askıları, üst iç giyim / alt iç giyim / çorap rafları, en altta ayakkabılar. */
const HANG_LAYERS = new Set(['outer', 'top', 'bottom']);
function WardrobeCloset({ list, onPick }) {
  const secs = WEAR_LAYERS.map(([k, n]) => [k, n, list.filter((i) => wearLayer(i.kind) === k)]).filter((x) => x[2].length);
  return html`<div class="wd-closet" id="wd-closet">${secs.map(([k, n, arr]) => html`<div class="wd-sec" data-layer=${k}><div class="wd-sec-h">${n}</div>${HANG_LAYERS.has(k)
    ? Array.from({ length: Math.ceil(arr.length / 5) }, (_, r) => html`<div class="wd-rail-wrap"><div class="wd-rail"></div><div class="wd-hangs">${arr.slice(r * 5, r * 5 + 5).map((it) => html`<${HangItem} it=${it} onPick=${onPick} />`)}</div></div>`)
    : html`<div class=${'wd-shelf' + (k === 'shoes' ? ' wd-floor' : '')}>${arr.map((it) => html`<${ShelfItem} it=${it} onPick=${onPick} />`)}</div>`}</div>`)}</div>`;
}
/** v0.88.3: giysi formunda canlı önizleme (dolaptaki görünüş). */
function WearPreview({ title, values }) {
  const v = values || {}, it = { title, kind: v.kind || 'Tişört', brand: v.brand, color: v.color, color2: v.color2, pattern: v.pattern, logo: v.logo, print: v.print };
  const hang = HANG_LAYERS.has(wearLayer(it.kind));
  return html`<div class="wd-closet wd-preview" id="wd-preview"><div class=${hang ? 'wd-rail-wrap' : 'wd-shelf'} style=${{ display: 'flex', justifyContent: 'center', marginBottom: 0 }}>${hang && html`<div class="wd-rail"></div>`}
    ${hang ? html`<${HangItem} it=${it} onPick=${() => {}} />` : html`<${ShelfItem} it=${it} onPick=${() => {}} />`}</div></div>`;
}
/** Alışverişteki ürün satırının giysi türü (Tişört, Ayakkabı…): addan tahmin, yoksa gider alt kategorisi. */
function wearKindOf(l) { const low = String(l.kind || '').toLocaleLowerCase(TR), w = low && WEAR_WORDS.find(([x]) => low.includes(x));
  return Object.keys(WEAR_CAT_LAYER).find((k) => pNorm(k) === pNorm(l.kind)) || Object.keys(CLOTHES_KINDS).find((k) => pNorm(k) === pNorm(l.kind)) || (w && w[1]) || WEAR_SUB[catSubName(l.catId)] || capTR(l.kind) || 'Diğer'; }
function wardrobeAll() {
  const out = [], kindOf = wearKindOf;
  for (const i of Store.list('items')) {
    const v = i.values || {};
    if (i.typeId === 'i_clothes') out.push({ key: 'i' + i.id, it: i, title: i.title || 'Adsız', kind: v.kind || 'Diğer', brand: v.brand, model: v.model, color: v.color, color2: v.color2, pattern: v.pattern, logo: v.logo, print: v.print, size: v.size, season: v.season, got: Q.itemGot(i), price: itemPrice(i), gone: i.status === 'done', gift: i.acq === 'gift', where: itemWhere(i), why: i.endReason, goneAt: i.status === 'done' ? i.finishedAt : null, endNote: i.endNote });
    else if (i.typeId === 'i_cleats') out.push({ key: 'i' + i.id, it: i, title: i.title || 'Krampon', kind: 'Ayakkabı', brand: v.brand, model: v.model, size: v.size, got: Q.itemGot(i), price: itemPrice(i), gone: i.status === 'done', gift: i.acq === 'gift', cleats: true, where: itemWhere(i), why: i.endReason, goneAt: i.status === 'done' ? i.finishedAt : null });
  }
  for (const { l, a } of allProdLines()) if (lineNature(l) === 'wear') out.push({ key: 'l' + l.id, l, a, title: prodName(l), kind: kindOf(l), brand: l.brand, model: l.model, size: l.qty, got: a.start, price: l.price > 0 ? l.price : 0, gone: !!l.gone, where: placeOrSite(a), why: l.goneWhy, goneAt: l.goneAt });
  return out.sort((x, y) => (y.got || 0) - (x.got || 0));
}
function Wardrobe() {
  useStore();
  const [kf, setKf] = useState('');
  const [grp, setGrp] = useState('');
  const [gone, setGone] = useState(false);
  const [open, setOpen] = useState(null);
  const [view, setView] = useState('closet');
  const [ending, setEnding] = useState(null);
  const all = wardrobeAll();
  const have = all.filter((i) => !i.gone);
  const inGrp = (i) => !grp || wearLayer(i.kind) === grp;
  const list = (gone ? all.filter((i) => i.gone) : have).filter(inGrp).filter((i) => !kf || i.kind === kf).sort((a, b) => LAYER_ORDER[wearLayer(a.kind)] - LAYER_ORDER[wearLayer(b.kind)] || (b.got || 0) - (a.got || 0));
  const lc = (g) => have.filter((i) => !g || wearLayer(i.kind) === g).length;
  const y0 = new Date(new Date().getFullYear(), 0, 1).getTime();
  const thisYear = all.filter((i) => i.got >= y0);
  const sumP = (arr) => arr.reduce((t, i) => t + i.price, 0);
  const count = (arr, f) => { const o = {}; for (const i of arr) { const k = f(i); if (k) o[k] = (o[k] || 0) + 1; } return Object.entries(o).sort((a, b) => b[1] - a[1]).map(([name, value]) => ({ name, value })); };
  const kinds = count(have.filter(inGrp), (i) => i.kind), brands = count(have, (i) => i.brand && capTR(i.brand)), colors = count(have, (i) => i.color && capTR(i.color)), seasons = count(have, (i) => i.season);
  const spendKind = {}; for (const i of all) if (i.price) spendKind[i.kind] = (spendKind[i.kind] || 0) + i.price;
  const where = {}; for (const i of all) if (i.where && i.price) where[i.where] = (where[i.where] || 0) + i.price;
  const priced = all.filter((i) => i.price).sort((a, b) => b.price - a.price).slice(0, 5);
  const oldest = have.filter((i) => i.got).sort((a, b) => a.got - b.got).slice(0, 5);
  const gc = (g) => have.filter((i) => !g || wearGroup(i.kind) === g).length;
  const firstY = all.reduce((m, i) => (i.got ? Math.min(m, i.got) : m), Infinity);
  const years = isFinite(firstY) ? Math.max(1, new Date().getFullYear() - new Date(firstY).getFullYear() + 1) : 1;
  const tap = (it) => (it.it ? Nav.push(ItemDetail, { id: it.it.id }) : setOpen(open === it.key ? null : it.key));
  return html`
    <div class="tiles" style=${{ marginTop: '12px' }}>
      <${Tile} k="Gardıropta" v=${have.length + ' parça'} />
      <${Tile} k="Toplam harcanan" v=${F.money(sumP(all))} cls="expense" />
      <${Tile} k=${new Date().getFullYear() + ' alınan'} v=${html`${thisYear.length} <small class="muted">${F.money(sumP(thisYear))}</small>`} />
    </div>
    ${all.length > 0 && html`<div class="tiles" style=${{ marginTop: '8px' }}>
      <${Tile} k="Giysi" v=${gc('clothes')} /><${Tile} k="Ayakkabı" v=${gc('shoes')} /><${Tile} k="Aksesuar" v=${gc('acc')} />
    </div>`}
    <div style=${{ marginTop: '10px' }}><button class="btn primary block" id="wd-add" onClick=${() => Nav.push(ItemEditor, { typeId: 'i_clothes' })}>+ Giysi ekle</button></div>
    <div class="chips" id="wd-grp" style=${{ marginTop: '10px' }}><button class=${'chip' + (!grp ? ' on' : '')} onClick=${() => { setGrp(''); setKf(''); }}>Hepsi ${lc('')}</button>${WEAR_LAYERS.filter(([g]) => lc(g) || grp === g).map(([g, l, e]) => html`<button class=${'chip' + (grp === g ? ' on' : '')} onClick=${() => { setGrp(g); setKf(''); }}>${e} ${l} ${lc(g)}</button>`)}</div>
    ${kinds.length > 1 && html`<div class="section-h">Türlere göre</div>
      <div class="chips"><button class=${'chip' + (!kf ? ' on' : '')} onClick=${() => setKf('')}>Hepsi ${have.filter(inGrp).length}</button>${kinds.map((k) => html`<button class=${'chip' + (kf === k.name ? ' on' : '')} onClick=${() => setKf(kf === k.name ? '' : k.name)}>${k.name} ${k.value}</button>`)}</div>`}
    <div class="section-h"><span>${gone ? 'Artık olmayanlar' : kf || (grp ? WEAR_LAYERS.find((x) => x[0] === grp)[1] : 'Giysilerim')}</span><span class="right"><button class="linkbtn small" onClick=${() => setGone(!gone)}>${gone ? 'Gardıroptakiler' : 'Artık olmayanlar'}</button></span></div>
    <div class="chips" id="wd-view" style=${{ marginBottom: '8px' }}>${[['closet', '🚪 Dolap'], ['list', '☰ Liste'], ['detail', '📋 Ayrıntılı']].map(([k, l]) => html`<button class=${'chip' + (view === k ? ' on' : '')} onClick=${() => setView(k)}>${l}</button>`)}</div>
    ${view === 'closet' && list.length > 0 && html`<${WardrobeCloset} list=${list} onPick=${(it) => { if (it.it) Nav.push(ItemDetail, { id: it.it.id }); else { setView('detail'); setOpen(it.key); } }} />`}
    ${view !== 'closet' && list.length > 0 ? html`<div class="group" id="wd-list">${list.map((it, ix) => html`${!grp && (ix === 0 || wearLayer(list[ix - 1].kind) !== wearLayer(it.kind)) && html`<div class="row wd-layer-h">${WEAR_LAYERS[LAYER_ORDER[wearLayer(it.kind)]][2]} ${WEAR_LAYERS[LAYER_ORDER[wearLayer(it.kind)]][1]}</div>`}<button class="row tap" onClick=${() => tap(it)}>
        <span class="badge" style=${{ '--c': wearColor(it.color, it.title), border: '1px solid rgba(0,0,0,.12)' }}>${wearEmoji(it.kind)}</span>
        <div class="main"><div class="title">${it.title}</div><div class="sub">${[it.cleats ? 'Krampon' : it.kind, it.brand, it.model, it.color, view === 'list' && it.gone ? '🚪 ' + (it.why || 'çıkarıldı') : null].filter(Boolean).join(' · ')}</div>
          ${view === 'detail' && html`<div class="sub wd-detail">${[it.gone ? '🚪 ' + [it.why || 'Çıkarıldı', it.goneAt ? F.shortDate(it.goneAt) : null, it.endNote].filter(Boolean).join(', ') : null, it.price > 0 ? F.money(it.price) : null, it.where ? '📍 ' + it.where : null, it.got ? '📅 ' + F.shortDate(it.got) : null, it.size ? 'Beden ' + it.size : null, it.season, it.gift ? '🎁 hediye' : null].filter(Boolean).join(' · ') || 'Satın alma bilgisi yok'}</div>`}</div>
        ${view === 'list' && it.price > 0 && html`<div class="end expense">${F.money(it.price)}</div>`}</button>
      ${open === it.key && it.l && html`<div class="row" style=${{ gap: '14px' }}>
        <button class="linkbtn small" id="wd-line-gone" onClick=${() => (it.gone ? setProdLine(it.a, it.l.id, { gone: false, goneWhy: null, goneAt: null }) : setEnding(ending === it.key ? null : it.key))}>${it.gone ? 'Hâlâ gardıropta' : 'Artık yok'}</button>
        <button class="linkbtn small" onClick=${() => Nav.push(ActivityDetail, { id: it.a.id })}>Alışverişi aç</button></div>
      ${(it.gone || ending === it.key) && html`<div class="row" style=${{ display: 'block' }}><div class="muted small">Neden çıkardın?</div><div class="chips" id="wd-line-why" style=${{ flexWrap: 'wrap', overflow: 'visible', marginTop: '6px' }}>${WEAR_END.map((r) => html`<button class=${'chip' + (it.why === r ? ' on' : '')} onClick=${() => { setProdLine(it.a, it.l.id, it.gone ? { goneWhy: it.why === r ? null : r } : { gone: true, goneWhy: r, goneAt: Date.now() }); setEnding(null); }}>${r}</button>`)}</div></div>`}`}`)}</div>`
      : list.length ? '' : html`<div class="group"><div class="row muted">${gone ? 'Elden çıkardığın giysi yok.' : 'Bu türde giysi yok.'}</div></div>`}
    ${all.some((i) => i.price) && html`<${TheatreCount} all=${asSpend(all)} u="parça" w=${['giyim harcaması', 'alınan parça']} idp="wd" defUnit="year" whatL=${['Parça sayısı', 'Harcama']} />
      <p class="note">Yılda ortalama ${F.money(sumP(all) / years)} · ${Math.round((all.length / years) * 10) / 10} parça.</p>`}
    ${priced.length > 0 && html`<div class="section-h">En pahalı parçalar</div><div id="wd-exp"><${HBars} rows=${priced.map((i) => ({ name: i.title, value: i.price }))} fmt=${F.money} tone="expense" /></div>`}
    ${oldest.length > 0 && html`<div class="section-h">En eski parçalar</div><div class="group">${oldest.map((i) => html`<div class="field"><span class="lbl">${i.title}</span><div class="ctl num">${ageText(i.got)}</div></div>`)}</div>`}
    ${all.some((i) => i.gone) && (() => { const g = all.filter((i) => i.gone), o = {}; for (const i of g) { const k = i.why || 'Nedeni yazılmamış'; o[k] = (o[k] || 0) + 1; }
      const life = g.filter((i) => i.got && i.goneAt && i.goneAt >= i.got).map((i) => (i.goneAt - i.got) / 86400000);
      return html`<div class="section-h">Gardıroptan çıkanlar <span class="right muted">${g.length} parça</span></div><div id="wd-why"><${HBars} rows=${Object.entries(o).sort((a, b) => b[1] - a[1]).map(([name, value]) => ({ name, value }))} fmt=${(v) => v + ' parça'} /></div>
        ${life.length > 0 && html`<p class="note">Bir parçayı ortalama ${F.age(Math.round(life.reduce((t, x) => t + x, 0) / life.length))} kullanıyorsun.</p>`}`; })()}
    ${Object.keys(spendKind).length > 0 && html`<div class="section-h">Türlere göre harcama</div><${HBars} rows=${Object.entries(spendKind).sort((a, b) => b[1] - a[1]).map(([name, value]) => ({ name, value }))} fmt=${F.money} tone="expense" />`}
    ${brands.length > 1 && html`<div class="section-h">Markalar</div><${HBars} rows=${brands.slice(0, 8)} fmt=${(v) => v + ' parça'} />`}
    ${colors.length > 1 && html`<div class="section-h">Renkler</div><${HBars} rows=${colors.slice(0, 8)} fmt=${(v) => v + ' parça'} />`}
    ${seasons.length > 0 && html`<div class="section-h">Mevsim</div><${HBars} rows=${seasons} fmt=${(v) => v + ' parça'} />`}
    ${Object.keys(where).length > 0 && html`<div class="section-h">Nereden aldım</div><${HBars} rows=${Object.entries(where).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name, value]) => ({ name, value }))} fmt=${F.money} tone="expense" />`}
    <p class="note">Bir giysiyi artık kullanmıyorsan sayfasında “Artık yok” seç; nedenini (yırtıldı, eskidi, başkasına verdim…) ve gününü sorar. Geçmiş harcaması kalır, gardırop sayısından düşer. Alışverişte Giyim kategorisiyle aldığın ürünler ve kramponların da burada.</p>
  `;
}
