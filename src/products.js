/* v0.55 Alışverişte ürünler (Ahmet): cins, marka, model, miktar, adet, ücret, SKT; fiyat geçmişi, gider ürün cinsine göre,
   arşive giden eşyalar (fırça, krampon, kitap, film…), SKT ve stok takibi, Arşiv › Ürünler. Satırlar a.values.products içinde. */

const pNorm = (x) => String(x || '').toLocaleLowerCase(TR).replace(/[^\p{L}\p{N}]/gu, '');
const prodKey = (l) => [l.kind, l.brand, l.model].map(pNorm).join('|');
const prodName = (l) => l.title || [l.kind, l.brand, l.model].filter((x) => x && String(x).trim()).join(' · ') || 'Ürün';
// Cinse göre tahmini gider kategorisi (ilk girişte; sonra seçilen hatırlanır).
const PROD_GUESS = [
  [['Yeme-İçme', 'Mutfak Alışverişi'], ['kola', 'su', 'ekmek', 'süt', 'peynir', 'yumurta', 'et', 'kıyma', 'tavuk', 'balık', 'meyve', 'sebze', 'domates', 'patates', 'soğan', 'elma', 'muz', 'çay', 'kahve', 'makarna', 'pirinç', 'bulgur', 'yağ', 'zeytin', 'şeker', 'un', 'tuz', 'çikolata', 'cips', 'bisküvi', 'yoğurt', 'ayran', 'meyve suyu', 'gazoz', 'soda', 'salça', 'bal', 'reçel', 'sucuk', 'salam', 'tereyağı', 'dondurma']],
  [['Giyim', 'Ayakkabı'], ['ayakkabı', 'krampon', 'terlik', 'bot', 'çizme', 'sneaker']],
  [['Giyim', 'Üst Giyim'], ['tişört', 'gömlek', 'kazak', 'mont', 'ceket', 'sweatshirt', 'forma']],
  [['Giyim', 'Alt Giyim'], ['pantolon', 'şort', 'eşofman', 'kot']],
  [['Giyim', 'İç Giyim'], ['çorap', 'iç çamaşırı', 'boxer', 'atlet']],
  [['Ev', 'Ev Eşyası'], ['televizyon', 'tv', 'buzdolabı', 'çamaşır makinesi', 'bulaşık makinesi', 'süpürge', 'ütü', 'lamba', 'masa', 'sandalye', 'koltuk', 'havlu', 'nevresim']],
  [['Kişisel Bakım'], ['şampuan', 'sabun', 'diş macunu', 'deodorant', 'parfüm', 'tıraş', 'jilet', 'krem']],
];
const prodCats = () => (Store.get('meta', 'prodcats') || {}).map || {};
function prodCatFor(kind) {
  const k = pNorm(kind); if (!k) return null;
  const m = prodCats()[k]; if (m && Store.get('cats', m)) return m;
  const t = prodArchType(kind); if (t) return M.typeCat(t);
  const low = String(kind).toLocaleLowerCase(TR);
  for (const [path, words] of PROD_GUESS) if (words.some((w) => low === w || low.startsWith(w + ' ') || low.includes(w))) return M.byPath(false, path);
  return null;
}
const prodCatKnown = (kind) => !!prodCats()[pNorm(kind)];
function rememberProdCats(lines) {
  const map = { ...prodCats() }; let ch = false;
  for (const l of lines) if (l.kind && l.catId && map[pNorm(l.kind)] !== l.catId) { map[pNorm(l.kind)] = l.catId; ch = true; }
  if (ch) Store.save('meta', { id: 'prodcats', map });
}
/** Ürün cinsi bir arşiv türünün adıysa (Kitap, Krampon, Diş fırçası…) o tür. */
function prodArchType(kind) {
  const k = pNorm(kind); if (!k) return null;
  return SHOP_ITEMS.map((id) => Store.get('types', id)).find((t) => t && !t.archived && pNorm(t.name) === k) || null;
}
/** Tüm alışverişlerdeki ürün satırları (en yeni önce): { l, a }. */
function allProdLines(exceptId) {
  const out = [];
  for (const a of Store.list('activities')) if (a.id !== exceptId && a.values && Array.isArray(a.values.products)) for (const l of a.values.products) out.push({ l, a });
  return out.sort((x, y) => y.a.start - x.a.start);
}
const unitPrice = (l) => (l.price > 0 ? l.price / (l.count > 0 ? l.count : 1) : null);
/** Aynı ürünün (cins+marka+model) önceki fiyatları: son aldığın, en ucuz. */
function priceInfo(line, exceptId) {
  const k = prodKey(line); if (!pNorm(line.kind)) return null;
  const prev = allProdLines(exceptId).filter((x) => prodKey(x.l) === k && unitPrice(x.l));
  if (!prev.length) return null;
  const last = prev[0], min = prev.reduce((m, x) => (unitPrice(x.l) < unitPrice(m.l) ? x : m), prev[0]);
  return { last, min, n: prev.length };
}
const placeOrSite = (a) => (a.values && a.values.where === 'İnternetten' ? a.values.site : (Store.get('places', a.placeId) || {}).name) || '';

function PriceHint({ line, exceptId }) {
  const pi = priceInfo(line, exceptId); if (!pi) return null;
  const u = unitPrice(line), per = line.count > 1 || pi.last.l.count > 1 ? ' (adet)' : '';
  const cheapest = u && u < unitPrice(pi.min.l) - 0.001;
  return html`<p class="note" id="price-hint">${cheapest ? html`<b class="income">🏷 Şimdiye kadarki en ucuz fiyat</b><br />` : ''}Son aldığın${per}: <b>${F.money(unitPrice(pi.last.l))}</b> (${F.shortDate(pi.last.a.start)}${placeOrSite(pi.last.a) ? ', ' + placeOrSite(pi.last.a) : ''})
    ${pi.n > 1 ? html` · En ucuz: <b>${F.money(unitPrice(pi.min.l))}</b> (${F.shortDate(pi.min.a.start)}${placeOrSite(pi.min.a) ? ', ' + placeOrSite(pi.min.a) : ''})` : ''}</p>`;
}

function ProductEditor({ line, exceptId, onSave, onDel }) {
  const [l, setL] = useState(() => ({ count: 1, ...(line || {}), id: (line && line.id) || newId() }));
  const up = (p) => setL((x) => ({ ...x, ...p }));
  const prev = allProdLines(exceptId);
  const uniq = (arr) => [...new Map(arr.filter(Boolean).map((x) => [pNorm(x), x])).values()];
  const kinds = uniq(prev.map((x) => x.l.kind)), brands = uniq(prev.filter((x) => !l.kind || pNorm(x.l.kind) === pNorm(l.kind)).map((x) => x.l.brand)),
    models = uniq(prev.filter((x) => (!l.kind || pNorm(x.l.kind) === pNorm(l.kind)) && (!l.brand || pNorm(x.l.brand) === pNorm(l.brand))).map((x) => x.l.model));
  // Cins yazılınca: daha önce alındıysa son satırın marka/model/miktar/kategorisi gelir (boş olanlara); yoksa tahmini kategori.
  const setKind = (v) => setL((x) => {
    const n = { ...x, kind: v };
    const last = prev.find((p) => pNorm(p.l.kind) === pNorm(v) && pNorm(v));
    if (last) for (const k of ['brand', 'model', 'qty', 'catId']) if (!n[k] && last.l[k]) n[k] = last.l[k];
    if (!x.catTouched) n.catId = (last && last.l.catId) || prodCatFor(v) || n.catId || null;
    return n;
  });
  const at = prodArchType(l.kind);
  function save() {
    if (!(l.kind || '').trim() && !l.title) { toast('Önce ürün cinsini yaz'); const el = document.getElementById('pr-kind'); if (el) el.focus(); return; }
    const out = { ...l, kind: (l.kind || '').trim(), brand: (l.brand || '').trim(), model: (l.model || '').trim(), qty: (l.qty || '').trim(), catId: l.catId || prodCatFor(l.kind) || null };
    delete out.catTouched;
    if (out.stock) out.left = typeof l.left === 'number' ? Math.min(l.left, out.count || 1) : out.count || 1; else delete out.left;
    onSave(out); Nav.pop();
  }
  const dl = (id, arr) => html`<datalist id=${id}>${arr.map((x) => html`<option value=${x} />`)}</datalist>`;
  return html`<${Sheet} title=${line ? 'Ürün' : 'Ürün ekle'} left=${html`<button class="linkbtn" onClick=${() => Nav.pop()}>Vazgeç</button>`} right=${html`<button class="linkbtn" id="pr-done" onClick=${save}><b>Tamam</b></button>`}>
    ${l.title && html`<p class="note">🗄️ Arşive girecek: <b>${l.title}</b></p>`}
    <div class="group">
      <div class="field"><label for="pr-kind">Cins</label><div class="ctl"><input class="in" id="pr-kind" list="dl-kind" placeholder="ör. Kola, Televizyon" value=${l.kind || ''} autocomplete="off" onInput=${(e) => setKind(e.target.value)} /></div></div>
      <div class="field"><label for="pr-brand">Marka</label><div class="ctl"><input class="in" id="pr-brand" list="dl-brand" placeholder="ör. Coca Cola" value=${l.brand || ''} autocomplete="off" onInput=${(e) => up({ brand: e.target.value })} /></div></div>
      <div class="field"><label for="pr-model">Model</label><div class="ctl"><input class="in" id="pr-model" list="dl-model" placeholder="ör. QN70F" value=${l.model || ''} autocomplete="off" onInput=${(e) => up({ model: e.target.value })} /></div></div>
      <div class="field"><label for="pr-qty">Miktar</label><div class="ctl"><input class="in" id="pr-qty" placeholder="ör. 1 lt, 2 kg" value=${l.qty || ''} onInput=${(e) => up({ qty: e.target.value })} /></div></div>
      <div class="field"><label for="pr-count">Adet</label><div class="ctl"><${NumInput} id="pr-count" value=${l.count} onChange=${(v) => up({ count: v > 0 ? Math.round(v) : 1 })} /><span class="unit">adet</span></div></div>
      <div class="field"><label for="pr-price">Ücret</label><div class="ctl"><${NumInput} id="pr-price" value=${l.price} onChange=${(v) => up({ price: v })} /><span class="unit">₺</span></div></div>
      <div class="field"><label for="pr-exp">Son kullanma tarihi</label><div class="ctl"><input class="in" id="pr-exp" type="date" value=${l.exp ? dayKey(l.exp) : ''} onChange=${(e) => up({ exp: e.target.value ? new Date(e.target.value + 'T12:00:00').getTime() : null })} /></div></div>
    </div>
    ${dl('dl-kind', kinds)}${dl('dl-brand', brands)}${dl('dl-model', models)}
    <${PriceHint} line=${l} exceptId=${exceptId} />
    <div class="section-h">Gider kategorisi</div>
    <div class="group"><div class="field"><label for="pr-cat">Kategori</label><div class="ctl"><${CatButton} id="pr-cat" income=${false} value=${l.catId} onChange=${(v) => up({ catId: v, catTouched: true })} /></div></div></div>
    ${l.kind && !prodCatKnown(l.kind) && !at && html`<p class="note" id="pr-catnew">Bu cinsi ilk kez giriyorsun: kategorisini bir kez seç, sonra hatırlanır.</p>`}
    <div class="group" style=${{ marginTop: '12px' }}><div class="field"><label for="pr-stock">Stok takibi</label><div class="ctl"><input type="checkbox" id="pr-stock" checked=${!!l.stock} onChange=${(e) => up({ stock: e.target.checked })} /></div></div></div>
    <p class="note">Stok takibinde aldığın adet stoğa eklenir; bittikçe Arşiv › Ürünler'den "1 tane bitti" dersin.</p>
    ${at && !l.itemId && html`<div class="group" style=${{ marginTop: '12px' }}><button class="row tap" id="pr-arch" onClick=${() => Nav.push(ItemEditor, { typeId: at.id, initialTitle: l.title || [l.brand, l.model].filter(Boolean).join(' '), onDraft: (rec) => up({ draft: rec, title: rec.title, typeId: at.id }) })}>
      <span class="badge sm" style=${{ '--c': at.color }}>${at.emoji}</span><div class="main"><div class="title">${l.draft ? 'Arşiv bilgilerini düzenle' : 'Arşive ekle'}</div><div class="sub">${at.name} bilgileriyle Arşiv'e girer, sonra ilgili aktivitede seçersin</div></div><span class="chev"><${Icon} name="right" size=${18} /></span></button></div>`}
    ${onDel && html`<div style=${{ marginTop: '16px' }}><button class="btn danger block" id="pr-del" onClick=${() => { onDel(); Nav.pop(); }}>Ürünü kaldır</button></div>`}
    <div style=${{ marginTop: '16px' }}><button class="btn primary block" onClick=${save}>Tamam</button></div>
  <//>`;
}

const prodSum = (lines) => (lines || []).reduce((t, l) => t + (l.price > 0 ? l.price : 0), 0);
/** Alışverişin ürün satırları: + Ürün ekle, arşiv türü kısayolları. */
function ProductLines({ type, lines, exceptId, onChange }) {
  const types = (type.buyItems || []).map((id) => Store.get('types', id)).filter((t) => t && !t.archived);
  const set = (i, l) => onChange(i == null ? [...lines, l] : lines.map((x, j) => (j === i ? l : x)));
  const del = (i) => onChange(lines.filter((_, j) => j !== i));
  const open = (i) => Nav.push(ProductEditor, { line: i == null ? null : lines[i], exceptId, onSave: (l) => set(i, l), onDel: i == null ? null : () => del(i) });
  const fromArch = (t) => Nav.push(ItemEditor, { typeId: t.id, onDraft: (rec) => setTimeout(() => Nav.push(ProductEditor, { exceptId, line: { kind: t.name, brand: rec.values && rec.values.brand, model: rec.values && rec.values.model, title: rec.title, draft: rec, typeId: t.id, count: 1, catId: M.typeCat(t) }, onSave: (l) => set(null, l) }), 0) });
  const total = prodSum(lines);
  return html`<div class="section-h">Ürünler <span class="right muted">${lines.length ? lines.length + ' ürün' + (total ? ' · ' + F.money(total) : '') : 'isteğe bağlı'}</span></div>
    ${lines.length > 0 && html`<div class="group" id="prod-lines">${lines.map((l, i) => { const t = l.typeId && Store.get('types', l.typeId); return html`<button class="row tap" onClick=${() => open(i)}>
      <span class="badge sm" style=${{ '--c': t ? t.color : '#059669' }}>${t ? t.emoji : '🛒'}</span>
      <div class="main"><div class="title">${prodName(l)}</div><div class="sub">${[l.qty, l.count > 1 && l.count + ' adet', l.exp && 'SKT ' + F.shortDate(l.exp), l.catId && M.path(l.catId), (l.draft || l.itemId) && 'Arşive'].filter(Boolean).join(' · ')}</div></div>
      <div class="num" style=${{ fontWeight: 700 }}>${l.price > 0 ? F.money(l.price) : ''}</div></button>`; })}</div>`}
    <div style=${{ marginTop: '8px' }}><button class="btn block" id="prod-add" onClick=${() => open(null)}>+ Ürün ekle</button></div>
    <div class="chips" id="shop-add" style=${{ marginTop: '8px', flexWrap: 'wrap' }}>${types.map((t) => html`<button class="chip" onClick=${() => fromArch(t)}>+ ${t.emoji} ${t.name}</button>`)}</div>
    <p class="note">Ürün ücretleri toplanıp alışverişin tutarı olur (değiştirebilirsin); gider ürün cinsine göre kategori kategori yazılır. Diş fırçası, krampon, kitap, film, dergi, gazete, oyun bilgileriyle Arşiv'e de girer.</p>`;
}

/** Kaydederken: ürünlere göre gider bölüşümü ({catId, amount}[]); tek kategoriyse null. */
function prodSplit(lines, amount, fallbackCat) {
  const g = new Map();
  for (const l of lines || []) if (l.price > 0) { const c = l.catId || fallbackCat; g.set(c, (g.get(c) || 0) + l.price); }
  if (!g.size) return null;
  const parts = [...g.entries()].map(([catId, a]) => ({ catId, amount: Math.round(a * 100) / 100 })).sort((x, y) => y.amount - x.amount);
  const diff = Math.round((amount - parts.reduce((t, p) => t + p.amount, 0)) * 100) / 100;
  if (diff) { const i = parts.findIndex((p) => p.catId === fallbackCat); if (i >= 0) parts[i].amount += diff; else if (diff > 0) parts.push({ catId: fallbackCat, amount: diff }); else parts[0].amount = Math.max(0, parts[0].amount + diff); }
  return parts.filter((p) => p.amount > 0);
}

// ---------- Arşiv › Ürünler: SKT, stok, istatistik ----------
function ProductStats() {
  useStore();
  const [sel, setSel] = useState(null);
  const all = allProdLines();
  const now = Date.now(), D = 86400000;
  const gone = (l) => l.stock && l.left === 0;
  const skt = all.filter((x) => x.l.exp && !gone(x.l) && !x.l.expDone).sort((a, b) => a.l.exp - b.l.exp);
  const stock = all.filter((x) => x.l.stock && x.l.left > 0);
  const setLine = (a, id, p) => Store.save('activities', { ...a, values: { ...a.values, products: a.values.products.map((l) => (l.id === id ? { ...l, ...p } : l)) } });
  const spent = all.reduce((t, x) => t + (x.l.price > 0 ? x.l.price : 0), 0);
  const byProd = new Map(), byBrand = new Map();
  for (const x of all) {
    const k = prodKey(x.l); const c = byProd.get(k) || { name: prodName({ kind: x.l.kind, brand: x.l.brand, model: x.l.model, title: x.l.title }), n: 0, sum: 0, list: [] };
    c.n += x.l.count || 1; c.sum += x.l.price > 0 ? x.l.price : 0; c.list.push(x); byProd.set(k, c);
    if (x.l.brand) { const b = pNorm(x.l.brand); const e = byBrand.get(b) || { name: x.l.brand, n: 0 }; e.n += x.l.count || 1; byBrand.set(b, e); }
  }
  const prods = [...byProd.entries()].sort((a, b) => b[1].sum - a[1].sum || b[1].n - a[1].n);
  const brands = [...byBrand.values()].sort((a, b) => b.n - a.n).slice(0, 5);
  if (!all.length) return html`<${Empty} title="Henüz ürün yok">Alışveriş kaydında "+ Ürün ekle" ile girdiğin ürünler burada görünür: son kullanma tarihleri, stok ve fiyat geçmişi.<//>`;
  const cur = sel && byProd.get(sel);
  return html`
    <div class="tiles" style=${{ marginTop: '12px' }}>
      <${Tile} k="Ürünlere harcanan" v=${F.money(spent)} cls=${spent ? 'expense' : ''} />
      <${Tile} k="Farklı ürün" v=${byProd.size} />
      <${Tile} k="Stokta" v=${stock.reduce((t, x) => t + x.l.left, 0)} />
    </div>
    <div class="section-h">Son kullanma tarihleri</div>
    ${skt.length ? html`<div class="group" id="skt-list">${skt.map(({ l, a }) => { const d = Math.ceil((l.exp - now) / D), cls = d < 0 ? 'expense' : d <= 7 ? 'warn' : '';
      return html`<div class="row" style=${{ background: d < 0 ? 'rgba(220,38,38,.08)' : d <= 7 ? 'rgba(234,179,8,.14)' : '' }}>
        <div class="main"><div class="title">${prodName(l)}</div><div class=${'sub ' + cls}>SKT ${F.shortDate(l.exp)} · ${d < 0 ? -d + ' gün geçti' : d === 0 ? 'bugün' : d + ' gün kaldı'}</div></div>
        <a class="linkbtn small" href=${icsHref('SKT: ' + prodName(l), l.exp - 2 * D)} download="lifezone-skt.ics" title="Hatırlatma">📅</a>
        <button class="linkbtn small" style=${{ marginLeft: '10px' }} onClick=${() => setLine(a, l.id, { expDone: true })}>Bitti</button></div>`; })}</div>
      <p class="note">7 gün kalanlar sarı, geçenler kırmızı. 📅 ile telefon takvimine 2 gün önceden hatırlatıcı eklersin.</p>` : html`<p class="note">Son kullanma tarihi girilmiş ürün yok.</p>`}
    <div class="section-h">Stok</div>
    ${stock.length ? html`<div class="group" id="stock-list">${stock.map(({ l, a }) => html`<div class="row">
        <div class="main"><div class="title">${prodName(l)}</div><div class="sub">${l.left} / ${l.count || 1} adet kaldı · ${F.shortDate(a.start)}</div></div>
        <button class="linkbtn small" onClick=${() => setLine(a, l.id, { left: Math.max(0, l.left - 1) })}>1 tane bitti</button>
        <button class="linkbtn small expense" style=${{ marginLeft: '10px' }} onClick=${() => setLine(a, l.id, { left: 0 })}>Hepsi bitti</button></div>`)}</div>` : html`<p class="note">Stok takibi açık ürün yok (ürün eklerken "Stok takibi"ni aç).</p>`}
    ${brands.length > 0 && html`<div class="section-h">En çok alınan markalar</div><div class="group">${brands.map((b) => html`<div class="field"><span class="lbl">${b.name}</span><div class="ctl num">${b.n} adet</div></div>`)}</div>`}
    <div class="section-h">Ürünler <span class="right muted">dokun: fiyat geçmişi</span></div>
    <div class="group" id="prod-stats">${prods.map(([k, c]) => html`<button class="row tap" onClick=${() => setSel(sel === k ? null : k)}>
      <div class="main"><div class="title">${c.name}</div><div class="sub">${c.n} adet · ${c.list.length} alışveriş</div></div><div class="num expense">${c.sum ? F.money(c.sum) : ''}</div></button>
      ${sel === k && html`<div id="price-hist">${c.list.map(({ l, a }) => html`<div class="field"><span class="lbl small">${F.shortDate(a.start)}${placeOrSite(a) ? ' · ' + placeOrSite(a) : ''}</span><div class="ctl num">${l.price > 0 ? F.money(unitPrice(l)) + (l.count > 1 ? ' /adet' : '') : '–'}</div></div>`)}</div>`}`)}</div>`;
}
