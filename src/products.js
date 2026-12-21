/* v0.55 Alışverişte ürünler (Ahmet): cins, marka, model, miktar, adet, ücret, SKT; fiyat geçmişi, gider ürün cinsine göre,
   arşive giden eşyalar (fırça, krampon, kitap, film…), SKT ve stok takibi, Arşiv › Ürünler. Satırlar a.values.products içinde. */

const pNorm = (x) => String(x || '').toLocaleLowerCase(TR).replace(/[^\p{L}\p{N}]/gu, '');
const prodKey = (l) => [l.kind, l.brand, l.model].map(pNorm).join('|');
const prodName = (l) => l.title || [l.kind, l.brand, l.model].filter((x) => x && String(x).trim()).join(' · ') || 'Ürün';
// Cinse göre tahmini gider kategorisi (ilk girişte; sonra seçilen hatırlanır).
const PROD_GUESS = [
  [['Ev', 'Temizlik Ürünleri'], ['deterjan', 'çamaşır suyu', 'yumuşatıcı', 'bulaşık', 'temizlik', 'sıvı sabun', 'kağıt havlu', 'tuvalet kağıdı', 'peçete', 'çöp poşeti', 'sünger', 'cam sil', 'yüzey', 'kireç']],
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
  const wl = Object.keys(WEAR_CAT_LAYER).find((x) => pNorm(x) === k); if (wl) return M.byPath(false, ['Giyim', LAYER_SUB[WEAR_CAT_LAYER[wl]]]);
  if (Object.keys(HOME_CAT_KIND).some((x) => pNorm(x) === k)) return M.byPath(false, ['Ev', 'Ev Eşyası']);
  const low = String(kind).toLocaleLowerCase(TR);
  for (const [path, words] of PROD_GUESS) if (words.some((w) => low === w || low.startsWith(w + ' ') || low.includes(w))) return M.byPath(false, path);
  return null;
}
const prodCatKnown = (kind) => !!prodCats()[pNorm(kind)];
function rememberProdCats(lines) {
  const map = { ...prodCats() }; let ch = false;
  for (const l of lines) if (l.kind && l.catId && map[pNorm(l.kind)] !== l.catId) { map[pNorm(l.kind)] = l.catId; ch = true; }
  if (ch) Store.save('meta', { id: 'prodcats', map });
  // v0.88.7: cinsin nereye gittiği (Gardırop / Ev eşyaları / Tüketilebilirler) de hatırlanır
  const dm = { ...prodDests() }; let dc = false;
  for (const l of lines) if (l.kind && l.dest && !l.itemId && !l.typeId && dm[pNorm(l.kind)] !== l.dest) { dm[pNorm(l.kind)] = l.dest; dc = true; }
  if (dc) Store.save('meta', { id: 'proddest', map: dm });
}
// v0.88.7 (Ahmet: 'ürün cinsi giriyoruz ya, orada daha iyi olmaz mı'): ürün eklerken NEREYE gittiği seçilir; cinsten tahmin edilir, sonra hatırlanır.
const DEST_OPTS = [['cons', '🧺 Tüketilebilir'], ['durable', '🛋️ Ev eşyası'], ['wear', '👕 Gardırop']];
const HOME_CAT_KIND = Object.fromEntries(HOME_CATALOG.flatMap(([g, l]) => l.map((x) => [x, g])));
const prodDests = () => (Store.get('meta', 'proddest') || {}).map || {};
const DURABLE_WORDS = ['televizyon', 'buzdolabı', 'makinesi', 'makine', 'süpürge', 'ütü', 'lamba', 'masa', 'sandalye', 'koltuk', 'kanepe', 'dolap', 'yatak', 'havlu', 'nevresim', 'yastık', 'battaniye', 'perde', 'halı',
  'ısıtıcı', 'kettle', 'blender', 'mikser', 'fırın', 'klima', 'telefon', 'bilgisayar', 'laptop', 'tablet', 'kulaklık', 'şarj', 'kablo', 'monitör', 'klavye', 'mouse', 'tencere', 'tava', 'bardak', 'tabak', 'çatal', 'kaşık', 'bıçak', 'saat', 'ayna', 'raf'];
function destGuess(kind, catId) {
  const k = pNorm(kind); if (!k) return null;
  const m = prodDests()[k]; if (m) return m;
  if (Object.keys(WEAR_CAT_LAYER).some((x) => pNorm(x) === k)) return 'wear';
  if (Object.keys(HOME_CAT_KIND).some((x) => pNorm(x) === k)) return 'durable';
  const low = String(kind).toLocaleLowerCase(TR), has = (w) => low === w || low.includes(w);
  if (DURABLE_WORDS.some(has)) return 'durable';
  if (WEAR_WORDS.some(([w]) => has(w))) return 'wear';
  for (const [path, words] of PROD_GUESS) if (words.some(has)) return path[0] === 'Giyim' ? 'wear' : path[1] === 'Ev Eşyası' ? 'durable' : 'cons';
  if (!catId) return 'cons'; // bilinmeyen cins çoğunlukla market ürünü
  const n = lineNature({ kind, catId }); return n === 'arch' ? null : n;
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
  const [l, setL] = useState(() => { const x = { count: 1, ...(line || {}), id: (line && line.id) || newId() }; if (!x.dest && x.kind && !x.itemId && !x.typeId) x.dest = destGuess(x.kind, x.catId) || undefined; return x; });
  // v0.88.9 (Ahmet): önce Nereye gider seçilir; Gardırop ve Ev eşyasında cins hazır listeden (⇕ + Yeni cins ekle), Tüketilebilirde yazılır (önceki cinsler önerilir).
  const [picked, setPicked] = useState(!!(line && line.dest && line.dest !== 'cons'));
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
    if (!x.destTouched) n.dest = destGuess(v, n.catId) || (last && last.l.dest) || n.dest;
    return n;
  });
  const at = prodArchType(l.kind);
  function save() {
    if (!(l.kind || '').trim() && !l.title) { toast('Önce ürün cinsini yaz'); const el = document.getElementById('pr-kind'); if (el) el.focus(); return; }
    const out = { ...l, kind: (l.kind || '').trim(), brand: (l.brand || '').trim(), model: (l.model || '').trim(), qty: (l.qty || '').trim(), catId: l.catId || prodCatFor(l.kind) || null };
    delete out.catTouched; delete out.destTouched;
    if (prodArchType(out.kind) || out.itemId || out.typeId) delete out.dest; else out.dest = out.dest || destGuess(out.kind, out.catId) || 'cons';
    if (out.stock) out.left = typeof l.left === 'number' ? Math.min(l.left, out.count || 1) : out.count || 1; else delete out.left;
    onSave(out); Nav.pop();
  }
  const dl = (id, arr) => html`<datalist id=${id}>${arr.map((x) => html`<option value=${x} />`)}</datalist>`;
  return html`<${Sheet} title=${line ? 'Ürün' : 'Ürün ekle'} left=${html`<button class="linkbtn" onClick=${() => Nav.pop()}>Vazgeç</button>`} right=${html`<button class="linkbtn" id="pr-done" onClick=${save}><b>Tamam</b></button>`}>
    ${l.title && html`<p class="note">🗄️ Arşive girecek: <b>${l.title}</b></p>`}
    ${!at && !l.itemId && !l.typeId && html`<div class="section-h">Nereye gider</div><div id="pr-dest"><${Seg} value=${l.dest || 'cons'} options=${DEST_OPTS} onChange=${(v) => { setPicked(true); up({ dest: v, destTouched: true }); }} /></div>
      <p class="note" style=${{ marginBottom: '8px' }}>Arşiv'de ${({ cons: 'Tüketilebilirler', durable: 'Ev eşyaları', wear: 'Gardırop' })[l.dest || 'cons']} bölümüne gider. ${picked && (l.dest === 'wear' || l.dest === 'durable') ? 'Cinsi listeden seç.' : 'Cinsi yaz; önceden aldıkların önerilir.'}</p>`}
    <div class="group">
      ${picked && (l.dest === 'wear' || l.dest === 'durable') ? (() => {
        const groups = l.dest === 'wear' ? WEAR_CAT_GROUPS : HOME_CATALOG, inG = new Set(groups.flatMap((g) => g[1]).map(pNorm));
        const mine = uniq(prev.filter((x) => lineNature(x.l) === l.dest).map((x) => x.l.kind)).filter((x) => !inG.has(pNorm(x)));
        return html`<${PickOrAdd} id="pr-kind" name="Cins" value=${l.kind || ''} options=${[...groups.flatMap((g) => g[1]), ...mine]} groups=${groups} onChange=${(v) => setKind(v || '')} />`; })()
      : html`<div class="field"><label for="pr-kind">Cins</label><div class="ctl"><input class="in" id="pr-kind" list="dl-kind" placeholder="ör. Fındık kreması, Deterjan" value=${l.kind || ''} autocomplete="off" onInput=${(e) => setKind(e.target.value)} /></div></div>`}
      <div class="field"><label for="pr-brand">Marka</label><div class="ctl"><input class="in" id="pr-brand" list="dl-brand" placeholder="ör. Coca Cola" value=${l.brand || ''} autocomplete="off" onInput=${(e) => up({ brand: e.target.value })} /></div></div>
      <div class="field"><label for="pr-model">Model</label><div class="ctl"><input class="in" id="pr-model" list="dl-model" placeholder="ör. QN70F" value=${l.model || ''} autocomplete="off" onInput=${(e) => up({ model: e.target.value })} /></div></div>
      <div class="field"><label for="pr-qty">Miktar</label><div class="ctl"><input class="in" id="pr-qty" placeholder="ör. 1 lt, 2 kg" value=${l.qty || ''} onInput=${(e) => up({ qty: e.target.value })} /></div></div>
      <div class="field"><label for="pr-count">Adet</label><div class="ctl"><${NumInput} id="pr-count" value=${l.count} onChange=${(v) => up({ count: v > 0 ? Math.round(v) : 1 })} /><span class="unit">adet</span></div></div>
      <div class="field"><label for="pr-price">Ücret</label><div class="ctl"><${NumInput} id="pr-price" value=${l.price} onChange=${(v) => up({ price: v })} /><span class="unit">₺</span></div></div>
      ${!(l.dest === 'wear' || l.dest === 'durable') || l.exp ? html`<div class="field"><label for="pr-exp">Son kullanma tarihi</label><div class="ctl"><input class="in" id="pr-exp" type="date" value=${l.exp ? dayKey(l.exp) : ''} onChange=${(e) => up({ exp: e.target.value ? new Date(e.target.value + 'T12:00:00').getTime() : null })} /></div></div>` : ''}
    </div>
    ${dl('dl-kind', kinds)}${dl('dl-brand', brands)}${dl('dl-model', models)}
    <${PriceHint} line=${l} exceptId=${exceptId} />
    <div class="section-h">Gider kategorisi</div>
    <div class="group"><div class="field"><label for="pr-cat">Kategori</label><div class="ctl"><${CatButton} id="pr-cat" income=${false} value=${l.catId} onChange=${(v) => up({ catId: v, catTouched: true })} /></div></div></div>
    ${l.kind && !prodCatKnown(l.kind) && !at && !WEAR_CAT_LAYER[l.kind] && !HOME_CAT_KIND[l.kind] && html`<p class="note" id="pr-catnew">Bu cinsi ilk kez giriyorsun: kategorisini bir kez seç, sonra hatırlanır.</p>`}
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
  const set = (i, l) => onChange(i == null ? [...lines, l] : lines.map((x, j) => (j === i ? l : x)));
  const del = (i) => onChange(lines.filter((_, j) => j !== i));
  const open = (i) => Nav.push(ProductEditor, { line: i == null ? null : lines[i], exceptId, onSave: (l) => set(i, l), onDel: i == null ? null : () => del(i) });
  const total = prodSum(lines);
  return html`<div class="section-h">Ürünler <span class="right muted">${lines.length ? lines.length + ' ürün' + (total ? ' · ' + F.money(total) : '') : 'isteğe bağlı'}</span></div>
    ${lines.length > 0 && html`<div class="group" id="prod-lines">${lines.map((l, i) => { const t = l.typeId && Store.get('types', l.typeId); return html`<button class="row tap" onClick=${() => open(i)}>
      <span class="badge sm" style=${{ '--c': t ? t.color : '#059669' }}>${t ? t.emoji : '🛒'}</span>
      <div class="main"><div class="title">${prodName(l)}</div><div class="sub">${[l.qty, l.count > 1 && l.count + ' adet', l.exp && 'SKT ' + F.shortDate(l.exp), l.catId && M.path(l.catId), (l.draft || l.itemId) && 'Arşive'].filter(Boolean).join(' · ')}</div></div>
      <div class="num" style=${{ fontWeight: 700 }}>${l.price > 0 ? F.money(l.price) : ''}</div></button>`; })}</div>`}
    <div style=${{ marginTop: '8px' }}><button class="btn block" id="prod-add" onClick=${() => open(null)}>+ Ürün ekle</button></div>
    <p class="note">Ürün ücretleri toplanıp alışverişin tutarı olur (değiştirebilirsin); gider ürün cinsine göre kategori kategori yazılır. Cinsi Kitap, Krampon, Diş fırçası, Film, Dergi, Gazete ya da oyun olan ürünü "Arşive ekle" ile bilgileriyle Arşiv'e de koyarsın.</p>`;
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
  if (!all.length) return html`<div class="section-h">Son kullanma, stok, fiyatlar</div><p class="note">Alışveriş kaydında "+ Ürün ekle" ile girdiğin ürünler burada görünür: son kullanma tarihleri, stok ve fiyat geçmişi.</p>`;
  const cur = sel && byProd.get(sel);
  return html`<div class="section-h" style=${{ marginTop: '22px' }}>Son kullanma, stok, fiyatlar</div>
    <div class="tiles" style=${{ marginTop: '6px' }}>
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
      ${sel === k && html`<div id="price-hist">${c.list.map(({ l, a }) => html`<div class="field"><span class="lbl small">${F.shortDate(a.start)}${placeOrSite(a) ? ' · ' + placeOrSite(a) : ''}</span><div class="ctl num">${l.price > 0 ? F.money(unitPrice(l)) + (l.count > 1 ? ' /adet' : '') : '–'}</div></div>`)}
        ${(() => { const nt = lineNature(c.list[0].l); if (nt !== 'durable' && nt !== 'cons') return null; // v0.88: Eşyalar'da kalıcı / tüketilebilir elle değiştirilir
          return html`<div class="row"><button class="linkbtn small" id="prod-nature" onClick=${() => { for (const { l, a } of c.list) setProdLine(Store.get('activities', a.id) || a, l.id, { durable: nt !== 'durable', dest: nt === 'durable' ? 'cons' : 'durable' }); }}>${nt === 'durable' ? 'Tüketilebilir say' : 'Kalıcı eşya say'}</button><span class="muted small" style=${{ marginLeft: '8px' }}>Şimdi: ${nt === 'durable' ? 'kalıcı eşya' : 'tüketilebilir'}</span></div>`; })()}</div>`}`)}</div>`;
}

// ---------- v0.88 Arşiv › Eşyalar (Ahmet): evdeki kalıcı eşyalar + tüketilebilir ürünler (gıda, temizlik, bakım…) ----------
const catRootName = (id) => { const c = id && Store.get('cats', id); if (!c) return ''; const p = c.parentId && Store.get('cats', c.parentId); return (p || c).name; };
const catSubName = (id) => { const c = id && Store.get('cats', id); return c && c.parentId ? c.name : ''; };
const CONS_ROOTS = ['Yeme-İçme', 'Kişisel Bakım', 'Sağlık'];
/** Ürün satırının yeri: arch (arşive girdi: kitap, krampon…), wear (Gardırop), durable (kalıcı eşya), cons (tüketilebilir). Elle seçilen (l.durable) önce gelir. */
function lineNature(l) {
  if (l.itemId || l.typeId) return 'arch';
  if (l.dest === 'wear' || l.dest === 'durable' || l.dest === 'cons') return l.dest;
  if (catRootName(l.catId) === 'Giyim') return 'wear';
  if (l.durable === true) return 'durable';
  if (l.durable === false) return 'cons';
  if (CONS_ROOTS.includes(catRootName(l.catId)) || catSubName(l.catId) === 'Temizlik Ürünleri' || l.exp || l.stock) return 'cons';
  return 'durable';
}
const capTR = (x) => { const s = String(x || '').trim(); return s ? s.charAt(0).toLocaleUpperCase(TR) + s.slice(1) : ''; };
const setProdLine = (a, id, p) => Store.save('activities', { ...a, values: { ...a.values, products: a.values.products.map((l) => (l.id === id ? { ...l, ...p } : l)) } });
const asSpend = (arr) => arr.filter((x) => x.got).map((x) => ({ start: x.got, cost: { amount: x.price } }));
const ageText = (t) => { const d = Math.floor((Date.now() - t) / 86400000); return d >= 365 ? Math.floor(d / 365) + ' yıl' + (d % 365 >= 30 ? ' ' + Math.floor((d % 365) / 30) + ' ay' : '') : d >= 30 ? Math.floor(d / 30) + ' ay' : d + ' gün'; };

// v0.88.6 (Ahmet): tüketilebilir ürünler ürün ürün: Tür · Marka · Model · Miktar · SKT; ayrıntıda fiyat, tarih, nereden.
const CONS_GROUPS = [['', 'Hepsi'], ['food', '🍎 Yiyecek-içecek'], ['clean', '🧽 Temizlik'], ['care', '🧴 Bakım'], ['other', '📦 Diğer']];
const consGroup = (l) => { const r = catRootName(l.catId), sub = catSubName(l.catId); return sub === 'Temizlik Ürünleri' ? 'clean' : r === 'Yeme-İçme' ? 'food' : r === 'Kişisel Bakım' || r === 'Sağlık' ? 'care' : 'other'; };
function ConsList({ cons }) {
  const [g, setG] = useState('');
  const [view, setView] = useState('list');
  const [n, setN] = useState(30);
  const cnt = (k) => cons.filter((x) => !k || consGroup(x.l) === k).length;
  const list = cons.filter((x) => !g || consGroup(x.l) === g).sort((a, b) => b.got - a.got);
  const now = Date.now();
  return html`<div class="section-h">Aldıklarım <span class="right muted">${cons.length} ürün</span></div>
    <div class="chips" id="cons-grp">${CONS_GROUPS.filter(([k]) => !k || cnt(k)).map(([k, l]) => html`<button class=${'chip' + (g === k ? ' on' : '')} onClick=${() => { setG(k); setN(30); }}>${l} ${cnt(k)}</button>`)}</div>
    <div class="chips" id="cons-view" style=${{ marginTop: '6px' }}>${[['list', '☰ Liste'], ['detail', '📋 Ayrıntılı']].map(([k, l]) => html`<button class=${'chip' + (view === k ? ' on' : '')} onClick=${() => setView(k)}>${l}</button>`)}</div>
    <div class="group" id="cons-list" style=${{ marginTop: '8px' }}>${list.slice(0, n).map(({ l, a, price }) => { const d = l.exp ? Math.ceil((l.exp - now) / 86400000) : null;
      return html`<button class="row tap" onClick=${() => Nav.push(ActivityDetail, { id: a.id })}>
        <span class="badge sm" style=${{ '--c': '#059669' }}>${({ food: '🍎', clean: '🧽', care: '🧴' })[consGroup(l)] || '🛒'}</span>
        <div class="main"><div class="title">${capTR(l.kind) || prodName(l)}</div>
          <div class="sub" style=${{ whiteSpace: 'normal' }}>${[l.brand, l.model, l.qty, l.count > 1 ? l.count + ' adet' : null].filter(Boolean).join(' · ')}${l.exp ? html`${l.brand || l.model || l.qty ? ' · ' : ''}<span class=${d < 0 ? 'expense' : d <= 7 ? 'warn' : ''}>SKT ${F.shortDate(l.exp)}</span>` : ''}</div>
          ${view === 'detail' && html`<div class="sub wd-detail">${[price ? F.money(price) + (l.count > 1 ? ' (' + F.money(unitPrice(l)) + '/adet)' : '') : null, '📅 ' + F.shortDate(a.start), placeOrSite(a) ? '📍 ' + placeOrSite(a) : null, l.catId ? M.path(l.catId) : null].filter(Boolean).join(' · ')}</div>`}</div>
        ${view === 'list' && price > 0 && html`<div class="end expense">${F.money(price)}</div>`}</button>`; })}</div>
    ${list.length > n && html`<button class="btn block" style=${{ marginTop: '8px' }} onClick=${() => setN(n + 30)}>Daha fazla (${list.length - n})</button>`}`;
}
// v0.88.5 (Ahmet): Ev eşyaları ve Tüketilebilirler Arşiv'de AYRI bölüm (mode); sekmeler kalktı.
function HomeStats({ mode = 'durable' }) {
  useStore();
  const tab = mode;
  const [gone, setGone] = useState(false);
  const [kf, setKf] = useState('');
  const [open, setOpen] = useState(null);
  const lines = allProdLines();
  const items = Store.list('items').filter((i) => i.typeId === 'i_home');
  const dur = [
    ...items.map((i) => { const v = i.values || {}; return { key: 'i' + i.id, it: i, title: i.title || 'Adsız', kind: v.kind || 'Diğer', brand: v.brand, model: v.model, room: v.room, warranty: v.warranty, got: Q.itemGot(i), price: i.buy && i.buy.amount > 0 ? i.buy.amount : 0, gone: i.status === 'done', gift: i.acq === 'gift' }; }),
    ...lines.filter((x) => lineNature(x.l) === 'durable').map(({ l, a }) => ({ key: 'l' + l.id, l, a, title: prodName(l), kind: capTR(l.kind) || 'Diğer', brand: l.brand, model: l.model, got: a.start, price: l.price > 0 ? l.price : 0, gone: !!l.gone, where: placeOrSite(a), count: l.count })),
  ].sort((x, y) => (y.got || 0) - (x.got || 0));
  const cons = lines.filter((x) => lineNature(x.l) === 'cons').map(({ l, a }) => ({ l, a, got: a.start, price: l.price > 0 ? l.price : 0 }));
  const have = dur.filter((x) => !x.gone);
  const now = new Date(), m0 = new Date(now.getFullYear(), now.getMonth(), 1).getTime(), y0 = new Date(now.getFullYear(), 0, 1).getTime();
  const sum = (arr) => arr.reduce((t, x) => t + (x.price || 0), 0);
  const consMonth = sum(cons.filter((x) => x.got >= m0)), consYear = sum(cons.filter((x) => x.got >= y0));
  const tabs = null;
  const tiles = tab === 'cons' ? html`<div class="tiles" style=${{ marginTop: '12px' }}>
      <${Tile} k="Bu ay" v=${F.money(consMonth)} cls=${consMonth ? 'expense' : ''} />
      <${Tile} k="Toplam harcanan" v=${F.money(sum(cons))} cls=${sum(cons) ? 'expense' : ''} />
      <${Tile} k="Alışveriş" v=${new Set(cons.map((x) => x.a.id)).size} />
    </div>` : html`<div class="tiles" style=${{ marginTop: '12px' }}>
      <${Tile} k="Evdeki eşya" v=${have.length} />
      <${Tile} k="Eşyalara harcanan" v=${F.money(sum(dur))} cls=${sum(dur) ? 'expense' : ''} />
      <${Tile} k=${now.getFullYear() + ' alınan'} v=${dur.filter((x) => x.got >= y0).length} />
    </div>`;
  if (tab === 'cons') {
    const months = cons.length ? Math.max(1, Math.round((Date.now() - Math.min(...cons.map((x) => x.got))) / (30.44 * 86400000))) : 1;
    const byCat = {}, byProd = new Map(), byWhere = {};
    for (const x of cons) {
      if (x.price) { const c = x.l.catId ? M.path(x.l.catId) : 'Kategorisiz'; byCat[c] = (byCat[c] || 0) + x.price; }
      const k = prodKey(x.l), e = byProd.get(k) || { name: prodName({ kind: x.l.kind, brand: x.l.brand, model: x.l.model }), value: 0 }; e.value += x.l.count || 1; byProd.set(k, e);
      const w = placeOrSite(x.a); if (w && x.price) byWhere[w] = (byWhere[w] || 0) + x.price;
    }
    const rows = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([name, value]) => ({ name, value }));
    return html`${tiles}${tabs}
      ${cons.length ? html`<div class="tiles" style=${{ marginTop: '12px' }}>
          <${Tile} k=${now.getFullYear() + ' harcama'} v=${F.money(consYear)} cls=${consYear ? 'expense' : ''} />
          <${Tile} k="Aylık ortalama" v=${F.money(sum(cons) / months)} />
          <${Tile} k="Farklı ürün" v=${byProd.size} />
        </div>
        <${ConsList} cons=${cons} />
        <${TheatreCount} all=${asSpend(cons)} u="ürün" w=${['tüketilebilir harcaması', 'alınan ürün']} idp="cs" whatL=${['Ürün sayısı', 'Harcama']} />
        ${Object.keys(byCat).length > 0 && html`<div class="section-h">Kategorilere göre harcama</div><div id="cons-cats"><${HBars} rows=${rows(byCat)} fmt=${F.money} tone="expense" /></div>`}
        <div class="section-h">En çok aldıklarım</div><div id="cons-top"><${HBars} rows=${[...byProd.values()].sort((a, b) => b.value - a.value).slice(0, 10)} fmt=${(v) => v + ' adet'} /></div>
        ${Object.keys(byWhere).length > 0 && html`<div class="section-h">Nereden aldım</div><${HBars} rows=${rows(byWhere).slice(0, 8)} fmt=${F.money} tone="expense" />`}
        <p class="note">Yiyecek, içecek, temizlik ve bakım ürünleri, son kullanma tarihi ya da stok takibi olanlar burada sayılır. Bir ürünü ev eşyası saymak için aşağıda Ürünler listesinde ona dokun; Ev eşyaları bölümüne geçer.</p>`
      : html`<${Empty} title="Henüz tüketilebilir ürün yok">Alışveriş kaydında "+ Ürün ekle" ile gıda, temizlik ya da bakım ürünü girince burada görünür.<//>`}`;
  }
  const kinds = {}; for (const x of have) kinds[x.kind] = (kinds[x.kind] || 0) + 1;
  const kindRows = Object.entries(kinds).sort((a, b) => b[1] - a[1]);
  const list = (gone ? dur.filter((x) => x.gone) : have).filter((x) => !kf || x.kind === kf);
  const rooms = {}; for (const x of have) if (x.room) rooms[x.room] = (rooms[x.room] || 0) + 1;
  const brands = {}; for (const x of have) if (x.brand) { const b = capTR(x.brand); brands[b] = (brands[b] || 0) + 1; }
  const priced = dur.filter((x) => x.price).sort((a, b) => b.price - a.price).slice(0, 5);
  const oldest = have.filter((x) => x.got).sort((a, b) => a.got - b.got).slice(0, 5);
  const warr = have.filter((x) => x.warranty && x.warranty > Date.now() - 30 * 86400000).sort((a, b) => a.warranty - b.warranty);
  const rowsOf = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([name, value]) => ({ name, value }));
  const tap = (x) => (x.it ? Nav.push(ItemDetail, { id: x.it.id }) : setOpen(open === x.key ? null : x.key));
  return html`${tiles}${tabs}
    <div style=${{ marginTop: '10px' }}><button class="btn primary block" id="home-add" onClick=${() => Nav.push(ItemEditor, { typeId: 'i_home' })}>+ Eşya ekle</button></div>
    ${kindRows.length > 1 && html`<div class="chips" style=${{ marginTop: '10px' }}><button class=${'chip' + (!kf ? ' on' : '')} onClick=${() => setKf('')}>Hepsi ${have.length}</button>${kindRows.map(([k, n]) => html`<button class=${'chip' + (kf === k ? ' on' : '')} onClick=${() => setKf(kf === k ? '' : k)}>${k} ${n}</button>`)}</div>`}
    <div class="section-h"><span>${gone ? 'Artık olmayanlar' : kf || 'Evimdeki eşyalar'}</span><span class="right"><button class="linkbtn small" id="home-gone" onClick=${() => setGone(!gone)}>${gone ? 'Evdekiler' : 'Artık olmayanlar'}</button></span></div>
    ${list.length ? html`<div class="group" id="home-list">${list.map((x) => html`<button class="row tap" onClick=${() => tap(x)}>
        <${Badge} emoji=${x.it ? '🛋️' : '🛒'} color="#7c2d12" />
        <div class="main"><div class="title">${x.title}</div><div class="sub">${[x.it && x.kind !== 'Diğer' ? x.kind : null, x.brand, x.model, x.room, x.gift ? 'hediye' : null, x.got ? F.shortDate(x.got) : null, x.where].filter(Boolean).join(' · ')}</div></div>
        ${x.price > 0 && html`<div class="end expense">${F.money(x.price)}</div>`}</button>
      ${open === x.key && x.l && html`<div class="row" id="home-line-acts" style=${{ gap: '14px', flexWrap: 'wrap' }}>
        <button class="linkbtn small" onClick=${() => setProdLine(x.a, x.l.id, { gone: !x.gone })}>${x.gone ? 'Hâlâ evde' : 'Artık yok'}</button>
        <button class="linkbtn small" onClick=${() => { setProdLine(x.a, x.l.id, { durable: false, dest: 'cons' }); setOpen(null); }}>Tüketilebilir say</button>
        <button class="linkbtn small" onClick=${() => Nav.push(ActivityDetail, { id: x.a.id })}>Alışverişi aç</button></div>`}`)}</div>`
      : html`<div class="group"><div class="row muted">${gone ? 'Elden çıkardığın eşya yok.' : dur.length ? 'Bu türde eşya yok.' : 'Henüz eşya yok. "+ Eşya ekle" ile evindekileri gir; alışverişte aldığın kalıcı ürünler de buraya kendiliğinden gelir.'}</div></div>`}
    ${dur.length > 0 && html`<${TheatreCount} all=${asSpend(dur)} u="eşya" w=${['eşya harcaması', 'alınan eşya']} idp="hm" defUnit="year" whatL=${['Eşya sayısı', 'Harcama']} />`}
    ${priced.length > 0 && html`<div class="section-h">En pahalı eşyalar</div><div id="home-exp"><${HBars} rows=${priced.map((x) => ({ name: x.title, value: x.price }))} fmt=${F.money} tone="expense" /></div>`}
    ${oldest.length > 0 && html`<div class="section-h">En eski eşyalar</div><div class="group">${oldest.map((x) => html`<div class="field"><span class="lbl">${x.title}</span><div class="ctl num">${ageText(x.got)} · ${F.shortDate(x.got)}</div></div>`)}</div>`}
    ${warr.length > 0 && html`<div class="section-h">Garanti</div><div class="group" id="home-warr">${warr.map((x) => { const d = Math.ceil((x.warranty - Date.now()) / 86400000);
      return html`<div class="field"><span class="lbl">${x.title}</span><div class=${'ctl num ' + (d < 0 ? 'expense' : d <= 60 ? 'warn' : '')}>${d < 0 ? 'bitti (' + F.shortDate(x.warranty) + ')' : d + ' gün kaldı'}</div></div>`; })}</div>`}
    ${kindRows.length > 0 && html`<div class="section-h">Türlere göre</div><${HBars} rows=${kindRows.map(([name, value]) => ({ name, value }))} fmt=${(v) => v + ' eşya'} />`}
    ${Object.keys(rooms).length > 0 && html`<div class="section-h">Odalara göre</div><${HBars} rows=${rowsOf(rooms)} fmt=${(v) => v + ' eşya'} />`}
    ${Object.keys(brands).length > 1 && html`<div class="section-h">Markalar</div><${HBars} rows=${rowsOf(brands).slice(0, 8)} fmt=${(v) => v + ' eşya'} />`}
    <p class="note">Bir eşyayı artık kullanmıyorsan "Artık yok" seç; harcaması kalır, evdeki sayıdan düşer. Giysiler Gardırop'ta, gıda/temizlik/bakım ürünleri Tüketilebilirler'de, kitap/oyun/krampon gibi arşive girenler kendi bölümlerinde.</p>`;
}
