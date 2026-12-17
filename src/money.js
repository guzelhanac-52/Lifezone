/* Gelir-gider: hesaplar, iki seviyeli kategoriler, hareketler, transferler. */

// ---------- Hazır kategoriler ve hesaplar ----------
const trSlug = (s) => s.toLocaleLowerCase(TR).replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const catId = (income, main, sub) => (income ? 'ci-' : 'ce-') + trSlug(main) + (sub ? '--' + trSlug(sub) : '');
const DEFAULT_CATS = {
  expense: [
    ['Araba', '🚗', ['Bakım Onarım', 'Benzin', 'LPG', 'Aksesuar', 'Yedek Parça']],
    ['Giyim', '👕', ['Ayakkabı', 'Üst Giyim', 'Alt Giyim', 'İç Giyim', 'Aksesuar']],
    ['Yeme-İçme', '🍽️', ['Kahvaltı', 'Öğle Yemeği', 'Akşam Yemeği', 'Atıştırmalıklar', 'İçecekler', 'Mutfak Alışverişi']],
    ['Eğlence', '🎟️', ['Sinema Bileti', 'Film Ücreti', 'Tiyatro Bileti', 'Konser Bileti', 'Futbol Maç Bileti', 'Basketbol Maç Bileti', 'Müzekart Yıllık Ücreti', 'Gazete', 'Dergi']],
    ['Faturalar', '🧾', ['Elektrik Faturası', 'Su Faturası', 'Doğalgaz Faturası', 'İnternet Faturası', 'Telefon Faturası']],
    ['Ev', '🏠', ['Ev Eşyası', 'Tadilat', 'Usta İşçilik', 'Temizlik Ürünleri']],
    ['Seyahat', '✈️', ['Uçak Bileti', 'Otobüs Bileti', 'Tren Bileti', 'Taksi Ücreti', 'Ankara Kart Dolum']],
    // Hazır aktivite türlerinin ihtiyaç duyduğu ek ana kategoriler (silinebilir).
    ['Spor', '⚽', ['Halı Saha Ücreti', 'Basketbol Sahası Ücreti']],
    ['Kişisel Bakım', '💈', ['Sakal Tıraşı']],
    ['Sağlık', '🏥', []],
    ['Eğitim', '🎓', ['Kitap', 'Sınav Ücreti', 'Eğitim Ücreti']],
    ['Kitap ve Oyun', '📚', ['PS5 Oyunu', 'PC Oyunu']],
    ['Diğer', '📦', []],
  ],
  income: [
    ['Maaş', '💼', []],
    ['Maaş Kıst Ödemesi', '💼', []],
    ['Harcırah', '🧳', []],
    ['Harcırah Avansı', '🧳', []],
    ['Aileden Gelen Bağışlar', '👨‍👩‍👧', []],
    ['Karımdan Gelen Bağışlar', '❤️', []],
    ['Diğer Gelir', '💰', []],
  ],
};
const ACCOUNT_KINDS = { bank: 'Vadesiz hesap', card: 'Kredi kartı', loan: 'Kredi', cash: 'Nakit', other: 'Diğer' };
const ACCOUNT_EMOJI = { bank: '🏦', card: '💳', loan: '🏠', cash: '💵', other: '👛' };
const CURRENCIES = { TRY: '₺', EUR: '€', USD: '$' };
const DEFAULT_ACCOUNTS = [
  ['halk', 'Halkbank Vadesiz Hesap', 'bank'], ['ziraat', 'Ziraat Bankası Vadesiz Hesap', 'bank'], ['vakif', 'Vakıfbank Vadesiz Hesap', 'bank'],
  ['is', 'İş Bankası Vadesiz Hesap', 'bank'], ['halk-eur', 'Halkbank Euro Hesabı', 'bank', 'EUR'], ['halk-kk', 'Halkbank Kredi Kartı', 'card'],
  ['is-kk', 'İş Bankası Kredi Kartı', 'card'], ['vakif-kk', 'Vakıfbank Kredi Kartı', 'card'], ['vakif-sanal', 'Vakıfbank Sanal Kart', 'card'],
  ['is-konut', 'İş Bankası Konut Kredisi Hesabı', 'loan'], ['nakit', 'Nakit', 'cash'],
];
// Hazır türlerin varsayılan kategorisi.
const TYPE_CAT = {
  haircut: ['Kişisel Bakım'], football: ['Spor', 'Halı Saha Ücreti'], basketball: ['Spor', 'Basketbol Sahası Ücreti'], gym: ['Spor'], film: ['Eğlence', 'Sinema Bileti'], theatre: ['Eğlence', 'Tiyatro Bileti'],
  concert: ['Eğlence', 'Konser Bileti'], match: ['Eğlence'], travel: ['Seyahat'], hospital: ['Sağlık'], education: ['Eğitim', 'Eğitim Ücreti'], exam: ['Eğitim', 'Sınav Ücreti'], shopping: ['Diğer'],
  food: ['Yeme-İçme'], coffee: ['Yeme-İçme', 'İçecekler'], i_book: ['Eğitim', 'Kitap'], i_magazine: ['Eğlence', 'Dergi'], i_newspaper: ['Eğlence', 'Gazete'],
  i_ps5: ['Kitap ve Oyun', 'PS5 Oyunu'], i_pc: ['Kitap ve Oyun', 'PC Oyunu'], i_series: ['Eğlence'], i_clothes: ['Giyim'], i_home: ['Ev', 'Ev Eşyası'],
  i_toothbrush: ['Kişisel Bakım'], i_cleats: ['Giyim', 'Ayakkabı'], transport: ['Seyahat'], i_brushhead: ['Kişisel Bakım'],
};
// Eski sürümdeki düz kategori adlarının yeni karşılığı.
const LEGACY_EXP = { 'Spor': ['Spor'], 'Eğlence': ['Eğlence'], 'Yemek': ['Yeme-İçme'], 'Kafe': ['Yeme-İçme', 'İçecekler'], 'Market': ['Yeme-İçme', 'Mutfak Alışverişi'],
  'Ulaşım': ['Seyahat'], 'Seyahat': ['Seyahat'], 'Kişisel bakım': ['Kişisel Bakım'], 'Sağlık': ['Sağlık'], 'Fatura': ['Faturalar'], 'Kira': ['Ev'], 'Alışveriş': ['Diğer'], 'Eğitim': ['Eğitim'], 'Diğer': ['Diğer'] };
const LEGACY_INC = { 'Maaş': ['Maaş'] };

function seedMoney() {
  if (Store.data.cats.size === 0) {
    for (const income of [false, true]) {
      (income ? DEFAULT_CATS.income : DEFAULT_CATS.expense).forEach(([name, emoji, subs], i) => {
        const pid = catId(income, name);
        Store.save('cats', { id: pid, name, emoji, income, parentId: null, order: i });
        subs.forEach((sn, j) => Store.save('cats', { id: catId(income, name, sn), name: sn, income, parentId: pid, order: j }));
      });
    }
  }
  if (Store.data.accounts.size === 0) {
    DEFAULT_ACCOUNTS.forEach(([id, name, kind, cur], i) => Store.save('accounts', { id: 'acc-' + id, name, kind, currency: cur || 'TRY', opening: 0, order: i }));
  }
}

// ---------- Sorgular ----------
const M = {
  cats: (income) => Store.list('cats').filter((c) => !!c.income === !!income),
  mains: (income) => M.cats(income).filter((c) => !c.parentId).sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
  subs: (pid) => Store.list('cats').filter((c) => c.parentId === pid).sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
  accounts: (all = false) => Store.list('accounts').filter((a) => all || !a.archived).sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
  /** Ad yolundan kategori kimliği (varsa). */
  byPath(income, path) { if (!path) return null; const id = catId(income, path[0], path[1]); return Store.get('cats', id) ? id : (Store.get('cats', catId(income, path[0])) ? catId(income, path[0]) : null); },
  other(income) { return M.byPath(income, [income ? 'Diğer Gelir' : 'Diğer']) || (M.mains(income)[0] || {}).id || null; },
  /** Bir ücret/hareketin kategorisi: yeni kimlik, yoksa eski düz addan eşleme. */
  resolve(x, income) {
    if (x && x.catId && Store.get('cats', x.catId)) return x.catId;
    const name = x && x.category;
    if (name) {
      const byName = M.cats(income).find((c) => c.name === name);
      if (byName) return byName.id;
      // "Ana › Alt" yazılmış ama alt kategori silinmişse ana kategoriye düş.
      const [pn, sn] = name.split(' › ');
      const pm = M.mains(income).find((c) => c.name === pn);
      if (pm) { const sc = sn && M.subs(pm.id).find((c) => c.name === sn); return sc ? sc.id : pm.id; }
      const p = (income ? LEGACY_INC : LEGACY_EXP)[name];
      const id = M.byPath(income, p);
      if (id) return id;
    }
    return M.other(income);
  },
  typeCat(type) { return (type && type.catId && Store.get('cats', type.catId)) ? type.catId : M.byPath(false, TYPE_CAT[type && type.id]) || M.resolve({ category: type && type.category }, false); },
  main(id) { const c = Store.get('cats', id); return c ? (c.parentId ? c.parentId : c.id) : null; },
  path(id) { const c = Store.get('cats', id); if (!c) return 'Kategorisiz'; const p = c.parentId && Store.get('cats', c.parentId); return p ? `${p.name} › ${c.name}` : c.name; },
  emoji(id) { const c = Store.get('cats', id); if (!c) return '🧾'; const p = c.parentId && Store.get('cats', c.parentId); return (p || c).emoji || '🧾'; },
  cur: (accId) => { const a = Store.get('accounts', accId); return (a && a.currency) || 'TRY'; },
  fmt(v, cur = 'TRY') { return cur === 'TRY' ? F.money(v) : new Intl.NumberFormat(TR, { style: 'currency', currency: cur, maximumFractionDigits: 2 }).format(v || 0); },
  /** Bugüne kadarki bakiye: açılış + gelirler − giderler ± transferler. */
  balance(accId, until = Date.now()) {
    const a = Store.get('accounts', accId);
    let b = (a && a.opening) || 0;
    for (const m of Q.moneyMoves()) {
      if (m.date > until) continue;
      if (m.kind === 'transfer') { if (m.accountId === accId) b -= m.amount; if (m.toAccountId === accId) b += (m.toAmount || m.amount); }
      else if (m.accountId === accId) b += m.income ? m.amount : -m.amount;
    }
    return b;
  },
};

// ---------- Ortak giriş parçaları ----------
function CatButton({ income, value, onChange, id }) {
  return html`<button class="linkbtn" id=${id} onClick=${() => Nav.push(CatPicker, { income, value, onPick: onChange })}>${value ? M.path(value) : 'Seç'}</button>`;
}
function AccountSelect({ value, onChange, id, exclude }) {
  const accs = M.accounts().filter((a) => a.id !== exclude || a.id === value);
  return html`<select class="in" id=${id} value=${value || ''} onChange=${(e) => onChange(e.target.value || null)}>
    <option value="">Hesap seçilmedi</option>
    ${accs.map((a) => html`<option value=${a.id}>${a.name}${a.currency && a.currency !== 'TRY' ? ' (' + a.currency + ')' : ''}</option>`)}
  </select>`;
}
/** En son kullanılan hesap (yeni kayıtlarda varsayılan). */
function lastAccount() { return (M.accounts().slice().sort((a, b) => (b.lastUsed || 0) - (a.lastUsed || 0))[0] || {}).id || null; }
function touchAccount(id) { const a = Store.get('accounts', id); if (a) Store.save('accounts', { ...a, lastUsed: Date.now() }); }

function CatPicker({ income, value, onPick }) {
  useStore();
  const [open, setOpen] = useState(() => M.main(value));
  const [q, setQ] = useState('');
  const pick = (id) => { onPick(id); Nav.pop(); };
  const mains = M.mains(income);
  const ql = q.toLocaleLowerCase(TR);
  const hits = q ? M.cats(income).filter((c) => M.path(c.id).toLocaleLowerCase(TR).includes(ql)) : null;
  return html`<${Sheet} title=${income ? 'Gelir kategorisi' : 'Gider kategorisi'} left=${html`<${Back} />`} right=${html`<button class="linkbtn" onClick=${() => Nav.push(CategoriesScreen, { income })}>Düzenle</button>`}>
    <div class="group"><div class="field"><span class="muted"><${Icon} name="search" size=${18} /></span>
      <input class="in" id="cat-q" style=${{ textAlign: 'left' }} placeholder="Kategori ara" value=${q} onInput=${(e) => setQ(e.target.value)} /></div></div>
    ${hits ? html`<div class="group" style=${{ marginTop: '12px' }}>${hits.map((c) => html`<button class="row tap" onClick=${() => pick(c.id)}>
        <span class="badge sm">${M.emoji(c.id)}</span><div class="main"><div class="title">${M.path(c.id)}</div></div>${c.id === value && html`<span class="income">✓</span>`}</button>`)}
        ${hits.length === 0 && html`<div class="row muted">Bulunamadı</div>`}</div>`
    : html`<div class="group" style=${{ marginTop: '12px' }}>${mains.map((c) => {
        const subs = M.subs(c.id), isOpen = open === c.id;
        return html`<div class="catblock">
          <div class="row">
            <button class="main rowbtn" onClick=${() => pick(c.id)}><span class="badge sm">${c.emoji || '🧾'}</span><span class="title">${c.name}</span>${c.id === value && html`<span class="income"> ✓</span>`}</button>
            ${subs.length > 0 && html`<button class="iconbtn" aria-label=${c.name + ' alt kategorileri'} aria-expanded=${isOpen} onClick=${() => setOpen(isOpen ? null : c.id)}>${isOpen ? '▴' : '▾'}</button>`}
          </div>
          ${isOpen && subs.map((sc) => html`<button class="row tap sub" onClick=${() => pick(sc.id)}><div class="main"><div class="title">${sc.name}</div></div>${sc.id === value && html`<span class="income">✓</span>`}</button>`)}
        </div>`;
      })}</div>`}
    <p class="note">Ana kategoriye dokunursan ana kategori, oka dokunup alt kategoriyi seçersen alt kategori yazılır.</p>
  <//>`;
}

// ---------- Sekme ----------
function FinanceTab() {
  useStore();
  const [month, setMonth] = useState(startOfMonth(new Date()));
  const [openCat, setOpenCat] = useState(null);
  const [accFilter, setAccFilter] = useState('');
  const first = startOfMonth(month), next = addMonths(first, 1);
  const monthMoves = Q.moneyMoves().filter((m) => m.date >= first.getTime() && m.date < next.getTime());
  const moves = monthMoves.filter((m) => !accFilter || m.accountId === accFilter || m.toAccountId === accFilter);
  const tl = moves.filter((m) => m.kind !== 'transfer' && M.cur(m.accountId) === 'TRY');
  const income = tl.filter((m) => m.income).reduce((s, m) => s + m.amount, 0);
  const expense = tl.filter((m) => !m.income).reduce((s, m) => s + m.amount, 0);
  const byMain = {}, bySub = {};
  for (const m of tl) if (!m.income) {
    const mid = M.main(m.catId) || 'none';
    byMain[mid] = (byMain[mid] || 0) + m.amount;
    (bySub[mid] = bySub[mid] || {})[m.catId] = (bySub[mid][m.catId] || 0) + m.amount;
  }
  const mains = Object.entries(byMain).sort((a, b) => b[1] - a[1]);
  const groups = [];
  for (const m of moves) {
    const k = dayKey(m.date);
    if (!groups.length || groups[groups.length - 1].k !== k) groups.push({ k, d: m.date, items: [] });
    groups[groups.length - 1].items.push(m);
  }
  const accs = M.accounts();
  const total = accs.filter((a) => (a.currency || 'TRY') === 'TRY').reduce((s, a) => s + M.balance(a.id), 0);
  const fa = accFilter && Store.get('accounts', accFilter);
  return html`<div class="screen">
    <${TopBar} title="Gelir-Gider"><button class="linkbtn" id="money-stats" onClick=${() => Nav.push(MoneyStatsSheet)}>📊 İstatistik</button><button class="iconbtn" aria-label="Hesaplar ve kategoriler" onClick=${() => Nav.push(MoneySettings)}><${Icon} name="edit" size=${18} /></button><//>
    <div class="wrap">
      <div class="money-actions">
        <button class="btn" onClick=${() => Nav.push(MoneyEditor, { kind: 'expense', accountId: accFilter || undefined })}><b class="expense">−</b> Gider</button>
        <button class="btn" onClick=${() => Nav.push(MoneyEditor, { kind: 'income', accountId: accFilter || undefined })}><b class="income">+</b> Gelir</button>
        <button class="btn" onClick=${() => Nav.push(MoneyEditor, { kind: 'transfer', accountId: accFilter || undefined })}>⇄ Transfer</button>
      </div>
      <div class="section-h"><span>Hesaplar</span><span class="right num">Toplam ${F.money(total)}</span></div>
      <div class="accs">${accs.map((a) => {
        const b = M.balance(a.id);
        return html`<button class=${'acc' + (accFilter === a.id ? ' on' : '')} onClick=${() => setAccFilter(accFilter === a.id ? '' : a.id)}>
          <span class="acc-k">${ACCOUNT_EMOJI[a.kind] || '👛'} ${ACCOUNT_KINDS[a.kind] || ''}</span>
          <span class="acc-n">${a.name}</span>
          <span class=${'acc-b num ' + (b < 0 ? 'expense' : '')}>${M.fmt(b, a.currency)}</span>
        </button>`;
      })}
        <button class="acc add" onClick=${() => Nav.push(AccountEditor, {})}><span class="acc-n">+ Hesap ekle</span></button>
      </div>
      ${fa && html`<div class="banner" style=${{ display: 'flex', alignItems: 'center', gap: '8px' }}><span style=${{ flex: 1 }}>Sadece <b>${fa.name}</b> gösteriliyor</span>
        <button class="btn small" onClick=${() => Nav.push(AccountDetail, { id: fa.id })}>Hesap</button><button class="btn small" onClick=${() => setAccFilter('')}>Tümü</button></div>`}
      <div class="cal-h" style=${{ margin: '16px 0 10px' }}>
        <button class="iconbtn" aria-label="Önceki ay" onClick=${() => setMonth(addMonths(first, -1))}><${Icon} name="back" size=${18} /></button>
        <h2 style=${{ fontSize: '18px' }}>${F.monthTitle(first)}</h2>
        <button class="iconbtn" aria-label="Sonraki ay" onClick=${() => setMonth(addMonths(first, 1))}><${Icon} name="right" size=${18} /></button>
      </div>
      <div class="tiles">
        <${Tile} k="Gelir" v=${F.money(income)} cls="income" />
        <${Tile} k="Gider" v=${F.money(expense)} cls="expense" />
        <${Tile} k="Net" v=${F.money(income - expense)} cls=${income - expense >= 0 ? 'income' : 'expense'} />
      </div>
      ${mains.length > 0 && html`<div class="section-h">Giderler, kategoriye göre</div>
        <div class="group">${mains.map(([mid, v]) => {
          const c = Store.get('cats', mid), subs = Object.entries(bySub[mid] || {}).sort((a, b) => b[1] - a[1]);
          const isOpen = openCat === mid;
          return html`<button class="row tap" style=${{ display: 'block' }} onClick=${() => setOpenCat(isOpen ? null : mid)} aria-expanded=${isOpen}>
            <div style=${{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}><span>${c ? (c.emoji || '🧾') + ' ' + c.name : 'Kategorisiz'} <span class="muted small">${subs.length > 1 || (subs[0] && subs[0][0] !== mid) ? (isOpen ? '▴' : '▾') : ''}</span></span><span class="num">${F.money(v)}</span></div>
            <div class="bar"><i style=${{ width: Math.max(2, (v / mains[0][1]) * 100) + '%' }}></i></div>
            ${isOpen && html`<div class="subcats">${subs.map(([sid, sv]) => html`<div><span>${sid === mid ? 'Genel' : (Store.get('cats', sid) || {}).name}</span><span class="num">${F.money(sv)}</span></div>`)}</div>`}
          </button>`;
        })}</div>`}
      ${groups.map((g) => html`<div class="section-h">${F.dayTitle(g.d)}</div>
        <div class="group">${g.items.map((m) => html`<${MoveRow} m=${m} />`)}</div>`)}
      ${moves.length === 0 && html`<${Empty} title="Bu ay hareket yok">Ücretli aktiviteler buraya kendiliğinden düşer. Maaş, fatura gibi hareketleri yukarıdaki düğmelerle ekleyebilirsin.<//>`}
      ${monthMoves.some((m) => M.cur(m.accountId) !== 'TRY') && html`<p class="note">Döviz hesaplarındaki hareketler TL toplamlarına katılmaz.</p>`}
    </div>
  </div>`;
}

function MoveRow({ m }) {
  const a = m.activityId && Store.get('activities', m.activityId);
  const it = m.itemId && Store.get('items', m.itemId);
  const t = (a || it) && Store.get('types', (a || it).typeId);
  const acc = Store.get('accounts', m.accountId), to = Store.get('accounts', m.toAccountId);
  const open = () => m.activityId ? Nav.push(ActivityDetail, { id: m.activityId }) : m.itemId ? Nav.push(ItemDetail, { id: m.itemId }) : Nav.push(MoneyEditor, { id: m.id });
  const cur = M.cur(m.accountId);
  if (m.kind === 'transfer') {
    return html`<button class="row tap" onClick=${open}>
      <${Badge} emoji="⇄" color="#475569" />
      <div class="main"><div class="title">${m.note || 'Transfer'}</div><div class="sub">${(acc ? acc.name : '?') + ' → ' + (to ? to.name : '?')} · ${F.time(m.date)}</div></div>
      <div class="end">${M.fmt(m.amount, cur)}</div></button>`;
  }
  return html`<button class="row tap" onClick=${open}>
    <${Badge} emoji=${t ? t.emoji : M.emoji(m.catId)} color=${t ? t.color : m.income ? '#1f8a4c' : '#b4452f'} />
    <div class="main"><div class="title">${m.title}</div><div class="sub">${[M.path(m.catId), acc && acc.name, F.time(m.date)].filter(Boolean).join(' · ')}</div></div>
    <div class=${'end num ' + (m.income ? 'income' : '')}>${(m.income ? '+' : '−') + M.fmt(m.amount, cur)}</div>
  </button>`;
}

function MoneyEditor({ id, kind, accountId }) {
  useStore();
  const existing = Store.get('money', id);
  const [s, setS] = useState(() => {
    if (existing) {
      const k = existing.kind || (existing.income ? 'income' : 'expense');
      return { ...existing, kind: k, catId: k === 'transfer' ? null : M.resolve(existing, k === 'income') };
    }
    const k = kind || 'expense';
    return { kind: k, amount: null, catId: k === 'transfer' ? null : M.other(k === 'income'), accountId: accountId || lastAccount(), toAccountId: null, toAmount: null, date: Date.now(), note: '' };
  });
  const up = (p) => setS((x) => ({ ...x, ...p }));
  const isT = s.kind === 'transfer';
  const cross = isT && s.toAccountId && M.cur(s.accountId) !== M.cur(s.toAccountId);
  const ok = s.amount > 0 && (!isT || (s.accountId && s.toAccountId && s.accountId !== s.toAccountId));
  const save = () => {
    if (!ok) return;
    const rec = { id: existing ? existing.id : undefined, kind: s.kind, income: s.kind === 'income', amount: s.amount, date: s.date, note: (s.note || '').trim(), accountId: s.accountId || null };
    if (isT) Object.assign(rec, { toAccountId: s.toAccountId, toAmount: cross && s.toAmount > 0 ? s.toAmount : null });
    else Object.assign(rec, { catId: s.catId, category: M.path(s.catId) });
    Store.save('money', rec);
    if (s.accountId) touchAccount(s.accountId);
    toast('Kaydedildi'); Nav.pop();
  };
  const del = () => askConfirm('Bu hareket silinsin mi?', 'Sil', () => { Store.remove('money', id); Nav.pop(); });
  const cur = CURRENCIES[M.cur(s.accountId)] || '₺';
  const title = existing ? 'Hareketi düzenle' : isT ? 'Transfer' : s.kind === 'income' ? 'Gelir ekle' : 'Gider ekle';
  return html`<${Sheet} title=${title} right=${html`<button class="linkbtn" disabled=${!ok} onClick=${save}>Kaydet</button>`}>
    <${Seg} value=${s.kind} options=${[['expense', 'Gider'], ['income', 'Gelir'], ['transfer', 'Transfer']]}
      onChange=${(v) => up({ kind: v, catId: v === 'transfer' ? null : M.other(v === 'income') })} />
    <div class="group" style=${{ marginTop: '12px' }}>
      <div class="field"><label for="m-amount">Tutar</label><div class="ctl"><${NumInput} id="m-amount" value=${s.amount} onChange=${(v) => up({ amount: v })} /><span class="unit">${cur}</span></div></div>
      ${!isT && html`<div class="field"><label for="m-cat">Kategori</label><div class="ctl"><${CatButton} id="m-cat" income=${s.kind === 'income'} value=${s.catId} onChange=${(v) => up({ catId: v })} /></div></div>`}
      <div class="field"><label for="m-acc">${isT ? 'Nereden' : 'Hesap'}</label><div class="ctl"><${AccountSelect} id="m-acc" value=${s.accountId} onChange=${(v) => up({ accountId: v })} /></div></div>
      ${isT && html`<div class="field"><label for="m-to">Nereye</label><div class="ctl"><${AccountSelect} id="m-to" value=${s.toAccountId} exclude=${s.accountId} onChange=${(v) => up({ toAccountId: v })} /></div></div>`}
      ${cross && html`<div class="field"><label for="m-toamt">Geçen tutar</label><div class="ctl"><${NumInput} id="m-toamt" value=${s.toAmount} onChange=${(v) => up({ toAmount: v })} /><span class="unit">${CURRENCIES[M.cur(s.toAccountId)]}</span></div></div>`}
      <div class="field"><label for="m-date">Tarih</label><div class="ctl"><input class="in" id="m-date" type="datetime-local" value=${toLocalInput(s.date)} onInput=${(e) => up({ date: fromLocalInput(e.target.value) })} onChange=${(e) => up({ date: fromLocalInput(e.target.value) })} /></div></div>
      <div class="field"><label for="m-note">Açıklama</label><div class="ctl"><input class="in" id="m-note" placeholder=${isT ? 'ör. Kredi kartı ödemesi' : 'ör. Ekim maaşı'} value=${s.note} onInput=${(e) => up({ note: e.target.value })} /></div></div>
    </div>
    ${isT && html`<p class="note">Kredi kartı borcu ödemesi, kredi taksiti, hesaplar arası para aktarımı ve bankamatikten nakit çekme transferdir. Gelir veya gider sayılmaz, sadece bakiyeleri değiştirir.</p>`}
    <div style=${{ display: 'grid', gap: '10px', marginTop: '20px' }}>
      <button class="btn primary block" disabled=${!ok} onClick=${save}>Kaydet</button>
      ${existing && html`<button class="btn danger block" onClick=${del}>Hareketi sil</button>`}
    </div>
  <//>`;
}

// ---------- Ayarlar: hesaplar ve kategoriler ----------
function MoneySettings() {
  useStore();
  return html`<${Sheet} title="Hesaplar ve kategoriler">
    <div class="group">
      <button class="row tap" onClick=${() => Nav.push(AccountsScreen)}><${Badge} emoji="🏦" color="#2563eb" size="sm" /><div class="main"><div class="title">Hesaplar</div><div class="sub">${M.accounts().length} hesap</div></div><span class="chev"><${Icon} name="right" size=${18} /></span></button>
      <button class="row tap" onClick=${() => Nav.push(CategoriesScreen, { income: false })}><${Badge} emoji="🧾" color="#b4452f" size="sm" /><div class="main"><div class="title">Gider kategorileri</div><div class="sub">${M.mains(false).length} ana, ${M.cats(false).filter((c) => c.parentId).length} alt kategori</div></div><span class="chev"><${Icon} name="right" size=${18} /></span></button>
      <button class="row tap" onClick=${() => Nav.push(CategoriesScreen, { income: true })}><${Badge} emoji="💰" color="#1f8a4c" size="sm" /><div class="main"><div class="title">Gelir kategorileri</div><div class="sub">${M.mains(true).length} kategori</div></div><span class="chev"><${Icon} name="right" size=${18} /></span></button>
    </div>
  <//>`;
}

function AccountsScreen() {
  useStore();
  const accs = M.accounts(true);
  return html`<${Sheet} title="Hesaplar" left=${html`<${Back} />`} right=${html`<button class="linkbtn" onClick=${() => Nav.push(AccountEditor, {})}>Ekle</button>`}>
    <div class="group">${accs.map((a) => {
      const b = M.balance(a.id);
      return html`<button class="row tap" style=${{ opacity: a.archived ? 0.5 : 1 }} onClick=${() => Nav.push(AccountDetail, { id: a.id })}>
        <span class="badge sm">${ACCOUNT_EMOJI[a.kind] || '👛'}</span>
        <div class="main"><div class="title">${a.name}${a.archived ? ' (gizli)' : ''}</div><div class="sub">${ACCOUNT_KINDS[a.kind] || ''}${a.currency && a.currency !== 'TRY' ? ' · ' + a.currency : ''}</div></div>
        <div class=${'end num ' + (b < 0 ? 'expense' : '')}>${M.fmt(b, a.currency)}</div></button>`;
    })}</div>
    <p class="note">Bakiyeler, her hesabın açılış bakiyesine o hesaptan yapılan gelir, gider ve transferler eklenerek hesaplanır. Doğru görünmesi için her hesabın bugünkü bakiyesini bir kere "Açılış bakiyesi" olarak gir.</p>
  <//>`;
}

function AccountDetail({ id }) {
  useStore();
  const a = Store.get('accounts', id);
  if (!a) return html`<${Sheet} title="Hesap"><${Empty} title="Hesap bulunamadı">Silinmiş olabilir.<//><//>`;
  const moves = Q.moneyMoves().filter((m) => m.accountId === id || m.toAccountId === id);
  const b = M.balance(id);
  const groups = [];
  for (const m of moves.slice(0, 150)) {
    const k = dayKey(m.date);
    if (!groups.length || groups[groups.length - 1].k !== k) groups.push({ k, d: m.date, items: [] });
    groups[groups.length - 1].items.push(m);
  }
  return html`<${Sheet} title=${a.name} left=${html`<${Back} />`} right=${html`<button class="linkbtn" onClick=${() => Nav.push(AccountEditor, { id })}>Düzenle</button>`}>
    <div class="hero"><span class="badge lg">${ACCOUNT_EMOJI[a.kind] || '👛'}</span><div><div class="muted">${ACCOUNT_KINDS[a.kind]}${a.kind === 'card' || a.kind === 'loan' ? ' · borç eksi görünür' : ''}</div><h2 class=${'num ' + (b < 0 ? 'expense' : '')}>${M.fmt(b, a.currency)}</h2></div></div>
    <div class="money-actions" style=${{ marginTop: '12px' }}>
      <button class="btn" onClick=${() => Nav.push(MoneyEditor, { kind: 'expense', accountId: id })}>− Gider</button>
      <button class="btn" onClick=${() => Nav.push(MoneyEditor, { kind: 'income', accountId: id })}>+ Gelir</button>
      <button class="btn" onClick=${() => Nav.push(MoneyEditor, { kind: 'transfer', accountId: id })}>⇄ Transfer</button>
    </div>
    ${groups.map((g) => html`<div class="section-h">${F.dayTitle(g.d)}</div><div class="group">${g.items.map((m) => html`<${MoveRow} m=${m} />`)}</div>`)}
    ${moves.length === 0 && html`<${Empty} title="Bu hesapta hareket yok">Gider, gelir veya aktivite ücreti eklerken bu hesabı seçince burada görünür.<//>`}
  <//>`;
}

function AccountEditor({ id }) {
  const ex = Store.get('accounts', id);
  const [s, setS] = useState(ex ? { ...ex } : { name: '', kind: 'bank', currency: 'TRY', opening: 0, archived: false, order: Store.list('accounts').length });
  const up = (p) => setS((x) => ({ ...x, ...p }));
  const used = ex && Q.moneyMoves().some((m) => m.accountId === id || m.toAccountId === id);
  const save = () => { if (!s.name.trim()) return; Store.save('accounts', { ...s, name: s.name.trim(), opening: s.opening || 0 }); Nav.pop(); };
  const move = (dir) => {
    const list = M.accounts(true), i = list.findIndex((x) => x.id === id), j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    list.forEach((x, k) => Store.save('accounts', { ...x, order: k }));
    up({ order: j });
  };
  const del = () => askConfirm(used ? 'Bu hesabın hareketleri var. Hesap silinirse hareketler "Hesap seçilmedi" olur. Gizlemeyi düşün.' : 'Hesap silinsin mi?', 'Sil', () => { Store.remove('accounts', id); Nav.pop(); Nav.pop(); });
  return html`<${Sheet} title=${ex ? 'Hesabı düzenle' : 'Yeni hesap'} left=${html`<${Back} />`} right=${html`<button class="linkbtn" disabled=${!s.name.trim()} onClick=${save}>Kaydet</button>`}>
    <div class="group">
      <div class="field"><label for="ac-name">Ad</label><div class="ctl"><input class="in" id="ac-name" placeholder="ör. Garanti Vadesiz" value=${s.name} onInput=${(e) => up({ name: e.target.value })} /></div></div>
      <div class="field"><label for="ac-kind">Tür</label><div class="ctl"><select class="in" id="ac-kind" value=${s.kind} onChange=${(e) => up({ kind: e.target.value })}>${Object.entries(ACCOUNT_KINDS).map(([k, l]) => html`<option value=${k}>${ACCOUNT_EMOJI[k]} ${l}</option>`)}</select></div></div>
      <div class="field"><label for="ac-cur">Para birimi</label><div class="ctl"><select class="in" id="ac-cur" value=${s.currency || 'TRY'} onChange=${(e) => up({ currency: e.target.value })}>${Object.entries(CURRENCIES).map(([k, l]) => html`<option value=${k}>${k} (${l})</option>`)}</select></div></div>
      <div class="field"><label for="ac-open">Açılış bakiyesi</label><div class="ctl"><${NumInput} id="ac-open" value=${s.opening} onChange=${(v) => up({ opening: v || 0 })} /><span class="unit">${CURRENCIES[s.currency || 'TRY']}</span></div></div>
      ${(s.kind === 'card' || s.kind === 'loan') && html`<p class="note" style=${{ padding: '4px 14px 10px' }}>Kredi kartı ve kredilerde borcu eksi yaz (ör. −12.500).</p>`}
      ${ex && html`<div class="field"><span class="lbl">Sıra</span><div class="ctl"><button class="btn small" onClick=${() => move(-1)}>Yukarı</button><button class="btn small" onClick=${() => move(1)}>Aşağı</button></div></div>`}
      ${ex && html`<div class="field"><label for="ac-arch">Gizle</label><div class="ctl"><input type="checkbox" id="ac-arch" checked=${!!s.archived} onChange=${(e) => up({ archived: e.target.checked })} /></div></div>`}
    </div>
    <div style=${{ display: 'grid', gap: '10px', marginTop: '20px' }}>
      <button class="btn primary block" disabled=${!s.name.trim()} onClick=${save}>Kaydet</button>
      ${ex && html`<button class="btn danger block" onClick=${del}>Hesabı sil</button>`}
    </div>
  <//>`;
}

function catUseCount(id) {
  const ids = new Set([id, ...M.subs(id).map((c) => c.id)]);
  return Q.moneyMoves().filter((m) => ids.has(m.catId)).length;
}

function CategoriesScreen({ income }) {
  useStore();
  const [inc, setInc] = useState(!!income);
  const mains = M.mains(inc);
  return html`<${Sheet} title="Kategoriler" left=${html`<${Back} />`} right=${html`<button class="linkbtn" onClick=${() => Nav.push(CategoryEditor, { income: inc })}>Ana ekle</button>`}>
    <${Seg} value=${inc ? 'in' : 'out'} options=${[['out', 'Gider'], ['in', 'Gelir']]} onChange=${(v) => setInc(v === 'in')} />
    <div class="group" style=${{ marginTop: '12px' }}>${mains.map((c) => html`<div class="catblock">
      <button class="row tap" onClick=${() => Nav.push(CategoryEditor, { id: c.id })}><span class="badge sm">${c.emoji || '🧾'}</span><div class="main"><div class="title">${c.name}</div></div><span class="chev"><${Icon} name="edit" size=${16} /></span></button>
      ${M.subs(c.id).map((sc) => html`<button class="row tap sub" onClick=${() => Nav.push(CategoryEditor, { id: sc.id })}><div class="main"><div class="title">${sc.name}</div></div><span class="chev"><${Icon} name="edit" size=${14} /></span></button>`)}
      <button class="row tap sub" onClick=${() => Nav.push(CategoryEditor, { income: inc, parentId: c.id })}><span style=${{ color: 'var(--accent)', fontWeight: 700, fontSize: '14px' }}>+ ${c.name} altına ekle</span></button>
    </div>`)}</div>
    <p class="note">İstediğin kadar ana ve alt kategori ekleyebilirsin. Adını değiştirdiğin kategori, eski kayıtlarda da yeni adıyla görünür.</p>
  <//>`;
}

function CategoryEditor({ id, income, parentId }) {
  useStore();
  const ex = Store.get('cats', id);
  const [s, setS] = useState(ex ? { ...ex } : { name: '', emoji: '🧾', income: !!income, parentId: parentId || null, order: (parentId ? M.subs(parentId) : M.mains(!!income)).length });
  const up = (p) => setS((x) => ({ ...x, ...p }));
  const parent = s.parentId && Store.get('cats', s.parentId);
  const n = ex ? catUseCount(ex.id) : 0;
  const save = () => { if (!s.name.trim()) return; Store.save('cats', { ...s, name: s.name.trim(), id: ex ? ex.id : 'c-' + newId().slice(0, 8) }); Nav.pop(); };
  const move = (dir) => {
    const list = s.parentId ? M.subs(s.parentId) : M.mains(s.income), i = list.findIndex((x) => x.id === id), j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    list.forEach((x, k) => Store.save('cats', { ...x, order: k }));
    up({ order: j });
  };
  const del = () => askConfirm(n ? `Bu kategoride ${n} kayıt var. Silinirse bu kayıtlar "${s.parentId ? parent.name : 'Diğer'}" altında görünür.` : 'Kategori silinsin mi?', 'Sil', () => {
    M.subs(id).forEach((c) => Store.remove('cats', c.id));
    Store.remove('cats', id); Nav.pop();
  });
  return html`<${Sheet} title=${ex ? 'Kategoriyi düzenle' : parent ? parent.name + ' › yeni' : 'Yeni ana kategori'} left=${html`<${Back} />`} right=${html`<button class="linkbtn" disabled=${!s.name.trim()} onClick=${save}>Kaydet</button>`}>
    <div class="group">
      <div class="field"><label for="ce-name">Ad</label><div class="ctl"><input class="in" id="ce-name" value=${s.name} placeholder="ör. Otopark" onInput=${(e) => up({ name: e.target.value })} /></div></div>
      ${!s.parentId && html`<div class="field"><label for="ce-emoji">Simge</label><div class="ctl"><input class="in" id="ce-emoji" maxlength="4" value=${s.emoji || ''} onInput=${(e) => e.target.value && up({ emoji: e.target.value })} /></div></div>`}
      ${ex && html`<div class="field"><span class="lbl">Sıra</span><div class="ctl"><button class="btn small" onClick=${() => move(-1)}>Yukarı</button><button class="btn small" onClick=${() => move(1)}>Aşağı</button></div></div>`}
      ${ex && html`<div class="field"><span class="lbl">Kayıt sayısı</span><div class="ctl num">${n}</div></div>`}
    </div>
    ${!s.parentId && html`<div class="group" style=${{ marginTop: '12px' }}><${PickGrid} items=${EMOJIS} value=${s.emoji} onPick=${(v) => up({ emoji: v })} /></div>`}
    <div style=${{ display: 'grid', gap: '10px', marginTop: '20px' }}>
      <button class="btn primary block" disabled=${!s.name.trim()} onClick=${save}>Kaydet</button>
      ${ex && html`<button class="btn danger block" onClick=${del}>Kategoriyi sil</button>`}
    </div>
  <//>`;
}
