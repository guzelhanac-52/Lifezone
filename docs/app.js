/* Lifezone — çekirdek: biçimlendirme, veri deposu, gezinme. */
const { html, render, useState, useEffect, useMemo, useRef } = htmPreact;

// ---------- Biçimlendirme ----------
const TR = 'tr-TR';
const moneyFmt = new Intl.NumberFormat(TR, { style: 'currency', currency: 'TRY', minimumFractionDigits: 0, maximumFractionDigits: 2 });
const numFmt = new Intl.NumberFormat(TR, { maximumFractionDigits: 2 });
const F = {
  money: (v) => moneyFmt.format(v || 0),
  num: (v) => numFmt.format(v || 0),
  dur(mins) {
    // Saniyeli kısa süre (diş fırçalama): "2 dk 15 sn".
    const sec = Math.round((mins || 0) * 60);
    if (sec < 3600 && sec % 60) return sec < 60 ? `${sec} sn` : `${Math.floor(sec / 60)} dk ${sec % 60} sn`;
    const m = Math.round(mins || 0), h = Math.floor(m / 60), mm = m % 60;
    if (h === 0) return `${mm} dk`;
    return mm === 0 ? `${h} sa` : `${h} sa ${mm} dk`;
  },
  time: (d) => new Date(d).toLocaleTimeString(TR, { hour: '2-digit', minute: '2-digit' }),
  shortDate: (d) => new Date(d).toLocaleDateString(TR, { day: 'numeric', month: 'short', year: 'numeric' }),
  dateTime: (d) => new Date(d).toLocaleString(TR, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
  dayTitle(d) {
    const x = new Date(d), now = new Date();
    if (sameDay(x, now)) return 'Bugün';
    if (sameDay(x, addDays(now, -1))) return 'Dün';
    const o = { weekday: 'long', day: 'numeric', month: 'long' };
    if (x.getFullYear() !== now.getFullYear()) o.year = 'numeric';
    return x.toLocaleDateString(TR, o);
  },
  /** Gün sayısını "3 ay 12 gün", "1 yıl 2 ay" gibi yazar. */
  age(days) {
    if (days < 1) return '0 gün';
    if (days < 30) return `${days} gün`;
    const y = Math.floor(days / 365), mo = Math.floor((days % 365) / 30), d = (days % 365) % 30;
    if (y) return mo ? `${y} yıl ${mo} ay` : `${y} yıl`;
    return d ? `${mo} ay ${d} gün` : `${mo} ay`;
  },
  monthTitle(d) {
    const s = new Date(d).toLocaleDateString(TR, { month: 'long', year: 'numeric' });
    return s.charAt(0).toLocaleUpperCase(TR) + s.slice(1);
  },
};
function startOfDay(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
function addMonths(d, n) { const x = new Date(d); x.setDate(1); x.setMonth(x.getMonth() + n); return x; }
function dayKey(d) { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; }
const sameDay = (a, b) => dayKey(a) === dayKey(b);
function startOfMonth(d) { const x = startOfDay(d); x.setDate(1); return x; }
function startOfWeek(d) { const x = startOfDay(d); return addDays(x, -((x.getDay() + 6) % 7)); }
function toLocalInput(ms) {
  const x = new Date(ms), p = (n) => String(n).padStart(2, '0');
  return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}T${p(x.getHours())}:${p(x.getMinutes())}`;
}
/** Eski yazıyla girilmiş tarih: yalnızca 2021-10-22 ya da 22.10.2021 biçimi kabul edilir. */
function parseDateText(s) {
  const t = String(s || '').trim();
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3], 12).getTime();
  m = t.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
  if (m) return new Date(+m[3], +m[2] - 1, +m[1], 12).getTime();
  return NaN;
}
function fromLocalInput(s) { const t = new Date(s).getTime(); return Number.isFinite(t) ? t : Date.now(); }
/** "1.250,50", "1.250", "1250.5" ve "1250,5" gibi girişleri kabul eder. */
function parseNum(s) {
  if (s === null || s === undefined) return null;
  let t = String(s).trim().replace(/₺|\s/g, '');
  if (!t) return null;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, ''); // 1.250 = bin iki yüz elli
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}
const numText = (v) => (v === null || v === undefined || v === '') ? '' : String(v).replace('.', ',');
const RANGES = [['all', 'Tümü'], ['week', 'Bu hafta'], ['month', 'Bu ay'], ['three', 'Son 3 ay'], ['year', 'Bu yıl']];
function rangeInterval(key) {
  const now = new Date();
  switch (key) {
    case 'week': { const s = startOfWeek(now); return [s.getTime(), addDays(s, 7).getTime()]; }
    case 'month': { const s = startOfMonth(now); return [s.getTime(), addMonths(s, 1).getTime()]; }
    case 'three': return [addMonths(now, -3).getTime(), addDays(now, 1).getTime()];
    case 'year': return [new Date(now.getFullYear(), 0, 1).getTime(), new Date(now.getFullYear() + 1, 0, 1).getTime()];
    default: return null;
  }
}
const inRange = (iv, t) => !iv || (t >= iv[0] && t < iv[1]);
const newId = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 10));

// ---------- Alan tipleri ----------
const KINDS = {
  text: 'Metin', number: 'Sayı', duration: 'Süre', money: 'Para', rating: 'Puan', choice: 'Seçim listesi', place: 'Konum', item: 'Arşivden seçim', date: 'Tarih', names: 'Birden fazla isim', multi: 'Çoklu seçim', labs: 'Tahlil sonuçları', imaging: 'Görüntüleme listesi',
};
function fieldDisplay(f, v) {
  if (v === undefined || v === null || v === '') return null;
  switch (f.kind) {
    case 'number': if (/yıl/i.test(f.name)) return String(v); return f.unit ? `${F.num(v)} ${f.unit}` : F.num(v);
    case 'duration': return F.dur(v);
    case 'money': return F.money(v);
    case 'rating': return f.max > 5 ? `${v}/${f.max}` : '★'.repeat(v) + '☆'.repeat(Math.max(0, 5 - v));
    case 'date': return F.shortDate(v);
    case 'place': { const p = Store.get('places', v); return p ? p.name : null; }
    case 'item': { const it = Store.get('items', v); return it ? it.title || 'Adsız' : null; }
    case 'names': case 'multi': return Array.isArray(v) ? (v.length ? v.join(', ') : null) : String(v);
    case 'imaging': { const r = (Array.isArray(v) ? v : []).filter((x) => x && (x.k || x.area)); return r.length ? r.map((x) => [x.k, x.area && '(' + x.area + ')', x.dose && x.dose + '. doz', x.days && x.days + ' gün', x.res, x.date && F.shortDate(x.date)].filter(Boolean).join(' ')).join(' · ') : null; }
    case 'labs': { const r = (Array.isArray(v) ? v : []).filter((x) => x && x.n); return r.length ? r.map((x) => x.n + (x.v != null ? ' ' + F.num(x.v) + (x.u ? ' ' + x.u : '') + (x.hi != null && x.v > x.hi ? ' ↑' : x.lo != null && x.v < x.lo ? ' ↓' : '') : ' (sonuç bekleniyor)')).join(' · ') : null; }
    default: return String(v);
  }
}

// ---------- Hazır şablonlar ----------
const fld = (id, name, kind, extra = {}) => ({ id, name, kind, ...extra });
const opts = (...o) => ({ options: o });
const PLATFORMS = ['Sinema', 'Netflix', 'Disney+', 'Prime Video', 'BluTV', 'Exxen', 'TV', 'YouTube', 'Diğer'];
// v0.52 (Ahmet): oyun, dergi, gazete gibi alınınca biter; aktivitesi yok (Oyun oynama türü gizlendi, eski kayıtlar duruyor).
const GAME_DONE = { instant: true, noAutoDate: true, defaultStatus: 'done' };
const GAME_FIELDS = () => [fld('genre', 'Tür', 'text'), fld('dev', 'Geliştirici', 'text'), fld('pub', 'Dağıtıcı', 'text'), fld('year', 'Yıl', 'number'), fld('release', 'Çıkış tarihi', 'date')];
// mode: 'activity' (yapılan şey) | 'item' (arşive giren, sonra tekrar tekrar kullanılan şey: kitap, oyun, dizi…)
// usesTicket: önceden bilet/rezervasyon alınabilir (satın alma tarihi ve yeri, koltuk, bilet no).
const act = (o) => ({ mode: 'activity', usesDuration: true, usesCost: false, usesPlace: false, usesTicket: false, category: '', fields: [], ...o });
const itm = (o) => ({ mode: 'item', usesCost: true, usesDuration: false, usesPlace: false, usesTicket: false, category: 'Alışveriş', fields: [], ...o });
// Tıraş: evde/berberde. Ücret Para sekmesine gider (boş bırakılırsa yazılmaz); yer, aynı seçimle son gidilen yerden gelir (ileride haritaya bağlanacak).
// Ücret yalnız berberde; gider Kişisel Bakım, sakalda alt kategori Sakal Tıraşı.
const HAIRCUT_COST = { costIf: ['where', 'Berberde'], catBy: ['what', { Sakal: ['Kişisel Bakım', 'Sakal Tıraşı'] }, ['Kişisel Bakım']] };
const HAIRCUT = { name: 'Saç / sakal tıraşı', emoji: '💈', color: '#0d9488', usesDuration: true, durationInput: true, defaultDur: 20, quick: [5, 10, 15, 20, 30, 45, 60],
  usesCost: true, usesPlace: true, placeBy: 'where', titleBy: 'what', titleSuffix: ' tıraşı', ...HAIRCUT_COST,
  fields: [fld('where', 'Nerede', 'choice', { options: ['Evde', 'Berberde'], seg: true }), fld('what', 'Ne yapıldı', 'choice', { options: ['Saç', 'Sakal', 'Saç + sakal'], seg: true })] }; // v0.40: Memnuniyet → ortak Mekân puanı
// Gazete: ad = başlık; tarih gazetenin günü; ücret ve satın alma yeri "Satın alma" bölümünde.
const NEWSPAPER = { name: 'Gazete', emoji: '🗞️', color: '#475569', instant: true, defaultStatus: 'done', fields: [fld('pubDate', 'Tarih', 'date'), fld('genre', 'Tür', 'choice', opts('Günlük', 'Haftalık', 'Spor', 'Ekonomi', 'Diğer'))] };
// Krampon: aynı anda bir tane kullanılır; futbol kaydında seçilir, sonraki maçta kendiliğinden gelir.
// v0.38: marka hazır listeden (yazılan yeni marka hatırlanır), taban türü Halı Saha / Çim Saha / Salon, gider Giyim › Ayakkabı.
const CLEAT_BRANDS = ['Nike', 'Adidas', 'Puma'];
const CLEAT_SOLES = { 'Halısaha': 'Halı Saha', 'Çim': 'Çim Saha' };
const CLEATS = { name: 'Krampon', emoji: '👟', color: '#15803d', single: true, useLabel: 'Maç', category: 'Giyim', fields: [fld('brand', 'Marka', 'text', { suggest: CLEAT_BRANDS }), fld('model', 'Model', 'text'), fld('size', 'Numara', 'number'), fld('kind', 'Taban türü', 'choice', opts('Halı Saha', 'Çim Saha', 'Salon'))] };
// Şehir içi ulaşım: haritada nereden → nereye çizgi, rengi araca göre.
const VEHICLES = [['Yaya', '🚶', '#64748b', '2 8'], ['Bisiklet', '🚲', '#16a34a', null], ['Araba', '🚗', '#2563eb', null], ['Taksi', '🚕', '#ca8a04', null],
  ['Otobüs', '🚌', '#ea580c', null], ['Metrobüs', '🚍', '#dc2626', null], ['Metro', '🚇', '#7c3aed', null], ['Tramvay', '🚊', '#db2777', null],
  ['Marmaray / Tren', '🚆', '#0f766e', null], ['Vapur', '⛴️', '#0284c7', '10 6'], ['Dolmuş / Minibüs', '🚐', '#9333ea', null], ['Uçak', '✈️', '#0369a1', '1 9']];
/** v0.47.5: haritada iki nokta arası yolculuk: ulaşım kaydı ya da uçuş (kalkış → varış havalimanı, düz çizgi). */
// v0.47.6: seyahat türüne göre kalkış/varış mekân alanları (uçak: havalimanı, otobüs: otogar).
const TRIP_HUBS = { 'Uçak': ['fromAp', 'toAp', 'havalimanları'], 'Otobüs': ['fromBus', 'toBus', 'otogarlar', 'road'], 'Tren': ['fromSt', 'toSt', 'garlar', 'free'], 'Hızlı Tren': ['fromSt', 'toSt', 'garlar', 'free'],
  'Deniz Otobüsü': ['fromPier', 'toPier', 'iskeleler', 'free'], 'Vapur': ['fromPier', 'toPier', 'iskeleler', 'free'], 'Arabalı Vapur': ['fromPier', 'toPier', 'iskeleler', 'free'] }; // v0.47.10 deniz: kuş uçuşu, istersen denizden elle çizersin; aynı iki nokta arası çizim sonraki seferde kendiliğinden gelir // v0.47.8 tren: kuş uçuşu, istersen raylara elle çizersin // 4.: yola oturan rota (v0.47.7, Ahmet: otobüste kuş uçuşu değil)
/** Seyahatin rota değerleri (ulaşım gibi): { from, to, by, road }. */
const tripMove = (v) => { const h = TRIP_HUBS[(v || {}).by]; return h ? { from: v[h[0]], to: v[h[1]], by: v.by, road: h[3] === 'road', draw: !!h[3] } : null; };
function moveOf(a) {
  const t = a && Store.get('types', a.typeId), v = (a && a.values) || {};
  if (t && t.transport) return { from: v.from, to: v.to, by: v.by };
  const h = t && t.tripTitle && TRIP_HUBS[v.by];
  if (h && (v[h[0]] || v[h[1]])) return tripMove(v);
  return null;
}
// v0.47.8: şehirlerarası türlerin çizgi rengi (ulaşım araç listesine girmez).
const TRIP_VEH = { 'Tren': ['Tren', '🚆', '#0f766e', null], 'Hızlı Tren': ['Hızlı Tren', '🚄', '#be123c', null], 'Deniz Otobüsü': ['Deniz Otobüsü', '🛥️', '#0369a1', '10 6'], 'Arabalı Vapur': ['Arabalı Vapur', '🚢', '#0e7490', '10 6'] };
const vehicleOf = (name) => VEHICLES.find((x) => x[0] === name) || TRIP_VEH[name] || null;
const TRANSPORT = { name: 'Ulaşım', emoji: '🚇', color: '#7c3aed', usesDuration: true, durationInput: true, defaultDur: 20, quick: [5, 10, 15, 20, 30, 45, 60], usesCost: true, transport: true, category: 'Ulaşım',
  fields: [fld('from', 'Nereden', 'place'), fld('to', 'Nereye', 'place'), fld('by', 'Araç', 'choice', { options: VEHICLES.map((v) => v[0]) }), fld('km', 'Mesafe', 'number', { unit: 'km' })] };
// Kitap okuma: süreli; okunan sayfa kitabın sayfa sayısına göre % ilerleme verir, %100 olunca kitap "Bitti".
const BOOK_READ = { name: 'Kitap okuma', emoji: '📖', color: '#d97706', usesDuration: true, durationInput: true, defaultDur: 30, quick: [15, 30, 45, 60, 90, 120], usesPlace: true, atHome: true, progress: ['book', 'pages'] }; // v0.41: yer varsayılan Ev (önceki okumanın yeri gelmez)
// Futbol: sonuç düğmeli; yer ve ücret son maçtan gelir.
// v0.38.1: skor iki ayrı kutu (bizim takım / rakip takım; ikisi girilince sonuç kendiliğinden seçilir), halısaha puanı (rateBy: mekânın ortalaması gösterilir).
const FOOTBALL_SCORE = [fld('scoreUs', 'Skor · bizim takım', 'number', { unit: 'gol' }), fld('scoreThem', 'Skor · rakip takım', 'number', { unit: 'gol' })];
const FOOTBALL_RATE = fld('placeRate', 'Mekân puanı', 'rating'); // v0.39.2: her aktivitede ortak ad (v0.40'tan beri tür alanı değil, Yer bölümünde ortak satır; yalnız eski göçler için)
// v0.39: Basketbol oynama, futbolun aynısı (krampon yok, beraberlik yok, gol yerine sayı); akışta "Basketbol Maçı 78-70 (Galibiyet)".
// v0.39.1 (Ahmet: genelde serbest sokak basketbolu): skor, attığım sayı ve performans yok. Mesafe isteğe bağlı (akıllı saat varsa).
const SPORT_DIST = fld('dist', 'Mesafe', 'number', { unit: 'km' });
const BASKETBALL = { name: 'Basketbol oynama', emoji: '🏀', color: '#ea580c', usesDuration: true, durationInput: true, defaultDur: 60, quick: [45, 60, 90, 120], usesCost: true, usesPlace: true, repeatLast: true, matchTitle: 'Basketbol Maçı', category: 'Spor',
  fields: [SPORT_DIST] }; // v0.39.2: sonuç da yok; Mekân puanı ortak satırda (v0.40)
const FOOTBALL = { name: 'Futbol oynama', emoji: '⚽', color: '#16a34a', usesDuration: true, durationInput: true, defaultDur: 60, quick: [60, 90, 120], usesCost: true, usesPlace: true, repeatLast: true, scorePair: ['scoreUs', 'scoreThem'],
  fields: [fld('result', 'Sonuç', 'choice', { options: ['Galibiyet', 'Beraberlik', 'Mağlubiyet'], seg: true }), fld('boots', 'Krampon', 'item', { itemTypes: ['i_cleats'] }), ...FOOTBALL_SCORE, fld('goals', 'Attığım gol', 'number', { unit: 'gol' }), SPORT_DIST, fld('perf', 'Performans', 'rating')] };
// Dizi: bölümler ya sezon/bölüm diye ya da 1'den sırayla numaralanır. Sezonların bölüm sayıları item.seasons dizisinde.
const SERIES_PLATFORMS = ['TV', 'Netflix', 'Amazon Prime Video', 'Disney+', 'Exxen', 'HBO Max', 'Tabii', 'YouTube', 'IP TV', 'Diğer'];
const FLAT = 'Sıralı bölüm';
// v0.42 (Ahmet): dizi türü hazır liste, elle yazılan da hatırlanır.
const SERIES_GENRES = ['Bilim Kurgu', 'Komedi', 'Korku', 'Dram', 'Aksiyon', 'Macera', 'Gerilim', 'Suç', 'Polisiye', 'Gizem', 'Fantastik', 'Romantik', 'Tarih', 'Savaş', 'Animasyon', 'Belgesel', 'Aile', 'Gençlik', 'Biyografi'];
const SERIES = { name: 'Dizi', emoji: '🎞️', color: '#7c3aed', usesCost: false, noBuy: true, episodic: true, category: 'Eğlence',
  fields: [fld('year', 'Çıkış yılı', 'number'), fld('genre', 'Tür', 'text', { suggest: SERIES_GENRES }), fld('numbering', 'Bölüm düzeni', 'choice', { options: ['Sezon ve bölüm', FLAT], seg: true }),
    fld('episodes', 'Toplam bölüm', 'number', { unit: 'bölüm', showIf: ['numbering', FLAT] }), fld('platform', 'Platform', 'choice', opts(...SERIES_PLATFORMS)), fld('studio', 'Yapım şirketi', 'text')] }; // v0.42: dizi puanı yok (henüz izlenmemiş olabilir); dizinin puanı bölüm puanlarının ortalaması
// Dizi izleme: sıradaki bölüm kendiliğinden gelir; "Kaç bölüm" ile art arda izlenenler tek kayıtta.
const SERIES_WATCH = { name: 'Dizi izleme', emoji: '📺', color: '#7c3aed', usesDuration: true, durationInput: true, defaultDur: 60, quick: [20, 30, 45, 60, 90, 120, 180], usesPlace: true, atHome: true, // v0.42: yer varsayılan Ev
  episodes: ['series', 'season', 'episode', 'count', 'platform'],
  fields: [fld('series', 'Dizi', 'item', { itemTypes: ['i_series'] }), fld('season', 'Sezon', 'number'), fld('episode', 'Bölüm', 'number'), fld('count', 'Kaç bölüm', 'number', { unit: 'bölüm' }), fld('platform', 'Platform', 'choice', opts(...SERIES_PLATFORMS)), fld('rating', 'Bölüm puanım', 'rating', { max: 10 })] }; // v0.42: 10 üzerinden
const isFlat = (it) => !!(it && it.values && it.values.numbering === FLAT);
/** Bir kaydın kapsadığı bölümler: "sezon:bölüm" (sıralıda sezon 0). */
function epKeys(a, it) {
  const v = a.values || {}, e = v.episode;
  // v0.43: geçmişte izlenenler tek kayıtta aralık olarak: range [s1, e1, s2, e2] (sıralıda sezon 0).
  if (Array.isArray(v.range) && v.range.length === 4) {
    const [s1, e1, s2, e2] = v.range, out = [];
    if (isFlat(it)) { for (let x = e1; x <= e2 && out.length < 5000; x++) out.push('0:' + x); return out; }
    for (let sn = s1; sn <= s2; sn++) {
      const last = sn === s2 ? e2 : ((it.seasons || [])[sn - 1] || 0);
      for (let x = sn === s1 ? e1 : 1; x <= last && out.length < 5000; x++) out.push(sn + ':' + x);
    }
    return out;
  }
  if (typeof e !== 'number') return [];
  const s = isFlat(it) ? 0 : (typeof v.season === 'number' ? v.season : 1), n = Math.max(1, Math.min(50, typeof v.count === 'number' ? Math.round(v.count) : 1));
  return Array.from({ length: n }, (_, i) => s + ':' + (e + i));
}
/** "2. sezon 3. bölüm" / "S2 B3" / "15. bölüm". */
function epLabel(s, e, n = 1, short = false) {
  const ep = n > 1 ? `${e}–${e + n - 1}` : String(e);
  if (!s) return short ? `B${ep}` : `${ep}. bölüm`;
  return short ? `S${s} B${ep}` : `${s}. sezon ${ep}. bölüm`;
}
// v0.44 (Ahmet): sinema dışında Ödeme: Abonelik (ücret sorulmaz) / Ücretli. Gider Eğlence › Sinema Bileti (sinemada) / Film Ücreti (platformdan satın alma).
const FILM_PAY_FIELD = fld('pay', 'Ödeme', 'choice', { options: ['Abonelik', 'Ücretli'], seg: true, hideIf: ['platform', ['Sinema', 'TV', 'YouTube']] });
// v0.44.1 (Ahmet): TV ve YouTube'da ücret sorulmaz; sinema dışında yer varsayılan Ev (sinemada son gidilen sinema).
const FILM_HOME = { atHome: true, homeUnless: ['platform', 'Sinema'], costHideIf: ['platform', ['TV', 'YouTube']] };
const FILM_PAY = { costUnless: ['pay', 'Abonelik'], defaultVals: { pay: 'Abonelik' }, catBy: ['platform', { Sinema: ['Eğlence', 'Sinema Bileti'] }, ['Eğlence', 'Film Ücreti']] };
// Film: yer ve bilet yalnızca platform "Sinema" ise; sinema yeri son gidilen sinemadan gelir.
// Film arşivden seçilir (bir kere eklenir); aynı filmi tekrar izleyince "2. izleyiş" sayılır.
const FILM = { name: 'Film izleme', emoji: '🎬', color: '#dc2626', usesDuration: true, durationInput: true, defaultDur: 120, quick: [90, 100, 120, 135, 150, 180],
  usesCost: true, usesPlace: true, usesTicket: true, placeBy: 'platform', ticketIf: ['platform', 'Sinema'], category: 'Eğlence',
  ...FILM_PAY, ...FILM_HOME, ownedFree: 'film', // v0.52: alışverişte satın alınmış film izlenince ücret sorulmaz
  fields: [fld('film', 'Film', 'item', { itemTypes: ['i_film'] }), fld('platform', 'Platform', 'choice', opts('Sinema', ...SERIES_PLATFORMS)), FILM_PAY_FIELD, fld('rating', 'Puanım', 'rating', { max: 10 })] }; // v0.44: 10 üzerinden
// Arşivdeki film: izlenince arşive girer; durum sorulmaz, kartında izleyişler ve puanlar birikir.
const FILM_ITEM = { name: 'Film', emoji: '🎬', color: '#dc2626', usesCost: false, noBuy: true, instant: true, noAutoDate: true, defaultStatus: 'done', doneLabel: 'İzlendi', useLabel: 'İzleme', category: 'Eğlence',
  fields: [fld('year', 'Yıl', 'number'), fld('release', 'Vizyon tarihi', 'date')] };
// v0.45 (Ahmet): tiyatroda bir ya da birden fazla oyuncu.
const THEATRE_CAST = fld('cast', 'Oyuncular', 'names', { addLabel: 'Oyuncu' });
// Tiyatro: tarih + saat = başlangıç; bilet/satın alma bölümü hep açık.
const THEATRE = { name: 'Tiyatro', emoji: '🎭', color: '#9333ea', usesDuration: true, durationInput: true, defaultDur: 120, quick: [60, 90, 120, 150, 180],
  usesCost: true, usesPlace: true, usesTicket: true, ticketAlways: true, category: 'Eğlence',
  fields: [fld('name', 'Ad', 'text'), fld('genre', 'Tür', 'choice', opts('Dram', 'Komedi', 'Müzikal', 'Trajedi', 'Tek kişilik / Stand-up', 'Çocuk', 'Opera / Bale', 'Diğer')), THEATRE_CAST] };
const CONCERT = { name: 'Konser', emoji: '🎤', color: '#be123c', usesDuration: true, durationInput: true, defaultDur: 120, quick: [60, 90, 120, 150, 180, 240],
  usesCost: true, usesPlace: true, usesTicket: true, ticketAlways: true, category: 'Eğlence', fields: [fld('artist', 'Sanatçı', 'text')] };
// Spor müsabakası: stadyumda/salonda izlenirse yer, ücret ve bilet; evde TV'den izlenirse sadece maç bilgisi.
const STADIUM = 'Stadyum / salonda';
// v0.46 (Ahmet): Evde / TV'de izlenince Kanal (hazır liste + elle yazılan hatırlanır).
const TV_CHANNELS = ['beIN Sports 1', 'beIN Sports 2', 'beIN Sports 3', 'S Sport', 'S Sport 2', 'TRT Spor', 'TRT 1', 'ATV', 'TV8', 'Exxen', 'Tabii'];
const MATCH_CHANNEL = fld('channel', 'Kanal', 'text', { suggest: TV_CHANNELS, showIf: ['where', 'Evde / TV'] });
// v0.46.1 (Ahmet): branş en başta; futbol/basketbol/voleybolda iki takım yan yana ve skor; organizasyondan sonra Aşama.
// Akışta "Fenerbahçe-Galatasaray Maçı (3-2)", simge branştan (⚽ 🏀 🏐).
const TEAM_SPORTS = ['Futbol', 'Basketbol', 'Voleybol'];
const MATCH_STAGES = ['Lig maçı', 'Hazırlık maçı', 'Grup aşaması', 'Play-off', 'Son 16', 'Çeyrek final', 'Yarı final', 'Final'];
// v0.46.2 (Ahmet): Organizasyon branşa göre hazır liste (elle yazılan o branşta hatırlanır); Formula 1'de Grand Prix, kaçıncı yarış, kazanan.
const MATCH_ORGS = { Futbol: ['Trendyol Süper Lig', 'Ziraat Türkiye Kupası', 'UEFA Şampiyonlar Ligi', 'UEFA Avrupa Ligi', 'UEFA Konferans Ligi', 'TFF 2. Lig'],
  Basketbol: ['Türkiye Sigorta Türkiye Basketbol Ligi', 'Euroleague', 'Eurocup'], Voleybol: ['Kadınlar Milletler Ligi'] };
const F1_GPS = ['Avustralya', 'Çin', 'Japonya', 'Bahreyn', 'Suudi Arabistan', 'Miami', 'Emilia-Romagna', 'Monako', 'İspanya', 'Kanada', 'Avusturya', 'İngiltere', 'Belçika', 'Macaristan', 'Hollanda',
  'İtalya', 'Madrid', 'Azerbaycan', 'Singapur', 'ABD', 'Meksika', 'São Paulo', 'Las Vegas', 'Katar', 'Abu Dabi', 'Türkiye'].map((x) => x + ' Grand Prix');
const F1 = 'Formula 1';
const F1_FIELDS = [fld('gp', 'Grand Prix', 'text', { suggest: F1_GPS, showIf: ['branch', F1] }), fld('round', 'Sezonun kaçıncı yarışı', 'number', { unit: '. yarış', showIf: ['branch', F1] }),
  fld('winner', 'Kazanan', 'text', { suggest: [], showIf: ['branch', F1] })];
const MATCH = { name: 'Spor müsabakası', emoji: '🏟️', color: '#65a30d', usesDuration: true, durationInput: true, defaultDur: 120, quick: [90, 105, 120, 150, 180],
  usesCost: true, usesPlace: true, usesTicket: true, ticketAlways: true, placeBy: 'where', costIf: ['where', STADIUM], placeIf: ['where', STADIUM], ticketIf: ['where', STADIUM], defaultVals: { where: STADIUM },
  catBy: ['branch', { Futbol: ['Eğlence', 'Futbol Maç Bileti'], Basketbol: ['Eğlence', 'Basketbol Maç Bileti'] }, ['Eğlence']], category: 'Eğlence',
  teamTitle: true, emojiBy: ['branch', { Futbol: '⚽', Basketbol: '🏀', Voleybol: '🏐', Tenis: '🎾', 'Formula 1': '🏎️' }],
  fields: [fld('branch', 'Branş', 'choice', opts('Futbol', 'Basketbol', 'Voleybol', 'Tenis', 'Formula 1', 'Diğer')), fld('name', 'Müsabaka adı', 'text', { hideIf: ['branch', TEAM_SPORTS] }), fld('org', 'Organizasyon', 'text', { suggest: [], suggestBy: ['branch', MATCH_ORGS] }),
    fld('stage', 'Aşama', 'text', { suggest: MATCH_STAGES }),
    fld('team1', 'Takım 1', 'text', { pair: 'team2', pairLabel: 'Takımlar', showIf: ['branch', TEAM_SPORTS] }), fld('team2', 'Takım 2', 'text', { showIf: ['branch', TEAM_SPORTS] }),
    fld('score1', 'Skor · takım 1', 'number', { pair: 'score2', pairLabel: 'Skor', showIf: ['branch', TEAM_SPORTS] }), fld('score2', 'Skor · takım 2', 'number', { showIf: ['branch', TEAM_SPORTS] }),
    ...F1_FIELDS,
    fld('where', 'Nerede izledim', 'choice', { options: [STADIUM, 'Evde / TV'], seg: true }), MATCH_CHANNEL] };
/** Alan, başka bir alanın değerine göre görünür mü (showIf: eşitse, hideIf: eşitse gizle). */
// v0.49: çoklu seçim alanında (dizi) değerlerden biri eşleşirse sayılır (hastane ziyaretinde 'Neler yapıldı').
const condHit = (c, values) => { const cur = (values || {})[c[0]], want = Array.isArray(c[1]) ? c[1] : [c[1]]; return Array.isArray(cur) ? cur.some((x) => want.includes(x)) : want.includes(cur); };
const fieldShown = (f, values) => (!f.showIf || condHit(f.showIf, values)) && (!f.hideIf || !condHit(f.hideIf, values)) && itemIfOk(f, values);
/** itemIf: [alan, öğe alanı, değer]: seçili arşiv öğesinin o alanı bu değer değilse gizle (manuel fırçada Başlık sorulmaz). Öğe seçilmemişse görünür. */
function itemIfOk(f, values) {
  if (!f.itemIf) return true;
  const it = typeof Store !== 'undefined' && Store.get('items', (values || {})[f.itemIf[0]]);
  return !it || ((it.values || {})[f.itemIf[1]] || '') === f.itemIf[2];
}
// Seyahat: özel araçta firma ve bilet (koltuk, numara) sorulmaz, mesafe sorulur.
const OWN_CAR = 'Özel Araç'; // v0.47.2: eskiden 'Özel araç'
const BUS_COS = ['Pamukkale', 'Ali Osman Ulusoy'];
const RAIL_COS = ['TCDD'];
const SEA_COS = ['İDO', 'BUDO'];
const SEA = ['Deniz Otobüsü', 'Vapur', 'Arabalı Vapur'];
const TRAINS = ['Tren', 'Hızlı Tren'];
const AIRLINES = ['Türk Hava Yolları', 'AJet', 'Pegasus', 'SunExpress'];
// v0.47.10 (Ahmet): Özel Araç listeden kalktı (araba yolculuğu Akış'ta zaten otomatik görünüyor); eski özel araç kayıtları durur ve düzenlenebilir.
const TRAVEL_KINDS = ['Uçak', 'Otobüs', 'Hızlı Tren', 'Tren', 'Deniz Otobüsü', 'Vapur', 'Arabalı Vapur'];
const TRAVEL = { name: 'Seyahat', emoji: '✈️', color: '#0284c7', usesDuration: true, durationInput: true, defaultDur: 60, quick: [30, 60, 90, 120, 180, 240, 360, 480], usesCost: true, usesPlace: false, usesTicket: true, ticketAlways: true, ticketUnless: ['by', OWN_CAR], category: 'Seyahat',
  costHideIf: ['by', [OWN_CAR]], // v0.47.2 (Ahmet): Seyahat türü en üstte; özel araçta ücret ve km sorulmaz (eski km/ücret kayıtta kalır, düzenlerken görünür)
  // v0.47.3 (Ahmet): Uçakta kalkış/varış havalimanı haritadan (mekân), Havayolu firması hazır liste, bilette kapı/uçuş/bilet/koltuk/PNR, gider Ulaşım ve Seyahat › Uçak Bileti.
  tripTitle: true, flightIf: ['by', 'Uçak'],
  catBy: ['by', { 'Uçak': ['Seyahat', 'Uçak Bileti'], 'Otobüs': ['Seyahat', 'Otobüs Bileti'], 'Tren': ['Seyahat', 'Tren Bileti'], 'Hızlı Tren': ['Seyahat', 'Tren Bileti'] }, ['Seyahat']],
  fields: [fld('by', 'Seyahat türü', 'choice', { options: TRAVEL_KINDS }), fld('from', 'Nereden', 'text', { hideIf: ['by', ['Uçak', 'Otobüs', 'Tren', 'Hızlı Tren', ...SEA]], keepOld: true }), fld('to', 'Nereye', 'text', { hideIf: ['by', ['Uçak', 'Otobüs', 'Tren', 'Hızlı Tren', ...SEA]], keepOld: true }),
    fld('fromAp', 'Kalkış havalimanı', 'place', { showIf: ['by', 'Uçak'], airport: true }), fld('toAp', 'Varış havalimanı', 'place', { showIf: ['by', 'Uçak'], airport: true }),
    fld('fromBus', 'Kalkış otogarı', 'place', { showIf: ['by', 'Otobüs'], hub: 'bus', airport: true }), fld('toBus', 'Varış otogarı', 'place', { showIf: ['by', 'Otobüs'], hub: 'bus', airport: true }),
    fld('airline', 'Havayolu firması', 'text', { showIf: ['by', 'Uçak'], suggest: AIRLINES }), fld('busCo', 'Otobüs firması', 'text', { showIf: ['by', 'Otobüs'], suggest: BUS_COS }),
    fld('fromSt', 'Kalkış garı', 'place', { showIf: ['by', ['Tren', 'Hızlı Tren']], hub: 'train', airport: true }), fld('toSt', 'Varış garı', 'place', { showIf: ['by', ['Tren', 'Hızlı Tren']], hub: 'train', airport: true }),
    fld('rail', 'Demiryolu firması', 'text', { showIf: ['by', ['Tren', 'Hızlı Tren']], suggest: RAIL_COS }),
    fld('fromPier', 'Kalkış iskelesi', 'place', { showIf: ['by', SEA], hub: 'sea', airport: true }), fld('toPier', 'Varış iskelesi', 'place', { showIf: ['by', SEA], hub: 'sea', airport: true }),
    fld('seaCo', 'Firma', 'text', { showIf: ['by', SEA], suggest: SEA_COS }),
    fld('company', 'Firma', 'text', { hideIf: ['by', [OWN_CAR, 'Uçak', 'Otobüs', 'Tren', 'Hızlı Tren', ...SEA]], keepOld: true }), fld('km', 'Mesafe', 'number', { unit: 'km', oldOnly: true })] };
const AIR_SELLERS = ['THY mobil', 'AJet mobil', 'enuygun.com', 'ucuzabilet.com', 'flypgs.com'];
const TRIP_SELLERS = { 'Uçak': AIR_SELLERS, 'Otobüs': ['obilet.com', 'Firma gişesi'], 'Tren': ['TCDD mobil'], 'Hızlı Tren': ['TCDD mobil'], 'Deniz Otobüsü': ['İDO mobil', 'BUDO mobil'], 'Vapur': ['İDO mobil', 'BUDO mobil'], 'Arabalı Vapur': ['İDO mobil', 'BUDO mobil'] };
// Bilette türe göre ek alanlar (Koltuk ve PNR hep var).
const TICKET_EXTRA = { 'Uçak': [['gate', 'Kapı no', 'ör. 204'], ['flight', 'Uçuş no', 'ör. TK2160'], ['ticketNo', 'Bilet no', '']], 'Tren': [['tripNo', 'Sefer no', 'ör. 81002'], ['wagon', 'Vagon no', 'ör. 3']], 'Hızlı Tren': [['tripNo', 'Sefer no', 'ör. 81002'], ['wagon', 'Vagon no', 'ör. 3']] };
const TICKET_KEYS = [['gate', 'Kapı no'], ['flight', 'Uçuş no'], ['tripNo', 'Sefer no'], ['wagon', 'Vagon no'], ['ticketNo', 'Bilet no']];
// Hastane ziyareti (v0.49, Ahmet): muayene, sonra 'Neler yapıldı' (tahlil, görüntüleme, tedavi, reçete, aşı, rapor); seçilenin alanları açılır.
// Tahlil değerleri sonradan da girilebilir; Arşiv › Sağlık › Tahliller'de iki tahlil karşılaştırılır, her değerin grafiği.
// v0.49.7 (Ahmet): Ziyaret türü ile Neler yapıldı birleşti, tek çoklu seçim 'Ne yapıldı'.
const HOSPITAL_DONE = ['Muayene', 'Kontrol Muayenesi', 'Acil', 'Tedavi-İşlem', 'Tahlil', 'Görüntüleme', 'Rapor', 'Reçete', 'Aşı'];
const TREAT_DONE = 'Tedavi-İşlem';
// [ad, birim, referans alt, referans üst]: tahlilde hazır değerler (v0.49.4: laboratuvar raporlarındaki genel ad/birim/referans aralıkları).
// Seçince birim ve referans kendiliğinden dolar; değiştirilen/elle yazılan sonraki tahlilde hatırlanır.
const LAB_TESTS = [
  // Tam kan sayımı (hemogram)
  ['Hemoglobin (HGB)', 'g/dL', 12.2, 18.1], ['Hematokrit (HCT)', '%', 37.7, 53.7], ['Eritrosit (RBC)', 'M/uL', 4.69, 6.13], ['Lökosit (WBC)', 'K/uL', 4.6, 10.2],
  ['Trombosit (PLT)', 'K/uL', 142, 424], ['MCV', 'fL', 80, 97], ['MCH', 'pg', 25, 31.2], ['MCHC', '%', 30, 35.4], ['RDW', '%', 11.8, 14.8],
  ['MPV', 'fL', 0, 99.9], ['PCT', '%', 0, 9.99], ['PDW', '', 0, 99.9],
  ['Nötrofil (NEU#)', 'K/uL', 2, 6.9], ['Nötrofil % (NEU%)', '%', 37, 80], ['Lenfosit (LY#)', 'K/uL', 0.6, 3.4], ['Lenfosit % (LY%)', '%', 10, 50],
  ['Monosit (MON#)', 'K/uL', 0, 0.9], ['Monosit % (MON%)', '%', 0, 12], ['Eozinofil (EOS#)', 'K/uL', 0, 0.7], ['Eozinofil % (EOS%)', '%', 0, 7],
  ['Bazofil (BAS#)', 'K/uL', 0, 0.2], ['Bazofil % (BAS%)', '%', 0, 2.5], ['Sedimantasyon', 'mm/sa', null, null],
  // Şeker
  ['Glukoz (açlık kan şekeri)', 'mg/dL', 70, 105], ['HbA1c', '%', 4.5, 6.5], ['HbA1c (IFCC)', 'mmol/mol', 26, 48], ['İnsülin', 'mU/L', 3, 25],
  // Kolesterol
  ['Kolesterol (total)', 'mg/dL', 100, 200], ['LDL kolesterol', 'mg/dL', 90, 130], ['HDL kolesterol', 'mg/dL', 35, 70], ['Trigliserit', 'mg/dL', 40, 200], ['VLDL kolesterol', 'mg/dL', 0, 100],
  // Karaciğer, kas, pankreas
  ['ALT', 'U/L', 0, 55], ['AST', 'U/L', 5, 34], ['GGT', 'U/L', 12, 64], ['ALP (alkalen fosfataz)', 'U/L', 40, 150], ['LDH', 'U/L', 125, 243], ['CK (kreatin kinaz)', 'U/L', 30, 200],
  ['Amilaz', 'U/L', 25, 101], ['Bilirubin total', 'mg/dL', 0, 1.1], ['Bilirubin direkt', 'mg/dL', 0, 0.3], ['Albümin', 'g/L', 35, 52], ['Total protein', 'g/L', 60, 80],
  // Böbrek
  ['Kreatinin', 'mg/dL', 0.72, 1.25], ['eGFR', 'mL/dk/1.73m²', 60, null], ['Üre', 'mg/dL', 18.04, 44.08], ['BUN (üre azotu)', 'mg/dL', 8.9, 20.6], ['Ürik asit', 'mg/dL', 3.7, 7.9],
  // Elektrolitler
  ['Sodyum', 'mmol/L', 136, 145], ['Potasyum', 'mmol/L', 3.5, 5.1], ['Kalsiyum', 'mg/dL', 8.4, 10.2], ['Fosfor', 'mg/dL', 2.3, 4.7], ['Magnezyum', 'mg/dL', 1.6, 2.6],
  // Demir, vitaminler
  ['Demir', 'µg/dL', 31, 144], ['Demir bağlama kapasitesi', 'µg/dL', 120, 370], ['Ferritin', 'µg/L', 22, 322], ['Folat', 'µg/L', 5.38, 34.8],
  ['B12 vitamini', 'ng/L', 211, 911], ['D vitamini (25-OH)', 'ng/mL', 30, 100],
  // Tiroit
  ['TSH', 'mIU/L', 0.55, 4.78], ['Serbest T4', 'ng/dL', 0.8, 1.76], ['Serbest T3', 'ng/L', 2, 4.4],
  // Diğer
  ['CRP', 'mg/L', 0, 5], ['Romatoid faktör (RF)', 'IU/mL', 0, 14], ['PSA total', 'µg/L', 0, 1.4], ['PSA serbest', 'µg/L', 0, 1],
  ['HBsAg', 'COI', 0, 0.9], ['Anti HBs', 'IU/L', null, null], ['Anti HCV', 'COI', 0, 0.9], ['Anti HIV', 'COI', 0, 0.9], ['Anti HAV IgM', 'COI', 0, 1], ['Anti HAV total', 'COI', null, null]];
// v0.49.1 (Ahmet): hazır listeler (elle yazılan da hatırlanır); doktor = akademik unvan + isim ('Uzm. Dr. Ali KOÇ').
const DIAGS = ['Soğuk Algınlığı', 'Baş Ağrısı', 'Diş Ağrısı'];
const INST_TYPES = ['Devlet Hastanesi', 'Şehir Hastanesi', 'Eğitim ve Araştırma Hastanesi', 'Üniversite Hastanesi', 'Ağız ve Diş Sağlığı Merkezi', 'Aile Hekimliği', 'Özel Hastane', 'Özel Tıp Merkezi', 'Özel Muayenehane'];
const INST_TYPE_RN = { 'Devlet hastanesi': 'Devlet Hastanesi', 'Şehir hastanesi': 'Şehir Hastanesi', 'Eğitim ve araştırma hastanesi': 'Eğitim ve Araştırma Hastanesi', 'Üniversite hastanesi': 'Üniversite Hastanesi', 'Özel hastane': 'Özel Hastane', 'Aile sağlığı merkezi': 'Aile Hekimliği', 'Özel muayenehane': 'Özel Muayenehane' };
const BRANCHES = ['Acil Tıp', 'Göğüs Hastalıkları', 'Göz Hastalıkları', 'İç Hastalıkları', 'Nöroloji', 'Ağız ve Diş Sağlığı', 'Deri ve Zührevi Hastalıkları', 'Üroloji'];
const DOC_TITLES = ['Dr.', 'Uzm. Dr.', 'Doç. Dr.', 'Prof. Dr.', 'Dt.'];
/** 'Uzm. Dr. Ali KOÇ' → ['Uzm. Dr.', 'Ali KOÇ'] (en uzun eşleşen unvan). */
const splitDocTitle = (v) => { const s = String(v || '').replace(/^\s+/, ''), t = [...DOC_TITLES].sort((a, b) => b.length - a.length).find((x) => s.toLocaleLowerCase('tr').startsWith(x.toLocaleLowerCase('tr') + ' ') || s.toLocaleLowerCase('tr') === x.toLocaleLowerCase('tr')); return t ? [t, s.slice(t.length).replace(/^\s+/, '')] : ['', s]; };
// v0.49.2 (Ahmet): ziyaret türleri; eski Muayene/Kontrol/Sadece rapor yeni adlara taşınır (seed 68).
const VISIT_KINDS = ['Muayene-Tedavi', 'Kontrol Muayenesi', 'Acil', 'Aşı', 'Rapor Talebi'];
const VISIT_RN = { Muayene: 'Muayene-Tedavi', Kontrol: 'Kontrol Muayenesi', 'Sadece rapor': 'Rapor Talebi' };
// v0.49.5 (Ahmet): görüntüleme ayrı pencerede, birden fazla çekim: tür, bölge, çekim tarihi, sonuç (Normal / Anormal), not.
const IMG_KINDS = ['Röntgen', 'MR', 'Tomografi (BT)', 'Ultrason', 'Doppler', 'EKG', 'Ekokardiyografi', 'Mamografi', 'Kemik yoğunluğu', 'Endoskopi', 'Kolonoskopi'];
const IMG_AREAS = ['Akciğer', 'Beyin', 'Boyun', 'Bel', 'Sırt', 'Diz', 'Omuz', 'Ayak bileği', 'El bileği', 'Karın', 'Batın', 'Kalp', 'Tiroit', 'Sinüs', 'Diş (panoramik)'];
// v0.49.6 (Ahmet): tedavi / işlem de görüntüleme gibi: ayrı pencere, birden fazla işlem (tür, bölge, tarih, not).
const TREAT_KINDS = ['Serum', 'İğne', 'Pansuman', 'Dikiş', 'Alçı / atel', 'Ameliyat', 'Fizik tedavi', 'Nebül (buhar)', 'Kulak yıkama', 'Dolgu', 'Kanal tedavisi', 'Diş çekimi', 'Diş taşı temizliği'];
const TREAT_AREAS = ['Sağ el', 'Sol el', 'Sağ kol', 'Sol kol', 'Sağ diz', 'Sol diz', 'Sağ ayak', 'Sol ayak', 'Baş', 'Yüz', 'Bel', 'Sırt', 'Karın', 'Kalça', 'Sağ kulak', 'Sol kulak', 'Diş'];
/** Liste pencereleri (alan kimliğine göre): görüntüleme ve tedavi/işlem. */
const VAX_KINDS = ['Grip', 'Tetanoz', 'Hepatit A', 'Hepatit B', 'Zatürre (pnömokok)', 'COVID-19', 'HPV', 'Kuduz'];
const REPORT_KINDS = ['İstirahat raporu', 'Sağlık Kurulu Raporu', 'Tek Hekim Raporu'];
const LIST_CFG = {
  imgs: { title: 'Görüntüleme', emoji: '🩻', color: '#7c3aed', word: 'çekim', Word: 'Çekim', plural: 'Çekimler', pre: 'img', kinds: IMG_KINDS, areas: IMG_AREAS, res: true, areaPh: 'ör. Bel, Diz', notePh: 'Rapordaki kısa bilgi' },
  treats: { title: 'Tedavi / işlem', emoji: '🩹', color: '#0891b2', word: 'işlem', Word: 'İşlem', plural: 'İşlemler', pre: 'trt', kinds: TREAT_KINDS, areas: TREAT_AREAS, res: false, areaPh: 'ör. Sol el, Sağ diz', notePh: 'ör. 5 dikiş, 2 ünite serum' },
  // v0.49.8 (Ahmet): rapor ve aşı da ayrı pencerede; türler hazır + elle yazılan hatırlanır.
  vaccines: { title: 'Aşı', emoji: '💉', color: '#16a34a', word: 'aşı', Word: 'Aşı', plural: 'Aşılar', pre: 'vax', kinds: VAX_KINDS, noArea: true, dose: true, notePh: 'ör. sol kol, yan etki' },
  reports: { title: 'Rapor', emoji: '📄', color: '#ca8a04', word: 'rapor', Word: 'Rapor', plural: 'Raporlar', pre: 'rep', kinds: REPORT_KINDS, noArea: true, days: true, notePh: 'ör. işe verildi' },
};
const HOSPITAL = { name: 'Hastane ziyareti', emoji: '🏥', color: '#e11d48', usesDuration: true, durationInput: true, defaultDur: 10, quick: [5, 10, 15, 20, 30, 45, 60], usesCost: true, usesPlace: true, category: 'Sağlık',
  fields: [fld('diag', 'Hastalık / tanı', 'text', { suggest: DIAGS }), fld('inst', 'Kurum', 'text'),
    fld('instType', 'Kurum türü', 'choice', { options: INST_TYPES }),
    fld('branch', 'Branş', 'text', { suggest: BRANCHES }), fld('doctor', 'Doktor', 'text', { titles: DOC_TITLES }),
    fld('done', 'Ne yapıldı', 'multi', { options: HOSPITAL_DONE, hint: 'Birden fazla seçebilirsin' }),
    fld('visit', 'Ziyaret türü (eski)', 'choice', { options: VISIT_KINDS, oldOnly: true }),
    fld('labDate', 'Tahlil tarihi', 'date', { showIf: ['done', 'Tahlil'], sub: 'labs' }), fld('labResDate', 'Sonuç tarihi', 'date', { showIf: ['done', 'Tahlil'], sub: 'labs' }),
    fld('labs', 'Tahlil sonuçları', 'labs', { showIf: ['done', 'Tahlil'], keepOld: true }),
    fld('imgs', 'Görüntüleme', 'imaging', { showIf: ['done', 'Görüntüleme'], keepOld: true }),
    fld('imaging', 'Görüntüleme (eski)', 'text', { oldOnly: true }),
    fld('treats', 'Tedavi / işlem', 'imaging', { showIf: ['done', TREAT_DONE], keepOld: true }),
    fld('treat', 'Tedavi / işlem (eski)', 'text', { oldOnly: true }),
    fld('drugs', 'Reçete', 'names', { addLabel: 'İlaç', sheet: '💊', sheetColor: '#db2777', showIf: ['done', 'Reçete'], keepOld: true }), // v0.49.9 (Ahmet): yalnız ilaç adları, ücret yok (eczane alışverişte)
    fld('meds', 'Reçete / ilaçlar (eski)', 'text', { oldOnly: true }),
    fld('vaccines', 'Aşı', 'imaging', { showIf: ['done', 'Aşı'], keepOld: true }),
    fld('reports', 'Rapor', 'imaging', { showIf: ['done', 'Rapor'], keepOld: true }),
    fld('vaccine', 'Aşı (eski)', 'text', { oldOnly: true }), fld('vaxDose', 'Doz no (eski)', 'number', { oldOnly: true }),
    fld('report', 'Rapor türü (eski)', 'text', { oldOnly: true }), fld('reportDays', 'Rapor süresi (eski)', 'number', { unit: 'gün', oldOnly: true }),
    fld('nextCheck', 'Sonraki kontrol', 'date')] };
// Sağlık ölçümü: hangisini ölçtüysen onu girersin; boy son ölçümden gelir, VKİ kilo ve boydan hesaplanır.
const MEASURE = { name: 'Sağlık ölçümü', emoji: '🩺', color: '#0f766e', usesDuration: false, usesCost: false, usesPlace: false, measure: true, noFeed: true, noMap: true, sticky: ['height'], category: 'Sağlık',
  fields: [fld('weight', 'Kilo', 'number', { unit: 'kg' }), fld('height', 'Boy', 'number', { unit: 'cm' }), fld('temp', 'Ateş', 'number', { unit: '°C' }), fld('spo2', 'SpO₂', 'number', { unit: '%' }),
    fld('pulse', 'Nabız', 'number', { unit: 'atım/dk' }), fld('sys', 'Büyük tansiyon', 'number', { unit: 'mmHg' }), fld('dia', 'Küçük tansiyon', 'number', { unit: 'mmHg' })] };
// Alışveriş: mağazada (akışta ve haritada görünür) ya da internetten sipariş (sadece gelir-gider ve arşiv).
const ONLINE = 'İnternetten';
// v0.52 (Ahmet): internette site (hazır liste + elle yazılan hatırlanır); sonra kullanılan eşyalar (fırça, başlık, krampon, kitap, film)
// ve alınınca biten dergi/gazete/oyun aynı alışverişte arşive eklenir. Tek alışveriş = tek gider (eşyaların kendi ücreti yazılmaz).
const SHOP_SITES = ['Amazon', 'Trendyol', 'Hepsiburada', 'n11']; // v0.54 (Ahmet)
const SHOP_ITEMS = ['i_toothbrush', 'i_brushhead', 'i_cleats', 'i_book', 'i_film', 'i_magazine', 'i_newspaper', 'i_ps5', 'i_pc'];
const SHOP_FIELDS = () => [fld('where', 'Nereden', 'choice', { options: ['Mağazada', ONLINE], seg: true }), fld('site', 'Site', 'text', { suggest: SHOP_SITES, showIf: ['where', ONLINE] }), fld('what', 'Ne aldım', 'text', { oldOnly: true })]; // v0.55.1 (Ahmet): Ne aldım yok (ürün ekleme var); eski kayıtta doluysa görünür
const SHOPPING = { id: 'shopping', name: 'Alışveriş', emoji: '🛍️', color: '#059669', usesDuration: true, durationInput: true, defaultDur: 30, quick: [10, 15, 20, 30, 45, 60, 90, 120], usesCost: true, usesPlace: true, category: 'Alışveriş',
  placeIf: ['where', 'Mağazada'], defaultVals: { where: 'Mağazada' }, quietIf: ['where', ONLINE],
  buyItems: SHOP_ITEMS, durHideIf: ['where', ONLINE], fields: SHOP_FIELDS() };
// v0.50 EĞİTİM (Ahmet): Online → Platform (mekân yok), Yüz Yüze → mekân; sertifika; genel başlangıç/bitiş yalnız bilgi (takvime/akışa düşmez). Gider Eğitim › Eğitim Ücreti.
const EDU_PLATFORMS = ['Udemy', 'Coursera', 'YouTube', 'Zoom', 'Microsoft Teams', 'Google Meet', 'BTK Akademi', 'Türkiye Yüzyılı Maarif', 'USES', 'Uzaktan Eğitim Kapısı'];
const EDU_FACE = 'Yüz Yüze';
const EDU_ORGS = ['Sağlık Bakanlığı'];
// v0.81 (Ahmet): Eğitim türü; eski kayıtlar Kurs. Okul/dershane dönemleri Arşiv › Eğitim › Eğitim hayatım'da (src/school.js).
const EDU_KINDS = ['Kurs', 'Dil kursu', 'Dershane', 'Seminer / konferans', 'Hizmet içi eğitim', 'Sertifika programı'];
const EDU_KIND_F = () => fld('kind', 'Eğitim Türü', 'choice', { options: EDU_KINDS });
const EDUCATION = { name: 'Eğitim', emoji: '🎓', color: '#2563eb', durationInput: true, defaultDur: 60, quick: [30, 45, 60, 90, 120, 180, 240], placeLabel: 'Eğitim yeri', usesCost: true, usesPlace: true, category: 'Eğitim',
  atHome: true, placeBy: 'mode', homeUnless: ['mode', EDU_FACE], defaultVals: { mode: EDU_FACE, kind: 'Kurs' }, // v0.50.1: online'da da mekân (varsayılan Ev)
  fields: [EDU_KIND_F(), fld('name', 'Eğitim Adı', 'text'), fld('inst', 'Eğitimi Veren Kurum', 'text', { suggest: EDU_ORGS }), fld('mode', 'Eğitim Şekli', 'choice', { options: [EDU_FACE, 'Online'], seg: true }),
    fld('platform', 'Platform', 'text', { suggest: EDU_PLATFORMS, showIf: ['mode', 'Online'] }), fld('cert', 'Sertifika', 'choice', { options: ['Sertifikalı', 'Sertifikasız'], seg: true }),
    fld('eduStart', 'Eğitim genel başlangıç tarihi', 'date'), fld('eduEnd', 'Eğitim genel bitiş tarihi', 'date')] };
const bmiOf = (kg, cm) => (kg > 0 && cm > 0 ? Math.round((kg / ((cm / 100) ** 2)) * 10) / 10 : null);
const bmiLabel = (b) => (b < 18.5 ? 'Zayıf' : b < 25 ? 'Normal' : b < 30 ? 'Fazla kilolu' : 'Obez');
// Yemek: öğün seçimli (kahvaltı, öğle, akşam); + ekranında üç ayrı düğme aynı türü açar.
// v0.37 (Ahmet): yer varsayılan Ev; Ev'deyken "Ev yapımı / Dışarıdan alındı / Sipariş edildi" sorulur, ücret yalnız
// dışarıdan/siparişte; başka her yerde ücret açık. Gider Yeme-İçme › öğün. "Ne yedim" İSTEMEDİ.
// v0.371: dışarıdan/siparişte "Nereden" (öneri listesi + elle yazılan; yazılanlar sonra öneride çıkar).
const FOOD_APPS = ['Getir by Uber Eats', 'Trendyol Go by Uber Eats', 'Yemeksepeti', 'Migros Yemek'];
const FOOD_SRC = ['Ev yapımı', 'Dışarıdan alındı', 'Sipariş edildi'];
const FOOD_COST = { homeSrc: ['source', 'Ev yapımı'], defaultVals: { source: 'Ev yapımı' },
  catBy: ['meal', { 'Kahvaltı': ['Yeme-İçme', 'Kahvaltı'], 'Öğle yemeği': ['Yeme-İçme', 'Öğle Yemeği'], 'Akşam yemeği': ['Yeme-İçme', 'Akşam Yemeği'], 'Ara öğün': ['Yeme-İçme', 'Atıştırmalıklar'] }, ['Yeme-İçme']] };
const FOOD = { name: 'Yemek', emoji: '🍽️', color: '#b45309', usesDuration: true, durationInput: true, defaultDur: 30, quick: [10, 15, 20, 30, 45, 60, 90], usesCost: true, usesPlace: true, atHome: true, category: 'Yemek', titleBy: 'meal', ...FOOD_COST,
  fields: [fld('meal', 'Öğün', 'choice', { options: ['Kahvaltı', 'Öğle yemeği', 'Akşam yemeği', 'Ara öğün'], seg: true }), fld('source', 'Nasıl', 'choice', { options: FOOD_SRC, seg: true, atHomeOnly: true }),
    fld('from', 'Nereden', 'text', { suggest: FOOD_APPS, atHomeOnly: true, hideIf: ['source', 'Ev yapımı'] }), fld('rating', 'Puan', 'rating', { notHomeMade: true, atHomeOnly: true })] }; // v0.40: Ev dışında Puan yerine ortak Mekân puanı // v0.37.3: Ev yapımında puan yok
// + ekranındaki sıra (Ahmet'in listesi). [tür, {ad, emoji, hazır değerler, süre}] — aynı tür birden çok düğme olabilir.
const ADD_ORDER = [['sleep'], ['brush'], ['shower'],
  ['haircut', { label: 'Sakal tıraşı', emoji: '🪒', init: { what: 'Sakal', where: 'Evde' }, dur: 5 }], ['haircut', { label: 'Saç tıraşı', emoji: '💈', init: { what: 'Saç' }, dur: 30 }],
  ['intimacy'],
  // v0.37.2 (Ahmet): şimdiye kadar ele alınanlar başta, yemekler cinsel aktiviteden hemen sonra. İleride liste dinamik olabilir (o gün yapılan aşağı kayar/yeşil) — ÇOK SONRA.
  ['food', { label: 'Kahvaltı', emoji: '🍳', init: { meal: 'Kahvaltı' } }], ['food', { label: 'Öğle yemeği', emoji: '🥗', init: { meal: 'Öğle yemeği' } }], ['food', { label: 'Akşam yemeği', emoji: '🍽️', init: { meal: 'Akşam yemeği' } }],
  ['football'], ['basketball'], ['book'], ['series_watch'], ['film'], ['theatre'], ['concert'], ['match'], ['hospital'], ['education'], ['exam'],
  // v0.58 (Ahmet): sonda sabit: Şehirlerarası seyahat, Alışveriş, Ziyaret (en son). Üsttekiler en çok eklenene göre sıralanır (AddFlow).
  ['travel', { label: 'Şehirlerarası seyahat', pin: true }], ['shopping', { pin: true }], ['visit', { pin: true }]];
// Gardırop: satın alınca (ya da hediye gelince) eklenir; durum "Gardıropta" / "Artık yok". Gider kategorisi giysi türüne göre.
const CLOTHES_KINDS = { 'Tişört': 'Üst Giyim', 'Gömlek': 'Üst Giyim', 'Kazak': 'Üst Giyim', 'Sweatshirt': 'Üst Giyim', 'Mont / Ceket': 'Üst Giyim', 'Takım elbise': 'Üst Giyim', 'Spor forması': 'Üst Giyim',
  'Pantolon': 'Alt Giyim', 'Şort': 'Alt Giyim', 'Eşofman': 'Alt Giyim', 'Atlet / İç tişört': 'İç Giyim', 'Boxer / Külot': 'İç Giyim', 'Çorap': 'İç Giyim', 'Ayakkabı': 'Ayakkabı',
  'İç giyim / Çorap': 'İç Giyim', 'Aksesuar': 'Aksesuar', 'Diğer': null };
// v0.88.2 (Ahmet): Gardırop kategorileri; eski 'İç giyim / Çorap' seçilmez (eski kayıtlarda durur, Çorap rafına düşer).
const CLOTHES_OPTS = Object.keys(CLOTHES_KINDS).filter((k) => k !== 'İç giyim / Çorap');
// v0.88.1 (Ahmet): giysiye Model; Renk hazır liste (Gardırop'taki dolap görünümünde parça bu renge boyanır).
const CLOTHES_COLORS = ['Siyah', 'Beyaz', 'Gri', 'Lacivert', 'Mavi', 'Açık mavi', 'Kırmızı', 'Bordo', 'Yeşil', 'Haki', 'Sarı', 'Turuncu', 'Mor', 'Pembe', 'Kahverengi', 'Bej', 'Krem'];
// v0.88.9 (Ahmet'in listesi): giysi türleri gruplu hazır liste. [ad, dolap katmanı]. Katmanlar: shoes, socks, ubot, utop, bottom, top, outer, acc.
const WEAR_CATALOG = [
  ['Ayakkabı', [['Klasik Ayakkabı', 'shoes'], ['Casual Ayakkabı', 'shoes'], ['Koşu Ayakkabısı', 'shoes'], ['Outdoor Ayakkabı', 'shoes'], ['Futbol Ayakkabısı (Halısaha)', 'shoes'], ['Futbol Ayakkabısı (Çim Saha)', 'shoes'], ['Terlik', 'shoes'], ['Plaj Terliği', 'shoes']]],
  ['Ev terliği ve çorap', [['Ev Terliği', 'shoes'], ['Panduf', 'shoes'], ['Çorap', 'socks'], ['Kısa Çorap', 'socks'], ['Futbol Çorabı (Kısa)', 'socks'], ['Futbol Çorabı (Uzun)', 'socks'], ['Futbol Tekmeliği', 'socks']]],
  ['Alt giyim', [['Boxer', 'ubot'], ['Deniz Şortu', 'bottom'], ['Spor Şort', 'bottom'], ['Kısa Kot Şort', 'bottom'], ['Kısa Pijama Altı', 'bottom'], ['Uzun Pijama Altı', 'bottom'], ['Kot Pantolon', 'bottom'], ['Casual Pantalon', 'bottom'], ['Eşofman (Alt)', 'bottom'], ['Kar Pantalonu', 'bottom']]],
  ['Üst giyim', [['Atlet', 'utop'], ['Kısa Pijama Üstü', 'top'], ['Uzun Pijama Üstü', 'top'], ['Tişört', 'top'], ['Sweatshirt', 'top'], ['Kazak', 'top'], ['Gömlek', 'top'], ['Hırka', 'top'], ['Mont', 'outer'], ['Takım Elbise', 'outer'], ['Klasik Gömlek', 'top'], ['Kravat', 'acc'], ['Palto', 'outer'], ['Trençkot', 'outer'],
    ['Beşiktaş Forması', 'top'], ['Türkiye Forması', 'top'], ['Orduspor Forması', 'top'], ['Chelsea Forması', 'top']]],
  ['Aksesuar', [['Kaşkol', 'acc'], ['Kemer', 'acc'], ['Saat', 'acc'], ['Akıllı Saat', 'acc'], ['Cüzdan', 'acc'], ['Şapka', 'acc'], ['Bere', 'acc'], ['Outdoor Bere', 'acc'], ['Eldiven', 'acc'], ['Yarım Parmak Eldiven', 'acc'], ['Deri Eldiven', 'acc'], ['Kar Eldiveni', 'acc'],
    ['Yüzme Bonesi', 'acc'], ['Kulak Koruyucu', 'acc'], ['Papyon', 'acc'], ['Güneş Gözlüğü', 'acc']]],
];
const WEAR_CAT_LAYER = Object.fromEntries(WEAR_CATALOG.flatMap(([, l]) => l));
const WEAR_CAT_GROUPS = WEAR_CATALOG.map(([g, l]) => [g, l.map((x) => x[0])]);
const LAYER_SUB = { shoes: 'Ayakkabı', socks: 'İç Giyim', ubot: 'İç Giyim', utop: 'İç Giyim', bottom: 'Alt Giyim', top: 'Üst Giyim', outer: 'Üst Giyim', acc: 'Aksesuar' };
// Ev eşyası cinsleri (hazır liste) → Ev eşyası 'Tür'ü
const HOME_CATALOG = [
  ['Elektronik', ['Televizyon', 'Telefon', 'Bilgisayar', 'Laptop', 'Tablet', 'Monitör', 'Kulaklık', 'Hoparlör', 'Oyun konsolu', 'Modem']],
  ['Beyaz eşya', ['Buzdolabı', 'Çamaşır makinesi', 'Bulaşık makinesi', 'Kurutma makinesi', 'Fırın', 'Ocak', 'Klima']],
  ['Küçük ev aleti', ['Süpürge', 'Robot süpürge', 'Ütü', 'Kettle', 'Çay makinesi', 'Kahve makinesi', 'Tost makinesi', 'Blender', 'Mikser', 'Saç kurutma makinesi', 'Tıraş makinesi']],
  ['Mobilya', ['Koltuk', 'Kanepe', 'Masa', 'Sandalye', 'Yatak', 'Dolap', 'Kitaplık', 'Sehpa', 'TV ünitesi']],
  ['Mutfak eşyası', ['Tencere', 'Tava', 'Tabak', 'Bardak', 'Çatal-bıçak', 'Saklama kabı']],
  ['Ev tekstili', ['Nevresim', 'Yastık', 'Yorgan', 'Battaniye', 'Havlu', 'Perde', 'Halı']],
  ['Aydınlatma', ['Lamba', 'Avize']],
  ['Alet / hırdavat', ['Alet çantası', 'Matkap']],
  ['Dekorasyon', ['Ayna', 'Duvar saati', 'Tablo']],
];
// v0.88.3 (Ahmet seçti): dolaptaki çizimi özelleştirme: desen, ikinci renk, logo (emoji ya da kısa yazı), yazı / numara.
const CLOTHES_PATTERNS = ['Düz', 'Yatay çizgili', 'Dikey çizgili', 'Kareli', 'Puantiyeli', 'İki renkli'];
const CLOTHES_LOGOS = ['✔️', '⭐', '❤️', '⚽', '🏀', '🐊', '🦅', '🐎', '👑', '🔥', '⚡', '🌙', '🇹🇷'];
const CLOTHES_LOOK = () => [fld('pattern', 'Desen', 'choice', { options: CLOTHES_PATTERNS }), fld('color2', 'İkinci renk', 'text', { suggest: CLOTHES_COLORS }),
  fld('logo', 'Logo', 'text', { suggest: CLOTHES_LOGOS }), fld('print', 'Yazı / numara', 'text')];
const CLOTHES = { name: 'Giysi', emoji: '👕', color: '#0369a1', acquire: true, wardrobe: true, defaultStatus: 'active', statuses: [['active', 'Gardıropta'], ['done', 'Artık yok']], category: 'Giyim',
  catBy: ['kind', { ...Object.fromEntries(Object.entries(WEAR_CAT_LAYER).map(([k, l]) => [k, ['Giyim', LAYER_SUB[l]]])), ...Object.fromEntries(Object.entries(CLOTHES_KINDS).filter((x) => x[1]).map(([k, v]) => [k, ['Giyim', v]])) }, ['Giyim']],
  fields: [fld('kind', 'Tür', 'text', { suggest: WEAR_CAT_GROUPS.flatMap((g) => g[1]), groups: WEAR_CAT_GROUPS }), fld('brand', 'Marka', 'text'), fld('model', 'Model', 'text'), fld('color', 'Renk', 'text', { suggest: CLOTHES_COLORS }), ...CLOTHES_LOOK(), fld('size', 'Beden / numara', 'text'),
    fld('season', 'Mevsim', 'choice', { options: ['Yazlık', 'Kışlık', 'Mevsimlik'], seg: true })] };
// v0.88 (Ahmet): Arşiv › Eşyalar: evdeki kalıcı eşyalar (alışverişte alınmamış eskiler de elle eklenir). Durum "Evde" / "Artık yok".
const HOME_KINDS = ['Elektronik', 'Beyaz eşya', 'Küçük ev aleti', 'Mobilya', 'Mutfak eşyası', 'Ev tekstili', 'Aydınlatma', 'Dekorasyon', 'Banyo', 'Alet / hırdavat', 'Diğer'];
const HOME_ROOMS = ['Salon', 'Mutfak', 'Yatak odası', 'Çocuk odası', 'Çalışma odası', 'Banyo', 'Balkon', 'Antre', 'Depo', 'Diğer'];
const HOME_ITEM = { name: 'Ev eşyası', emoji: '🛋️', color: '#7c2d12', acquire: true, homeItem: true, defaultStatus: 'active', statuses: [['active', 'Evde'], ['done', 'Artık yok']], category: 'Alışveriş',
  fields: [fld('kind', 'Tür', 'choice', { options: HOME_KINDS }), fld('brand', 'Marka', 'text'), fld('model', 'Model', 'text'), fld('room', 'Oda', 'choice', { options: HOME_ROOMS }), fld('warranty', 'Garanti bitişi', 'date')] };
// Ziyaret: bir yerde bulunduğun an (eski fotoğraflardan geçmişi işlemek için). Tarih tam, yalnız ay/yıl, dönem ya da bilinmiyor olabilir;
// belirsiz tarihliler (a.approx) takvime ve gün çizelgesine düşmez, haritada ve mekân özetinde görünür.
const VISIT = { name: 'Ziyaret', emoji: '📍', color: '#d93025', usesDuration: false, usesCost: false, usesPlace: true, visit: true, placeLabel: 'Yer', fields: [] };
const APPROX_KINDS = [['day', 'Tam tarih'], ['month', 'Ay'], ['year', 'Yıl'], ['era', 'Dönem'], ['unknown', 'Bilinmiyor']];
const ERAS = ['Çocukluk', 'İlkokul', 'Ortaokul', 'Lise', 'Üniversite', 'Askerlik'];
const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
/** Belirsiz tarihin sıralama anı: ayın ortası, yılın ortası, dönemin ortası; bilinmiyorsa 0 (en eski). */
function approxStart(x) {
  if (!x) return null;
  if (x.p === 'month' && x.y) return new Date(x.y, (x.m || 1) - 1, 15, 12).getTime();
  if (x.p === 'year' && x.y) return new Date(x.y, 6, 1, 12).getTime();
  if (x.p === 'era' && x.y) { const y2 = x.y2 && x.y2 >= x.y ? x.y2 : x.y; return new Date(Math.floor((x.y + y2) / 2), 6, 1, 12).getTime(); }
  return 0;
}
/** "Mart 2015", "2015", "Lise (2008–2011)", "Tarih bilinmiyor". */
function approxLabel(x) {
  if (!x) return '';
  if (x.p === 'month') return (MONTHS[(x.m || 1) - 1] || '') + ' ' + (x.y || '');
  if (x.p === 'year') return String(x.y || '');
  if (x.p === 'era') { const yr = x.y ? (x.y2 && x.y2 !== x.y ? x.y + '–' + x.y2 : String(x.y)) : ''; return x.label ? x.label + (yr ? ' (' + yr + ')' : '') : yr || 'Dönem'; }
  return 'Tarih bilinmiyor';
}
const whenText = (a) => (a.approx ? approxLabel(a.approx) : F.shortDate(a.start));
// Başlık yalnızca başlığı değişen (elektrikli) fırçada sorulur; manuel fırçanın başlığı olmaz.
const HEAD_IF = ['brush', 'kind', 'Elektrikli'];
/** Diş fırçası markası alanında hazır liste (Ahmet'in seçtikleri); başkası da yazılabilir. */
// v0.41 (Ahmet): kitap türü ve yayınevi hazır listeleri (elle yazılanlar da öneride çıkar).
const BOOK_GENRES = ['Hukuk', 'Roman', 'Biyografi', 'Kişisel Gelişim', 'Sağlık', 'Hobi', 'Gezi', 'Bulmaca', 'Din', 'Yemek', 'Tarih', 'Sanat', 'Felsefe'];
const EXAM_ORGS = ['ÖSYM']; // v0.48.1 (Ahmet): hazır sınavı düzenleyen kurum
// v0.82 (Ahmet): sonuç sonradan girilebilir ('Bekleniyor' seçiliyken sonuç alanları gizli), doğru/yanlış/boş (net = D − Y/4), geçti/kaldı.
const EXAM_PENDING = 'Bekleniyor';
const EXAM_RES_FIELDS = [fld('resState', 'Sonuç durumu', 'choice', { ...opts('Açıklandı', EXAM_PENDING), seg: true }),
  fld('score', 'Sonuç puanı', 'number', { hideIf: ['resState', EXAM_PENDING] }), fld('rank', 'Sonuç sıralama', 'number', { hideIf: ['resState', EXAM_PENDING] }),
  fld('correct', 'Doğru', 'number', { hideIf: ['resState', EXAM_PENDING] }), fld('wrong', 'Yanlış', 'number', { hideIf: ['resState', EXAM_PENDING] }), fld('blank', 'Boş', 'number', { hideIf: ['resState', EXAM_PENDING] }),
  fld('pass', 'Geçti / kaldı', 'choice', { ...opts('Geçti', 'Kaldı'), seg: true, hideIf: ['resState', EXAM_PENDING] })];
const BOOK_PUBLISHERS = ['Türkiye İş Bankası Yayınları', 'Yapı Kredi Yayınları', 'Seçkin Kitabevi', 'Adalet Kitabevi', 'Ekin Kitabevi', 'Ötüken Neşriyat', 'Kronik Kitap', 'Can Yayınları', 'Timaş Yayıncılık'];
const BRUSH_BRANDS = ['Oral-B', 'Colgate', 'Signal', 'Ipana', 'Parodontax'];
const BRUSH_FIELDS = () => [fld('brush', 'Fırça', 'item', { itemTypes: ['i_toothbrush'] }), fld('head', 'Başlık', 'item', { itemTypes: ['i_brushhead'], itemIf: HEAD_IF })];
const DEFAULT_TYPES = [
  // durationInput: bitiş saati sorulmaz; süre girilir, bitiş kendiliğinden hesaplanır.
  act({ id: 'sleep', name: 'Uyku', emoji: '😴', color: '#6366f1', atHome: true, durationInput: true, defaultDur: 480, quick: [360, 420, 450, 480, 510, 540], fields: [] }),
  act({ id: 'shower', name: 'Duş', emoji: '🚿', color: '#0e7490', atHome: true, durationInput: true, defaultDur: 10, quick: [5, 10, 15, 20, 30] }),
  // Fırça ve başlık arşivden seçilir; bir sonraki kayıtta otomatik gelir.
  act({ id: 'brush', name: 'Diş fırçalama', emoji: '🪥', color: '#0891b2', atHome: true, durationInput: true, durSec: true, plainTitle: true, defaultDur: 2, quick: [1, 2, 3, 4, 5], fields: BRUSH_FIELDS() }),
  act({ id: 'haircut', ...HAIRCUT, category: 'Kişisel bakım', atHome: true, homeIf: ['where', 'Evde'] }),
  act({ id: 'intimacy', name: 'Cinsel aktivite', emoji: '❤️', color: '#db2777', atHome: true, durationInput: true, defaultDur: 30, quick: [10, 15, 20, 30, 45, 60], fields: [fld('protection', 'Korunma', 'choice', opts('Var', 'Yok'))] }),
  act({ id: 'football', ...FOOTBALL, category: 'Spor' }),
  act({ id: 'basketball', ...BASKETBALL }),
  act({ id: 'gym', name: 'Spor salonu', emoji: '🏋️', color: '#ea580c', archived: true, usesCost: true, usesPlace: true, category: 'Spor', fields: [fld('area', 'Bölge', 'choice', opts('Üst vücut', 'Alt vücut', 'Tüm vücut', 'Kardiyo'))] }),
  act({ id: 'book', ...BOOK_READ, fields: [fld('book', 'Kitap', 'item', { itemTypes: ['i_book'] }), fld('pages', 'Okunan sayfa', 'number', { unit: 'sayfa' })] }),
  act({ id: 'series_watch', ...SERIES_WATCH, category: 'Eğlence' }),
  act({ id: 'film', ...FILM }),
  act({ id: 'game_play', name: 'Oyun oynama', emoji: '🎮', color: '#4f46e5', archived: true, fields: [fld('game', 'Oyun', 'item', { itemTypes: ['i_ps5', 'i_pc'] })] }),
  act({ id: 'theatre', ...THEATRE }),
  act({ id: 'concert', ...CONCERT }),
  act({ id: 'match', ...MATCH, atHome: true, homeIf: ['where', 'Evde / TV'] }),
  act({ id: 'transport', ...TRANSPORT, noAdd: true }), // v0.52: + ekranında yok (kendiliğinden oluşur)
  act({ id: 'travel', ...TRAVEL }),
  act({ id: 'visit', ...VISIT }),
  act({ id: 'measure', ...MEASURE }),
  act({ id: 'hospital', ...HOSPITAL }),
  act({ id: 'education', ...EDUCATION }),
  act({ id: 'exam', name: 'Sınav', emoji: '✏️', color: '#ca8a04', durationInput: true, defaultDur: 60, quick: [45, 60, 90, 120, 150, 180], placeLabel: 'Sınav yeri', usesCost: true, usesPlace: true, category: 'Eğitim', fields: [fld('name', 'Ad', 'text'), fld('inst', 'Sınavı Düzenleyen Kurum', 'text', { suggest: EXAM_ORGS }), fld('reqInst', 'Sınav Talep Eden Kurum', 'text', { suggest: [] }), ...EXAM_RES_FIELDS] }),
  act(SHOPPING),
  act({ id: 'food', ...FOOD }),
  act({ id: 'coffee', archived: true, name: 'Kahve', emoji: '☕', color: '#92400e', usesDuration: false, usesCost: true, usesPlace: true, category: 'Kafe', fields: [fld('drink', 'İçecek', 'text')] }),
  // Arşiv türleri
  itm({ id: 'i_book', name: 'Kitap', emoji: '📚', color: '#d97706', acquire: true, shelf: true, fields: [fld('author', 'Yazar', 'text'), fld('genre', 'Tür', 'text', { suggest: BOOK_GENRES }), fld('publisher', 'Yayınevi', 'text', { suggest: BOOK_PUBLISHERS }), fld('year', 'Çıkış yılı', 'number'), fld('printYear', 'Baskı yılı', 'number'), fld('printNo', 'Baskı sayısı', 'number'), fld('pages', 'Sayfa sayısı', 'number', { unit: 'sayfa' }), fld('rating', 'Puanım', 'rating')] }),
  itm({ id: 'i_magazine', name: 'Dergi', emoji: '📰', color: '#0d9488', instant: true, defaultStatus: 'done', fields: [fld('issue', 'Sayı', 'number'), fld('year', 'Yıl', 'number'), fld('publisher', 'Yayınevi', 'text'), fld('pages', 'Sayfa sayısı', 'number', { unit: 'sayfa' })] }),
  itm({ id: 'i_newspaper', ...NEWSPAPER }),
  itm({ id: 'i_cleats', ...CLEATS }),
  itm({ id: 'i_series', ...SERIES }),
  itm({ id: 'i_film', ...FILM_ITEM }),
  itm({ id: 'i_clothes', ...CLOTHES }),
  itm({ id: 'i_home', ...HOME_ITEM }),
  itm({ id: 'i_ps5', name: 'PS5 oyunu', emoji: '🕹️', color: '#1d4ed8', category: 'Eğlence', acquire: true, ...GAME_DONE, fields: GAME_FIELDS() }),
  // Manuel fırça 4 ayda bir değişir; elektriklide (başlığı değişen) gövde ömür boyu, başlık 6 ayda bir.
  itm({ id: 'i_toothbrush', name: 'Diş fırçası', emoji: '🪥', color: '#0891b2', replaceDays: 120, replaceNever: ['kind', 'Elektrikli'], defaultVals: { kind: 'Manuel' }, fields: [fld('kind', 'Tür', 'choice', opts('Manuel', 'Elektrikli')), fld('brand', 'Marka', 'text', { suggest: BRUSH_BRANDS }), fld('model', 'Model', 'text')] }),
  itm({ id: 'i_brushhead', name: 'Fırça başlığı', emoji: '🔩', color: '#0e7490', replaceDays: 180, fields: [fld('brand', 'Marka', 'text', { suggest: BRUSH_BRANDS }), fld('model', 'Model', 'text')] }),
  itm({ id: 'i_pc', name: 'PC oyunu', emoji: '💻', color: '#334155', category: 'Eğlence', acquire: true, ...GAME_DONE, fields: GAME_FIELDS() }),
];
// Yeni kurulumda gelmeyen, eski sürümde gelen türler (kullanılmamışsa gizlenir).
const RETIRED_TYPES = ['cinema', 'watch'];
// Uygulama sürümü: Ayarlar'ın en altında görünür. HER güncellemede 0.01 artır (v0.15 → v0.16 …). v1.0'a yalnızca Ahmet 'tam istediğim gibi' deyince geçilir.
const APP_VERSION = 'v0.89';
const SEED_VERSION = 90;
const ITEM_STATUS = [['queue', 'Sırada'], ['active', 'Devam ediyor'], ['done', 'Bitti']];
const DEFAULT_HABITS = [
  { id: 'teeth', name: 'Diş fırçalama', emoji: '🪥', color: '#0891b2', target: 2 },
  { id: 'water', name: 'Su (bardak)', emoji: '💧', color: '#2563eb', target: 8 },
  { id: 'vitamin', name: 'Vitamin / ilaç', emoji: '💊', color: '#db2777', target: 1 },
  { id: 'walk', name: 'Yürüyüş', emoji: '🚶', color: '#16a34a', target: 1 },
];
const EXPENSE_CATS = ['Spor', 'Eğlence', 'Yemek', 'Kafe', 'Market', 'Ulaşım', 'Seyahat', 'Kişisel bakım', 'Sağlık', 'Fatura', 'Kira', 'Alışveriş', 'Eğitim', 'Diğer'];
const INCOME_CATS = ['Maaş', 'Ek gelir', 'Satış', 'Hediye', 'İade', 'Diğer'];
const COLORS = ['#dc2626', '#ea580c', '#d97706', '#ca8a04', '#65a30d', '#16a34a', '#059669', '#0d9488', '#0891b2', '#0284c7', '#2563eb', '#4f46e5', '#7c3aed', '#9333ea', '#db2777', '#be123c', '#92400e', '#475569'];
const EMOJIS = ['⭐', '😴', '🛏️', '📚', '📖', '⚽', '🏀', '🎾', '🏐', '🏃', '🚶', '🚴', '🏊', '🏋️', '🧘', '⛰️', '🏕️', '🎣', '🍿', '🎬', '📺', '🎮', '🎵', '🎸', '🎤', '🎭', '🎟️', '🖼️', '✈️', '🚗', '🚌', '🚆', '⛴️', '🧳', '🏖️', '💈', '✂️', '🪥', '🚿', '🧴', '🍽️', '☕', '🍺', '🍷', '🍰', '🛒', '🛍️', '💳', '🎁', '🏠', '🔧', '🎨', '📷', '💻', '💼', '🎓', '✏️', '🏥', '💊', '❤️', '💧', '🌱', '🐾', '👨‍👩‍👧', '📞', '🙏', '🕌', '🧹', '🧺', '🔥', '✅'];

// ---------- Veri deposu ----------
// Bulutta (claude db) her koleksiyon kişinin gizli alanında: data/users/<id>/lifezone/<koleksiyon>/<belge>.
// Bulut yoksa (önizleme vb.) tarayıcı belleğine yazar.
const COLLECTIONS = ['types', 'activities', 'places', 'money', 'habits', 'days', 'items', 'meta', 'cats', 'accounts', 'cycles', 'schools'];
// v0.89 DEMO MODU: açıkken gerçek kayıtlara (GitHub) hiç bağlanılmaz; sahte kayıtlar bu cihazda ayrı anahtarda (src/demo.js).
const DEMO_FLAG = 'lifezone.demo', DEMO_KEY = 'lifezone.demo.v1';
const DEMO = (() => { try { return localStorage.getItem(DEMO_FLAG) === '1'; } catch (e) { return false; } })();
const LOCAL_KEY = DEMO ? DEMO_KEY : 'lifezone.local.v1';
const Store = {
  mode: 'loading', // loading | cloud | local
  data: Object.fromEntries(COLLECTIONS.map((c) => [c, new Map()])),
  loaded: new Set(),
  slow: false,
  error: null,
  root: null,
  chains: new Map(),
  listeners: new Set(),
  seededThisVisit: false,

  version: 0,
  emit() { this.version++; this.listeners.forEach((f) => f()); },
  list(c) { return Array.from(this.data[c].values()); },
  get(c, id) { return id ? this.data[c].get(id) || null : null; },
  get ready() { return this.mode === 'local' || COLLECTIONS.every((c) => this.loaded.has(c)); },

  async init() {
    if (window.LZ_CONFIG && !DEMO) return this.initRemote();
    let db = null, uid = null;
    try {
      if (window.claude && window.claude.use && !DEMO) {
        const [d, u] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
        db = d;
        uid = u ? await u.id() : null;
      }
    } catch (e) { db = null; }

    if (db && uid) {
      this.mode = 'cloud';
      this.root = db.doc(`data/users/${uid}/lifezone`);
      const timer = setTimeout(() => { if (!this.ready) { this.slow = true; this.emit(); } }, 10000);
      for (const c of COLLECTIONS) {
        this.root.collection(c).onSnapshot((snap) => {
          const m = new Map();
          for (const d of snap.docs) m.set(d.id, { id: d.id, ...d.data() });
          this.data[c] = m;
          if (!snap.metadata.fromCache) this.loaded.add(c);
          if (this.ready) { clearTimeout(timer); this.slow = false; this.maybeSeed(); }
          this.emit();
        }, (e) => { this.error = e.code; this.loaded.add(c); this.emit(); });
      }
    } else {
      this.mode = 'local';
      try {
        const raw = JSON.parse(localStorage.getItem(LOCAL_KEY) || '{}');
        for (const c of COLLECTIONS) for (const o of raw[c] || []) this.data[c].set(o.id, o);
      } catch (e) { /* boş başla */ }
      this.maybeSeed();
      if (DEMO && !this.data.activities.size) { demoFill(); this.persistLocal(); }
    }
    this.emit();
  },

  maybeSeed() {
    if (this.seededThisVisit) return;
    this.seededThisVisit = true;
    if (this.data.habits.size === 0) DEFAULT_HABITS.forEach((h, i) => this.save('habits', { ...h, order: i }));
    const meta = this.get('meta', 'seed');
    const v = meta ? meta.v || 1 : 1;
    if (this.data.types.size === 0) DEFAULT_TYPES.forEach((t, i) => this.save('types', { ...t, order: i }));
    else if (v < 2) migrateTypes();
    if (v < 3) seedMoney();
    if (v < 4) {
      // Uyku: başlangıç + süre; kalite alanı istenmedi (eski değerler kayıtlarda saklı kalır).
      const sl = this.get('types', 'sleep');
      if (sl) this.save('types', { ...sl, usesDuration: true, durationInput: true, defaultDur: 480, quick: [360, 420, 450, 480, 510, 540], fields: (sl.fields || []).filter((f) => f.id !== 'quality') });
    }
    if (v < 5 && v > 0 && !this.get('types', 'brush') && this.data.types.size > 0) {
      const def = DEFAULT_TYPES.find((t) => t.id === 'brush');
      const sh = this.get('types', 'shower');
      this.save('types', { ...def, order: sh ? (sh.order ?? 1) + 0.5 : 2 });
    }
    if (v < 6 && v > 0) {
      // Diş: fırça ve başlık arşiv türleri, diş fırçalamaya Fırça/Başlık alanları; rutin bağı kalkar.
      for (const id of ['i_toothbrush', 'i_brushhead']) if (!this.get('types', id)) {
        const def = DEFAULT_TYPES.find((t) => t.id === id);
        this.save('types', { ...def, order: DEFAULT_TYPES.indexOf(def) });
      }
      const br = this.get('types', 'brush');
      if (br) {
        const fl = [...(br.fields || [])];
        for (const f of BRUSH_FIELDS()) if (!fl.some((x) => x.id === f.id)) fl.push(f);
        const { habitId, ...rest } = br;
        this.save('types', { ...rest, fields: fl });
      }
    }
    if (v < 7 && v > 0) {
      // Duş: başlangıç + süre ↔ bitiş.
      const sh = this.get('types', 'shower');
      if (sh && !sh.durationInput) this.save('types', { ...sh, usesDuration: true, durationInput: true, defaultDur: 10, quick: [5, 10, 15, 20, 30] });
    }
    if (v < 8 && v > 0) {
      // Cinsel aktivite: başlangıç + süre ↔ bitiş, korunma (Var/Yok).
      const it = this.get('types', 'intimacy');
      if (it && !it.durationInput) {
        const fl = (it.fields || []).some((f) => f.id === 'protection') ? it.fields : [...(it.fields || []), fld('protection', 'Korunma', 'choice', opts('Var', 'Yok'))];
        this.save('types', { ...it, usesDuration: true, durationInput: true, defaultDur: 30, quick: [10, 15, 20, 30, 45, 60], fields: fl });
      }
    }
    if (v < 9 && v > 0) {
      const hc = this.get('types', 'haircut');
      if (hc && !hc.durationInput) {
        const keep = (hc.fields || []).filter((f) => !HAIRCUT.fields.some((x) => x.id === f.id));
        this.save('types', { ...hc, ...HAIRCUT, name: hc.name, emoji: hc.emoji, color: hc.color, fields: [...HAIRCUT.fields, ...keep] });
      }
    }
    if (v < 10 && v > 0) {
      const fb = this.get('types', 'football');
      if (fb && !fb.durationInput) {
        const keep = (fb.fields || []).filter((f) => !FOOTBALL.fields.some((x) => x.id === f.id));
        this.save('types', { ...fb, ...FOOTBALL, name: fb.name === 'Halısaha' ? FOOTBALL.name : fb.name, emoji: fb.emoji, color: fb.color, fields: [...FOOTBALL.fields, ...keep] });
      }
    }
    if (v < 11 && v > 0) {
      // Spor salonu listeden kalkar (kayıtları durur); krampon arşiv türü + futbola Krampon alanı; gazeteye Tarih.
      const gym = this.get('types', 'gym');
      if (gym && !gym.archived) this.save('types', { ...gym, archived: true });
      if (!this.get('types', 'i_cleats')) { const def = DEFAULT_TYPES.find((t) => t.id === 'i_cleats'); this.save('types', { ...def, order: DEFAULT_TYPES.indexOf(def) }); }
      const fb = this.get('types', 'football');
      if (fb && !(fb.fields || []).some((f) => f.id === 'boots')) {
        const fl = [...(fb.fields || [])], at = fl.findIndex((f) => f.id === 'result') + 1;
        fl.splice(at, 0, fld('boots', 'Krampon', 'item', { itemTypes: ['i_cleats'] }));
        this.save('types', { ...fb, fields: fl });
      }
      const np = this.get('types', 'i_newspaper');
      if (np && !(np.fields || []).some((f) => f.id === 'pubDate')) this.save('types', { ...np, defaultStatus: 'done', fields: [NEWSPAPER.fields[0], ...(np.fields || [])] });
    }
    if (v < 12 && v > 0 && !this.get('types', 'transport')) {
      const tr = this.get('types', 'travel'), def = DEFAULT_TYPES.find((t) => t.id === 'transport');
      this.save('types', { ...def, order: tr ? (tr.order ?? 10) - 0.5 : 10 });
    }
    if (v < 13 && v > 0) {
      // Dergi ve gazete alındığı an okunmuş sayılır: durum seçimi yok, hepsi "Bitti".
      for (const id of ['i_magazine', 'i_newspaper']) {
        const t = this.get('types', id);
        if (t && !t.instant) this.save('types', { ...t, instant: true, defaultStatus: 'done' });
      }
      for (const it of this.list('items')) if ((it.typeId === 'i_magazine' || it.typeId === 'i_newspaper') && it.status !== 'done')
        this.save('items', { ...it, status: 'done', finishedAt: it.finishedAt || (it.buy && it.buy.date) || it.createdAt || Date.now() });
    }
    if (v < 14 && v > 0) {
      // Gazete ve dergi: Gider › Eğlence altında kendi alt kategorileri; eski "Kitap ve Oyun" kayıtları taşınır.
      const ent = catId(false, 'Eğlence');
      if (this.get('cats', ent)) {
        const n = M.subs(ent).length;
        ['Gazete', 'Dergi'].forEach((sn, j) => { if (!this.get('cats', catId(false, 'Eğlence', sn))) this.save('cats', { id: catId(false, 'Eğlence', sn), name: sn, income: false, parentId: ent, order: n + j }); });
        const old = catId(false, 'Kitap ve Oyun');
        for (const [tid, sn] of [['i_newspaper', 'Gazete'], ['i_magazine', 'Dergi']]) {
          const nid = catId(false, 'Eğlence', sn), t = this.get('types', tid);
          if (t && t.catId === old) { const { catId: _c, ...rest } = t; this.save('types', rest); }
          for (const it of this.list('items')) if (it.typeId === tid && it.buy && (!it.buy.catId || it.buy.catId === old || /kitap ve oyun/i.test(it.buy.category || '')))
            this.save('items', { ...it, buy: { ...it.buy, catId: nid, category: M.path(nid) } });
        }
      }
    }
    if (v < 15 && v > 0) {
      // Kitap: Gider › Eğitim › Kitap; eski "Kitap ve Oyun" kitap alışları taşınır.
      const edu = catId(false, 'Eğitim'), nid = catId(false, 'Eğitim', 'Kitap'), old = catId(false, 'Kitap ve Oyun');
      if (this.get('cats', edu)) {
        if (!this.get('cats', nid)) this.save('cats', { id: nid, name: 'Kitap', income: false, parentId: edu, order: M.subs(edu).length });
        const t = this.get('types', 'i_book');
        if (t && t.catId === old) { const { catId: _c, ...rest } = t; this.save('types', rest); }
        for (const it of this.list('items')) if (it.typeId === 'i_book' && it.buy && (!it.buy.catId || it.buy.catId === old || /kitap ve oyun/i.test(it.buy.category || '')))
          this.save('items', { ...it, buy: { ...it.buy, catId: nid, category: M.path(nid) } });
      }
    }
    if (v < 16 && v > 0) {
      const br = this.get('types', 'book');
      if (br && !br.progress) this.save('types', { ...br, ...BOOK_READ, name: br.name, emoji: br.emoji, color: br.color, fields: br.fields });
      const ib = this.get('types', 'i_book');
      if (ib && !ib.acquire) this.save('types', { ...ib, acquire: true, shelf: true });
    }
    if (v < 17 && v > 0) {
      // Dizi: sezonlu/sıralı bölüm düzeni, yeni platform listesi; izleme kaydı süreli, sıradaki bölüm kendiliğinden.
      const is = this.get('types', 'i_series');
      if (is && !is.episodic) {
        const keep = (is.fields || []).filter((f) => !SERIES.fields.some((x) => x.id === f.id) && f.id !== 'seasons');
        this.save('types', { ...is, ...SERIES, name: is.name, emoji: is.emoji, color: is.color, fields: [...SERIES.fields, ...keep] });
      }
      for (const it of this.list('items')) if (it.typeId === 'i_series' && !(it.values && it.values.numbering)) {
        const vals = { ...(it.values || {}), numbering: 'Sezon ve bölüm' };
        const seasons = vals.seasons === 1 && typeof vals.episodes === 'number' ? [vals.episodes] : it.seasons || [];
        if (vals.platform && !SERIES_PLATFORMS.includes(vals.platform)) vals.platform = vals.platform === 'Prime Video' ? 'Amazon Prime Video' : vals.platform === 'BluTV' ? 'HBO Max' : 'Diğer';
        delete vals.seasons; delete vals.episodes;
        this.save('items', { ...it, values: vals, seasons });
      }
      const sw = this.get('types', 'series_watch');
      if (sw && !sw.episodes) {
        const keep = (sw.fields || []).filter((f) => !SERIES_WATCH.fields.some((x) => x.id === f.id));
        this.save('types', { ...sw, ...SERIES_WATCH, name: sw.name, emoji: sw.emoji, color: sw.color, fields: [...SERIES_WATCH.fields, ...keep] });
      }
    }
    if (v < 18 && v > 0) {
      // Dizi izleme: yer (evde, arkadaşta…), son izlemeden kendiliğinden gelir.
      const sw = this.get('types', 'series_watch');
      if (sw && !sw.usesPlace) this.save('types', { ...sw, usesPlace: true, repeatLast: true });
    }
    if (v < 19 && v > 0) {
      // Film: süreli, vizyon tarihi tarih alanı, yeni platform listesi; yer/bilet yalnızca Sinema'da.
      const fm = this.get('types', 'film');
      if (fm && !fm.placeIf) {
        const keep = (fm.fields || []).filter((f) => !FILM.fields.some((x) => x.id === f.id));
        this.save('types', { ...fm, ...FILM, name: fm.name, emoji: fm.emoji, color: fm.color, fields: [...FILM.fields, ...keep] });
      }
      const PL = { 'Prime Video': 'Amazon Prime Video', BluTV: 'HBO Max' };
      for (const a of this.list('activities')) if (a.typeId === 'film' && a.values) {
        const vals = { ...a.values }; let note = a.note || '', ch = false;
        if (typeof vals.release === 'string') {
          const t = parseDateText(vals.release);
          if (Number.isFinite(t)) vals.release = t; else { note = (note ? note + '\n' : '') + 'Vizyon: ' + vals.release; delete vals.release; }
          ch = true;
        }
        if (PL[vals.platform]) { vals.platform = PL[vals.platform]; ch = true; }
        if (ch) this.save('activities', { ...a, values: vals, note });
      }
    }
    if (v < 20 && v > 0) {
      // Oyunlar: çıkış tarihi tarih alanı; satın aldım/hediye/ücretsiz; gider Kitap ve Oyun › PS5 Oyunu / PC Oyunu.
      const main = catId(false, 'Kitap ve Oyun');
      for (const [tid, sn] of [['i_ps5', 'PS5 Oyunu'], ['i_pc', 'PC Oyunu']]) {
        const t = this.get('types', tid);
        if (t && !t.acquire) this.save('types', { ...t, acquire: true, fields: (t.fields || []).map((f) => (f.id === 'release' ? { ...f, kind: 'date' } : f)) });
        const nid = catId(false, 'Kitap ve Oyun', sn);
        if (this.get('cats', main) && !this.get('cats', nid)) this.save('cats', { id: nid, name: sn, income: false, parentId: main, order: M.subs(main).length });
        for (const it of this.list('items')) if (it.typeId === tid) {
          const vals = { ...(it.values || {}) }; let note = it.note || '', ch = false;
          if (typeof vals.release === 'string') {
            const tm = parseDateText(vals.release);
            if (Number.isFinite(tm)) vals.release = tm; else { note = (note ? note + '\n' : '') + 'Çıkış: ' + vals.release; delete vals.release; }
            ch = true;
          }
          let buy = it.buy;
          if (buy && this.get('cats', nid) && (!buy.catId || buy.catId === main)) { buy = { ...buy, catId: nid, category: M.path(nid) }; ch = true; }
          if (ch) this.save('items', { ...it, values: vals, note, buy });
        }
      }
    }
    if (v < 21 && v > 0) {
      // Tiyatro: süreli, tür listeden; satın alma yeri/tarihi her zaman. Eski yazıyla girilmiş tür listede yoksa korunur (Diğer + not).
      const th = this.get('types', 'theatre');
      if (th && !th.ticketAlways) this.save('types', { ...th, ...THEATRE, name: th.name, emoji: th.emoji, color: th.color });
      const ok = THEATRE.fields[1].options;
      for (const a of this.list('activities')) if (a.typeId === 'theatre' && a.values && a.values.genre && !ok.includes(a.values.genre)) {
        const hit = ok.find((o) => o.toLocaleLowerCase(TR) === String(a.values.genre).toLocaleLowerCase(TR));
        this.save('activities', hit ? { ...a, values: { ...a.values, genre: hit } } : { ...a, values: { ...a.values, genre: 'Diğer' }, note: (a.note ? a.note + '\n' : '') + 'Tür: ' + a.values.genre });
      }
    }
    if (v < 22 && v > 0) {
      // Konser: süreli, satın alma hep açık; gider Eğlence › Konser Bileti (eski "Eğlence" konser giderleri taşınır).
      const co = this.get('types', 'concert');
      if (co && !co.ticketAlways) this.save('types', { ...co, ...CONCERT, name: co.name, emoji: co.emoji, color: co.color });
      const ent = catId(false, 'Eğlence'), nid = catId(false, 'Eğlence', 'Konser Bileti');
      if (this.get('cats', ent)) {
        if (!this.get('cats', nid)) this.save('cats', { id: nid, name: 'Konser Bileti', income: false, parentId: ent, order: M.subs(ent).length });
        for (const a of this.list('activities')) if (a.typeId === 'concert' && a.cost && !a.cost.income && (!a.cost.catId || a.cost.catId === ent))
          this.save('activities', { ...a, cost: { ...a.cost, catId: nid, category: M.path(nid) } });
      }
    }
    if (v < 23 && v > 0) {
      // Spor müsabakası: stadyumda / evde TV; eski kayıtlar stadyumda izlenmiş sayılır.
      const mt = this.get('types', 'match');
      if (mt && !mt.catBy) {
        const keep = (mt.fields || []).filter((f) => !MATCH.fields.some((x) => x.id === f.id));
        this.save('types', { ...mt, ...MATCH, name: mt.name, emoji: mt.emoji, color: mt.color, fields: [...MATCH.fields, ...keep] });
      }
      for (const a of this.list('activities')) if (a.typeId === 'match' && !(a.values && a.values.where)) this.save('activities', { ...a, values: { ...(a.values || {}), where: STADIUM } });
    }
    if (v < 24 && v > 0) {
      // Seyahat: özel araç seçeneği; bilet (koltuk, numara) hep açık, özel araçta gizli. Eski "Araba" → Özel araç, "Gemi" → Gemi / Feribot.
      const tv = this.get('types', 'travel');
      if (tv && !tv.ticketUnless) {
        const keep = (tv.fields || []).filter((f) => !TRAVEL.fields.some((x) => x.id === f.id));
        this.save('types', { ...tv, ...TRAVEL, name: tv.name, emoji: tv.emoji, color: tv.color, usesPlace: !!this.list('activities').some((a) => a.typeId === 'travel' && a.placeId), fields: [...TRAVEL.fields, ...keep] });
      }
      const RN = { Araba: OWN_CAR, Gemi: 'Gemi / Feribot' };
      for (const a of this.list('activities')) if (a.typeId === 'travel' && a.values && RN[a.values.by]) this.save('activities', { ...a, values: { ...a.values, by: RN[a.values.by] } });
    }
    if (v < 25 && v > 0) {
      const hp = this.get('types', 'hospital');
      if (hp && !(hp.fields || []).some((f) => f.id === 'instType')) {
        const keep = (hp.fields || []).filter((f) => !HOSPITAL.fields.some((x) => x.id === f.id));
        this.save('types', { ...hp, fields: [...HOSPITAL.fields, ...keep] });
      }
    }
    if (v < 26 && v > 0) for (const id of ['education', 'exam']) {
      const t = this.get('types', id), def = DEFAULT_TYPES.find((x) => x.id === id);
      if (t && !t.placeLabel) this.save('types', { ...t, durationInput: true, defaultDur: def.defaultDur, quick: def.quick, placeLabel: def.placeLabel });
    }
    if (v < 27 && v > 0 && !this.get('types', 'measure')) {
      const hp = this.get('types', 'hospital'), def = DEFAULT_TYPES.find((t) => t.id === 'measure');
      this.save('types', { ...def, order: hp ? (hp.order ?? 20) - 0.5 : 20 });
    }
    if (v < 28 && v > 0) {
      // + ekranı düzeni: varsayılan süreler (dizi 1 sa, sınav 1 sa, seyahat 1 sa, hastane 10 dk, alışveriş 30 dk), yemekte öğün.
      const upd = (id, patch) => { const t = this.get('types', id); if (t) this.save('types', { ...t, ...patch }); };
      upd('haircut', { quick: HAIRCUT.quick, titleBy: 'what', titleSuffix: ' tıraşı' }); upd('series_watch', { defaultDur: 60 }); upd('exam', { defaultDur: 60 });
      upd('travel', { usesDuration: true, durationInput: true, defaultDur: 60, quick: TRAVEL.quick });
      upd('hospital', { usesDuration: true, durationInput: true, defaultDur: 10, quick: HOSPITAL.quick });
      upd('shopping', { usesDuration: true, durationInput: true, defaultDur: 30, quick: [10, 15, 20, 30, 45, 60, 90, 120] });
      const fd = this.get('types', 'food');
      if (fd && !fd.titleBy) this.save('types', { ...fd, name: fd.name === 'Yemek / restoran' ? 'Yemek' : fd.name, usesDuration: true, durationInput: true, defaultDur: 30, quick: FOOD.quick, titleBy: 'meal', fields: [FOOD.fields[0], ...(fd.fields || []).filter((f) => f.id !== 'meal')] });
    }
    if (v < 29 && v > 0 && !this.get('types', 'i_clothes')) { const def = DEFAULT_TYPES.find((t) => t.id === 'i_clothes'); this.save('types', { ...def, order: DEFAULT_TYPES.indexOf(def) }); }
    if (v < 30 && v > 0) {
      // Film arşivi: film adı, yılı ve vizyon tarihi artık arşivdeki filmde; izleme kaydı filmi arşivden seçer.
      if (!this.get('types', 'i_film')) { const def = DEFAULT_TYPES.find((t) => t.id === 'i_film'); const si = this.get('types', 'i_series'); this.save('types', { ...def, order: si ? (si.order ?? 40) + 0.5 : 40 }); }
      const fm = this.get('types', 'film');
      if (fm && !(fm.fields || []).some((f) => f.id === 'film')) {
        const keep = (fm.fields || []).filter((f) => !['name', 'year', 'release', 'platform', 'rating'].includes(f.id));
        this.save('types', { ...fm, fields: [...FILM.fields, ...keep] });
      }
      {
        const byName = new Map();
        for (const it of this.list('items')) if (it.typeId === 'i_film') byName.set((it.title || '').trim().toLocaleLowerCase(TR), it);
        for (const a of this.list('activities').sort((x, y) => x.start - y.start)) if (a.typeId === 'film' && a.values && typeof a.values.name === 'string' && a.values.name.trim()) {
          const { name, year, release, ...rest } = a.values, key = name.trim().toLocaleLowerCase(TR);
          let it = byName.get(key);
          if (!it) {
            const vals = {}; if (typeof year === 'number') vals.year = year; if (typeof release === 'number') vals.release = release;
            const id = this.save('items', { typeId: 'i_film', title: name.trim(), status: 'done', values: vals, seasons: [], note: '', buy: null, finishedAt: a.start, createdAt: a.createdAt || a.start });
            it = this.get('items', id); byName.set(key, it);
          } else if ((typeof year === 'number' && it.values.year == null) || (typeof release === 'number' && it.values.release == null)) {
            const vals = { ...it.values }; if (vals.year == null && typeof year === 'number') vals.year = year; if (vals.release == null && typeof release === 'number') vals.release = release;
            this.save('items', { ...it, values: vals }); it = this.get('items', it.id); byName.set(key, it);
          }
          this.save('activities', { ...a, values: { ...rest, film: it.id } });
        }
      }
    }
    if (v < 31 && v > 0 && !this.get('types', 'visit')) {
      // Geçmiş ziyaretler: fotoğraflara bakarak nerede ne zaman bulunduğunu elle ekleme.
      const tr = this.get('types', 'travel'), def = DEFAULT_TYPES.find((t) => t.id === 'visit');
      this.save('types', { ...def, order: tr ? (tr.order ?? 10) + 0.5 : 10 });
    }
    if (v < 32 && v > 0) {
      // Akış/harita ayarı: sağlık ölçümü ikisinde de görünmez; alışverişe Mağazada / İnternetten seçimi (internetten olan görünmez).
      const ms = this.get('types', 'measure');
      if (ms && ms.noFeed == null && ms.noMap == null) this.save('types', { ...ms, noFeed: true, noMap: true });
      const sh = this.get('types', 'shopping');
      if (sh && !(sh.fields || []).some((f) => f.id === 'where')) {
        this.save('types', { ...sh, placeIf: SHOPPING.placeIf, defaultVals: SHOPPING.defaultVals, quietIf: SHOPPING.quietIf, fields: [SHOPPING.fields[0], ...(sh.fields || [])] });
        for (const a of this.list('activities')) if (a.typeId === 'shopping' && !(a.values && a.values.where)) this.save('activities', { ...a, values: { ...(a.values || {}), where: 'Mağazada' } });
      }
    }
    if (v < 33 && v > 0) {
      // Mekân odaklı zaman çizelgesi: mekânsız girilen ev rutinleri Ayarlar › Ev'de seçilen mekânın altına düşer.
      for (const id of ['sleep', 'shower', 'brush', 'haircut', 'match']) {
        const t = this.get('types', id), def = DEFAULT_TYPES.find((x) => x.id === id);
        if (t && t.atHome == null && def) this.save('types', { ...t, atHome: true, ...(def.homeIf ? { homeIf: def.homeIf } : {}) });
      }
    }
    if (v < 34 && v > 0) {
      // Diş fırçası: manuel 4 ay, elektriklinin gövdesi ömür boyu (başlık 6 ay); başlık sadece elektriklide sorulur.
      const tb = this.get('types', 'i_toothbrush'), def = DEFAULT_TYPES.find((x) => x.id === 'i_toothbrush');
      if (tb && !tb.replaceNever) {
        const fl = [...(tb.fields || [])], k = fl.findIndex((f) => f.id === 'kind');
        if (k > 0) fl.unshift(...fl.splice(k, 1));
        this.save('types', { ...tb, replaceDays: tb.replaceDays === 180 ? 120 : tb.replaceDays, replaceNever: def.replaceNever, defaultVals: { ...def.defaultVals, ...(tb.defaultVals || {}) }, fields: fl });
      }
      const br = this.get('types', 'brush');
      if (br && (br.fields || []).some((f) => f.id === 'head' && !f.itemIf)) this.save('types', { ...br, fields: br.fields.map((f) => (f.id === 'head' && !f.itemIf ? { ...f, itemIf: HEAD_IF } : f)) });
    }
    if (v < 35 && v > 0) {
      // Diş fırçalama süresi saat yerine dakika + saniye girilir.
      const br = this.get('types', 'brush');
      if (br && br.durSec == null) this.save('types', { ...br, durSec: true });
    }
    if (v < 36 && v > 0) {
      // Fırça/başlık markasına hazır liste; akışta sadece "Diş fırçalama".
      for (const id of ['i_toothbrush', 'i_brushhead']) {
        const t = this.get('types', id);
        if (t && (t.fields || []).some((f) => f.id === 'brand' && !f.suggest)) this.save('types', { ...t, fields: t.fields.map((f) => (f.id === 'brand' && !f.suggest ? { ...f, suggest: BRUSH_BRANDS } : f)) });
      }
      const br = this.get('types', 'brush');
      if (br && br.plainTitle == null) this.save('types', { ...br, plainTitle: true });
    }
    if (v < 37 && v > 0) {
      // Tıraş: ücret yalnız "Berberde"; sakal tıraşı gideri Kişisel Bakım › Sakal Tıraşı.
      const hc = this.get('types', 'haircut');
      if (hc && !hc.costIf) this.save('types', { ...hc, ...HAIRCUT_COST });
      const kb = catId(false, 'Kişisel Bakım'), nid = catId(false, 'Kişisel Bakım', 'Sakal Tıraşı');
      if (this.get('cats', kb)) {
        if (!this.get('cats', nid)) this.save('cats', { id: nid, name: 'Sakal Tıraşı', income: false, parentId: kb, order: M.subs(kb).length });
        for (const a of this.list('activities')) if (a.typeId === 'haircut' && a.values && a.values.what === 'Sakal' && a.cost && !a.cost.income && (!a.cost.catId || a.cost.catId === kb))
          this.save('activities', { ...a, cost: { ...a.cost, catId: nid, category: M.path(nid) } });
      }
    }
    if (v < 39 && v > 0) {
      // Cinsel aktivite: mekân sorulur (varsayılan Ev); gebelik riski seçimi yok, adet takviminden hesaplanır (src/cycle.js).
      const it = this.get('types', 'intimacy');
      if (it) this.save('types', { ...it, atHome: true, fields: (it.fields || []).filter((f) => f.id !== 'pregRisk') });
    }
    if (v < 40 && v > 0) {
      // Yemek (v0.37): yer varsayılan Ev, Ev'de "Nasıl" seçimi, ücret Ev yapımında yok, gider Yeme-İçme › öğün; "Ne yedim" alanı kalktı (yazılanlar nota taşınır).
      const fd = this.get('types', 'food');
      if (fd) {
        const keep = (fd.fields || []).filter((f) => !['meal', 'source', 'from', 'ate', 'rating'].includes(f.id));
        this.save('types', { ...fd, atHome: true, ...FOOD_COST, fields: [...FOOD.fields, ...keep] });
        for (const a of this.list('activities')) if (a.typeId === 'food') {
          let n = a;
          if (a.values && a.values.ate) { const { ate, ...rest } = a.values; n = { ...n, values: rest, note: [ate, a.note].filter(Boolean).join(' · ') }; }
          const path = a.values && FOOD_COST.catBy[1][a.values.meal], cid = path && M.byPath(false, path);
          if (cid && a.cost && !a.cost.income && (!a.cost.catId || a.cost.catId === M.byPath(false, ['Yeme-İçme']))) n = { ...n, cost: { ...a.cost, catId: cid, category: M.path(cid) } };
          if (n !== a) this.save('activities', n);
        }
      }
    }
    if (v < 41 && v > 0) {
      // Yemek (v0.371): dışarıdan/siparişte "Nereden" alanı.
      const fd = this.get('types', 'food');
      if (fd && !(fd.fields || []).some((f) => f.id === 'from')) { const i = (fd.fields || []).findIndex((f) => f.id === 'source'); const fs = [...(fd.fields || [])]; fs.splice(i >= 0 ? i + 1 : fs.length, 0, FOOD.fields.find((f) => f.id === 'from')); this.save('types', { ...fd, fields: fs }); }
    }
    if (v < 42 && v > 0) {
      // Yemek (v0.37.3): Ev yapımı yemekte puan sorulmaz.
      const fd = this.get('types', 'food');
      if (fd) this.save('types', { ...fd, fields: (fd.fields || []).map((f) => (f.id === 'rating' ? { ...f, notHomeMade: true } : f)) });
    }
    if (v < 43 && v > 0) {
      // Krampon (v0.38): marka önerisi, "Zemin" → "Taban türü" (Halı Saha / Çim Saha / Salon), gider Giyim › Ayakkabı.
      const ct = this.get('types', 'i_cleats');
      if (ct) this.save('types', { ...ct, category: 'Giyim', fields: (ct.fields || []).map((f) => (f.id === 'brand' && !f.suggest ? { ...f, suggest: CLEAT_BRANDS }
        : f.id === 'kind' && f.kind === 'choice' ? { ...f, name: f.name === 'Zemin' ? 'Taban türü' : f.name, options: (f.options || []).map((o) => CLEAT_SOLES[o] || o) } : f)) });
      const sp = M.byPath(false, ['Spor']), sh = M.byPath(false, ['Giyim', 'Ayakkabı']);
      for (const it of this.list('items')) if (it.typeId === 'i_cleats') {
        let n = it;
        const k = it.values && it.values.kind;
        if (CLEAT_SOLES[k]) n = { ...n, values: { ...n.values, kind: CLEAT_SOLES[k] } };
        if (sh && it.buy && (!it.buy.catId || it.buy.catId === sp)) n = { ...n, buy: { ...it.buy, catId: sh, category: M.path(sh) } };
        if (n !== it) this.save('items', n);
      }
    }
    if (v < 44 && v > 0) {
      // Halısaha (v0.38.1): skor iki kutu (eski "5-3" yazıları ayrılır), halısaha puanı, mekân ortalaması; berber ve dışarıda yemekte de ortalama; gider Spor › Halı Saha Ücreti.
      const fb = this.get('types', 'football');
      if (fb) {
        let fl = [...(fb.fields || [])];
        const si = fl.findIndex((f) => f.id === 'score');
        if (!fl.some((f) => f.id === 'scoreUs')) fl.splice(si >= 0 ? si : fl.length, si >= 0 ? 1 : 0, ...FOOTBALL_SCORE);
        else fl = fl.filter((f) => f.id !== 'score');
        if (!fl.some((f) => f.id === 'placeRate')) fl.push(FOOTBALL_RATE);
        this.save('types', { ...fb, rateBy: 'placeRate', scorePair: ['scoreUs', 'scoreThem'], fields: fl });
        for (const a of this.list('activities')) if (a.typeId === 'football' && a.values && a.values.score != null) {
          const { score, ...rest } = a.values, m = String(score).match(/^\s*(\d+)\s*[-–:\/ ]\s*(\d+)\s*$/);
          if (m) this.save('activities', { ...a, values: { ...rest, scoreUs: +m[1], scoreThem: +m[2] } });
          else this.save('activities', { ...a, values: rest, note: ['Skor: ' + score, a.note].filter(Boolean).join(' · ') });
        }
      }
      const ct = this.get('types', 'i_cleats'); if (ct && !ct.useLabel) this.save('types', { ...ct, useLabel: 'Maç' });
      for (const [id, f] of [['haircut', 'happy'], ['food', 'rating']]) { const t = this.get('types', id); if (t && !t.rateBy) this.save('types', { ...t, rateBy: f }); }
      const sp = M.byPath(false, ['Spor']), hid = catId(false, 'Spor', 'Halı Saha Ücreti');
      if (sp) {
        if (!this.get('cats', hid)) this.save('cats', { id: hid, name: 'Halı Saha Ücreti', income: false, parentId: sp, order: M.subs(sp).length });
        for (const a of this.list('activities')) if (a.typeId === 'football' && a.cost && !a.cost.income && (!a.cost.catId || a.cost.catId === sp))
          this.save('activities', { ...a, cost: { ...a.cost, catId: hid, category: M.path(hid) } });
      }
    }
    if (v < 45 && v > 0) {
      // Basketbol oynama (v0.39): yeni tür + gider Spor › Basketbol Sahası Ücreti.
      if (!this.get('types', 'basketball')) { const def = DEFAULT_TYPES.find((t) => t.id === 'basketball'); this.save('types', { ...def, order: DEFAULT_TYPES.indexOf(def) }); }
      const sp = M.byPath(false, ['Spor']), bid = catId(false, 'Spor', 'Basketbol Sahası Ücreti');
      if (sp && !this.get('cats', bid)) this.save('cats', { id: bid, name: 'Basketbol Sahası Ücreti', income: false, parentId: sp, order: M.subs(sp).length });
    }
    if (v < 46 && v > 0) {
      // v0.39.1: basketbolda skor/sayı/performans yok; futbol ve basketbola isteğe bağlı Mesafe (km).
      const bb = this.get('types', 'basketball');
      if (bb) { const { scorePair, ...rest } = bb; const fl = (bb.fields || []).filter((f) => !['scoreUs', 'scoreThem', 'goals', 'perf'].includes(f.id)); if (!fl.some((f) => f.id === 'dist')) { const i = fl.findIndex((f) => f.id === 'result'); fl.splice(i + 1, 0, SPORT_DIST); } this.save('types', { ...rest, fields: fl }); }
      const fb = this.get('types', 'football');
      if (fb && !(fb.fields || []).some((f) => f.id === 'dist')) { const fl = [...fb.fields], i = fl.findIndex((f) => f.id === 'goals'); fl.splice(i >= 0 ? i + 1 : fl.length, 0, SPORT_DIST); this.save('types', { ...fb, fields: fl }); }
    }
    if (v < 47 && v > 0) {
      // v0.39.2: "Halısaha puanı" / "Saha puanı" → "Mekân puanı" (ortak ad).
      const bb = this.get('types', 'basketball'); if (bb) this.save('types', { ...bb, fields: (bb.fields || []).filter((f) => f.id !== 'result') }); // basketbolda sonuç yok
      for (const id of ['football', 'basketball']) { const t = this.get('types', id); if (t) this.save('types', { ...t, fields: (t.fields || []).map((f) => (f.id === 'placeRate' && /saha puanı/i.test(f.name) ? { ...f, name: 'Mekân puanı' } : f)) }); }
    }
    if (v < 48 && v > 0) {
      // v0.40: Mekân puanı her türde ortak (values.placeRate, Yer bölümünde, Ev dışında). Tür alanı olarak placeRate/happy kalkar;
      // tıraştaki Memnuniyet ve Ev dışındaki yemek Puanı mekân puanına taşınır. Evde verilmiş memnuniyet nota yazılır (kaybolmaz).
      const home = homeId();
      for (const id of ['football', 'basketball', 'haircut', 'food']) {
        const t = this.get('types', id); if (!t) continue;
        const { rateBy, ...rest } = t;
        this.save('types', { ...rest, fields: (t.fields || []).filter((f) => f.id !== 'placeRate' && !(id === 'haircut' && f.id === 'happy')).map((f) => (id === 'food' && f.id === 'rating' ? { ...f, atHomeOnly: true } : f)) });
      }
      for (const a of this.list('activities')) {
        const vals = a.values || {}, away = a.placeId && a.placeId !== home;
        if (a.typeId === 'haircut' && vals.happy != null) {
          const { happy, ...rest } = vals;
          if (away && happy > 0) this.save('activities', { ...a, values: { ...rest, placeRate: rest.placeRate || happy } });
          else this.save('activities', { ...a, values: rest, note: happy > 0 ? ['Memnuniyet: ' + happy + '/5', a.note].filter(Boolean).join(' · ') : a.note });
        } else if (a.typeId === 'food' && away && vals.rating > 0) {
          const { rating, ...rest } = vals; this.save('activities', { ...a, values: { ...rest, placeRate: rest.placeRate || rating } });
        }
      }
    }
    if (v < 49 && v > 0) {
      // v0.41: Kitap okuma + ekranında kendi düğmesi; yer varsayılan Ev. Kitapta Tür/Yayınevi hazır liste, "Yıl" → "Çıkış yılı".
      const br = this.get('types', 'book');
      if (br) { const { repeatLast, ...rest } = br; this.save('types', { ...rest, atHome: true }); }
      const ib = this.get('types', 'i_book');
      if (ib) this.save('types', { ...ib, fields: (ib.fields || []).map((f) => (f.id === 'genre' && !f.suggest ? { ...f, suggest: BOOK_GENRES }
        : f.id === 'publisher' && !f.suggest ? { ...f, suggest: BOOK_PUBLISHERS } : f.id === 'year' && f.name === 'Yıl' ? { ...f, name: 'Çıkış yılı' } : f)) });
    }
    if (v < 50 && v > 0) {
      // v0.42: Dizi izleme yer varsayılan Ev (önceki izlemenin yeri gelmez), bölüm puanı 10 üzerinden (eski 5 yıldız ×2).
      // Dizide Tür hazır liste, dizi puanı alanı yok (eski değer kayıtta durur).
      const sw = this.get('types', 'series_watch');
      if (sw) { const { repeatLast, ...rest } = sw; this.save('types', { ...rest, atHome: true, fields: (rest.fields || []).map((f) => (f.id === 'rating' ? { ...f, max: 10 } : f)) }); }
      if (sw && !(sw.fields || []).some((f) => f.id === 'rating' && f.max === 10))
        for (const a of this.list('activities')) if (a.typeId === 'series_watch' && a.values && a.values.rating > 0 && a.values.rating <= 5) this.save('activities', { ...a, values: { ...a.values, rating: a.values.rating * 2 } });
      const is = this.get('types', 'i_series');
      if (is) this.save('types', { ...is, fields: (is.fields || []).filter((f) => f.id !== 'rating').map((f) => (f.id === 'genre' && !f.suggest ? { ...f, suggest: SERIES_GENRES } : f)) });
    }
    if (v < 51 && v > 0) {
      // v0.44: Film puanı 10 üzerinden (eski 5 yıldız ×2); sinema dışında Ödeme Abonelik/Ücretli; gider Eğlence › Film Ücreti (sinemada Sinema Bileti).
      const eg = M.byPath(false, ['Eğlence']), fid = catId(false, 'Eğlence', 'Film Ücreti');
      if (eg && !this.get('cats', fid)) this.save('cats', { id: fid, name: 'Film Ücreti', income: false, parentId: eg, order: M.subs(eg).length });
      const fm = this.get('types', 'film');
      if (fm && !fm.costUnless) {
        const fl = (fm.fields || []).map((f) => (f.id === 'rating' ? { ...f, max: 10 } : f));
        if (!fl.some((f) => f.id === 'pay')) { const i = fl.findIndex((f) => f.id === 'platform'); fl.splice(i >= 0 ? i + 1 : fl.length, 0, FILM_PAY_FIELD); }
        this.save('types', { ...fm, ...FILM_PAY, fields: fl });
        const sb = M.byPath(false, ['Eğlence', 'Sinema Bileti']), fc = M.byPath(false, ['Eğlence', 'Film Ücreti']);
        for (const a of this.list('activities')) if (a.typeId === 'film' && a.values) {
          const vals = { ...a.values }; let cost = a.cost;
          if (vals.rating > 0 && vals.rating <= 5) vals.rating = vals.rating * 2;
          if (vals.platform !== 'Sinema' && !vals.pay) vals.pay = cost && cost.amount > 0 ? 'Ücretli' : 'Abonelik';
          if (cost && !cost.income && vals.platform !== 'Sinema' && fc && (!cost.catId || cost.catId === eg || cost.catId === sb)) cost = { ...cost, catId: fc, category: M.path(fc) };
          this.save('activities', { ...a, values: vals, cost });
        }
      }
    }
    if (v < 52 && v > 0) {
      // v0.44.1: Film: TV/YouTube'da ücret ve Ödeme yok; yer her platformda sorulur, sinema dışında varsayılan Ev.
      const fm = this.get('types', 'film');
      if (fm && !fm.homeUnless) { const { placeIf, ...rest } = fm; this.save('types', { ...rest, ...FILM_HOME, fields: (rest.fields || []).map((f) => (f.id === 'pay' ? { ...f, hideIf: FILM_PAY_FIELD.hideIf } : f)) }); }
    }
    if (v < 53 && v > 0) {
      // v0.45: Tiyatroya Oyuncular alanı (birden fazla isim).
      const th = this.get('types', 'theatre');
      if (th && !(th.fields || []).some((f) => f.id === 'cast')) this.save('types', { ...th, fields: [...(th.fields || []), THEATRE_CAST] });
    }
    if (v < 54 && v > 0) {
      // v0.46: Spor müsabakasına Kanal alanı (yalnız Evde / TV).
      const mt = this.get('types', 'match');
      if (mt && !(mt.fields || []).some((f) => f.id === 'channel')) {
        const fs = [...(mt.fields || [])], i = fs.findIndex((f) => f.id === 'where');
        fs.splice(i < 0 ? fs.length : i + 1, 0, MATCH_CHANNEL);
        this.save('types', { ...mt, fields: fs });
      }
    }
    if (v < 55 && v > 0) {
      // v0.46.1: Spor müsabakası: branş başta, Aşama, iki takım ve skor; akış başlığı takımlardan, simge branştan.
      const mt = this.get('types', 'match');
      if (mt && !mt.teamTitle) {
        const keep = (mt.fields || []).filter((f) => !MATCH.fields.some((x) => x.id === f.id));
        this.save('types', { ...mt, teamTitle: true, emojiBy: MATCH.emojiBy, fields: [...MATCH.fields, ...keep] });
      }
    }
    if (v < 56 && v > 0) {
      // v0.46.2: Organizasyon branşa göre öneri; Formula 1 alanları.
      const mt = this.get('types', 'match');
      if (mt && !(mt.fields || []).some((f) => f.id === 'gp' && f.id)) {
        const keep = (mt.fields || []).filter((f) => !MATCH.fields.some((x) => x.id === f.id));
        this.save('types', { ...mt, fields: [...MATCH.fields, ...keep] });
      }
      // Futbol/basketbol/voleybolda Müsabaka adı yok (takımlar var): eski "A - B" adı takımlara, bölünemiyorsa nota.
      if (mt) for (const a of this.list('activities')) {
        const v = a.values || {};
        if (a.typeId !== 'match' || !TEAM_SPORTS.includes(v.branch) || !v.name) continue;
        const { name, ...rest } = v, m = !v.team1 && !v.team2 && String(name).split(/\s+[-–]\s+|\s*[-–]\s*/);
        if (m && m.length === 2 && m[0].trim() && m[1].trim()) this.save('activities', { ...a, values: { ...rest, team1: m[0].trim(), team2: m[1].trim() } });
        else this.save('activities', { ...a, values: rest, note: [name, a.note].filter(Boolean).join(' · ') });
      }
    }
    if (v < 57 && v > 0) {
      // v0.47.2 (Ahmet): Seyahat türü en üstte, yeni liste; özel araçta ücret ve km sorulmaz. Eski "Özel araç" → "Özel Araç", "Gemi / Feribot" → "Vapur" ("Diğer" olduğu gibi kalır).
      const tv = this.get('types', 'travel');
      if (tv) {
        const keep = (tv.fields || []).filter((f) => !TRAVEL.fields.some((x) => x.id === f.id));
        this.save('types', { ...tv, name: tv.name, ticketUnless: TRAVEL.ticketUnless, costHideIf: TRAVEL.costHideIf, fields: [...TRAVEL.fields, ...keep] });
      }
      const RN = { 'Özel araç': OWN_CAR, 'Gemi / Feribot': 'Vapur' };
      for (const a of this.list('activities')) if (a.typeId === 'travel' && a.values && RN[a.values.by]) this.save('activities', { ...a, values: { ...a.values, by: RN[a.values.by] } });
    }
    if (v < 58) {
      // v0.47.3 (Ahmet): Gider ana kategorisi "Seyahat" → "Ulaşım ve Seyahat" (kimlik aynı kalır).
      const sc = this.get('cats', 'ce-seyahat');
      if (sc && sc.name === 'Seyahat') this.save('cats', { ...sc, name: 'Ulaşım ve Seyahat' });
    }
    if (v < 58 && v > 0) {
      // v0.47.3: Seyahat türüne havalimanları, havayolu, bilet ayrıntıları; eski uçak kayıtlarında Firma → Havayolu firması, gider → Uçak Bileti vb.
      const tv = this.get('types', 'travel');
      if (tv) {
        const keep = (tv.fields || []).filter((f) => !TRAVEL.fields.some((x) => x.id === f.id));
        this.save('types', { ...tv, tripTitle: true, flightIf: TRAVEL.flightIf, catBy: TRAVEL.catBy, costHideIf: TRAVEL.costHideIf, ticketUnless: TRAVEL.ticketUnless, fields: [...TRAVEL.fields, ...keep] });
      }
      for (const a of this.list('activities')) {
        if (a.typeId !== 'travel' || !a.values) continue;
        let n = a;
        if (a.values.by === 'Uçak' && a.values.company && !a.values.airline) { const { company, ...rest } = a.values; n = { ...n, values: { ...rest, airline: company } }; }
        const path = TRAVEL.catBy[1][a.values.by], cid = path && M.byPath(false, path);
        if (cid && n.cost && !n.cost.income && (!n.cost.catId || n.cost.catId === 'ce-seyahat')) n = { ...n, cost: { ...n.cost, catId: cid, category: M.path(cid) } };
        if (n !== a) this.save('activities', n);
      }
    }
    if (v < 59 && v > 0) {
      // v0.47.5: havalimanı alanları kodla seçilir (airport).
      const tv = this.get('types', 'travel');
      if (tv) this.save('types', { ...tv, fields: (tv.fields || []).map((f) => (f.id === 'fromAp' || f.id === 'toAp' ? { ...f, airport: true } : f)) });
    }
    if (v < 60 && v > 0) {
      // v0.47.6 (Ahmet): otobüste kalkış/varış otogarı, Otobüs firması (eski otobüs Firma → Otobüs firması).
      const tv = this.get('types', 'travel');
      if (tv) { const keep = (tv.fields || []).filter((f) => !TRAVEL.fields.some((x) => x.id === f.id)); this.save('types', { ...tv, fields: [...TRAVEL.fields, ...keep] }); }
      for (const a of this.list('activities')) if (a.typeId === 'travel' && a.values && a.values.by === 'Otobüs' && a.values.company && !a.values.busCo) { const { company, ...rest } = a.values; this.save('activities', { ...a, values: { ...rest, busCo: company } }); }
    }
    if (v < 61 && v > 0) {
      // v0.47.8 (Ahmet): tren ve hızlı trende kalkış/varış garı, Demiryolu firması (eski Firma → Demiryolu firması).
      const tv = this.get('types', 'travel');
      if (tv) { const keep = (tv.fields || []).filter((f) => !TRAVEL.fields.some((x) => x.id === f.id)); this.save('types', { ...tv, fields: [...TRAVEL.fields, ...keep] }); }
      for (const a of this.list('activities')) if (a.typeId === 'travel' && a.values && TRAINS.includes(a.values.by) && a.values.company && !a.values.rail) { const { company, ...rest } = a.values; this.save('activities', { ...a, values: { ...rest, rail: company } }); }
    }
    if (v < 62 && v > 0) {
      // v0.47.9 (Ahmet): deniz otobüsü / vapur / arabalı vapurda kalkış/varış iskelesi, firma İDO/BUDO (eski Firma → seaCo).
      const tv = this.get('types', 'travel');
      if (tv) { const keep = (tv.fields || []).filter((f) => !TRAVEL.fields.some((x) => x.id === f.id)); this.save('types', { ...tv, fields: [...TRAVEL.fields, ...keep] }); }
      for (const a of this.list('activities')) if (a.typeId === 'travel' && a.values && SEA.includes(a.values.by) && a.values.company && !a.values.seaCo) { const { company, ...rest } = a.values; this.save('activities', { ...a, values: { ...rest, seaCo: company } }); }
    }
    if (v < 63 && v > 0) {
      const tv = this.get('types', 'travel');
      if (tv) { const keep = (tv.fields || []).filter((f) => !TRAVEL.fields.some((x) => x.id === f.id)); this.save('types', { ...tv, fields: [...TRAVEL.fields, ...keep] }); }
    }
    if (v < 64 && v > 0) {
      // v0.48 SINAV (Ahmet): Kurum → Sınavı Düzenleyen Kurum, yeni Sınav Talep Eden Kurum (elle yazılan hatırlanır); gider Eğitim › Sınav Ücreti (eski Eğitim sınav giderleri taşınır).
      const ex = this.get('types', 'exam'), def = DEFAULT_TYPES.find((t) => t.id === 'exam');
      if (ex) {
        const fl = (ex.fields || []).map((f) => (f.id === 'inst' ? { ...f, name: 'Sınavı Düzenleyen Kurum', suggest: f.suggest || [] } : f));
        if (!fl.some((f) => f.id === 'reqInst')) { const i = fl.findIndex((f) => f.id === 'inst'); fl.splice(i >= 0 ? i + 1 : fl.length, 0, def.fields.find((f) => f.id === 'reqInst')); }
        this.save('types', { ...ex, fields: fl });
      }
      const ed = M.byPath(false, ['Eğitim']), sid = catId(false, 'Eğitim', 'Sınav Ücreti');
      if (ed) {
        if (!this.get('cats', sid)) this.save('cats', { id: sid, name: 'Sınav Ücreti', income: false, parentId: ed, order: M.subs(ed).length });
        for (const a of this.list('activities')) if (a.typeId === 'exam' && a.cost && !a.cost.income && (!a.cost.catId || a.cost.catId === ed))
          this.save('activities', { ...a, cost: { ...a.cost, catId: sid, category: M.path(sid) } });
      }
    }
    if (v < 65 && v > 0) {
      // v0.48.1 (Ahmet): Sınavı Düzenleyen Kurum'da ÖSYM hazır seçenek.
      const ex = this.get('types', 'exam');
      if (ex) this.save('types', { ...ex, fields: (ex.fields || []).map((f) => (f.id === 'inst' ? { ...f, suggest: [...new Set([...EXAM_ORGS, ...(f.suggest || [])])] } : f)) });
    }
    if (v < 66 && v > 0) {
      // v0.49 SAĞLIK (Ahmet): 'Hastane randevusu' → 'Hastane ziyareti'; 'Neler yapıldı' (tahlil, görüntüleme, tedavi, reçete, aşı, rapor) ve bölümleri.
      // Eski Randevu türü Tahlil/Görüntüleme/Aşı → Neler yapıldı'ya taşınır (ziyaret türü Muayene); reçete yazılmışsa Reçete işaretlenir.
      const hp = this.get('types', 'hospital');
      if (hp) { const keep = (hp.fields || []).filter((f) => !HOSPITAL.fields.some((x) => x.id === f.id)); this.save('types', { ...hp, name: hp.name === 'Hastane randevusu' ? HOSPITAL.name : hp.name, fields: [...HOSPITAL.fields, ...keep] }); }
      const MV = { Tahlil: 'Tahlil', 'Görüntüleme (röntgen, MR…)': 'Görüntüleme', 'Aşı': 'Aşı' };
      for (const a of this.list('activities')) if (a.typeId === 'hospital' && a.values) {
        const x = { ...a.values }, done = Array.isArray(x.done) ? [...x.done] : [];
        if (MV[x.visit]) { done.push(MV[x.visit]); x.visit = 'Muayene'; }
        if (x.meds && String(x.meds).trim() && !done.includes('Reçete')) done.push('Reçete');
        if (done.length) { x.done = HOSPITAL_DONE.filter((d) => done.includes(d)); this.save('activities', { ...a, values: x }); }
      }
    }
    if (v < 67 && v > 0) {
      // v0.49.1 (Ahmet): tanı/branş hazır liste, yeni kurum türleri (eski adlar yeni yazılışa; Aile sağlığı merkezi → Aile Hekimliği), doktor unvanı.
      const hp = this.get('types', 'hospital');
      if (hp) this.save('types', { ...hp, fields: (hp.fields || []).map((f) => HOSPITAL.fields.find((x) => x.id === f.id && ['diag', 'instType', 'branch', 'doctor'].includes(x.id)) || f) });
      for (const a of this.list('activities')) if (a.typeId === 'hospital' && a.values && INST_TYPE_RN[a.values.instType]) this.save('activities', { ...a, values: { ...a.values, instType: INST_TYPE_RN[a.values.instType] } });
    }
    if (v < 68 && v > 0) {
      const hp = this.get('types', 'hospital');
      if (hp) this.save('types', { ...hp, fields: (hp.fields || []).map((f) => HOSPITAL.fields.find((x) => x.id === f.id && ['visit', 'done'].includes(x.id)) || f) });
      for (const a of this.list('activities')) if (a.typeId === 'hospital' && a.values && VISIT_RN[a.values.visit]) this.save('activities', { ...a, values: { ...a.values, visit: VISIT_RN[a.values.visit] } });
    }
    if (v < 69 && v > 0) {
      // v0.49.3 (Ahmet): tahlilde Tahlil tarihi ve Sonuç tarihi.
      const hp = this.get('types', 'hospital');
      if (hp && !(hp.fields || []).some((f) => f.id === 'labDate')) { const fl = [...(hp.fields || [])], i = fl.findIndex((f) => f.id === 'labs'); fl.splice(i >= 0 ? i : fl.length, 0, ...HOSPITAL.fields.filter((f) => ['labDate', 'labResDate'].includes(f.id))); this.save('types', { ...hp, fields: fl }); }
    }
    if (v < 70 && v > 0) {
      // v0.49.5 (Ahmet): görüntüleme listesi (imgs); eski metin Görüntüleme → listede bir çekim (tür).
      const hp = this.get('types', 'hospital');
      if (hp && !(hp.fields || []).some((f) => f.id === 'imgs')) { const fl = (hp.fields || []).filter((f) => f.id !== 'imaging'), i = fl.findIndex((f) => f.id === 'labs'); fl.splice(i >= 0 ? i + 1 : fl.length, 0, ...HOSPITAL.fields.filter((f) => ['imgs', 'imaging'].includes(f.id))); this.save('types', { ...hp, fields: fl }); }
      for (const a of this.list('activities')) if (a.typeId === 'hospital' && a.values && a.values.imaging && String(a.values.imaging).trim() && !a.values.imgs) { const { imaging, ...rest } = a.values; const done = Array.isArray(rest.done) ? rest.done : []; this.save('activities', { ...a, values: { ...rest, done: HOSPITAL_DONE.filter((d) => d === 'Görüntüleme' || done.includes(d)), imgs: [{ k: String(imaging).trim() }] } }); }
    }
    if (v < 71 && v > 0) {
      // v0.49.6 (Ahmet): tedavi / işlem listesi (treats); eski metin → listede bir işlem (tür).
      const hp = this.get('types', 'hospital');
      if (hp && !(hp.fields || []).some((f) => f.id === 'treats')) { const fl = (hp.fields || []).filter((f) => f.id !== 'treat'), i = fl.findIndex((f) => f.id === 'imaging'); fl.splice(i >= 0 ? i + 1 : fl.length, 0, ...HOSPITAL.fields.filter((f) => ['treats', 'treat'].includes(f.id))); this.save('types', { ...hp, fields: fl }); }
      for (const a of this.list('activities')) if (a.typeId === 'hospital' && a.values && a.values.treat && String(a.values.treat).trim() && !a.values.treats) { const { treat, ...rest } = a.values; const done = Array.isArray(rest.done) ? rest.done : []; this.save('activities', { ...a, values: { ...rest, done: HOSPITAL_DONE.filter((d) => d === TREAT_DONE || done.includes(d)), treats: [{ k: String(treat).trim() }] } }); }
    }
    if (v < 72 && v > 0) {
      // v0.49.7 (Ahmet): Ziyaret türü 'Ne yapıldı'ya taşınır (Muayene-Tedavi → Muayene, Kontrol Muayenesi, Aşı, Rapor Talebi → Rapor); Acil/Diğer eski alanda görünür kalır.
      const hp = this.get('types', 'hospital');
      if (hp) { const fl = (hp.fields || []).filter((f) => f.id !== 'visit').map((f) => (f.id === 'done' || f.id === 'treats' ? HOSPITAL.fields.find((x) => x.id === f.id) : f)), i = fl.findIndex((f) => f.id === 'done'); fl.splice(i >= 0 ? i + 1 : fl.length, 0, HOSPITAL.fields.find((f) => f.id === 'visit')); this.save('types', { ...hp, fields: fl }); }
      const MV = { 'Muayene-Tedavi': 'Muayene', Muayene: 'Muayene', 'Kontrol Muayenesi': 'Kontrol Muayenesi', Kontrol: 'Kontrol Muayenesi', 'Aşı': 'Aşı', 'Rapor Talebi': 'Rapor', 'Sadece rapor': 'Rapor' };
      for (const a of this.list('activities')) if (a.typeId === 'hospital' && a.values && (a.values.visit || (a.values.done || []).includes('Tedavi / işlem'))) {
        const x = { ...a.values }, done = (Array.isArray(x.done) ? x.done : []).map((d) => (d === 'Tedavi / işlem' ? TREAT_DONE : d));
        if (MV[x.visit]) { done.push(MV[x.visit]); delete x.visit; }
        x.done = HOSPITAL_DONE.filter((d) => done.includes(d)); if (!x.done.length) delete x.done;
        this.save('activities', { ...a, values: x });
      }
    }
    if (v < 73 && v > 0) {
      // v0.49.8 (Ahmet): aşı (vaccines) ve rapor (reports) listeleri; eski tek alanlar listeye taşınır.
      const hp = this.get('types', 'hospital');
      if (hp && !(hp.fields || []).some((f) => f.id === 'reports')) {
        const old = ['vaccine', 'vaxDose', 'report', 'reportDays'], fl = (hp.fields || []).filter((f) => !old.includes(f.id)), i = fl.findIndex((f) => f.id === 'meds');
        fl.splice(i >= 0 ? i + 1 : fl.length, 0, ...HOSPITAL.fields.filter((f) => ['vaccines', 'reports', ...old].includes(f.id))); this.save('types', { ...hp, fields: fl });
      }
      for (const a of this.list('activities')) if (a.typeId === 'hospital' && a.values) {
        const x = { ...a.values }; let ch = false;
        if ((x.vaccine || x.vaxDose != null) && !x.vaccines) { x.vaccines = [{ k: x.vaccine || null, dose: x.vaxDose ?? null }]; delete x.vaccine; delete x.vaxDose; ch = true; }
        if ((x.report || x.reportDays != null) && !x.reports) { x.reports = [{ k: x.report || null, days: x.reportDays ?? null }]; delete x.report; delete x.reportDays; ch = true; }
        if (ch) { const d = Array.isArray(x.done) ? x.done : []; x.done = HOSPITAL_DONE.filter((k) => d.includes(k) || (k === 'Aşı' && x.vaccines) || (k === 'Rapor' && x.reports)); this.save('activities', { ...a, values: x }); }
      }
    }
    if (v < 74 && v > 0) {
      // v0.49.9 (Ahmet): reçete = ilaç adları listesi (drugs); eski metin virgülle bölünüp taşınır.
      const hp = this.get('types', 'hospital');
      if (hp && !(hp.fields || []).some((f) => f.id === 'drugs')) { const fl = (hp.fields || []).filter((f) => f.id !== 'meds'), i = fl.findIndex((f) => f.id === 'treat'); fl.splice(i >= 0 ? i + 1 : fl.length, 0, ...HOSPITAL.fields.filter((f) => ['drugs', 'meds'].includes(f.id))); this.save('types', { ...hp, fields: fl }); }
      for (const a of this.list('activities')) if (a.typeId === 'hospital' && a.values && a.values.meds && String(a.values.meds).trim() && !a.values.drugs) {
        const { meds, ...rest } = a.values, d = Array.isArray(rest.done) ? rest.done : [];
        this.save('activities', { ...a, values: { ...rest, drugs: String(meds).split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean), done: HOSPITAL_DONE.filter((k) => k === 'Reçete' || d.includes(k)) } });
      }
    }
    if (v < 75 && v > 0) {
      // v0.49.10 (Ahmet): Ne yapıldı'ya Acil; eski Ziyaret türü Acil oraya taşınır.
      const hp = this.get('types', 'hospital');
      if (hp) this.save('types', { ...hp, fields: (hp.fields || []).map((f) => (f.id === 'done' ? HOSPITAL.fields.find((x) => x.id === 'done') : f)) });
      for (const a of this.list('activities')) if (a.typeId === 'hospital' && a.values && a.values.visit === 'Acil') { const { visit, ...x } = a.values, d = Array.isArray(x.done) ? x.done : []; this.save('activities', { ...a, values: { ...x, done: HOSPITAL_DONE.filter((k) => k === 'Acil' || d.includes(k)) } }); }
    }
    if (v < 76 && v > 0) {
      // v0.50 EĞİTİM (Ahmet): yeni alanlar (Ad → Eğitim Adı, Kurum → Eğitimi Veren Kurum); eski kayıtlar Yüz Yüze sayılır; gider Eğitim › Eğitim Ücreti (eski Eğitim giderleri taşınır).
      const et = this.get('types', 'education');
      if (et) { const keep = (et.fields || []).filter((f) => !EDUCATION.fields.some((x) => x.id === f.id)); this.save('types', { ...et, defaultVals: EDUCATION.defaultVals, fields: [...EDUCATION.fields, ...keep] }); }
      const ed = M.byPath(false, ['Eğitim']), eid = catId(false, 'Eğitim', 'Eğitim Ücreti');
      if (ed && !this.get('cats', eid)) this.save('cats', { id: eid, name: 'Eğitim Ücreti', income: false, parentId: ed, order: M.subs(ed).length });
      for (const a of this.list('activities')) if (a.typeId === 'education') {
        const x = { ...a, values: { mode: EDU_FACE, ...(a.values || {}) } };
        if (ed && a.cost && !a.cost.income && (!a.cost.catId || a.cost.catId === ed)) x.cost = { ...a.cost, catId: eid, category: M.path(eid) };
        this.save('activities', x);
      }
    }
    if (v < 77 && v > 0) {
      // v0.50.1 (Ahmet): Online eğitimde de mekân (varsayılan Ev); Platform'a USES ve Uzaktan Eğitim Kapısı.
      const et = this.get('types', 'education');
      if (et) { const { placeIf, ...rest } = et; this.save('types', { ...rest, atHome: true, placeBy: 'mode', homeUnless: EDUCATION.homeUnless, fields: (rest.fields || []).map((f) => (f.id === 'platform' ? { ...f, suggest: [...new Set([...EDU_PLATFORMS, ...(f.suggest || [])])] } : f)) }); }
    }
    if (v < 78 && v > 0) {
      // v0.50.2 (Ahmet): Eğitimi Veren Kurum'da Sağlık Bakanlığı hazır seçenek.
      const et = this.get('types', 'education');
      if (et) this.save('types', { ...et, fields: (et.fields || []).map((f) => (f.id === 'inst' ? { ...f, suggest: [...new Set([...EDU_ORGS, ...(f.suggest || [])])] } : f)) });
    }
    if (v < 79 && v > 0) {
      // v0.52 ALIŞVERİŞ (Ahmet): internette Site; alışverişte arşive eşya eklenir; satın alınmış film izlenince ücret sorulmaz;
      // oyun alınınca biter (durum yok), Oyun oynama türü gizlenir (eski kayıtlar silinmez).
      const sh = this.get('types', 'shopping');
      if (sh) {
        const fl = [...(sh.fields || [])];
        if (!fl.some((f) => f.id === 'site')) fl.splice(Math.max(0, fl.findIndex((f) => f.id === 'where')) + 1, 0, SHOP_FIELDS()[1]);
        this.save('types', { ...sh, buyItems: SHOP_ITEMS, fields: fl });
      }
      const fm = this.get('types', 'film');
      if (fm) this.save('types', { ...fm, ownedFree: 'film' });
      for (const id of ['i_ps5', 'i_pc']) { const t = this.get('types', id); if (t) this.save('types', { ...t, ...GAME_DONE }); }
      for (const it of this.list('items')) if ((it.typeId === 'i_ps5' || it.typeId === 'i_pc') && it.status !== 'done')
        this.save('items', { ...it, status: 'done', finishedAt: it.finishedAt || (it.buy && it.buy.date) || it.gotAt || it.createdAt || Date.now() });
      const gp = this.get('types', 'game_play');
      if (gp && !gp.archived) this.save('types', { ...gp, archived: true });
      // v0.52 (Ahmet): + ekranından Kahve (şimdilik hiçbir yerde) ve Ulaşım (kendiliğinden oluşuyor) kalkar; eski kayıtlar durur.
      const cf = this.get('types', 'coffee');
      if (cf && !cf.archived) this.save('types', { ...cf, archived: true });
      const tr = this.get('types', 'transport');
      if (tr && !tr.noAdd) this.save('types', { ...tr, noAdd: true });
    }
    if (v < 80 && v > 0) {
      // v0.54 (Ahmet): internetten alışverişte süre yok (tek tarih ve saat); hazır siteler Amazon, Trendyol, Hepsiburada, n11 (elle yazılanlar kayıtlardan hatırlanır).
      const sh = this.get('types', 'shopping');
      if (sh) this.save('types', { ...sh, durHideIf: ['where', ONLINE], fields: (sh.fields || []).map((f) => (f.id === 'site' ? { ...f, suggest: SHOP_SITES } : f)) });
      for (const a of this.list('activities')) if (a.typeId === 'shopping' && a.values && a.values.where === ONLINE && a.end) this.save('activities', { ...a, end: null });
    }
    if (v < 81 && v > 0) {
      // v0.55 (Ahmet): alışverişte ürün satırları; v0.52'de arşive eklenenler ürün satırı olur (ücretsiz, eşyaya bağlı).
      for (const a of this.list('activities')) if (a.typeId === 'shopping' && a.values && Array.isArray(a.values.bought) && a.values.bought.length && !Array.isArray(a.values.products)) {
        const products = a.values.bought.map((id) => this.get('items', id)).filter(Boolean).map((it) => { const t = this.get('types', it.typeId);
          return { id: newId(), kind: t ? t.name : 'Ürün', title: it.title, brand: (it.values || {}).brand || '', model: (it.values || {}).model || '', count: 1, typeId: it.typeId, itemId: it.id, catId: (it.buy && it.buy.catId) || null }; });
        if (products.length) this.save('activities', { ...a, values: { ...a.values, products } });
      }
    }
    if (v < 82 && v > 0) {
      // v0.55.1 (Ahmet): alışverişte 'Ne aldım' sorulmaz (eski kayıtta doluysa görünür kalır).
      const sh = this.get('types', 'shopping');
      if (sh) this.save('types', { ...sh, fields: (sh.fields || []).map((f) => (f.id === 'what' ? { ...f, oldOnly: true } : f)) });
    }
    if (v < 83 && v > 0) {
      // v0.81 (Ahmet): Eğitim'e 'Eğitim Türü' (Kurs, Dil kursu, Dershane…); eski kayıtlar Kurs.
      const et = this.get('types', 'education');
      if (et) this.save('types', { ...et, defaultVals: { ...(et.defaultVals || {}), kind: 'Kurs' }, fields: (et.fields || []).some((f) => f.id === 'kind') ? et.fields : [EDU_KIND_F(), ...(et.fields || [])] });
      for (const a of this.list('activities')) if (a.typeId === 'education' && !(a.values && a.values.kind)) this.save('activities', { ...a, values: { ...(a.values || {}), kind: 'Kurs' } });
    }
    if (v < 84 && v > 0) {
      // v0.82 (Ahmet): Sınav'a Sonuç durumu, Doğru/Yanlış/Boş, Geçti/kaldı (puan/sıralama yerinde kalır, elle eklenen alanlar korunur).
      const ex = this.get('types', 'exam');
      if (ex) { const ids = EXAM_RES_FIELDS.map((f) => f.id), fl = (ex.fields || []).filter((f) => !ids.includes(f.id) || f.id === 'score' || f.id === 'rank');
        const i = fl.findIndex((f) => f.id === 'score' || f.id === 'rank'); const rest = fl.filter((f) => f.id !== 'score' && f.id !== 'rank');
        const at = i < 0 ? rest.length : Math.min(i, rest.length); rest.splice(at, 0, ...EXAM_RES_FIELDS); this.save('types', { ...ex, fields: rest }); }
    }
    if (v < 85) {
      // v0.87: aynı alan bir türde iki kez olmasın (ör. Yemek'te çift 'Nereden'); ilki kalır, veriler kayıtlarda aynen durur.
      for (const t of this.list('types')) { const seen = new Set(), fl = (t.fields || []).filter((f) => !f || seen.has(f.id) ? false : (seen.add(f.id), true));
        if (fl.length !== (t.fields || []).length) this.save('types', { ...t, fields: fl }); }
    }
    if (v < 86 && v > 0) {
      // v0.88: Ev eşyası arşiv türü (Arşiv › Eşyalar) ve Ev › Temizlik Ürünleri gider kategorisi.
      if (!this.get('types', 'i_home')) { const def = DEFAULT_TYPES.find((t) => t.id === 'i_home'); this.save('types', { ...def, order: DEFAULT_TYPES.indexOf(def) }); }
    }
    if (v < 86) { const ev = catId(false, 'Ev'), nid = catId(false, 'Ev', 'Temizlik Ürünleri');
      if (this.get('cats', ev) && !this.get('cats', nid)) this.save('cats', { id: nid, name: 'Temizlik Ürünleri', income: false, parentId: ev, order: M.subs(ev).length }); }
    if (v < 87 && v > 0) {
      // v0.88.1: Giysiye Model alanı (Marka'dan sonra), Renk hazır liste. Eski kayıtlar aynen durur.
      const ct = this.get('types', 'i_clothes');
      if (ct) { let fl = (ct.fields || []).map((f) => (f && f.id === 'color' && !f.suggest ? { ...f, suggest: CLOTHES_COLORS } : f));
        if (!fl.some((f) => f && f.id === 'model')) { const i = fl.findIndex((f) => f && f.id === 'brand'); fl.splice(i >= 0 ? i + 1 : fl.length, 0, fld('model', 'Model', 'text')); }
        this.save('types', { ...ct, fields: fl }); }
    }
    if (v < 88 && v > 0) { // v0.88.2: giysi türlerine Atlet / İç tişört, Boxer / Külot, Çorap
      const ct = this.get('types', 'i_clothes');
      if (ct) this.save('types', { ...ct, fields: (ct.fields || []).map((f) => (f && f.id === 'kind' ? { ...f, options: CLOTHES_OPTS } : f)) });
    }
    if (v < 89 && v > 0) { // v0.88.3: giysiye Desen, İkinci renk, Logo, Yazı / numara (Renk'ten sonra)
      const ct = this.get('types', 'i_clothes');
      if (ct && !(ct.fields || []).some((f) => f && f.id === 'pattern')) { const fl = [...(ct.fields || [])], i = fl.findIndex((f) => f && f.id === 'color');
        fl.splice(i >= 0 ? i + 1 : fl.length, 0, ...CLOTHES_LOOK()); this.save('types', { ...ct, fields: fl }); }
    }
    if (v < 90 && v > 0) { // v0.88.9: giysi Tür'ü Ahmet'in gruplu listesi (⇕ + Yeni tür ekle); eski türler kayıtlarda aynen durur
      const ct = this.get('types', 'i_clothes'), def = DEFAULT_TYPES.find((t) => t.id === 'i_clothes');
      if (ct && def) this.save('types', { ...ct, catBy: def.catBy, fields: (ct.fields || []).map((f) => (f && f.id === 'kind' ? def.fields.find((x) => x.id === 'kind') : f)) });
    }
    if (v < SEED_VERSION || !meta) this.save('meta', { id: 'seed', v: SEED_VERSION });
  },

  persistLocal() {
    try {
      const out = {};
      for (const c of COLLECTIONS) out[c] = this.list(c);
      localStorage.setItem(LOCAL_KEY, JSON.stringify(out));
    } catch (e) { /* depolama kapalı */ }
  },

  /** Belgeye yazar (aynı belgeye yazımlar sırayla gider). */
  save(c, obj) {
    const id = obj.id || newId();
    const body = JSON.parse(JSON.stringify({ ...obj, updatedAt: Date.now() }));
    delete body.id;
    this.data[c].set(id, { id, ...body });
    this.emit();
    if (this.remote) this.remoteWrite(c, id, body);
    else if (this.mode === 'cloud') this.enqueue(c, id, (ref) => ref.set(body));
    else this.persistLocal();
    return id;
  },

  remove(c, id) {
    this.data[c].delete(id);
    this.emit();
    if (this.remote) this.remoteWrite(c, id, null);
    else if (this.mode === 'cloud') this.enqueue(c, id, (ref) => ref.delete());
    else this.persistLocal();
  },

  enqueue(c, id, op) {
    const key = c + '/' + id;
    const prev = this.chains.get(key) || Promise.resolve();
    const next = prev.then(async () => {
      const ref = this.root.collection(c).doc(id);
      try { await op(ref); }
      catch (e) {
        if (e && e.code === 'unavailable') {
          await new Promise((r) => setTimeout(r, 600 + Math.random() * 900));
          try { await op(ref); return; } catch (e2) { e = e2; }
        }
        toast(e && e.code === 'quota_exceeded' ? 'Depolama dolu, kayıt yazılamadı.' : 'Kayıt kaydedilemedi, bağlantını kontrol et.');
      }
    });
    this.chains.set(key, next);
  },
};

/** Eski sürümden gelen türleri yeni şablonlarla buluşturur; kullanıcının kayıtlarını bozmaz. */
function migrateTypes() {
  const used = new Set(Store.list('activities').map((a) => a.typeId));
  DEFAULT_TYPES.forEach((def, i) => {
    const cur = Store.get('types', def.id);
    if (!cur) { Store.save('types', { ...def, order: 100 + i }); return; }
    if (!used.has(def.id)) { Store.save('types', { ...def, order: cur.order ?? i, color: cur.color, emoji: cur.emoji, archived: cur.archived }); return; }
    // Kullanılmış tür: alanlarını silme, yalnızca eksik alanları ve yeni seçenekleri ekle.
    const have = new Set((cur.fields || []).map((f) => f.id));
    Store.save('types', { ...cur, mode: cur.mode || def.mode, usesTicket: cur.usesTicket || def.usesTicket, fields: [...(cur.fields || []), ...def.fields.filter((f) => !have.has(f.id))] });
  });
  for (const id of RETIRED_TYPES) {
    const t = Store.get('types', id);
    if (t && !used.has(id) && !t.archived) Store.save('types', { ...t, archived: true });
  }
  // Ortak türleri yeni sıraya diz.
  const order = DEFAULT_TYPES.map((t) => t.id);
  Store.list('types').forEach((t) => {
    const i = order.indexOf(t.id);
    const o = i >= 0 ? i : 50 + (t.order ?? 0);
    if (t.order !== o) Store.save('types', { ...Store.get('types', t.id), order: o });
  });
}

function useStore() {
  const [, setV] = useState(0);
  const seen = Store.version;
  useEffect(() => {
    const f = () => setV((v) => v + 1);
    Store.listeners.add(f);
    // Abone olmadan önce gelen değişikliği kaçırma.
    if (Store.version !== seen) f();
    return () => Store.listeners.delete(f);
  }, []);
}

// ---------- Türetilmiş veriler ----------
const Q = {
  types: (all = false) => Store.list('types').filter((t) => t.mode !== 'item' && (all || !t.archived)).sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
  itemTypes: (all = false) => Store.list('types').filter((t) => t.mode === 'item' && (all || !t.archived)).sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
  items: () => Store.list('items').sort((a, b) => (b.buy && b.buy.date || b.createdAt || 0) - (a.buy && a.buy.date || a.createdAt || 0)),
  /** Planlı mı? (zamanı henüz gelmemiş kayıt: bilet alınmış sinema, randevu…) */
  planned: (a) => a.start > Date.now(),
  /** Bu arşiv öğesini kullanan aktiviteler (ör. bir kitabın okuma kayıtları). */
  itemUses(itemId) {
    return Q.activities().filter((a) => {
      const t = Store.get('types', a.typeId);
      return t && (t.fields || []).some((f) => f.kind === 'item' && a.values && a.values[f.id] === itemId);
    });
  },
  habits: (all = false) => Store.list('habits').filter((h) => all || !h.archived).sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
  /** Tarihi belli kayıtlar (takvim, akış, istatistik). Tarihi belirsiz ziyaretler (approx) burada yok. */
  activities: () => Store.list('activities').filter((a) => !a.approx).sort((a, b) => b.start - a.start),
  /** Tarihi belirsiz olanlar dahil hepsi (harita, mekân özeti). */
  allActivities: () => Store.list('activities').sort((a, b) => b.start - a.start),
  /** Kayıt akışta/takvimde (where='feed') ya da haritada (where='map') gizli mi? Türün ayarı (noFeed/noMap; sağlık ölçümü
     varsayılan olarak ikisinde de gizli) ya da kaydın kendi seçimi (quietIf: ör. internetten alışveriş) belirler.
     Gizli kayıtlar istatistikte, gelir-giderde ve arşivde yine sayılır. */
  hiddenIn(a, where) {
    const t = Store.get('types', a.typeId);
    if (!t) return false;
    if (where === 'feed' ? t.noFeed : t.noMap) return true;
    return !!(t.quietIf && a.values && a.values[t.quietIf[0]] === t.quietIf[1]);
  },
  /** İkisinde de gizli (yalnız istatistik/arşivde). */
  statsOnly: (a) => Q.hiddenIn(a, 'feed') && Q.hiddenIn(a, 'map'),
  /** Akış/takvim/zaman çizelgesi için: tarihi belli ve akışta gizli olmayan kayıtlar. */
  feedActivities: () => Q.activities().filter((a) => !Q.hiddenIn(a, 'feed')),
  /** Harita için: tarihi belirsizler dahil, haritada gizli olanlar hariç. */
  mapActivities: () => Q.allActivities().filter((a) => !Q.hiddenIn(a, 'map') && !Q.isPast(a)),
  approxActivities: () => Store.list('activities').filter((a) => a.approx && !Q.isPast(a)).sort((a, b) => b.start - a.start),
  /** v0.43: geçmişte izlenen dizi kaydı (tarihi belirsiz, yer yok; akış/takvim/haritaya düşmez). */
  isPast: (a) => !!(a && a.values && a.values.past),
  seriesPast: (itemId) => Store.list('activities').filter((a) => a.approx && a.values && a.values.past && a.values.series === itemId).sort((a, b) => b.start - a.start),
  places: () => Store.list('places').sort((a, b) => (b.lastUsed || 0) - (a.lastUsed || 0)),
  /** Öğe ne zamandan beri kullanılıyor: başlama, yoksa satın alma, yoksa ekleme tarihi. */
  itemSince: (it) => (it && (it.startedAt || (it.buy && it.buy.date) || it.gotAt || it.createdAt)) || null,
  /** Arşive girdiği an: satın alma, hediye/ücretsiz edinme ya da ekleme tarihi. */
  // v0.57: listeden aktarılan eski kayıt (it.past) tarihi yoksa bu ayın eklenenlerine sayılmaz.
  itemGot: (it) => (it.buy && it.buy.date) || it.gotAt || (it.past ? null : it.createdAt),
  /** Kitap ilerlemesi: kullanım kayıtlarındaki okunan sayfaların toplamı / sayfa sayısı. exceptId: düzenlenen kayıt. */
  progress(it, exceptId) {
    const total = it && it.values && typeof it.values.pages === 'number' ? it.values.pages : 0;
    let read = it && it.values && typeof it.values.readBefore === 'number' ? it.values.readBefore : 0; // v0.57: aktarılan listedeki okunan sayfa
    for (const a of Q.itemUses(it.id)) {
      if (a.id === exceptId || Q.planned(a)) continue;
      const t = Store.get('types', a.typeId);
      if (t && t.progress && a.values && typeof a.values[t.progress[1]] === 'number') read += a.values[t.progress[1]];
    }
    return { read, total, pct: total ? Math.min(100, Math.round((read / total) * 100)) : null };
  },
  /** Dizi ilerlemesi: izlenen bölümler, sezon sezon yüzde, sıradaki bölüm. extra: kaydedilmemiş kayıt. */
  series(it, exceptId, extra) {
    const flat = isFlat(it);
    const seasons = flat ? [typeof (it.values || {}).episodes === 'number' ? it.values.episodes : 0] : (it.seasons || []).map((n) => n || 0);
    const seen = new Map(), plat = {};
    const uses = [...Q.itemUses(it.id), ...Q.seriesPast(it.id)].filter((a) => a.id !== exceptId && !Q.planned(a) && Store.get('types', a.typeId)?.episodes);
    if (extra) uses.push(extra);
    for (const a of uses) {
      const ks = epKeys(a, it);
      for (const k of ks) { const p = seen.get(k); if (!p || a.start < p.start) seen.set(k, a); }
      const pf = a.values && a.values.platform; if (pf && ks.length) plat[pf] = (plat[pf] || 0) + ks.length;
    }
    const total = seasons.reduce((t, n) => t + n, 0);
    const inSeason = (s) => [...seen.keys()].filter((k) => +k.split(':')[0] === s && +k.split(':')[1] >= 1 && (!seasons[flat ? 0 : s - 1] || +k.split(':')[1] <= seasons[flat ? 0 : s - 1])).length;
    const counted = flat ? inSeason(0) : seasons.reduce((t, n, i) => t + inSeason(i + 1), 0);
    let last = null;
    for (const k of seen.keys()) { const [s, e] = k.split(':').map(Number); if (!last || s > last.s || (s === last.s && e > last.e)) last = { s, e }; }
    let next;
    if (!last) next = { s: flat ? 0 : 1, e: 1 };
    else if (!flat && seasons[last.s - 1] && last.e >= seasons[last.s - 1]) next = last.s < seasons.length ? { s: last.s + 1, e: 1 } : null;
    else if (flat && seasons[0] && last.e >= seasons[0]) next = null;
    else next = { s: last.s, e: last.e + 1 };
    const maxS = Math.max(seasons.length, ...[...seen.keys()].map((k) => +k.split(':')[0]));
    const list = flat ? [{ n: 0, total: seasons[0], watched: inSeason(0) }] : Array.from({ length: maxS }, (_, i) => ({ n: i + 1, total: seasons[i] || 0, watched: inSeason(i + 1) }));
    for (const x of list) x.pct = x.total ? Math.min(100, Math.round((x.watched / x.total) * 100)) : null;
    return { flat, seasons: list, seen, plat, total, watched: seen.size, pct: total ? Math.min(100, Math.round((counted / total) * 100)) : null, next, last };
  },
  itemAgeDays: (it) => { const s = Q.itemSince(it); return s ? Math.floor((Date.now() - s) / 86400000) : 0; },
  /** Değiştirme süresi dolmuş, hâlâ kullanılan öğeler (ör. 6 ayı geçen diş fırçası). */
  wornItems() {
    return Store.list('items').filter((it) => {
      const t = Store.get('types', it.typeId);
      const d = Q.replaceDays(it);
      return d && it.status === 'active' && Q.itemAgeDays(it) >= d;
    });
  },
  /** Aynı saatte FARKLI bir mekânda kayıt var mı? (İnsan aynı anda iki yerde olamaz; aynı mekânda ya da mekânsız çakışma serbest.)
   *  Bir mekânın içindeki mekân (AVM'deki dükkân) aynı yer sayılır (v0.53). Ulaşım ve tarihi belirsiz kayıtlar sayılmaz. Bitişi olmayan kayıt bir an sayılır. Çakışan ilk kaydı döndürür. */
  placeClash(rec) {
    const live = (a) => { const t = Store.get('types', a.typeId); return !a.approx && !(t && t.transport); };
    if (!live(rec)) return null;
    const pid = actPlaceId(rec);
    if (!pid) return null;
    const s1 = rec.start, e1 = rec.end && rec.end > rec.start ? rec.end : rec.start;
    return Store.list('activities').find((a) => {
      if (a.id === rec.id || !live(a)) return false;
      const p2 = actPlaceId(a);
      if (!p2 || p2 === pid || placeRootId(p2) === placeRootId(pid)) return false;
      const s2 = a.start, e2 = a.end && a.end > a.start ? a.end : a.start;
      if (s1 === e1 && s2 === e2) return false;
      return s1 === e1 ? s2 < s1 && s1 < e2 : s2 === e2 ? s1 < s2 && s2 < e1 : s1 < e2 && s2 < e1;
    }) || null;
  },
  /** Bu öğe kaç günde bir değişir (0: hiç; ör. elektrikli fırçanın gövdesi ömür boyu). */
  replaceDays(it) {
    const t = it && Store.get('types', it.typeId);
    if (!t || !t.replaceDays) return 0;
    if (t.replaceNever && (it.values || {})[t.replaceNever[0]] === t.replaceNever[1]) return 0;
    return t.replaceDays;
  },
  /** Değiştirilmesi gereken gün (ms) ya da null. */
  replaceDue(it) { const d = Q.replaceDays(it), s = Q.itemSince(it); return d && s ? s + d * 86400000 : null; },
  /** Değiştirme günü yaklaşan (7 gün kala), henüz dolmamış öğeler. */
  soonItems() {
    return Store.list('items').filter((it) => {
      const due = it.status === 'active' && Q.replaceDue(it);
      return due && due > Date.now() && due - Date.now() <= 7 * 86400000 && Q.itemAgeDays(it) < Q.replaceDays(it);
    });
  },
  habitCount(habitId, d) { const day = Store.get('days', dayKey(d)); return (day && day.counts && day.counts[habitId]) || 0; },
  /** Aktivitenin simgesi; emojiBy varsa seçilen değere göre (spor müsabakasında branş). */
  emoji(a, t) {
    t = t || Store.get('types', a.typeId) || {};
    const e = t.emojiBy && t.emojiBy[1][(a.values || {})[t.emojiBy[0]]];
    return e || t.emoji || '⭐';
  },
  title(a) {
    if (a.title) return a.title;
    const t = Store.get('types', a.typeId);
    // plainTitle: akışta sadece tür adı (diş fırçalamada marka/model yazmaz).
    if (t && t.plainTitle) return t.name;
    // v0.46.1: spor müsabakası "Fenerbahçe-Galatasaray Maçı (3-2)".
    if (t && t.teamTitle && a.values && a.values.team1 && a.values.team2) {
      const v = a.values;
      return `${v.team1}-${v.team2} Maçı` + (typeof v.score1 === 'number' && typeof v.score2 === 'number' ? ` (${v.score1}-${v.score2})` : '');
    }
    // v0.46.3 (Ahmet): Formula 1 "F1: Monako Grand Prix (8)".
    if (t && t.teamTitle && a.values && a.values.branch === F1 && a.values.gp) return 'F1: ' + a.values.gp + (a.values.round ? ` (${a.values.round})` : '');
    // v0.38.3: halısahada krampon yazmaz; "Halı Saha Maçı 3-2 (Galibiyet)".
    if (t && (t.scorePair || t.matchTitle)) {
      const v = a.values || {}, us = t.scorePair && v[t.scorePair[0]], them = t.scorePair && v[t.scorePair[1]];
      return (t.matchTitle || 'Halı Saha Maçı') + (typeof us === 'number' && typeof them === 'number' ? ` ${us}-${them}` : '') + (v.result ? ` (${v.result})` : '');
    }
    // v0.47.3: seyahat "Ankara → Ordu"; uçakta havalimanı kodu "ESB → SAW" (yoksa adı).
    if (t && t.tripTitle && a.values) {
      const v = a.values, ap = (id) => { const p = Store.get('places', id); if (!p) return ''; const m = /\(([A-Z]{3})\)/.exec(p.name || ''); return m ? m[1] : p.name; };
      const h = TRIP_HUBS[v.by], f = (h && ap(v[h[0]])) || v.from, to = (h && ap(v[h[1]])) || v.to;
      if (f || to) return `${f || '?'} → ${to || '?'}` + (v.by ? ` (${v.by})` : '');
    }
    if (t) {
      if (t.titleBy && a.values && a.values[t.titleBy]) { const tx = (t.fields || []).find((x) => x.kind === 'text'), tv = tx && a.values[tx.id]; return a.values[t.titleBy] + (t.titleSuffix || '') + (tv ? ': ' + tv : ''); }
      // v0.55.1: alışverişte başlık ürün adlarından (eski kayıtlarda 'Ne aldım').
      if (t.buyItems && a.values && (a.values.what || (Array.isArray(a.values.products) && a.values.products.length))) return `${t.name}: ${a.values.what || a.values.products.map(prodName).join(', ')}`;
      const f = (t.fields || []).find((x) => x.kind === 'text');
      const v = f && a.values && a.values[f.id];
      if (v) return `${t.name}: ${v}`;
      const fi = (t.fields || []).find((x) => x.kind === 'item' && a.values && a.values[x.id]);
      const it = fi && Store.get('items', a.values[fi.id]);
      if (t.measure) {
        // v0.79 (Ahmet): 'Sağlık ölçümü' yerine ne ölçüldüyse o: 'Boy ölçümü', 'Kilo ölçümü', 'Kilo ve tansiyon ölçümü'; değerler iki noktadan sonra.
        // Boy her kayda son ölçümden kendiliğinden gelir; başka değer yoksa boy ölçümü sayılır.
        const v = a.values || {}, has = (k) => v[k] !== null && v[k] !== undefined && v[k] !== '';
        const parts = (t.fields || []).filter((x) => !(t.sticky || []).includes(x.id)).map((x) => fieldDisplay(x, v[x.id])).filter(Boolean);
        const kinds = [['weight', 'kilo'], ['temp', 'ateş'], ['spo2', 'SpO₂'], ['pulse', 'nabız']].filter(([k]) => has(k)).map((x) => x[1]);
        if (has('sys') || has('dia')) kinds.push('tansiyon');
        if (!kinds.length && has('height')) { kinds.push('boy'); const hf = (t.fields || []).find((x) => x.id === 'height'); parts.push(fieldDisplay(hf, v.height)); }
        if (kinds.length) {
          const nm = (kinds.length > 1 ? kinds.slice(0, -1).join(', ') + ' ve ' + kinds[kinds.length - 1] : kinds[0]) + ' ölçümü';
          return nm.charAt(0).toLocaleUpperCase('tr') + nm.slice(1) + (parts.length ? ': ' + parts.slice(0, 3).join(' · ') : '');
        }
      }
      if (it && t.episodes && typeof a.values.episode === 'number') return `${t.name}: ${it.title || 'Adsız'} ${epLabel(isFlat(it) ? 0 : a.values.season || 1, a.values.episode, a.values.count || 1, true)}`;
      if (it && it.title) return `${t.name}: ${it.title}`;
      return t.name;
    }
    return 'Aktivite';
  },
  itemTitle(it) { const t = Store.get('types', it.typeId); return (it.title || 'Adsız') + (t ? ` (${t.name})` : ''); },
  duration: (a) => (a.end && a.end > a.start ? (a.end - a.start) / 60000 : null),
  signed: (a) => (a.cost && a.cost.amount ? (a.cost.income ? a.cost.amount : -a.cost.amount) : null),
  /** Tüm para hareketleri: aktivite ücretleri + elle girilenler. */
  moneyMoves() {
    const out = [];
    for (const a of Store.list('activities')) {
      // Önceden alınan biletin parası, bileti aldığın gün çıkar.
      // v0.55: ürünlü alışverişte gider kategori kategori bölünür.
      if (a.cost && a.cost.amount > 0 && !a.cost.income && Array.isArray(a.cost.split) && a.cost.split.length > 1) { a.cost.split.forEach((p, i) => out.push({ id: 'a:' + a.id + ':' + i, activityId: a.id, kind: 'expense', amount: p.amount, income: false, catId: Store.get('cats', p.catId) ? p.catId : M.resolve(a.cost, false), accountId: a.cost.accountId || null, date: a.start, title: Q.title(a) })); continue; }
      if (a.cost && a.cost.amount > 0) out.push({ id: 'a:' + a.id, activityId: a.id, kind: a.cost.income ? 'income' : 'expense', amount: a.cost.amount, income: !!a.cost.income, catId: M.resolve(a.cost, !!a.cost.income), accountId: a.cost.accountId || null, date: (a.ticket && a.ticket.boughtAt) || a.start, title: Q.title(a) });
    }
    for (const it of Store.list('items')) {
      if (it.past) continue; // v0.57: eski listeden aktarılan kitabın ücreti bilgi içindir, gidere yazılmaz
      if (it.buy && it.buy.amount > 0) out.push({ id: 'i:' + it.id, itemId: it.id, kind: 'expense', amount: it.buy.amount, income: false, catId: M.resolve(it.buy, false), accountId: it.buy.accountId || null, date: it.buy.date || it.createdAt, title: Q.itemTitle(it) });
    }
    for (const m of Store.list('money')) {
      const kind = m.kind || (m.income ? 'income' : 'expense');
      const catId = kind === 'transfer' ? null : M.resolve(m, kind === 'income');
      out.push({ ...m, kind, income: kind === 'income', catId, title: m.note || (catId ? (Store.get('cats', catId) || {}).name || 'Hareket' : 'Transfer') });
    }
    return out.sort((a, b) => b.date - a.date);
  },
};

function logHabit(habitId, delta = 1, d = new Date()) {
  const key = dayKey(d);
  const day = Store.get('days', key) || { counts: {} };
  const counts = { ...(day.counts || {}) };
  counts[habitId] = Math.max(0, (counts[habitId] || 0) + delta);
  if (!counts[habitId]) delete counts[habitId];
  Store.save('days', { id: key, counts });
}
function habitDone(h, d) { return Q.habitCount(h.id, d) >= Math.max(1, h.target || 1); }
function habitStreak(h) {
  let d = startOfDay(new Date());
  if (!habitDone(h, d)) d = addDays(d, -1);
  let n = 0;
  while (habitDone(h, d) && n < 3650) { n++; d = addDays(d, -1); }
  return n;
}

// ---------- Gezinme (üst üste açılan sayfalar) ----------
let setSheets = () => {};
const Nav = {
  push(comp, props = {}) { setSheets((s) => [...s, { comp, props, key: newId() }]); },
  pop() { setSheets((s) => s.slice(0, -1)); },
  popAll() { setSheets([]); },
  popTo(n) { setSheets((s) => s.slice(0, n)); },
};
let setToastMsg = () => {};
let toastTimer;
function toast(msg) { setToastMsg(msg); clearTimeout(toastTimer); toastTimer = setTimeout(() => setToastMsg(''), 2600); }
let setConfirmState = () => {};
/** Sayfa içi onay kutusu (sistem confirm() artifact'ta çalışmaz). */
function askConfirm(text, okLabel, onOk) { setConfirmState({ text, okLabel, onOk }); }

/* Kendi sitesinde (GitHub Pages) veri deposu, anahtar girişi ve yedek (dışa/içe aktarma).
   Kayıtlar Ahmet'in GİZLİ GitHub deposunda (varsayılan guzelhanac-52/lifezone-data) durur:
   her koleksiyon data/<koleksiyon>.json dosyası. Uygulama, yalnızca o depoya yetkili kişisel
   erişim anahtarıyla (fine-grained token, Contents: Read and write) okur/yazar. Anahtar yalnızca bu cihazda saklanır.
   Artifact sürümünde window.LZ_CONFIG yoktur; o zaman bu dosyadaki bulut kısmı hiç çalışmaz, yalnızca yedek işlevleri kullanılır. */

const GH_AUTH = 'lifezone.gh.auth';
const GH_CACHE = 'lifezone.gh.cache';
const GH_QUEUE = 'lifezone.gh.queue';
const GH_API = 'https://api.github.com';

/** UTF-8 metni base64'e (ve geri). */
const b64 = {
  enc(text) {
    const bytes = new TextEncoder().encode(text);
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  },
  dec(b) {
    const s = atob(b.replace(/\s/g, ''));
    const bytes = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  },
};

const GH = {
  auth: null, // { token, repo: 'sahip/depo' }
  async req(path, opts = {}) {
    const r = await fetch(GH_API + path, {
      ...opts,
      cache: 'no-store',
      headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + this.auth.token, 'X-GitHub-Api-Version': '2022-11-28', ...(opts.body ? { 'Content-Type': 'application/json' } : {}), ...(opts.headers || {}) },
    });
    if (r.status === 401) { const e = new Error('auth'); e.code = 'auth'; throw e; }
    return r;
  },
  /** Depoyu doğrular: var mı, gizli mi, yazılabilir mi. */
  async check(auth) {
    this.auth = auth;
    const r = await this.req('/repos/' + auth.repo);
    if (r.status === 404) { const e = new Error('Veri deposu bulunamadı ya da anahtar bu depoya yetkili değil.'); e.code = 'repo'; throw e; }
    if (!r.ok) { const e = new Error('GitHub\'a ulaşılamadı (' + r.status + ').'); e.code = 'net'; throw e; }
    const j = await r.json();
    if (!j.private) { const e = new Error('Veri deposu herkese açık! Kayıtların görünmesin diye bu depo "Private" olmalı.'); e.code = 'public'; throw e; }
    if (j.permissions && !j.permissions.push) { const e = new Error('Anahtarın bu depoya yazma izni yok (Contents: Read and write olmalı).'); e.code = 'perm'; throw e; }
    return j;
  },
  /** data/ klasöründeki dosyaların sha'ları: { koleksiyon: sha }. */
  async listing() {
    const r = await this.req('/repos/' + this.auth.repo + '/contents/data');
    if (r.status === 404) return {};
    if (!r.ok) throw Object.assign(new Error('list ' + r.status), { code: 'net' });
    const out = {};
    for (const f of await r.json()) if (f.type === 'file' && f.name.endsWith('.json')) out[f.name.slice(0, -5)] = f.sha;
    return out;
  },
  async readBlob(sha) {
    const r = await this.req('/repos/' + this.auth.repo + '/git/blobs/' + sha);
    if (!r.ok) throw Object.assign(new Error('blob ' + r.status), { code: 'net' });
    const j = await r.json();
    return JSON.parse(b64.dec(j.content));
  },
  /** Dosyayı yazar; sha eskiyse 'conflict' fırlatır. Yeni sha döner. */
  async write(coll, obj, sha) {
    const r = await this.req('/repos/' + this.auth.repo + '/contents/data/' + coll + '.json', {
      method: 'PUT',
      body: JSON.stringify({ message: 'Lifezone: ' + coll, content: b64.enc(JSON.stringify(obj)), ...(sha ? { sha } : {}) }),
    });
    if (r.status === 409 || r.status === 422) throw Object.assign(new Error('conflict'), { code: 'conflict' });
    if (!r.ok) throw Object.assign(new Error('write ' + r.status), { code: 'net' });
    return (await r.json()).content.sha;
  },
};

Object.assign(Store, {
  remote: false,
  shas: {}, // koleksiyon -> sunucudaki dosya sha'sı
  pending: new Map(), // 'koleksiyon/id' -> { c, id, body|null } (henüz GitHub'a gitmemiş yazımlar)
  flushTimer: null,
  cacheTimer: null,
  flushing: false,
  authError: '',

  async initRemote() {
    try { GH.auth = JSON.parse(localStorage.getItem(GH_AUTH) || 'null'); } catch (e) { GH.auth = null; }
    if (!GH.auth || !GH.auth.token) { this.mode = 'auth'; this.emit(); return; }
    this.startRemote();
  },

  async connect(token, repo) {
    const auth = { token: token.trim(), repo: repo.trim().replace(/^https:\/\/github\.com\//, '').replace(/\/$/, '') };
    await GH.check(auth);
    try { localStorage.setItem(GH_AUTH, JSON.stringify(auth)); } catch (e) { /* yok say */ }
    this.authError = '';
    this.startRemote();
  },

  signOut() {
    try { [GH_AUTH, GH_CACHE, GH_QUEUE].forEach((k) => localStorage.removeItem(k)); } catch (e) { /* yok say */ }
    location.reload();
  },

  startRemote() {
    this.remote = true;
    this.mode = 'cloud';
    // Önbellek: açılış anında son bilinen kayıtlar (bağlantısız da açılır).
    let cached = false;
    try {
      const raw = JSON.parse(localStorage.getItem(GH_CACHE) || 'null');
      if (raw && raw.repo === GH.auth.repo) {
        for (const c of COLLECTIONS) for (const o of (raw.data || {})[c] || []) this.data[c].set(o.id, o);
        this.shas = raw.shas || {};
        cached = true;
      }
      const q = JSON.parse(localStorage.getItem(GH_QUEUE) || '[]');
      for (const p of q) this.pending.set(p.c + '/' + p.id, p);
    } catch (e) { /* boş başla */ }
    this.applyPending();
    this.emit();

    window.addEventListener('online', () => this.sync());
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.sync(); });
    setInterval(() => { if (!document.hidden) this.sync(); }, 60000);
    const timer = setTimeout(() => {
      if (!this.ready) {
        this.slow = true;
        if (cached) { COLLECTIONS.forEach((c) => this.loaded.add(c)); this.maybeSeed(); }
        this.emit();
      }
    }, 10000);
    this.sync().then(() => clearTimeout(timer));
  },

  /** GitHub'daki değişen dosyaları indirir, sonra bekleyen yazımları gönderir. */
  async sync() {
    if (this.syncing || this.flushing) return;
    this.syncing = true;
    try {
      const remote = await GH.listing();
      let changed = false;
      for (const c of COLLECTIONS) {
        const sha = remote[c] || null;
        if (sha === (this.shas[c] || null) && this.loaded.has(c)) continue;
        const obj = sha ? await GH.readBlob(sha) : {};
        const m = new Map();
        for (const id of Object.keys(obj)) m.set(id, { id, ...obj[id] });
        this.data[c] = m;
        this.shas[c] = sha;
        changed = true;
      }
      this.applyPending();
      const first = !this.ready;
      COLLECTIONS.forEach((c) => this.loaded.add(c));
      this.slow = false; this.error = null;
      if (first) this.maybeSeed();
      if (changed || first) { this.saveCache(); this.emit(); }
    } catch (e) {
      if (e && e.code === 'auth') { this.toAuth('Anahtar geçersiz ya da süresi dolmuş. Yeni anahtar gir.'); return; }
      this.error = e && (e.code || e.message);
      this.slow = true; this.emit();
    } finally { this.syncing = false; }
    this.flush();
  },

  toAuth(msg) {
    this.authError = msg;
    this.mode = 'auth';
    this.emit();
  },

  /** Henüz GitHub'a gitmemiş yerel yazımları ekrandaki veriye uygular. */
  applyPending() {
    for (const p of this.pending.values()) {
      if (!this.data[p.c]) continue;
      if (p.body) this.data[p.c].set(p.id, { id: p.id, ...p.body }); else this.data[p.c].delete(p.id);
    }
  },

  remoteWrite(c, id, body) {
    this.pending.set(c + '/' + id, { c, id, body });
    this.saveQueue();
    this.saveCache();
    clearTimeout(this.flushTimer);
    this.flushTimer = setTimeout(() => this.flush(), 1500);
  },

  saveQueue() {
    try { localStorage.setItem(GH_QUEUE, JSON.stringify([...this.pending.values()])); } catch (e) { /* yok say */ }
  },

  saveCache() {
    clearTimeout(this.cacheTimer);
    this.cacheTimer = setTimeout(() => {
      try {
        const data = {};
        for (const c of COLLECTIONS) data[c] = this.list(c);
        localStorage.setItem(GH_CACHE, JSON.stringify({ repo: GH.auth.repo, shas: this.shas, data }));
      } catch (e) { /* depolama dolu: önbelleksiz devam */ }
    }, 800);
  },

  fileOf(c) {
    const obj = {};
    for (const [id, d] of this.data[c]) { const { id: _x, ...rest } = d; obj[id] = rest; }
    return obj;
  },

  async flush() {
    if (this.flushing || this.syncing || !this.pending.size || !this.remote || !this.ready) return;
    this.flushing = true;
    try {
      const colls = [...new Set([...this.pending.values()].map((p) => p.c))];
      for (const c of colls) {
        const batch = [...this.pending.entries()].filter(([, p]) => p.c === c);
        let tries = 0;
        for (;;) {
          try {
            this.shas[c] = await GH.write(c, this.fileOf(c), this.shas[c]);
            break;
          } catch (e) {
            // Başka cihaz bu arada yazmış: GitHub'dakini al, bizimkileri üstüne uygula, tekrar dene.
            if (e.code !== 'conflict' || ++tries > 3) throw e;
            const remote = await GH.listing();
            const obj = remote[c] ? await GH.readBlob(remote[c]) : {};
            const m = new Map();
            for (const id of Object.keys(obj)) m.set(id, { id, ...obj[id] });
            this.data[c] = m; this.shas[c] = remote[c] || null;
            this.applyPending();
            this.emit();
          }
        }
        for (const [k, p] of batch) if (this.pending.get(k) === p) this.pending.delete(k);
        this.saveQueue();
      }
      this.saveCache();
      this.flushFails = 0;
    } catch (e) {
      if (e && e.code === 'auth') { this.flushing = false; this.toAuth('Anahtar geçersiz ya da süresi dolmuş. Yeni anahtar gir; girilmemiş kayıtların kaybolmaz.'); return; }
      this.flushFails = (this.flushFails || 0) + 1;
      if (navigator.onLine !== false && this.flushFails === 3) toast('Kayıtlar henüz GitHub\'a gitmedi; bağlantı gelince gönderilecek.');
      setTimeout(() => this.flush(), Math.min(60000, 2000 * 2 ** this.flushFails));
    } finally { this.flushing = false; }
    if (this.pending.size && !this.flushFails) this.flush();
  },

  /** Yedekten yükleme: mevcut kayıtların yerine geçer (yedekte olmayanlar silinir). */
  replaceAll(data) {
    for (const c of COLLECTIONS) {
      const incoming = new Map((data[c] || []).filter((o) => o && o.id).map((o) => [String(o.id), o]));
      for (const id of [...this.data[c].keys()]) if (!incoming.has(id)) {
        this.data[c].delete(id);
        if (this.remote) this.pending.set(c + '/' + id, { c, id, body: null });
        else if (this.mode === 'cloud') this.enqueue(c, id, (ref) => ref.delete());
      }
      for (const [id, o] of incoming) {
        const body = JSON.parse(JSON.stringify(o)); delete body.id;
        this.data[c].set(id, { id, ...body });
        if (this.remote) this.pending.set(c + '/' + id, { c, id, body });
        else if (this.mode === 'cloud') this.enqueue(c, id, (ref) => ref.set(body));
      }
    }
    if (this.remote) { this.saveQueue(); this.saveCache(); this.flush(); }
    else if (this.mode !== 'cloud') this.persistLocal();
    this.emit();
  },
});

// ---------- Yedek ----------
const Backup = {
  build() {
    const data = {};
    for (const c of COLLECTIONS) data[c] = Store.list(c);
    const meta = Store.get('meta', 'seed');
    return { app: 'lifezone', format: 1, seed: meta ? meta.v : null, exportedAt: new Date().toISOString(), data };
  },
  counts(data) {
    return { activities: (data.activities || []).length, items: (data.items || []).length, places: (data.places || []).length, money: (data.money || []).length };
  },
  filename() { return 'lifezone-yedek-' + dayKey(new Date()) + '.json'; },

  async download() {
    const text = JSON.stringify(Backup.build());
    const filename = Backup.filename();
    try {
      const dl = window.claude && window.claude.use ? await window.claude.use('downloads') : null;
      if (dl) { await dl.save({ filename, data: new Blob([text], { type: 'application/json' }) }); toast('Yedek hazır.'); return; }
    } catch (e) {
      if (e && e.code === 'declined') return;
      if (e && e.code === 'host_unavailable') { toast('Bu uygulama dosya kaydedemiyor; Safari\'de aç.'); return; }
    }
    const blob = new Blob([text], { type: 'application/json' });
    const file = typeof File === 'function' ? new File([blob], filename, { type: 'application/json' }) : null;
    // iPhone: paylaşım menüsü ("Dosyalar'a Kaydet").
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: filename }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  },

  async parse(file) {
    const obj = JSON.parse(await file.text());
    if (!obj || obj.app !== 'lifezone' || !obj.data) throw new Error('Bu dosya bir Lifezone yedeği değil.');
    return obj;
  },
};

/** Ayarlar › Kayıtlar altındaki yedek düğmeleri. */
function BackupGroup() {
  const pick = (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    Backup.parse(f).then((obj) => {
      const n = Backup.counts(obj.data);
      askConfirm(`Yedek (${obj.exportedAt ? new Date(obj.exportedAt).toLocaleDateString('tr-TR') : 'tarihsiz'}): ${n.activities} aktivite, ${n.items} arşiv öğesi, ${n.places} mekân, ${n.money} gelir-gider. Şu anki kayıtların yerine geçsin mi?`, 'Yedeği yükle', () => {
        Store.replaceAll(obj.data);
        toast('Yedek yüklendi.');
      });
    }).catch((err) => toast(err.message && err.message.startsWith('Bu dosya') ? err.message : 'Dosya okunamadı.'));
  };
  return html`<div class="group" style=${{ marginTop: '12px' }}>
    <button class="row tap" id="backup-dl" onClick=${() => Backup.download()}><span class="badge sm" style=${{ '--c': '#0d9488' }}>⬇️</span><div class="main"><div class="title">Yedeği indir</div><div class="sub">Bütün kayıtlar tek dosyada (JSON)</div></div></button>
    <label class="row tap" style=${{ cursor: 'pointer' }}><span class="badge sm" style=${{ '--c': '#7c3aed' }}>⬆️</span><div class="main"><div class="title">Yedekten yükle</div><div class="sub">Bir yedek dosyası seç; kayıtların yerine geçer</div></div>
      <input type="file" id="backup-up" accept="application/json,.json" style=${{ display: 'none' }} onChange=${pick} /></label>
    ${Store.remote && html`<button class="row tap" id="sign-out" onClick=${() => askConfirm('Bu cihazdaki anahtar ve önbellek silinsin mi? GitHub\'daki kayıtların durur.', 'Çıkış yap', () => Store.signOut())}><span class="badge sm" style=${{ '--c': '#475569' }}>🚪</span><div class="main"><div class="title">Bu cihazda çıkış yap</div><div class="sub">${GH.auth ? GH.auth.repo : ''}</div></div></button>`}
  </div>`;
}

/** Kendi sitesinde anahtar yoksa: GitHub anahtarı girişi (her cihazda bir kez). */
function LoginScreen() {
  const C = window.LZ_CONFIG || {};
  const [token, setToken] = useState('');
  const [repo, setRepo] = useState(() => (GH.auth && GH.auth.repo) || C.dataRepo || '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(Store.authError || '');
  const go = async (e) => {
    e.preventDefault();
    setBusy(true); setErr('');
    try { await Store.connect(token, repo); }
    catch (x) { setErr(x.code === 'auth' ? 'Anahtar geçersiz. Kopyalarken eksik kalmış olabilir.' : x.code ? x.message : 'GitHub\'a ulaşılamadı, bağlantını kontrol et.'); setBusy(false); }
  };
  return html`<div class="screen"><div class="wrap" style=${{ maxWidth: '440px', margin: '0 auto', paddingTop: '14vh' }}>
    <h1 style=${{ fontFamily: 'var(--display)', textAlign: 'center' }}>Lifezone</h1>
    <p class="note" style=${{ textAlign: 'center', paddingBottom: '14px' }}>Kayıtların gizli GitHub deponda duruyor. Bu cihazda açmak için anahtarını bir kez yapıştır.</p>
    <form onSubmit=${go}>
      <div class="group">
        <div class="field stack"><label for="li-token">Anahtar (github_pat_…)</label><input class="in" id="li-token" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" value=${token} onInput=${(e) => setToken(e.target.value)} /></div>
        <div class="field stack"><label for="li-repo">Veri deposu</label><input class="in" id="li-repo" autocapitalize="off" spellcheck="false" value=${repo} onInput=${(e) => setRepo(e.target.value)} /></div>
      </div>
      ${err && html`<p class="note" style=${{ color: 'var(--danger)' }}>${err}</p>`}
      <div style=${{ marginTop: '16px' }}><button class="btn primary block" disabled=${busy || !token || !repo}>${busy ? 'Bağlanıyor…' : 'Bağlan'}</button></div>
    </form>
  </div></div>`;
}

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

// ---------- Eşimin adet döngüsü ----------
// Arşiv › Cinsel › Eşimin adet döngüsü. Kayıtlar ayrı 'cycles' koleksiyonunda: { start: 'YYYY-AA-GG', end: 'YYYY-AA-GG' | null }.
// Ahmet'in Akış'ına, takvimine, haritasına HİÇBİR ŞEY düşmez. Ayarlar meta/cycle: { len, dur, next } (next: elle kaydırılan sonraki adet).
// Gebelik riski yumurtlamaya göre (yumurtlama ≈ sonraki adetten 14 gün önce). Takvim yöntemi kesin değildir; "Yok" otomatik verilmez.
const RISKS = ['Çok yüksek', 'Yüksek', 'Orta', 'Düşük', 'Çok düşük', 'Yok'];
const RISK_CLS = { 'Çok yüksek': 'r5', 'Yüksek': 'r4', 'Orta': 'r3', 'Düşük': 'r2', 'Çok düşük': 'r1', 'Yok': 'r0' };
const dn = (k) => { const [y, m, d] = String(k).split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 86400000); };
const kd = (n) => { const d = new Date(n * 86400000); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`; };
const dnOf = (t) => dn(dayKey(t));
const kDate = (k) => new Date(k + 'T12:00:00');

const Cycle = {
  settings() { const s = Store.get('meta', 'cycle') || {}; return { len: s.len > 0 ? s.len : 28, dur: s.dur > 0 ? s.dur : 5, next: s.next || null }; },
  setSettings(patch) { const cur = Store.get('meta', 'cycle') || { id: 'cycle' }; Store.save('meta', { ...cur, id: 'cycle', ...patch }); },
  periods() { return Store.list('cycles').filter((p) => p.start).sort((a, b) => (a.start < b.start ? -1 : 1)); },

  /** Bütün hesap: ortalamalar, tahminler. */
  model() {
    const st = this.settings();
    const ps = this.periods();
    const starts = ps.map((p) => dn(p.start));
    const lensAll = [];
    for (let i = 1; i < starts.length; i++) { const g = starts[i] - starts[i - 1]; if (g >= 15 && g <= 90) lensAll.push(g); }
    const lens = lensAll.slice(-12);
    const durs = ps.filter((p) => p.end && dn(p.end) >= dn(p.start)).map((p) => dn(p.end) - dn(p.start) + 1).filter((d) => d <= 15).slice(-12);
    const mean = (l) => Math.round(l.reduce((s, x) => s + x, 0) / l.length);
    const avgLen = lens.length ? mean(lens) : st.len, avgDur = durs.length ? mean(durs) : st.dur;
    const recent = lens.slice(-6);
    const minLen = recent.length ? Math.min(...recent) : avgLen, maxLen = recent.length ? Math.max(...recent) : avgLen;
    const lastN = starts.length ? starts[starts.length - 1] : null;
    const override = st.next && lastN !== null && dn(st.next) > lastN + 10 ? dn(st.next) : null;
    const nextN = lastN === null ? null : override || lastN + avgLen;
    return { st, ps, starts, lens, lensAll, durs, avgLen, avgDur, minLen, maxLen, lastN, nextN, override, irregular: recent.length >= 2 && maxLen - minLen > 7 };
  },

  /** Yumurtlamaya (o) göre gün d'nin riski; adet günlerinde (s..s+dur-1) Düşük. */
  level(d, N, S, dur) {
    if (S !== null && d >= S && d < S + dur) return 'Düşük';
    const x = d - (N - 14);
    if (x >= -2 && x <= 0) return 'Çok yüksek';
    if ((x >= -5 && x <= -3) || x === 1) return 'Yüksek';
    if ((x >= -7 && x <= -6) || x === 2) return 'Orta';
    if (x < -7 || x <= 4) return 'Düşük';
    return 'Çok düşük';
  },
  worst(a, b) { return RISKS.indexOf(a) <= RISKS.indexOf(b) ? a : b; },

  /** Gün numarası n için bilgi: adet (gerçek/tahmin), risk, yumurtlama günü. Bilgi yoksa risk null. */
  info(n, m = this.model()) {
    if (m.lastN === null) return { risk: null };
    // Gerçek adet günü mü?
    for (const p of m.ps) {
      const s = dn(p.start), e = p.end ? dn(p.end) : s + m.avgDur - 1;
      if (n >= s && n <= Math.max(e, s)) return { period: 'real', risk: 'Düşük', p };
    }
    const nextReal = m.starts.find((s) => s > n);
    if (nextReal !== undefined) {
      const prevReal = [...m.starts].reverse().find((s) => s <= n);
      if (prevReal === undefined && nextReal - n > 45) return { risk: null };
      if (prevReal !== undefined && nextReal - prevReal > 60) return { risk: null }; // arada kayıt eksik
      return { risk: this.level(n, nextReal, prevReal === undefined ? null : prevReal, m.avgDur), ovu: n === nextReal - 14 };
    }
    // Son kayıttan sonrası: tahmin. Düzensizse olası en erken–en geç başlangıçların en riskli olanı alınır.
    let S = m.lastN, P = m.nextN, k = 0;
    while (P <= n) { S = P; P += m.avgLen; k++; }
    if (k > 1) return { risk: null }; // iki döngüdür kayıt yok: tahmin güvenilmez
    if (k === 1 && n < S + m.avgDur) return { period: 'pred', risk: 'Düşük' };
    const a = k === 0 && m.override ? 0 : Math.min(10, m.avgLen - m.minLen), b = k === 0 && m.override ? 0 : Math.min(10, m.maxLen - m.avgLen);
    let r = null;
    for (let N = P - a; N <= P + b; N++) r = r ? this.worst(r, this.level(n, N, S, m.avgDur)) : this.level(n, N, S, m.avgDur);
    return { risk: r, ovu: n === P - 14, predStart: P };
  },
  /** Tahmini adet günleri (takvim için): son kayıttan sonraki iki döngü. */
  predDays(m = this.model()) {
    const set = new Set();
    if (m.nextN === null) return set;
    for (let i = 0; i < 2; i++) for (let j = 0; j < m.avgDur; j++) set.add(m.nextN + i * m.avgLen + j);
    return set;
  },
  riskAt(t) { return this.info(dnOf(t)).risk; },
  has() { return Store.list('cycles').length > 0; },
};

/** Gebelik riski Çok yüksek ya da Yüksek olan gün (adet takviminden hesaplanır, kayda yazılmaz). */
const isRisky = (a) => { const r = Cycle.riskAt(a.start); return r === 'Çok yüksek' || r === 'Yüksek'; };
const dShortK = (k) => { const d = kDate(k); return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`; };
const dLongK = (k) => F.shortDate(kDate(k));

function CycleScreen() {
  useStore();
  const m = Cycle.model();
  const today = dnOf(Date.now());
  const [mon, setMon] = useState(() => startOfMonth(new Date()));
  const [sel, setSel] = useState(null);
  const pred = Cycle.predDays(m);
  const loveDays = new Set(Store.list('activities').filter((a) => a.typeId === 'intimacy' && !a.approx).map((a) => dnOf(a.start)));
  const first = startOfMonth(mon), lead = (first.getDay() + 6) % 7;
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push(null);
  for (let d = new Date(first); d.getMonth() === first.getMonth(); d = addDays(d, 1)) cells.push(new Date(d));
  const shift = (n) => { setMon(addMonths(mon, n)); setSel(null); };

  // Seçili gün için işlemler.
  const selInfo = sel !== null ? Cycle.info(sel, m) : null;
  const inP = selInfo && selInfo.period === 'real' ? selInfo.p : null;
  const openBefore = sel !== null && !inP ? [...m.ps].reverse().find((p) => dn(p.start) < sel && sel - dn(p.start) <= 15 && (!p.end || dn(p.end) < sel)) : null;
  const blockedBy = openBefore && m.ps.some((p) => dn(p.start) > dn(openBefore.start) && dn(p.start) <= sel);
  const startHere = () => { Store.save('cycles', { start: kd(sel), end: null }); if (m.st.next) Cycle.setSettings({ next: null }); toast('Adet başlangıcı eklendi.'); };
  const endHere = (p) => { Store.save('cycles', { ...p, end: kd(sel) }); toast('Adet bitişi eklendi.'); };
  const moveStart = (p) => { Store.save('cycles', { ...p, start: kd(sel), end: p.end && dn(p.end) < sel ? null : p.end }); };
  const remove = (p) => { Store.remove('cycles', p.id); setSel(null); toast('Adet kaydı silindi.'); };
  const setNext = () => { Cycle.setSettings({ next: kd(sel) }); toast('Sonraki adet ' + dShortK(kd(sel)) + ' olarak ayarlandı.'); };

  const nextK = m.nextN !== null ? kd(m.nextN) : null;
  const ovuK = m.nextN !== null ? kd(m.nextN - 14) : null;
  const todayRisk = Cycle.info(today, m).risk;
  const history = [...m.ps].reverse();
  const legend = [['real', 'Adet'], ['pred', 'Tahmini adet'], ['r5', 'Risk çok yüksek'], ['r4', 'Yüksek'], ['r3', 'Orta']];
  return html`<${Sheet} title="🌸 Eşimin adet döngüsü" left=${html`<${Back} />`}>
    <p class="note" style=${{ marginTop: '4px' }}>Burası sadece burada görünür; Akış'ına, takvimine ve haritana düşmez. Bir güne dokun, "Adet başladı" ya da "Bitti" de.</p>
    <div class="cal cyc" id="cyc-cal">
      <div class="cal-h">
        <button class="iconbtn" aria-label="Önceki ay" onClick=${() => shift(-1)}><${Icon} name="back" size=${16} /></button>
        <h2>${F.monthTitle(first)}</h2>
        <button class="iconbtn" aria-label="Sonraki ay" onClick=${() => shift(1)}><${Icon} name="right" size=${16} /></button>
      </div>
      <div class="cal-g">
        ${['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz'].map((w) => html`<div class="wd">${w}</div>`)}
        ${cells.map((d) => {
          if (!d) return html`<div></div>`;
          const n = dnOf(d), inf = Cycle.info(n, m);
          const cls = inf.period === 'real' ? 'real' : pred.has(n) || inf.period === 'pred' ? 'pred' : inf.risk && inf.risk !== 'Düşük' && inf.risk !== 'Çok düşük' ? RISK_CLS[inf.risk] : '';
          return html`<button class=${'day cd ' + cls + (n === today ? ' today' : '') + (n === sel ? ' sel' : '')} data-k=${kd(n)} onClick=${() => setSel(n === sel ? null : n)}
            aria-label=${F.dayTitle(d) + (inf.period === 'real' ? ', adet' : '') + (inf.risk ? ', risk ' + inf.risk : '')}>
            <b>${d.getDate()}</b><span class="mk">${inf.ovu ? '●' : ''}${loveDays.has(n) ? '❤' : ''}</span></button>`;
        })}
      </div>
      <div class="cyc-leg">${legend.map(([c, l]) => html`<span><i class=${'sw ' + c}></i>${l}</span>`)}<span><b class="ovu">●</b>Yumurtlama</span><span>❤ Birliktelik</span></div>
    </div>

    ${sel !== null && html`<div class="group" id="cyc-act" style=${{ marginTop: '10px' }}>
      <div class="row"><div class="main"><div class="title">${F.dayTitle(kDate(kd(sel)))}</div>
        <div class="sub">${inP ? 'Adet günü' : selInfo.period === 'pred' || pred.has(sel) ? 'Tahmini adet günü' : selInfo.risk ? 'Gebelik riski: ' + selInfo.risk : 'Bilgi yok'}</div></div></div>
      ${inP ? html`
        ${dn(inP.start) !== sel && html`<button class="row tap" id="cyc-end" onClick=${() => endHere(inP)}><div class="main"><div class="title">Adet bu gün bitti</div></div></button>`}
        ${dn(inP.start) !== sel && html`<button class="row tap" id="cyc-move" onClick=${() => moveStart(inP)}><div class="main"><div class="title">Adet bu gün başladı</div><div class="sub">Başlangıcı ${dShortK(inP.start)} yerine bu güne al</div></div></button>`}
        <button class="row tap" id="cyc-del" onClick=${() => remove(inP)}><div class="main"><div class="title expense">Bu adet kaydını sil</div><div class="sub">${dShortK(inP.start)}${inP.end ? ' – ' + dShortK(inP.end) : ''}</div></div></button>`
      : html`
        ${sel <= today && html`<button class="row tap" id="cyc-start" onClick=${startHere}><div class="main"><div class="title">Adet başladı</div></div></button>`}
        ${sel <= today && openBefore && !blockedBy && html`<button class="row tap" id="cyc-end" onClick=${() => endHere(openBefore)}><div class="main"><div class="title">Adet bitti</div><div class="sub">${dShortK(openBefore.start)} başlayan adet</div></div></button>`}
        ${sel > today && m.lastN !== null && sel > m.lastN + 10 && html`<button class="row tap" id="cyc-next" onClick=${setNext}><div class="main"><div class="title">Sonraki adet bu gün başlar</div><div class="sub">Tahmini bu güne kaydır (düzensizlik için)</div></div></button>`}
        ${sel > today && m.lastN === null && html`<div class="row muted">Önce geçmiş bir adet başlangıcı gir.</div>`}`}
    </div>`}

    <div style=${{ marginTop: '10px' }}><button class="btn primary block" id="cyc-add" onClick=${() => Nav.push(PeriodEditor, {})}>+ Adet ekle (başlangıç ve bitiş tarihi)</button></div>

    <div class="section-h">İstatistik</div>
    ${m.lastN === null ? html`<${Empty} title="Henüz adet kaydı yok">Takvimde adetin başladığı güne dokunup "Adet başladı" de. Kayıt yokken döngü ${m.st.len} gün sayılır.<//>` : html`
    <div class="tiles two" id="cyc-stats">
      <${Tile} k="Ortalama döngü" v=${html`${m.avgLen} gün ${!m.lens.length ? html`<small class="muted">varsayılan</small>` : ''}`} />
      <${Tile} k="Ortalama adet süresi" v=${html`${m.avgDur} gün ${!m.durs.length ? html`<small class="muted">varsayılan</small>` : ''}`} />
      <${Tile} k="En kısa döngü" v=${m.lensAll.length ? Math.min(...m.lensAll) + ' gün' : '–'} />
      <${Tile} k="En uzun döngü" v=${m.lensAll.length ? Math.max(...m.lensAll) + ' gün' : '–'} />
      <${Tile} k="Sonraki adet" v=${nextK ? html`${dShortK(nextK)} <small class="muted">${untilText(kDate(nextK))}</small>` : '–'} />
      <${Tile} k="Tahmini yumurtlama" v=${ovuK ? dShortK(ovuK) : '–'} />
      <${Tile} k="Bugün gebelik riski" v=${todayRisk || '–'} />
      <${Tile} k="Kayıtlı döngü" v=${m.lensAll.length + ' döngü'} />
    </div>
    ${m.override && html`<div class="group" style=${{ marginTop: '10px' }}><div class="row"><div class="main"><div class="title">Sonraki adeti elle ${dShortK(kd(m.override))} yaptın</div><div class="sub">Hesaplanan: ${dShortK(kd(m.lastN + m.avgLen))}</div></div>
      <button class="linkbtn" id="cyc-reset" onClick=${() => Cycle.setSettings({ next: null })}>Sıfırla</button></div></div>`}
    ${m.irregular && html`<p class="note">Döngü düzensiz (son döngüler ${m.minLen}–${m.maxLen} gün). Bu yüzden riskli günler daha geniş gösterilir.</p>`}
    <p class="note">Takvim yöntemi kesin değildir; risk hiçbir gün sıfır sayılmaz. Yumurtlama sonraki adetten yaklaşık 14 gün önce kabul edilir.</p>`}

    <div class="section-h">Kayıt azken kullanılacak</div>
    <div class="group">
      <div class="field"><label for="cyc-len">Döngü uzunluğu</label><div class="ctl"><${NumInput} id="cyc-len" value=${m.st.len} onChange=${(v) => v >= 15 && v <= 60 && Cycle.setSettings({ len: Math.round(v) })} /><span class="unit">gün</span></div></div>
      <div class="field"><label for="cyc-dur">Adet süresi</label><div class="ctl"><${NumInput} id="cyc-dur" value=${m.st.dur} onChange=${(v) => v >= 1 && v <= 15 && Cycle.setSettings({ dur: Math.round(v) })} /><span class="unit">gün</span></div></div>
    </div>

    ${history.length > 0 && html`<div class="section-h"><span>Geçmiş adetler <small class="muted">dokun: düzenle</small></span><span class="right muted">${history.length}</span></div>
      <div class="group" id="cyc-hist">${history.map((p) => {
        const i = m.ps.indexOf(p), nx = m.ps[i + 1];
        const len = nx ? dn(nx.start) - dn(p.start) : null;
        return html`<button class="row tap" onClick=${() => Nav.push(PeriodEditor, { id: p.id })}>
          <span class="badge sm" style=${{ '--c': '#dc2626' }}>🩸</span>
          <div class="main"><div class="title">${dLongK(p.start)}${p.end ? ' – ' + dShortK(p.end) : ''}</div>
          <div class="sub">${[p.end ? dn(p.end) - dn(p.start) + 1 + ' gün sürdü' : 'Bitişi girilmedi', len ? 'döngü ' + len + ' gün' : 'şu anki döngü'].join(' · ')}</div></div>
          <span class="chev"><${Icon} name="right" size=${18} /></span></button>`;
      })}</div>`}
  <//>`;
}

/** Arşiv › Cinsel'in başındaki giriş satırı. */
function CycleEntry() {
  useStore();
  const m = Cycle.model();
  return html`<div class="group" style=${{ marginTop: '12px' }}><button class="row tap" id="cyc-open" onClick=${() => Nav.push(CycleScreen)}>
    <span class="badge sm" style=${{ '--c': '#e11d48' }}>🌸</span>
    <div class="main"><div class="title">Eşimin adet döngüsü</div>
    <div class="sub">${m.nextN !== null ? 'Sonraki adet ' + dShortK(kd(m.nextN)) + ' · bugün risk: ' + (Cycle.info(dnOf(Date.now()), m).risk || '–') : 'Takvim, ortalama döngü, gebelik riski'}</div></div>
    <span class="chev"><${Icon} name="right" size=${18} /></span></button></div>`;
}

/** Bir adet: başlangıç ve bitiş tarihi (süre her seferinde farklı olabilir). */
function PeriodEditor({ id }) {
  useStore();
  const ex = id ? Store.get('cycles', id) : null;
  const [st, setSt] = useState(ex ? ex.start : dayKey(new Date()));
  const [en, setEn] = useState(ex ? ex.end || '' : '');
  const bad = !st || (en && en < st) || st > dayKey(new Date());
  const len = st && en && en >= st ? dn(en) - dn(st) + 1 : null;
  const save = () => {
    if (bad) return;
    Store.save('cycles', { ...(ex || {}), start: st, end: en || null });
    if (!ex) { const s = Cycle.settings(); if (s.next) Cycle.setSettings({ next: null }); }
    Nav.pop(); toast('Kaydedildi');
  };
  const del = () => askConfirm('Bu adet kaydı silinsin mi?', 'Sil', () => { Nav.pop(); Store.remove('cycles', id); toast('Silindi'); });
  return html`<${Sheet} title=${ex ? 'Adeti düzenle' : 'Adet ekle'} left=${html`<${Back} />`} right=${html`<button class="linkbtn" id="per-save" disabled=${bad} onClick=${save}>Kaydet</button>`}>
    <div class="group" style=${{ marginTop: '12px' }}>
      <div class="field"><label for="per-start">Başlangıç</label><div class="ctl"><input class="in" type="date" id="per-start" value=${st} max=${dayKey(new Date())} onChange=${(e) => setSt(e.target.value)} /></div></div>
      <div class="field"><label for="per-end">Bitiş</label><div class="ctl"><input class="in" type="date" id="per-end" value=${en} min=${st} onChange=${(e) => setEn(e.target.value)} /></div></div>
      ${en && html`<div class="field"><span class="lbl"></span><div class="ctl"><button class="linkbtn" id="per-noend" onClick=${() => setEn('')}>Henüz bitmedi</button></div></div>`}
    </div>
    <p class="note" id="per-len">${en && en < st ? 'Bitiş, başlangıçtan önce olamaz.' : st > dayKey(new Date()) ? 'Başlangıç ileri bir tarih olamaz; tahmini kaydırmak için takvimde güne dokun.' : len ? len + ' gün sürdü.' : 'Bitişi bilmiyorsan boş bırak; sonra eklersin. Süre her adette farklı olabilir.'}</p>
    <button class="btn primary block" onClick=${save} disabled=${bad}>Kaydet</button>
    ${ex && html`<div style=${{ marginTop: '10px' }}><button class="btn block danger" id="per-del" onClick=${del}>Bu adet kaydını sil</button></div>`}
  <//>`;
}

/* v0.81 (Ahmet): Arşiv › Eğitim.
   1) Okul geçmişim: ilkokul, lise, üniversite, dershane, dil kursu… ders ders değil, dönem olarak (yıl).
      Ayrı 'schools' koleksiyonu: { level, name, city, from, to, status, dept, grade, prep, lang, langLevel, cert, note }.
      Akış'a, takvime, haritaya DÜŞMEZ.
   2) Kurslar ve eğitimler: Eğitim türü kayıtları (ders ders), EduStats. */

const SCHOOL_LEVELS = [['Anaokulu', '🧸'], ['İlkokul', '🎒'], ['Ortaokul', '📘'], ['Lise', '🏫'], ['Önlisans', '🎓'], ['Lisans', '🎓'], ['Yüksek lisans', '🎓'], ['Doktora', '🎓'], ['Dershane', '📝'], ['Dil kursu', '🗣️'], ['Kurs', '📚']];
const SCHOOL_EMOJI = Object.fromEntries(SCHOOL_LEVELS);
const SCHOOL_ORDER = Object.fromEntries(SCHOOL_LEVELS.map((x, i) => [x[0], i]));
const SCHOOL_REAL = new Set(['Anaokulu', 'İlkokul', 'Ortaokul', 'Lise', 'Önlisans', 'Lisans', 'Yüksek lisans', 'Doktora']);
const SCHOOL_UNI = new Set(['Önlisans', 'Lisans', 'Yüksek lisans', 'Doktora']);
const PREP_EXAMS = ['KPSS', 'YKS', 'LGS', 'ALES', 'YDS', 'DGS'];
const LANGS = ['İngilizce', 'Almanca', 'Arapça', 'Fransızca', 'İspanyolca', 'Rusça'];
const LANG_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const SCHOOL_STATUS = { done: 'Bitti', quit: 'Yarıda bıraktım', ongoing: 'Devam ediyor' };
const schoolStatusLabel = (s) => (s.status === 'done' && SCHOOL_REAL.has(s.level) ? 'Mezun oldum' : SCHOOL_STATUS[s.status] || '');

const Schools = {
  list() {
    return Store.list('schools').filter((s) => s.level || s.name).sort((a, b) => ((a.from || 9999) - (b.from || 9999)) || ((SCHOOL_ORDER[a.level] ?? 99) - (SCHOOL_ORDER[b.level] ?? 99)));
  },
  years(s) { return s.from ? s.from + '–' + (s.status === 'ongoing' || !s.to ? (s.status === 'ongoing' ? '…' : '?') : s.to) : (s.to ? '?–' + s.to : 'yıl yok'); },
  /** Seviyeye göre bilgi satırı (bölüm, hazırlık, dil…) */
  info(s) {
    return [s.dept, s.prep && s.prep + ' hazırlık', s.lang && [s.lang, s.langLevel].filter(Boolean).join(' '), s.grade && 'Not: ' + s.grade, s.cert === 'Var' && '📜 Sertifika'].filter(Boolean).join(' · ');
  },
};

function SchoolHistory() {
  useStore();
  const l = Schools.list();
  const add = () => Nav.push(SchoolEditor, {});
  const yrs = l.filter((s) => SCHOOL_REAL.has(s.level) && s.from).reduce((t, s) => t + Math.max(0, (s.status === 'ongoing' || !s.to ? new Date().getFullYear() : s.to) - s.from), 0);
  return html`<div id="sch-hist">
    <div class="section-h"><span>Eğitim hayatım</span>${l.length > 0 && html`<span class="right muted">${yrs ? yrs + ' yıl okul' : l.length + ' kayıt'}</span>`}</div>
    ${l.length ? html`<div class="group sch-line" id="sch-list">${l.map((s) => html`<button class="row tap sch-row" data-lv=${s.level} onClick=${() => Nav.push(SchoolEditor, { id: s.id })}>
        <div class="sch-yr num">${Schools.years(s)}</div>
        <span class="badge sm" style=${{ '--c': SCHOOL_UNI.has(s.level) ? '#7c3aed' : SCHOOL_REAL.has(s.level) ? '#2563eb' : '#0d9488' }}>${SCHOOL_EMOJI[s.level] || '🎓'}</span>
        <div class="main"><div class="title">${s.level || 'Eğitim'}${s.name ? ' · ' + s.name : ''}</div>
          <div class="sub">${[s.city, Schools.info(s), schoolStatusLabel(s)].filter(Boolean).join(' · ')}</div></div>
        <span class="chev"><${Icon} name="right" size=${18} /></span></button>`)}</div>`
    : html`<p class="note">İlkokuldan bugüne okullarını, dershaneyi ve dil kursunu buraya ekle. Ders ders değil, yıl olarak girilir; Akış'a ve takvime düşmez.</p>`}
    <button class="btn block" id="sch-add" style=${{ marginTop: '8px' }} onClick=${add}>+ Okul / dershane / kurs ekle</button>
  </div>`;
}

function SchoolEditor({ id }) {
  useStore();
  const ex = id ? Store.get('schools', id) : null;
  const [v, setV] = useState(() => ex ? { ...ex } : { level: '', status: 'done' });
  const set = (k, x) => setV((o) => ({ ...o, [k]: x }));
  const lv = v.level;
  const nowY = new Date().getFullYear();
  const yr = (x) => { const n = parseInt(x, 10); return n > 1900 && n <= nowY + 10 ? n : null; };
  const bad = !lv || (v.from && v.to && v.to < v.from);
  const save = () => {
    if (bad) return;
    const o = { ...v, name: (v.name || '').trim(), city: (v.city || '').trim(), from: yr(v.from), to: v.status === 'ongoing' ? null : yr(v.to) };
    if (!SCHOOL_REAL.has(lv) || !(lv === 'Lise' || SCHOOL_UNI.has(lv))) delete o.dept;
    if (lv !== 'Dershane') delete o.prep;
    if (lv !== 'Dil kursu') { delete o.lang; delete o.langLevel; }
    if (!(lv === 'Dil kursu' || lv === 'Kurs')) delete o.cert;
    Store.save('schools', o); Nav.pop(); toast('Kaydedildi');
  };
  const del = () => askConfirm('Bu kayıt silinsin mi?', 'Sil', () => { Nav.pop(); Store.remove('schools', id); toast('Silindi'); });
  const seen = (k) => [...new Set(Store.list('schools').map((s) => (s[k] || '').trim()).filter(Boolean))];
  const txt = (k, label, ph, sugg) => html`<div class="field"><label for=${'sch-' + k}>${label}</label><div class="ctl">
    <input class="in" id=${'sch-' + k} list=${sugg ? 'sch-' + k + '-dl' : null} value=${v[k] || ''} placeholder=${ph || ''} autocomplete="off" onInput=${(e) => set(k, e.target.value)} />
    ${sugg && html`<datalist id=${'sch-' + k + '-dl'}>${[...new Set([...sugg, ...seen(k)])].map((o) => html`<option value=${o} />`)}</datalist>`}</div></div>`;
  const nm = SCHOOL_REAL.has(lv) ? 'Okul adı' : lv === 'Dershane' ? 'Dershane adı' : 'Kurs adı';
  return html`<${Sheet} title=${ex ? 'Düzenle' : 'Okul / dönem ekle'} left=${html`<${Back} />`} right=${html`<button class="linkbtn" id="sch-save" disabled=${bad} onClick=${save}>Kaydet</button>`}>
    <div class="section-h">Kademe</div>
    <div class="chips" id="sch-level" style=${{ flexWrap: 'wrap' }}>${SCHOOL_LEVELS.map(([l, e]) => html`<button type="button" class=${'chip' + (lv === l ? ' on' : '')} onClick=${() => set('level', l)}>${e} ${l}</button>`)}</div>
    ${lv && html`<div class="group" style=${{ marginTop: '12px' }}>
      ${txt('name', nm, lv === 'Dershane' ? 'ör. … Dershanesi' : '')}
      ${txt('city', 'Şehir', '', seen('city'))}
      ${(lv === 'Lise' || SCHOOL_UNI.has(lv)) && txt('dept', lv === 'Lise' ? 'Alan / bölüm' : 'Bölüm', lv === 'Lise' ? 'ör. Sayısal' : '')}
      ${lv === 'Dershane' && txt('prep', 'Hangi sınava hazırlık', '', PREP_EXAMS)}
      ${lv === 'Dil kursu' && txt('lang', 'Dil', '', LANGS)}
      ${lv === 'Dil kursu' && html`<div class="field"><label for="sch-langLevel">Seviye</label><div class="ctl"><select class="in" id="sch-langLevel" value=${v.langLevel || ''} onChange=${(e) => set('langLevel', e.target.value || null)}>
        <option value="">Seçilmedi</option>${LANG_LEVELS.map((o) => html`<option value=${o}>${o}</option>`)}</select></div></div>`}
      <div class="field"><label for="sch-from">Başlangıç yılı</label><div class="ctl"><input class="in num" id="sch-from" inputmode="numeric" placeholder="ör. 2003" value=${v.from || ''} onInput=${(e) => set('from', e.target.value)} /></div></div>
      ${v.status !== 'ongoing' && html`<div class="field"><label for="sch-to">Bitiş yılı</label><div class="ctl"><input class="in num" id="sch-to" inputmode="numeric" placeholder="ör. 2008" value=${v.to || ''} onInput=${(e) => set('to', e.target.value)} /></div></div>`}
      <div class="field" style=${{ display: 'block' }}><span class="lbl">Durum</span><div style=${{ marginTop: '6px' }} id="sch-status"><${Seg} value=${v.status || ''} options=${Object.entries(SCHOOL_STATUS).map(([k, l]) => [k, k === 'done' && SCHOOL_REAL.has(lv) ? 'Mezun' : l])} onChange=${(x) => set('status', x)} /></div></div>
      ${SCHOOL_REAL.has(lv) && lv !== 'Anaokulu' && txt('grade', 'Mezuniyet notu', SCHOOL_UNI.has(lv) ? 'ör. 3,12 / 4' : 'ör. 85,40')}
      ${(lv === 'Dil kursu' || lv === 'Kurs') && html`<div class="field"><span class="lbl">Sertifika</span><div class="ctl" id="sch-cert"><${Seg} value=${v.cert || ''} options=${[['Var', 'Var'], ['Yok', 'Yok']]} onChange=${(x) => set('cert', x === v.cert ? null : x)} /></div></div>`}
      ${txt('note', 'Not', '')}
    </div>
    ${v.from && v.to && yr(v.to) && yr(v.from) && yr(v.to) < yr(v.from) && html`<p class="note">Bitiş yılı başlangıçtan önce olamaz.</p>`}
    <p class="note">Yalnız yıl girilir; Akış'a ve takvime düşmez. Yılı bilmiyorsan boş bırakabilirsin.</p>
    <button class="btn primary block" onClick=${save} disabled=${bad}>Kaydet</button>
    ${ex && html`<div style=${{ marginTop: '10px' }}><button class="btn block danger" id="sch-del" onClick=${del}>Bu kaydı sil</button></div>`}`}
  <//>`;
}

// ---------- Kurslar ve eğitimler (Eğitim kayıtları, ders ders) ----------
const eduKey = (a) => (((a.values && a.values.name) || '').trim() || 'Adsız eğitim').toLocaleLowerCase(TR);
function eduCourses() {
  const all = Store.list('activities').filter((a) => a.typeId === 'education' && !a.approx && a.start <= Date.now()).sort((a, b) => b.start - a.start);
  const m = new Map();
  for (const a of all) {
    const k = eduKey(a); let c = m.get(k);
    if (!c) { c = { key: k, name: ((a.values || {}).name || '').trim() || 'Adsız eğitim', lessons: [], v: {} }; m.set(k, c); }
    c.lessons.push(a);
    for (const f of ['inst', 'kind', 'mode', 'platform', 'cert', 'eduStart', 'eduEnd']) if (c.v[f] == null && a.values && a.values[f] != null && a.values[f] !== '') c.v[f] = a.values[f];
  }
  const today = new Date().setHours(0, 0, 0, 0);
  const out = [...m.values()].map((c) => {
    const last = c.lessons[0], first = c.lessons[c.lessons.length - 1];
    const mins = c.lessons.reduce((t, a) => t + (Q.duration(a) || 0), 0), cost = c.lessons.reduce((t, a) => t + actSpent(a), 0);
    const start = c.v.eduStart || first.start, end = c.v.eduEnd || null;
    const ongoing = end ? end >= today : Date.now() - last.start < 30 * 86400e3;
    return { ...c, last, first, mins, cost, start, end: end || (ongoing ? null : last.start), ongoing, cert: c.v.cert === 'Sertifikalı' };
  });
  return { all, courses: out.sort((a, b) => (b.ongoing - a.ongoing) || b.last.start - a.last.start) };
}

function EduChart({ all }) {
  const [unit, setUnit] = useState('month');
  const [what, setWhat] = useState('hours');
  const [off, setOff] = useState(0);
  const first = all.reduce((m, a) => Math.min(m, a.start), Infinity);
  const nowY = new Date().getFullYear();
  let bks, label;
  if (unit === 'week') {
    const s0 = startOfWeek(new Date());
    bks = []; for (let i = 11; i >= 0; i--) { const s = addDays(s0, -7 * i); bks.push({ s: s.getTime(), e: addDays(s, 7).getTime(), label: s.getDate() + ' ' + MONTHS_SHORT[s.getMonth()], long: F.shortDate(s) + ' haftası' }); }
    label = 'Son 12 hafta';
  } else if (unit === 'month') { const p = period('year', off); bks = buckets('year', p); label = p.label; }
  else { const y0 = Math.min(nowY - 4, isFinite(first) ? new Date(first).getFullYear() : nowY); bks = []; for (let y = y0; y <= nowY; y++) bks.push({ s: new Date(y, 0, 1).getTime(), e: new Date(y + 1, 0, 1).getTime(), label: String(y), long: String(y) }); label = 'Yıllara göre'; }
  const data = fill(bks, all, (a) => a.start, what === 'hours' ? (a) => (Q.duration(a) || 0) : () => 1);
  const fmt = what === 'hours' ? (m) => (m ? F.dur(m) : '0') : (x) => x + ' ders';
  const p = period('year', off);
  return html`<div class="section-h">${{ week: 'Haftalık', month: 'Aylık', year: 'Yıllık' }[unit]} ${what === 'hours' ? 'ders saati' : 'ders sayısı'}</div>
    <div class="chips" id="edu-what">${[['hours', 'Ders saati'], ['count', 'Ders sayısı']].map(([k, l]) => html`<button class=${'chip' + (what === k ? ' on' : '')} onClick=${() => setWhat(k)}>${l}</button>`)}</div>
    <div class="chips" id="edu-units" style=${{ marginTop: '6px' }}>${[['week', 'Haftalık'], ['month', 'Aylık'], ['year', 'Yıllık']].map(([k, l]) => html`<button class=${'chip' + (unit === k ? ' on' : '')} onClick=${() => { setUnit(k); setOff(0); }}>${l}</button>`)}</div>
    ${unit === 'month' && html`<div class="cal-h" style=${{ margin: '8px 0 0' }}>
      <button class="iconbtn" aria-label="Önceki yıl" disabled=${!(first < p.s)} onClick=${() => setOff(off - 1)}><${Icon} name="back" size=${16} /></button>
      <h2 style=${{ fontSize: '16px' }}>${p.label}</h2>
      <button class="iconbtn" aria-label="Sonraki yıl" disabled=${off >= 0} onClick=${() => setOff(off + 1)}><${Icon} name="right" size=${16} /></button></div>`}
    <div id="edu-chart"><${BarChart} data=${data} fmt=${fmt} label=${label + ' · ' + (what === 'hours' ? 'ders saati' : 'ders sayısı')} /></div>`;
}

function EduCourseRow({ c }) {
  const dates = F.shortDate(c.start) + ' – ' + (c.ongoing ? 'devam ediyor' : F.shortDate(c.end));
  return html`<button class="row tap edu-course" onClick=${() => Nav.push(EduCourseSheet, { k: c.key })}>
    <span class="badge sm" style=${{ '--c': c.ongoing ? '#16a34a' : '#64748b' }}>${c.cert ? '📜' : '🎓'}</span>
    <div class="main"><div class="title">${c.name}</div>
      <div class="sub">${[c.v.kind, c.v.inst, c.v.mode === 'Online' ? 'Online' + (c.v.platform ? ' (' + c.v.platform + ')' : '') : c.v.mode].filter(Boolean).join(' · ')}</div>
      <div class="sub">${dates} · ${c.lessons.length} ders${c.mins ? ' · ' + fmtHours(c.mins) : ''}${c.cost ? ' · ' + F.money(c.cost) : ''}</div></div>
    <span class=${'tag' + (c.ongoing ? ' plan' : '')}>${c.ongoing ? 'Devam ediyor' : 'Bitti'}</span></button>`;
}

function EduCourseSheet({ k }) {
  useStore();
  const c = eduCourses().courses.find((x) => x.key === k);
  if (!c) return html`<${Sheet} title="Eğitim" left=${html`<${Back} />`}><${Empty} title="Kayıt kalmadı" /><//>`;
  return html`<${Sheet} title=${'🎓 ' + c.name} left=${html`<${Back} />`}>
    <div class="tiles" style=${{ marginTop: '12px' }} id="edu-c-tiles">
      <${Tile} k="Ders" v=${c.lessons.length} /><${Tile} k="Toplam süre" v=${c.mins ? fmtHours(c.mins) : '–'} /><${Tile} k="Harcama" v=${c.cost ? F.money(c.cost) : '–'} cls=${c.cost ? 'expense' : ''} />
    </div>
    <div class="group" style=${{ marginTop: '10px' }}>
      ${[['Eğitim türü', c.v.kind], ['Kurum', c.v.inst], ['Şekil', c.v.mode], ['Platform', c.v.platform], ['Başlangıç', F.shortDate(c.start)], ['Bitiş', c.ongoing ? 'Devam ediyor' : F.shortDate(c.end)], ['Sertifika', c.v.cert]].filter((x) => x[1]).map(([l, x]) => html`<div class="field"><span class="lbl">${l}</span><div class="ctl">${x}</div></div>`)}
    </div>
    <div class="section-h"><span>Dersler</span><span class="right muted">en son en üstte</span></div>
    <div class="group" id="edu-c-lessons">${c.lessons.map((a) => html`<${ActivityRow} a=${a} showDate=${true} />`)}</div>
  <//>`;
}

function EduStats() {
  useStore();
  const [showAll, setShowAll] = useState(false);
  const { all, courses } = eduCourses();
  const schoolCerts = Schools.list().filter((s) => s.cert === 'Var');
  if (!all.length) return schoolCerts.length ? html`<${EduCerts} courses=${[]} schools=${schoolCerts} />` : null;
  const yr = new Date().getFullYear(), y0 = new Date(yr, 0, 1).getTime();
  const mins = all.reduce((t, a) => t + (Q.duration(a) || 0), 0);
  const yCourses = courses.filter((c) => c.lessons.some((a) => a.start >= y0)).length;
  const certs = courses.filter((c) => c.cert);
  return html`<div id="edu-stats">
    <div class="section-h">Kurslar ve eğitimler</div>
    <div class="tiles">
      <${Tile} k="Farklı eğitim" v=${courses.length} />
      <${Tile} k="Toplam ders" v=${all.length} />
      <${Tile} k="Toplam süre" v=${mins ? fmtHours(mins) : '–'} />
    </div>
    <div class="tiles two" style=${{ marginTop: '8px' }}>
      <${Tile} k=${yr + ' eğitim'} v=${yCourses} />
      <${Tile} k="Sertifika" v=${certs.length + schoolCerts.length} />
    </div>
    <div class="section-h"><span>Eğitimlerim</span><span class="right muted">${courses.filter((c) => c.ongoing).length} devam ediyor</span></div>
    <div class="group" id="edu-courses">${(showAll ? courses : courses.slice(0, 10)).map((c) => html`<${EduCourseRow} c=${c} />`)}</div>
    ${courses.length > 10 && !showAll && html`<button class="btn" style=${{ width: '100%', marginTop: '8px' }} onClick=${() => setShowAll(true)}>Hepsini göster (${courses.length})</button>`}
    <${EduCerts} courses=${certs} schools=${schoolCerts} />
    <${EduChart} all=${all} />
  </div>`;
}

function EduCerts({ courses, schools }) {
  if (!courses.length && !schools.length) return null;
  return html`<div class="section-h">📜 Sertifikalarım</div>
    <div class="group" id="edu-certs">
      ${courses.map((c) => html`<button class="row tap" onClick=${() => Nav.push(EduCourseSheet, { k: c.key })}><span class="badge sm" style=${{ '--c': '#ca8a04' }}>📜</span>
        <div class="main"><div class="title">${c.name}</div><div class="sub">${[c.v.inst, c.ongoing ? 'devam ediyor' : F.shortDate(c.end)].filter(Boolean).join(' · ')}</div></div></button>`)}
      ${schools.map((s) => html`<button class="row tap" onClick=${() => Nav.push(SchoolEditor, { id: s.id })}><span class="badge sm" style=${{ '--c': '#ca8a04' }}>📜</span>
        <div class="main"><div class="title">${s.name || s.level}</div><div class="sub">${[s.level, s.lang, s.city, s.to || (s.status === 'ongoing' ? 'devam ediyor' : '')].filter(Boolean).join(' · ')}</div></div></button>`)}
    </div>`;
}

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

// v0.47.5 (Ahmet): hazır havalimanları; uçuşta kodla (ESB, OGU, SAW, IST) ya da adla seçilir, seçilince mekân olarak kaydedilir.
const AIRPORTS = [['IST', 'İstanbul Havalimanı', 'İstanbul', 41.2753, 28.7519], ['SAW', 'Sabiha Gökçen Havalimanı', 'İstanbul', 40.8986, 29.3092],
  ['ESB', 'Esenboğa Havalimanı', 'Ankara', 40.1281, 32.9951], ['OGU', 'Ordu-Giresun Havalimanı', 'Ordu', 40.9661, 38.0800],
  ['ADB', 'İzmir Adnan Menderes Havalimanı', 'İzmir', 38.2924, 27.1570], ['AYT', 'Antalya Havalimanı', 'Antalya', 36.8987, 30.8005],
  ['TZX', 'Trabzon Havalimanı', 'Trabzon', 40.9951, 39.7897], ['SZF', 'Samsun Çarşamba Havalimanı', 'Samsun', 41.2545, 36.5671],
  ['RZV', 'Rize-Artvin Havalimanı', 'Rize', 41.1797, 40.8542], ['DLM', 'Dalaman Havalimanı', 'Muğla', 36.7131, 28.7925],
  ['BJV', 'Milas-Bodrum Havalimanı', 'Muğla', 37.2506, 27.6643], ['GZP', 'Gazipaşa-Alanya Havalimanı', 'Antalya', 36.2992, 32.3006],
  ['COV', 'Çukurova Havalimanı', 'Mersin', 36.8876, 35.0597], ['GZT', 'Gaziantep Havalimanı', 'Gaziantep', 36.9472, 37.4787],
  ['ASR', 'Kayseri Erkilet Havalimanı', 'Kayseri', 38.7704, 35.4954], ['NAV', 'Kapadokya Havalimanı', 'Nevşehir', 38.7719, 34.5345],
  ['KYA', 'Konya Havalimanı', 'Konya', 37.9790, 32.5619], ['DIY', 'Diyarbakır Havalimanı', 'Diyarbakır', 37.8939, 40.2010],
  ['ERZ', 'Erzurum Havalimanı', 'Erzurum', 39.9565, 41.1702], ['VAN', 'Van Ferit Melen Havalimanı', 'Van', 38.4682, 43.3323],
  ['MLX', 'Malatya Havalimanı', 'Malatya', 38.4353, 38.0910], ['EZS', 'Elazığ Havalimanı', 'Elazığ', 38.6069, 39.2914],
  ['HTY', 'Hatay Havalimanı', 'Hatay', 36.3628, 36.2822], ['KSY', 'Kars Harakani Havalimanı', 'Kars', 40.5622, 43.1150],
  ['EDO', 'Balıkesir Koca Seyit Havalimanı', 'Balıkesir', 39.5546, 27.0138],
  ['CDG', 'Paris Charles de Gaulle Havalimanı', 'Paris', 49.0097, 2.5479, 'FR']];
// v0.47.6 (Ahmet): otobüste kalkış/varış otogarı. Hazır birkaç büyük otogar (kod yok); başkası bir kez haritadan seçilince listede kalır.
const BUS_STATIONS = [[null, 'AŞTİ (Ankara Otogarı)', 'Ankara', 39.9187, 32.8107], [null, 'Esenler Otogarı', 'İstanbul', 41.0392, 28.8938],
  [null, 'Alibeyköy Otogarı', 'İstanbul', 41.0716, 28.9466], [null, 'İzmir Otogarı', 'İzmir', 38.4396, 27.2121]];
// v0.47.8: tren garları (yaklaşık konum; yanlışsa Mekânlarım'dan düzeltilir).
const TRAIN_STATIONS = [[null, 'Ankara YHT Garı', 'Ankara', 39.9360, 32.8430], [null, 'Söğütlüçeşme Garı', 'İstanbul', 40.9930, 29.0370],
  [null, 'Pendik Garı', 'İstanbul', 40.8776, 29.2340], [null, 'Eskişehir Garı', 'Eskişehir', 39.7770, 30.5160]];
// v0.47.9: iskeleler (yaklaşık konum; yanlışsa Mekânlarım'dan düzeltilir).
const PIERS = [[null, 'Yenikapı İskelesi', 'İstanbul', 41.0035, 28.9530], [null, 'Kabataş İskelesi', 'İstanbul', 41.0330, 28.9940],
  [null, 'Kadıköy İskelesi', 'İstanbul', 40.9920, 29.0230], [null, 'Eminönü İskelesi', 'İstanbul', 41.0170, 28.9740],
  [null, 'Bostancı İskelesi', 'İstanbul', 40.9520, 29.0950], [null, 'Yalova İskelesi', 'Yalova', 40.6560, 29.2750],
  [null, 'Mudanya İskelesi', 'Bursa', 40.3760, 28.8830]];
const HUB = { sea: { list: PIERS, kind: 'İskele', ph: 'İskele adı ya da il' }, train: { list: TRAIN_STATIONS, kind: 'Tren garı', ph: 'Gar adı ya da il' }, air: { list: AIRPORTS, kind: 'Havalimanı', ph: 'Kod ya da ad (ESB, SAW…)' }, bus: { list: BUS_STATIONS, kind: 'Otogar', ph: 'Otogar adı ya da il' } };
const apLabel = (a) => (a[0] ? `${a[1]} (${a[0]})` : a[1]);
/** Hazır havalimanını mekân olarak bulur ya da kaydeder; mekân kimliğini döndürür. */
function hubSaved(a) { const re = a[0] && new RegExp('\\(' + a[0] + '\\)'); return Store.list('places').find((p) => (re ? re.test(p.name || '') : p.name === a[1])); }
function airportPlace(code, hub = HUB.air) {
  const a = hub.list.find((x) => (x[0] || x[1]) === code); if (!a) return null;
  const have = hubSaved(a);
  if (have) return have.id;
  return Store.save('places', { name: apLabel(a), kind: hub.kind, emoji: null, kindEmoji: null, osm: null, city: a[2], country: a[5] || 'TR', lat: a[3], lon: a[4], exact: true, pending: false, lastUsed: Date.now(), createdAt: Date.now() });
}
/** Havalimanı seçimi: kod ya da ad yaz, listeden seç; listede yoksa haritadan. */
function AirportInput({ f, value, onChange }) {
  const id = 'f-' + f.id, p = Store.get('places', value), hub = HUB[f.hub || 'air'];
  const [q, setQ] = useState(null), [open, setOpen] = useState(false);
  const shown = q !== null ? q : p ? p.name : '';
  const nq = (q || '').trim().toLocaleLowerCase(TR);
  const saved = Store.list('places').filter((x) => x.kind === hub.kind && !hub.list.some((a) => hubSaved(a) === x));
  const opts = [...hub.list.map((a) => ({ code: a[0], key: a[0] || a[1], label: apLabel(a), sub: a[2] })), ...saved.map((x) => ({ pid: x.id, label: x.name, sub: x.city || '' }))];
  const list = !nq ? opts : opts.filter((o) => (o.code || '').toLocaleLowerCase(TR).startsWith(nq)).concat(opts.filter((o) => !(o.code || '').toLocaleLowerCase(TR).startsWith(nq) && (o.label + ' ' + o.sub).toLocaleLowerCase(TR).includes(nq)));
  const pick = (o) => { onChange(o.key ? airportPlace(o.key, hub) : o.pid); setQ(null); setOpen(false); const el = document.getElementById(id); if (el) el.blur(); };
  const commit = () => { const code = (q || '').trim().toLocaleUpperCase('en'); if (hub.list.some((a) => a[0] === code)) pick({ key: code }); else { setQ(null); setOpen(false); } };
  return html`<div class="field"><label for=${id}>${f.name}</label><div class="ctl">
      <input class="in" id=${id} value=${shown} placeholder=${hub.ph} autocomplete="off" autocapitalize=${f.hub ? 'words' : 'characters'}
        onFocus=${() => { setQ(''); setOpen(true); }} onBlur=${() => setTimeout(commit, 150)} onKeyDown=${(e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } }}
        onInput=${(e) => { setQ(e.target.value); setOpen(true); }} />
      <button class="linkbtn" id=${id + '-map'} title="Haritadan seç" onPointerDown=${(e) => e.preventDefault()} onClick=${() => Nav.push(PlacePicker, { value, onPick: onChange })}>🗺️</button></div></div>
    ${open && list.length > 0 && html`<div class="sugg" id=${id + '-list'}>${list.slice(0, 12).map((o) => html`<button class="row tap" onPointerDown=${(e) => e.preventDefault()} onMouseDown=${(e) => e.preventDefault()}
      onClick=${() => pick(o)}><span class="main">${o.code ? html`<b>${o.code}</b> ` : ''}${o.code ? o.label.replace(' (' + o.code + ')', '') : o.label} <span class="muted small">${o.sub}</span></span></button>`)}</div>`}`;
}

/** v0.47.4 (Ahmet): seyahatte kuş uçuşu km. Uçakta havalimanları arası; diğerlerinde yazılan il merkezleri arası. */
function cityByName(t) {
  const n = String(t || '').trim().toLocaleLowerCase(TR); if (!n) return null;
  const all = window.LZ_CITIES || [];
  return all.find((c) => c[0].toLocaleLowerCase(TR) === n) || all.find((c) => n.startsWith(c[0].toLocaleLowerCase(TR) + ' ')) || null;
}
function tripKm(v, route) {
  v = v || {};
  const h = TRIP_HUBS[v.by];
  // v0.47.7: otobüste yola oturan rotanın km'si (kuş uçuşu değil); rota yoksa km yok.
  if (h && h[3]) { const m = tripMove(v), ok = route && routeFits(route, m) && route.km; if (ok) return { km: Math.round(route.km), how: h[3] === 'road' ? 'yol rotası' : 'çizdiğin rota', road: true }; if (h[3] === 'road') return null; }
  if (h) {
    const a = Store.get('places', v[h[0]]), b = Store.get('places', v[h[1]]);
    if (hasLoc(a) && hasLoc(b) && a.id !== b.id) return { km: Math.round(distKm(a, b)), how: h[2] + ' arası' };
  }
  const a = cityByName(v.from), b = cityByName(v.to);
  if (a && b && a !== b) return { km: Math.round(distKm({ lat: a[2], lon: a[3] }, { lat: b[2], lon: b[3] })), how: 'il merkezleri arası' };
  return null;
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
  const visits = Q.activities().filter((a) => a.placeId === pid && !Q.hiddenIn(a, 'map'));
  const spent = visits.reduce((s, a) => s + (a.cost && !a.cost.income ? a.cost.amount : 0), 0);
  return { visits, spent };
}

/* Mekân türleri: ad + varsayılan emoji. Emoji isteğe bağlı olarak değiştirilebilir. */
const PLACE_KINDS = [['Ev', '🏠'], ['Arkadaş / akraba evi', '🏡'], ['İş', '💼'], ['Okul', '🏫'], ['Restoran', '🍽️'], ['Kafe', '☕'], ['Bar', '🍺'], ['Market', '🛒'],
  ['AVM', '🛍️'], ['Mağaza', '🏬'], ['Berber / kuaför', '💈'], ['Halısaha', '🥅'], ['Basketbol sahası', '🏀'], ['Spor salonu', '🏋️'], ['Stadyum', '🏟️'], ['Sinema', '🎬'], ['Tiyatro', '🎭'],
  ['Konser salonu', '🎵'], ['Hastane', '🏥'], ['Eczane', '💊'], ['Park', '🌳'], ['Plaj', '🏖️'], ['Cami', '🕌'], ['Müze', '🏛️'], ['Otel', '🏨'],
  ['Havalimanı', '✈️'], ['Otogar', '🚏'], ['Tren garı', '🚉'], ['İskele', '⛴️'], ['İstasyon / durak', '🚉'], ['İskele', '⛴️'], ['Benzinlik', '⛽'], ['Banka', '🏦'], ['Diğer', '📍']];
/** Konumu girilmiş mi? Acele kaydedilen (yalnız adı olan) mekânlarda konum yoktur. */
const hasLoc = (p) => !!p && typeof p.lat === 'number' && typeof p.lon === 'number';
/** Bilgisi eksik mekân: yalnızca adla kaydedilmiş, konumu/türü sonra girilecek. */
const placeIncomplete = (p) => !!p && (!hasLoc(p) || p.pending);
/** Hazır türler + Ahmet'in kendi eklediği türler (mekânlardan toplanır; emojisi place.kindEmoji). */
function allKinds() {
  const out = [...PLACE_KINDS], have = new Set(PLACE_KINDS.map((x) => x[0]));
  for (const p of Store.list('places')) if (p.kind && !have.has(p.kind)) { have.add(p.kind); out.splice(out.length - 1, 0, [p.kind, p.kindEmoji || p.emoji || '📍']); }
  return out;
}
const kindEmoji = (k) => {
  if (!k) return null;
  const h = PLACE_KINDS.find((x) => x[0] === k); if (h) return h[1];
  const p = Store.list('places').find((x) => x.kind === k && (x.kindEmoji || x.emoji));
  return p ? p.kindEmoji || p.emoji : null;
};
/** Ev: Ayarlar › Ev'de seçilen mekân (meta/prefs.homeId). Silinmişse null. */
const homeId = () => { const m = Store.get('meta', 'prefs'), id = m && m.homeId; return id && Store.get('places', id) ? id : null; };
const setHome = (id) => Store.save('meta', { ...(Store.get('meta', 'prefs') || {}), id: 'prefs', homeId: id || null });
/** Kaydın zaman çizelgesindeki mekânı: kendi mekânı, yoksa türü "evde yapılır" ise (atHome; homeIf: ör. tıraşta Evde) Ev.
   Ulaşım kayıtlarının mekânı yoktur (iki mekân arası). */
function actPlaceId(a) {
  if (a.placeId) return a.placeId;
  const t = Store.get('types', a.typeId);
  if (!t || t.transport || !t.atHome) return null;
  if (t.homeIf && !(a.values && a.values[t.homeIf[0]] === t.homeIf[1])) return null;
  return homeId();
}
/** v0.53: Mekânın bulunduğu üst mekân (LC Waikiki → Forum AVM, kafe → havalimanı, eczane → hastane).
   En üstteki mekânın id'sini döndürür; üstü yoksa kendisi. */
function placeRootId(id) {
  let p = Store.get('places', id), n = 0;
  while (p && p.inId && n++ < 6) { const q = Store.get('places', p.inId); if (!q || q.id === id) break; p = q; }
  return p ? p.id : id;
}
const placeParent = (p) => (p && p.inId ? Store.get('places', p.inId) || null : null);
/** Mekânın kendi emojisi (elle girilen ya da türünden); yoksa null. */
const placeEmoji = (p) => (p && (p.emoji || kindEmoji(p.kind))) || null;
// OpenStreetMap etiketinden mekân türü tahmini.
const OSM_KIND = { restaurant: 'Restoran', fast_food: 'Restoran', food_court: 'Restoran', cafe: 'Kafe', bar: 'Bar', pub: 'Bar', supermarket: 'Market', convenience: 'Market', greengrocer: 'Market',
  mall: 'AVM', department_store: 'AVM', hairdresser: 'Berber / kuaför', barber: 'Berber / kuaför', pitch: 'Halısaha', fitness_centre: 'Spor salonu', sports_centre: 'Spor salonu',
  stadium: 'Stadyum', cinema: 'Sinema', theatre: 'Tiyatro', arts_centre: 'Tiyatro', concert_hall: 'Konser salonu', hospital: 'Hastane', clinic: 'Hastane', doctors: 'Hastane',
  pharmacy: 'Eczane', park: 'Park', garden: 'Park', beach: 'Plaj', beach_resort: 'Plaj', place_of_worship: 'Cami', mosque: 'Cami', museum: 'Müze', hotel: 'Otel', hostel: 'Otel', motel: 'Otel',
  aerodrome: 'Havalimanı', airport: 'Havalimanı', station: 'İstasyon / durak', bus_station: 'İstasyon / durak', halt: 'İstasyon / durak', stop: 'İstasyon / durak', platform: 'İstasyon / durak', tram_stop: 'İstasyon / durak',
  ferry_terminal: 'İskele', pier: 'İskele', fuel: 'Benzinlik', bank: 'Banka', school: 'Okul', university: 'Okul', college: 'Okul', kindergarten: 'Okul', house: 'Ev', apartments: 'Ev', residential: 'Ev' };
function osmKind(key, val) { return OSM_KIND[val] || (key === 'shop' ? 'Mağaza' : key === 'amenity' && /school/.test(val || '') ? 'Okul' : ''); }

/** Photon (OpenStreetMap) mekân araması. near: { lat, lon } yakındakileri öne alır. */
const PHOTON = 'https://photon.komoot.io/api/';
async function photonSearch(q, near) {
  const u = PHOTON + '?limit=6&q=' + encodeURIComponent(q) + (near ? `&lat=${near.lat.toFixed(3)}&lon=${near.lon.toFixed(3)}` : '');
  const r = await fetch(u); if (!r.ok) throw new Error('photon ' + r.status);
  const j = await r.json(), seen = new Set();
  return (j.features || []).map((f) => {
    const p = f.properties || {}, [lon, lat] = (f.geometry && f.geometry.coordinates) || [];
    const name = p.name || [p.street, p.housenumber].filter(Boolean).join(' ') || p.city || '';
    const cc = (p.countrycode || '').toUpperCase();
    const city = cc === 'TR' ? (TR_CITY.has(p.state) ? p.state : TR_CITY.has(p.city) ? p.city : nearestCity(lat, lon)) : (p.city || p.county || p.state || '');
    const sub = [p.street, p.district || p.locality, p.city !== city ? p.city : null, city, cc && cc !== 'TR' ? countryName(cc) : null].filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).join(', ');
    return { id: (p.osm_type || '') + p.osm_id, name, lat: +(+lat).toFixed(5), lon: +(+lon).toFixed(5), city, country: cc || null, kind: osmKind(p.osm_key, p.osm_value), sub };
  }).filter((x) => x.name && isFinite(x.lat) && isFinite(x.lon) && !seen.has(x.id) && seen.add(x.id));
}
/** Yazdıkça (3+ harf) gecikmeli OSM önerisi. */
function useOsmSuggest(q, near, on = true) {
  const [st, setSt] = useState({ q: '', res: [], loading: false, err: false });
  useEffect(() => {
    const t = (q || '').trim();
    if (!on || t.length < 3) { setSt({ q: t, res: [], loading: false, err: false }); return; }
    let dead = false;
    setSt((x) => ({ ...x, loading: true }));
    const h = setTimeout(() => photonSearch(t, near).then((res) => { if (!dead) setSt({ q: t, res, loading: false, err: false }); })
      .catch(() => { if (!dead) setSt({ q: t, res: [], loading: false, err: true }); }), 350);
    return () => { dead = true; clearTimeout(h); };
  }, [q, on, near && near.lat, near && near.lon]);
  return st;
}
function OsmList({ st, onPick }) {
  if (st.loading && !st.res.length) return html`<div class="small muted" style=${{ padding: '8px 4px' }}>Haritada aranıyor…</div>`;
  if (st.err) return html`<div class="small muted" style=${{ padding: '8px 4px' }}>Haritadan öneri alınamadı (internet yok olabilir). Elle ekleyebilirsin.</div>`;
  if (!st.res.length) return st.q.length >= 3 ? html`<div class="small muted" style=${{ padding: '8px 4px' }}>Haritada bulunamadı. Elle ekleyip yerini haritaya dokunarak işaretle.</div>` : null;
  return html`<div class="group osm-sugg">${st.res.map((r) => html`<button class="row tap" onClick=${() => onPick(r)}>
    <span class="badge sm" style=${{ '--c': '#2563eb' }}>${kindEmoji(r.kind) || '📍'}</span>
    <div class="main"><div class="title">${r.name}</div><div class="sub">${[r.kind, r.sub].filter(Boolean).join(' · ')}</div></div></button>`)}</div>`;
}

function PlacePicker({ value, onPick }) {
  useStore();
  const [q, setQ] = useState('');
  const places = Q.places().filter((p) => !q || (p.name + ' ' + (p.city || '')).toLocaleLowerCase(TR).includes(q.toLocaleLowerCase(TR)));
  const pick = (id) => { onPick(id); Nav.pop(); };
  const recent = Q.places()[0];
  const osm = useOsmSuggest(q, recent ? { lat: recent.lat, lon: recent.lon } : null);
  const fromOsm = (r) => Nav.push(PlaceEditor, { initialName: r.name, initialOsm: r, onSaved: (id) => { Nav.pop(); pick(id); } });
  return html`<${Sheet} title="Mekân seç" left=${html`<${Back} />`}>
    <div class="group"><div class="field"><span class="muted"><${Icon} name="search" size=${18} /></span>
      <input class="in" id="place-q" style=${{ textAlign: 'left' }} placeholder="Kayıtlı mekânlarda ara" value=${q} onInput=${(e) => setQ(e.target.value)} /></div></div>
    <div style=${{ marginTop: '12px' }}>
      <button class="btn primary block" onClick=${() => Nav.push(PlaceEditor, { initialName: q, onSaved: (id) => { Nav.pop(); pick(id); } })}>+ Yeni mekân ekle${q ? `: “${q}”` : ''}</button>
      ${q.trim() && html`<button class="btn block" id="place-quick" style=${{ marginTop: '8px' }} onClick=${() => {
        const id = Store.save('places', { name: q.trim(), pending: true, city: '', lastUsed: Date.now(), createdAt: Date.now() });
        toast('Mekân adıyla kaydedildi, bilgilerini sonra Mekânlarım\'dan girersin'); pick(id);
      }}>⚡ Sadece adıyla kaydet (bilgileri sonra)</button>`}
    </div>
    ${places.length > 0 ? html`
      <div class="section-h">Mekânlarım</div>
      <div class="group">${places.map((p) => {
        const n = placeStats(p.id).visits.length;
        return html`<button class="row tap" onClick=${() => pick(p.id)}>
          <span class="badge sm" style=${{ '--c': '#c2413a' }}>${placeEmoji(p) || '📍'}</span>
          <div class="main"><div class="title">${p.name}</div><div class="sub">${[placeIncomplete(p) ? '⚠️ bilgisi eksik' : null, p.kind, p.city, n ? n + ' ziyaret' : 'henüz ziyaret yok'].filter(Boolean).join(' · ')}</div></div>
          ${p.id === value && html`<span class="income" style=${{ fontWeight: 800 }}>✓</span>`}
        </button>`;
      })}</div>` : !q && html`<${Empty} title="Henüz kayıtlı mekân yok">Halısaha, berber, sinema gibi sık gittiğin yerleri bir kere ekle, sonra tek dokunuşla seç.<//>`}
    ${q.trim().length >= 3 && html`<div class="section-h">Haritada bulunanlar <span class="right muted">OpenStreetMap</span></div>
      <${OsmList} st=${osm} onPick=${fromOsm} />`}
  <//>`;
}

function PlaceEditor({ id, initialName = '', initialPt = null, initialOsm = null, onSaved }) {
  const existing = Store.get('places', id);
  const [name, setName] = useState(existing ? existing.name : initialName);
  const [kind, setKind] = useState(existing ? existing.kind || '' : (initialOsm && initialOsm.kind) || '');
  const [emoji, setEmoji] = useState(existing ? existing.emoji || '' : '');
  const [osmId, setOsmId] = useState(existing ? existing.osm || null : initialOsm ? initialOsm.id : null);
  // Öneri listesi: yeni mekânda ad yazılırken; bir öneri seçilince ad değişene dek kapanır.
  const [suggOn, setSuggOn] = useState((!existing || placeIncomplete(existing)) && !initialOsm);
  // Ahmet Ankara'da yaşıyor: yeni mekân Ankara seçili gelir (değiştirilebilir).
  const [city, setCity] = useState(existing && existing.city ? existing.city : 'Ankara');
  const [newKind, setNewKind] = useState(false);
  const [abroad, setAbroad] = useState(!!(existing && existing.country && existing.country !== 'TR'));
  const [ctry, setCtry] = useState(existing && existing.country && existing.country !== 'TR' ? existing.country : '');
  const [pt, setPt] = useState(existing && existing.exact ? { lat: existing.lat, lon: existing.lon } : null);
  const [paste, setPaste] = useState('');
  const [inId, setInId] = useState(existing ? existing.inId || null : null);
  const [showPaste, setShowPaste] = useState(false);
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
    if (initialOsm && !existing) applyOsm(initialOsm);
    // Bilgisi eksik mekân açılınca adıyla haritada aranır.
    if (existing && placeIncomplete(existing)) setSuggOn(true);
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
    if (pt) map.setView([pt.lat, pt.lon], Math.max(map.getZoom(), 12), { animate: false });
    else if (cityRow) map.setView([cityRow[2], cityRow[3]], 9);
  }, [city, pt && pt.lat, pt && pt.lon]);

  /** Türkiye içindeyse ili, dışındaysa ülkeyi bulur; yurt dışında şehir adı elle yazılır. */
  function pickPoint(p, fly) {
    setPt(p);
    // v0.55.2: kıyıdaki noktalar (Beşiktaş, Kadıköy) kaba sınırda denize düşüp 'Yurt dışı' oluyordu; en yakın ülke TR ise Türkiye sayılır.
    const c = inTurkey(p.lat, p.lon) ? 'TR' : countryAt(p.lat, p.lon);
    if (c === 'TR') { setAbroad(false); setCtry(''); setCity(nearestCity(p.lat, p.lon)); }
    else { if (!abroad) setCity(''); setAbroad(true); setCtry(c); }
    if (fly && mapRef.current) mapRef.current.setView([p.lat, p.lon], 13);
  }

  const center = cityRow ? { lat: cityRow[2], lon: cityRow[3] } : null;
  const osm = useOsmSuggest(name, pt || center, suggOn);
  /** OSM önerisi seçildi: ad, konum, il/ülke ve tür otomatik dolar. */
  function applyOsm(r) {
    setName(r.name); setOsmId(r.id); setSuggOn(false);
    if (r.kind && !kind) setKind(r.kind);
    const p = { lat: r.lat, lon: r.lon };
    setPt(p);
    if (r.country === 'TR' || (!r.country && (inTurkey(p.lat, p.lon) || countryAt(p.lat, p.lon) === 'TR'))) { setAbroad(false); setCtry(''); setCity(r.city || nearestCity(p.lat, p.lon)); }
    else { setAbroad(true); setCtry(r.country || countryAt(p.lat, p.lon)); setCity(r.city || ''); }
    if (mapRef.current) mapRef.current.setView([p.lat, p.lon], 16, { animate: false });
  }

  function applyPaste(v) {
    setPaste(v);
    if (!v.trim()) { setPasteErr(''); return; }
    const c = parseCoords(v);
    if (c) { pickPoint(c, true); setPasteErr(''); }
    else setPasteErr(/goo\.gl|maps\.app/.test(v) ? 'Kısa linkten konum okunamıyor. Google Haritalar\'da yere basılı tut, üstte çıkan koordinatı kopyalayıp buraya yapıştır.' : 'Bu metinde koordinat bulunamadı.');
  }

  function save() {
    const par = inId && Store.get('places', inId);
    // v0.53: Kendi yeri işaretlenmediyse konumu bulunduğu yerden (AVM) gelir.
    const base = pt || (par && hasLoc(par) ? { lat: par.lat, lon: par.lon } : null) || (!abroad && cityRow ? { lat: cityRow[2], lon: cityRow[3] } : { lat: 41.0082, lon: 28.9784 });
    const pid = Store.save('places', { ...(existing || {}), id: existing ? existing.id : undefined, name: name.trim(), kind: kind.trim() || null, emoji: emoji.trim() || null, kindEmoji: kind.trim() && !PLACE_KINDS.some((x) => x[0] === kind.trim()) ? (emoji.trim() || kindEmoji(kind.trim()) || null) : null, osm: osmId || null, city: par && !pt ? par.city || city.trim() : city.trim(), country: par && !pt ? par.country || 'TR' : abroad ? (ctry || countryAt(base.lat, base.lon)) : 'TR', lat: base.lat, lon: base.lon, exact: !!pt || !!(par && par.exact), inId: par ? par.id : null, pending: false, lastUsed: Date.now(), createdAt: existing ? existing.createdAt : Date.now() });
    toast('Mekân kaydedildi');
    if (onSaved) onSaved(pid); else Nav.pop();
  }

  return html`<${Sheet} title=${existing ? 'Mekânı düzenle' : 'Yeni mekân'} left=${html`<${Back} />`}
      right=${html`<button class="linkbtn" disabled=${!name.trim() || (abroad && !inId && (!city.trim() || !pt))} onClick=${save}>Kaydet</button>`}>
    <div class="group">
      <div class="field"><label for="pl-name">Ad</label><div class="ctl"><input class="in" id="pl-name" placeholder="ör. Yıldız Halısaha" autocomplete="off" value=${name} onInput=${(e) => { setName(e.target.value); setSuggOn(true); setOsmId(null); }} /></div></div>
    </div>
    ${suggOn && name.trim().length >= 3 && html`<div class="section-h">Haritada bulunanlar <span class="right muted">dokun, konumu otomatik gelsin</span></div><${OsmList} st=${osm} onPick=${applyOsm} />`}
    <div class="group" style=${{ marginTop: '10px' }}>
      <div class="field"><label for="pl-kind">Tür</label><div class="ctl">
        ${newKind ? html`<input class="in" id="pl-kind-new" placeholder="Yeni tür adı, ör. Kuran kursu" value=${kind} onInput=${(e) => setKind(e.target.value)} />
            <button class="linkbtn small" onClick=${() => { setNewKind(false); setKind(''); }}>Listeden seç</button>`
          : html`<select class="in" id="pl-kind" value=${kind} onChange=${(e) => { if (e.target.value === '__new') { setNewKind(true); setKind(''); } else setKind(e.target.value); }}>
          <option value="">Seçilmedi</option>${allKinds().map(([k, em]) => html`<option value=${k}>${em} ${k}</option>`)}<option value="__new">+ Yeni tür ekle…</option></select>`}</div></div>
      <div class="field"><label for="pl-emoji">Emoji</label><div class="ctl">
        <input class="in" id="pl-emoji" style=${{ width: '70px', fontSize: '20px', textAlign: 'center' }} maxlength="8" placeholder=${kindEmoji(kind.trim()) || '📍'} value=${emoji} onInput=${(e) => setEmoji(e.target.value)} />
        <span class="muted small">isteğe bağlı</span></div></div>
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
    <div class="group" style=${{ marginTop: '10px' }}>
      <div class="field"><label for="pl-in">Bulunduğu yer</label><div class="ctl">
        <select class="in" id="pl-in" value=${inId || ''} onChange=${(e) => setInId(e.target.value || null)}>
          <option value="">Yok (ayrı bir yer)</option>
          ${Q.places().filter((q) => !existing || (q.id !== existing.id && placeRootId(q.id) !== existing.id)).map((q) => html`<option value=${q.id}>${placeEmoji(q) || '📍'} ${q.name}</option>`)}</select></div></div>
    </div>
    <p class="note">AVM'deki dükkân, havalimanındaki kafe ya da hastanedeki eczane gibi. Seçersen orada bulunurken burada yaptığın kayıt çakışma sayılmaz, Akış'ta onun kutusunda görünür; yerini işaretlemezsen konumu oradan alınır.</p>
    <div class="section-h">Haritadaki yeri <span class="right muted">${pt ? 'işaretlendi' : inId && Store.get('places', inId) ? Store.get('places', inId).name + ' konumu kullanılacak' : abroad ? 'işaretlenmedi' : 'il merkezi kullanılacak'}</span></div>
    <div class="map small" ref=${ref}></div>
    <p class="note">Haritada bulunamadıysa tam yerini haritaya dokunarak işaretle. İnternet haritası açılamazsa sadece kıyı ve sınırlar görünür; yerini yine dokunarak işaretleyebilirsin.</p>
    ${!showPaste ? html`<div style=${{ marginTop: '8px' }}><button class="linkbtn small" id="pl-paste-open" onClick=${() => setShowPaste(true)}>Koordinat ya da Google Haritalar linki yapıştır (isteğe bağlı)</button></div>` : html`<div class="group" style=${{ marginTop: '10px' }}><div class="field stack">
      <label for="pl-paste">Google Haritalar koordinatı veya linki</label>
      <input class="in" id="pl-paste" placeholder="41.0082, 28.9784" value=${paste} onInput=${(e) => applyPaste(e.target.value)} />
      ${pasteErr && html`<div class="small expense">${pasteErr}</div>`}
    </div></div>`}
    ${pt && html`<div style=${{ marginTop: '10px' }}><button class="btn small" onClick=${() => setPt(null)}>İşareti kaldır</button></div>`}
    <div style=${{ marginTop: '20px' }}><button class="btn primary block" disabled=${!name.trim() || (abroad && !inId && (!city.trim() || !pt))} onClick=${save}>Kaydet</button></div>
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
    <div class="hero" style=${{ marginBottom: '12px' }}><${Badge} emoji=${placeEmoji(p) || (top ? top.emoji : '📍')} color=${top ? top.color : '#c2413a'} size="lg" />
      <div><h2>${p.name}</h2><div class="muted">${placeParent(p) ? html`<span id="pl-parent">🏬 ${placeParent(p).name} içinde · </span>` : ''}${p.kind ? p.kind + ' · ' : ''}${hasLoc(p) ? html`${p.city}${placeCountry(p) !== 'TR' ? ', ' + countryName(placeCountry(p)) : ''}${p.exact ? '' : ' (il merkezi)'}` : 'Konumu girilmedi'}</div></div></div>
    ${placeIncomplete(p) && html`<div class="group" id="pl-incomplete"><button class="row tap" onClick=${() => Nav.push(PlaceEditor, { id })}><span class="badge sm" style=${{ '--c': '#ca8a04' }}>⚠️</span>
      <div class="main"><div class="title">Bilgisi eksik</div><div class="sub">Türünü, emojisini ve haritadaki yerini girmek için dokun</div></div><span class="chev"><${Icon} name="right" size=${18} /></span></button></div>`}
    ${hasLoc(p) && html`<${MiniMap} lat=${p.lat} lon=${p.lon} emoji=${placeEmoji(p) || (top ? top.emoji : '📍')} color=${top ? top.color : '#c2413a'} />`}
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

/* Ulaşım rotaları. Araba / taksi / bisiklet: OSRM ile yola oturur (kendiliğinden), Ahmet noktaları sürükleyerek değiştirebilir.
   Toplu taşıma, yaya, vapur, uçak: yola hizalanmaz; parmakla serbestçe çizilir (yoksa düz çizgi).
   Kayıt: activity.route = { mode: 'road'|'free', ends: [nereden, nereye], via: [[lat,lon]], line: 'kodlu çizgi', km, edited } */
const ROAD_PROFILE = { Araba: 'car', Taksi: 'car', Bisiklet: 'bike' };
// v0.47.7: road=true → aracı ne olursa olsun yola oturur (şehirlerarası otobüs, otogardan otogara).
const routeModeOf = (by, road) => (road || ROAD_PROFILE[by] ? 'road' : 'free');

/** Google kodlu çizgi (polyline, 5 basamak): uzun rotalar az yer kaplasın. */
function encodeLine(pts) {
  let out = '', pLat = 0, pLon = 0;
  const enc = (v) => { v = v < 0 ? ~(v << 1) : v << 1; let s = ''; while (v >= 0x20) { s += String.fromCharCode((0x20 | (v & 0x1f)) + 63); v >>= 5; } return s + String.fromCharCode(v + 63); };
  for (const [la, lo] of pts) { const a = Math.round(la * 1e5), b = Math.round(lo * 1e5); out += enc(a - pLat) + enc(b - pLon); pLat = a; pLon = b; }
  return out;
}
function decodeLine(str) {
  const pts = []; let i = 0, la = 0, lo = 0;
  const dec = () => { let r = 0, sh = 0, b; do { b = str.charCodeAt(i++) - 63; r |= (b & 0x1f) << sh; sh += 5; } while (b >= 0x20 && i <= str.length); return r & 1 ? ~(r >> 1) : r >> 1; };
  while (str && i < str.length) { la += dec(); lo += dec(); pts.push([la / 1e5, lo / 1e5]); }
  return pts;
}
function lineKm(pts) { let k = 0; for (let i = 1; i < pts.length; i++) k += distKm({ lat: pts[i - 1][0], lon: pts[i - 1][1] }, { lat: pts[i][0], lon: pts[i][1] }); return k; }

const OSRM = { car: ['https://routing.openstreetmap.de/routed-car/route/v1/driving/', 'https://router.project-osrm.org/route/v1/driving/'],
  bike: ['https://routing.openstreetmap.de/routed-bike/route/v1/driving/'] };
/** pts: [[lat,lon], …] (başlangıç, ara noktalar, varış) → { line: [[lat,lon]], km } */
async function osrmRoute(profile, pts) {
  const coords = pts.map(([la, lo]) => lo.toFixed(5) + ',' + la.toFixed(5)).join(';');
  let last;
  for (const base of OSRM[profile] || OSRM.car) {
    try {
      const r = await fetch(base + coords + '?overview=full&geometries=polyline&steps=false');
      if (!r.ok) throw new Error('osrm ' + r.status);
      const j = await r.json();
      if (j.code !== 'Ok' || !j.routes || !j.routes[0]) throw new Error('osrm ' + j.code);
      return { line: decodeLine(j.routes[0].geometry), km: j.routes[0].distance / 1000 };
    } catch (e) { last = e; }
  }
  throw last || new Error('osrm');
}

/** v0.47.10: seyahatte aynı iki nokta arasında daha önce elle çizilen rota (ters yönse çevrilir); yoksa null. */
function rememberedRoute(a, b) {
  const list = Store.list('activities').filter((x) => x.route && x.route.mode === 'free' && x.route.line && x.route.ends).sort((x, y) => (y.start || 0) - (x.start || 0));
  const same = list.find((x) => x.route.ends[0] === a && x.route.ends[1] === b);
  if (same) return { ...same.route };
  const rev = list.find((x) => x.route.ends[0] === b && x.route.ends[1] === a);
  return rev ? { ...rev.route, ends: [a, b], line: encodeLine(decodeLine(rev.route.line).reverse()) } : null;
}
/** Kayıtlı rota bu nereden/nereye ve araçla hâlâ geçerli mi? */
function routeFits(route, v) {
  return !!(route && v && route.ends && route.ends[0] === v.from && route.ends[1] === v.to && route.mode === routeModeOf(v.by, v.road));
}
/** Haritada çizilecek noktalar: geçerli rota varsa onun çizgisi, yoksa düz çizgi. */
function routePts(a, from, to) {
  const r = a && a.route;
  if (r && r.line && routeFits(r, moveOf(a) || a.values)) { const p = decodeLine(r.line); if (p.length > 1) return p; }
  return from && to ? [[from.lat, from.lon], [to.lat, to.lon]] : [];
}
const ptsOf = (p) => [p.lat, p.lon];

/** Düzenleyici/ayrıntıda küçük, dokunulmaz rota haritası. */
function RouteMini({ pts, color, dash }) {
  const ref = useRef(null);
  const sig = pts.length + ':' + (pts[0] || []).join() + ':' + (pts[pts.length - 1] || []).join() + ':' + (pts[pts.length >> 1] || []).join();
  useEffect(() => {
    const map = baseMap(ref.current, { dragging: false, scrollWheelZoom: false, doubleClickZoom: false, touchZoom: false, boxZoom: false, keyboard: false });
    if (pts.length > 1) {
      L.polyline(pts, { className: 'lz-route-casing', weight: 8, interactive: false }).addTo(map);
      L.polyline(pts, { color: color || '#2563eb', weight: 5, dashArray: dash || null, lineCap: 'round', interactive: false }).addTo(map);
      L.marker(pts[0], { interactive: false, icon: endIcon('A') }).addTo(map);
      L.marker(pts[pts.length - 1], { interactive: false, icon: endIcon('B') }).addTo(map);
      map.fitBounds(L.latLngBounds(pts), { padding: [24, 24], maxZoom: 16, animate: false });
    }
    setTimeout(() => { if (map._container && map._mapPane) { map.invalidateSize(); if (pts.length > 1) map.fitBounds(L.latLngBounds(pts), { padding: [24, 24], maxZoom: 16, animate: false }); } }, 250);
    return () => map.remove();
  }, [sig, color]);
  return html`<div class="map mini route-mini" ref=${ref}></div>`;
}
const endIcon = (t) => L.divIcon({ className: '', iconSize: [24, 24], iconAnchor: [12, 12], html: `<div class="rend">${t}</div>` });
const viaIcon = () => L.divIcon({ className: '', iconSize: [26, 26], iconAnchor: [13, 13], html: '<div class="rvia"></div>' });

/** Aktivite düzenleyicideki "Rota" bölümü. Araç rotası nereden/nereye seçilince kendiliğinden yola oturur;
   Ahmet değiştirmedikçe öyle kalır. */
function RouteSection({ values, route, onRoute }) {
  const from = locPlace(values.from), to = locPlace(values.to);
  const mode = routeModeOf(values.by, values.road), veh = vehicleOf(values.by);
  const [st, setSt] = useState('');
  const fits = routeFits(route, values);
  useEffect(() => {
    if (!from || !to || from.id === to.id) { if (route && !fits) onRoute(null); return; }
    if (fits) return;
    if (mode !== 'road') { onRoute(values.draw ? rememberedRoute(from.id, to.id) : null); return; }
    let dead = false;
    setSt('loading');
    osrmRoute(ROAD_PROFILE[values.by] || 'car', [ptsOf(from), ptsOf(to)])
      .then((r) => { if (!dead) { setSt(''); onRoute({ mode: 'road', ends: [from.id, to.id], via: [], line: encodeLine(r.line), km: Math.round(r.km * 10) / 10, edited: false }); } })
      .catch(() => { if (!dead) { setSt('err'); onRoute(null); } });
    return () => { dead = true; };
  }, [values.from, values.to, values.by, from && from.lat, from && from.lon, to && to.lat, to && to.lon]);
  if (!from || !to) return html`<div class="section-h">Rota</div><p class="note" id="route-hint">Nereden ve nereye seçince (ikisinin de haritada yeri girilmişse) rota haritada görünür.</p>`;
  if (from.id === to.id) return null;
  const pts = fits && route.line ? decodeLine(route.line) : [ptsOf(from), ptsOf(to)];
  const label = st === 'loading' ? 'Yola oturtuluyor…' : fits
    ? (route.mode === 'road' ? (route.edited ? 'Yola oturan rota (değiştirdin)' : 'Yola oturan rota') : 'Elle çizilen rota') + ' · ' + kmText(route.km || lineKm(pts))
    : mode === 'road' ? (st === 'err' ? 'Rota bulunamadı (internet yok olabilir), düz çizgi' : 'Düz çizgi') : 'Düz çizgi · istersen parmağınla çiz';
  return html`<div class="section-h">Rota <span class="right muted" id="route-label">${label}</span></div>
    <${RouteMini} pts=${pts} color=${veh ? veh[2] : null} dash=${veh ? veh[3] : null} />
    <div style=${{ marginTop: '8px' }}><button class="btn block" id="route-edit" onClick=${() => Nav.push(RouteEditor, { values, route: fits ? route : null, onSave: onRoute })}>
      ${mode === 'road' ? '✋ Rotayı değiştir' : '✏️ Rotayı çiz'}</button></div>`;
}

/** Tam ekran rota düzenleyici. Yol modu: haritaya veya çizgiye dokun → ara nokta, sürükle → rota yeniden yola oturur, noktaya dokun → kalkar.
   Serbest mod: "Çiz" açıkken parmakla çiz; yol dışına da çıkabilir. */
function RouteEditor({ values, route, onSave }) {
  const from = Store.get('places', values.from), to = Store.get('places', values.to);
  const mode = routeModeOf(values.by, values.road), veh = vehicleOf(values.by);
  const color = veh ? veh[2] : '#2563eb';
  const [via, setVia] = useState(() => (route && route.mode === 'road' ? route.via || [] : []));
  const [strokes, setStrokes] = useState(() => (route && route.mode === 'free' && route.line ? [decodeLine(route.line).slice(1, -1)] : []).filter((x) => x.length));
  const [line, setLine] = useState(() => (route && route.line ? decodeLine(route.line) : [ptsOf(from), ptsOf(to)]));
  const [km, setKm] = useState(route ? route.km : null);
  const [hist, setHist] = useState([]);
  const [draw, setDraw] = useState(mode === 'free');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const ref = useRef(null), mapRef = useRef(null), layRef = useRef(null), stRef = useRef({});
  stRef.current = { via, strokes, line, draw };

  const freeLine = (sk) => [ptsOf(from), ...sk.flat(), ptsOf(to)];
  async function reroute(nv) {
    setBusy(true); setErr('');
    try { const r = await osrmRoute(ROAD_PROFILE[values.by] || 'car', [ptsOf(from), ...nv, ptsOf(to)]); setLine(r.line); setKm(r.km); }
    catch (e) { setErr('Rota hesaplanamadı (internet yok olabilir).'); setLine([ptsOf(from), ...nv, ptsOf(to)]); setKm(null); }
    setBusy(false);
  }
  const pushHist = () => setHist((h) => [...h.slice(-30), { via: stRef.current.via, strokes: stRef.current.strokes }]);
  /** Yeni ara noktayı çizgi üzerindeki sırasına göre yerleştirir. */
  function addVia(p) {
    const { via: cur, line: ln } = stRef.current;
    const near = (q) => { let bi = 0, bd = Infinity; ln.forEach((x, i) => { const d = (x[0] - q[0]) ** 2 + (x[1] - q[1]) ** 2; if (d < bd) { bd = d; bi = i; } }); return bi; };
    const k = near(p), nv = [...cur];
    let at = nv.findIndex((v) => near(v) > k); if (at < 0) at = nv.length;
    nv.splice(at, 0, p);
    pushHist(); setVia(nv); reroute(nv);
  }
  function moveVia(i, p) { const nv = stRef.current.via.map((v, j) => (j === i ? p : v)); pushHist(); setVia(nv); reroute(nv); }
  function delVia(i) { const nv = stRef.current.via.filter((_, j) => j !== i); pushHist(); setVia(nv); reroute(nv); }
  function undo() {
    const h = hist[hist.length - 1]; if (!h) return;
    setHist(hist.slice(0, -1));
    if (mode === 'road') { setVia(h.via); reroute(h.via); } else { setStrokes(h.strokes); setLine(freeLine(h.strokes)); }
  }
  function reset() {
    pushHist();
    if (mode === 'road') { setVia([]); reroute([]); } else { setStrokes([]); setLine(freeLine([])); }
  }

  useEffect(() => {
    const map = baseMap(ref.current, { maxZoom: 19 });
    L.control.zoom({ position: 'topright' }).addTo(map);
    mapRef.current = map;
    map.fitBounds(L.latLngBounds(line.length > 1 ? line : [ptsOf(from), ptsOf(to)]), { padding: [40, 40], maxZoom: 16, animate: false });
    setTimeout(() => { if (map._container && map._mapPane) map.invalidateSize(); }, 250);
    if (mode === 'road') map.on('click', (e) => addVia([+e.latlng.lat.toFixed(5), +e.latlng.lng.toFixed(5)]));
    // Serbest çizim: parmak/fare ile basılı tutup sürükle.
    const el = map.getContainer();
    let cur = null;
    const ll = (ev) => { const r = el.getBoundingClientRect(); const q = map.containerPointToLatLng([ev.clientX - r.left, ev.clientY - r.top]); return [+q.lat.toFixed(5), +q.lng.toFixed(5)]; };
    const down = (ev) => { if (mode !== 'free' || !stRef.current.draw || ev.target.closest('.leaflet-control')) return; ev.preventDefault(); ev.stopPropagation(); cur = [ll(ev)]; el.setPointerCapture && el.setPointerCapture(ev.pointerId); };
    const move = (ev) => {
      if (!cur) return; ev.preventDefault();
      const p = ll(ev), a = map.latLngToContainerPoint(cur[cur.length - 1]), b = map.latLngToContainerPoint(p);
      if (a.distanceTo(b) >= 4) { cur.push(p); setLine([ptsOf(from), ...stRef.current.strokes.flat(), ...cur, ptsOf(to)]); }
    };
    const up = () => {
      if (!cur) return; const sk = cur; cur = null;
      pushHist(); const ns = [...stRef.current.strokes, sk]; setStrokes(ns); setLine(freeLine(ns));
    };
    el.addEventListener('pointerdown', down, true); el.addEventListener('pointermove', move, true);
    el.addEventListener('pointerup', up, true); el.addEventListener('pointercancel', up, true);
    return () => map.remove();
  }, []);
  useEffect(() => {
    const map = mapRef.current; if (!map) return;
    const free = mode === 'free' && draw;
    if (free) { map.dragging.disable(); map.getContainer().style.touchAction = 'none'; } else map.dragging.enable();
    map.getContainer().classList.toggle('drawing', free);
  }, [draw]);
  useEffect(() => {
    const map = mapRef.current; if (!map) return;
    if (layRef.current) layRef.current.remove();
    const g = L.layerGroup();
    L.polyline(line, { className: 'lz-route-casing', weight: 10, interactive: false }).addTo(g);
    const pl = L.polyline(line, { color, weight: 6, dashArray: veh && veh[3] || null, lineCap: 'round', className: 'route-line' }).addTo(g);
    if (mode === 'road') pl.on('click', (e) => { L.DomEvent.stop(e); addVia([+e.latlng.lat.toFixed(5), +e.latlng.lng.toFixed(5)]); });
    L.marker(ptsOf(from), { icon: endIcon('A'), interactive: false, title: from.name }).addTo(g);
    L.marker(ptsOf(to), { icon: endIcon('B'), interactive: false, title: to.name }).addTo(g);
    if (mode === 'road') via.forEach((v, i) => {
      const m = L.marker(v, { icon: viaIcon(), draggable: true, autoPan: true });
      m.on('dragend', () => { const q = m.getLatLng(); moveVia(i, [+q.lat.toFixed(5), +q.lng.toFixed(5)]); });
      m.on('click', (e) => { L.DomEvent.stop(e); delVia(i); });
      m.addTo(g);
    });
    g.addTo(map); layRef.current = g;
  }, [line, via]);

  function save() {
    const pts = mode === 'free' ? freeLine(strokes) : line;
    const k = mode === 'road' && km != null ? km : lineKm(pts);
    const changed = mode === 'road' ? via.length > 0 : strokes.length > 0;
    onSave(mode === 'free' && !changed ? null : { mode, ends: [from.id, to.id], via: mode === 'road' ? via : [], line: encodeLine(pts), km: Math.round(k * 10) / 10, edited: changed });
    Nav.pop();
  }
  const dist = mode === 'road' && km != null ? km : lineKm(line);
  return html`<${Sheet} title="Rota" left=${html`<${Back} />`} right=${html`<button class="linkbtn" id="route-save" disabled=${busy} onClick=${save}>Kaydet</button>`}>
    <div class="small muted" style=${{ marginBottom: '6px' }}><b>${from.name}</b> → <b>${to.name}</b> · ${veh ? veh[1] + ' ' + veh[0] : ''} · <span class="num" id="route-km">${busy ? 'hesaplanıyor…' : kmText(dist)}</span></div>
    <div class="map route-big" ref=${ref}></div>
    ${err && html`<div class="small expense" style=${{ marginTop: '6px' }}>${err}</div>`}
    <div class="chips" style=${{ marginTop: '10px', flexWrap: 'wrap' }}>
      ${mode === 'free' && html`<button class=${'chip' + (draw ? ' on' : '')} id="route-draw" onClick=${() => setDraw(!draw)}>${draw ? '✏️ Çiziyorsun' : '✋ Haritayı kaydır'}</button>`}
      <button class="chip" id="route-undo" disabled=${!hist.length} onClick=${undo}>↶ Geri al</button>
      <button class="chip" id="route-reset" onClick=${reset}>${mode === 'road' ? 'En kısa yola dön' : 'Düz çizgiye dön'}</button>
    </div>
    <p class="note">${mode === 'road'
      ? 'Rota yola kendiliğinden oturur. Başka yoldan gittiysen haritada geçtiğin yere ya da çizgiye dokun: beyaz nokta çıkar, rota oradan geçer. Noktayı sürükleyip taşıyabilir, üstüne dokunup kaldırabilirsin.'
      : 'Toplu taşıma ve yürüyüş yola hizalanmaz. "Çiziyorsun" açıkken parmağınla A\'dan B\'ye gittiğin yolu çiz; yol dışına da çıkabilirsin. Haritayı kaydırmak için düğmeye dokun.'}</p>
  <//>`;
}

/* Otomatik yolculuk: iki durak arasında ulaşım kaydı yoksa araba varsayılır ve yola oturan rota gösterilir.
   Kayıt oluşturulmaz; Ahmet dokununca Ulaşım kaydı (Araba, rota hazır) açılır, aracı değiştirebilir.
   Rotalar bu cihazda önbellekte tutulur (kişisel kayıt değil, sadece çizgi). */
const AUTO_MAX_KM = 300;
const autoCache = (() => { try { return JSON.parse(localStorage.getItem('lifezone.autoroute') || '{}'); } catch (e) { return {}; } })();
const autoPending = new Set(), autoSubs = new Set();
const autoKey = (a, b) => [a.lat, a.lon, b.lat, b.lon].map((x) => (+x).toFixed(5)).join(',');
/** a→b için araba rotası: hazırsa { line, km }, değilse null (arka planda istenir). */
function autoRoute(a, b) {
  if (!hasLoc(a) || !hasLoc(b) || distKm(a, b) > AUTO_MAX_KM || distKm(a, b) < 0.05) return null;
  const k = autoKey(a, b), c = autoCache[k];
  if (c) return c.fail ? null : { line: decodeLine(c.line), km: c.km };
  if (!autoPending.has(k)) {
    autoPending.add(k);
    osrmRoute('car', [ptsOf(a), ptsOf(b)]).then((r) => { autoCache[k] = { line: encodeLine(r.line), km: Math.round(r.km * 10) / 10 }; })
      .catch(() => { /* internet yoksa düz çizgi kalır; sonra yeniden denenir */ })
      .finally(() => {
        autoPending.delete(k);
        try { const ks = Object.keys(autoCache); if (ks.length > 400) delete autoCache[ks[0]]; localStorage.setItem('lifezone.autoroute', JSON.stringify(autoCache)); } catch (e) { /* yok say */ }
        autoSubs.forEach((f) => f());
      });
  }
  return null;
}
/** Otomatik rotalar geldikçe bileşeni yeniler. */
function useAutoRoutes() {
  const [n, setN] = useState(0);
  useEffect(() => { const f = () => setN((x) => x + 1); autoSubs.add(f); return () => autoSubs.delete(f); }, []);
  return n;
}
/** Otomatik yolculuğu gerçek Ulaşım kaydına çevirmek için düzenleyiciyi açar (Araba, rota hazır). */
function openAutoTrip(prev, it) {
  const gapMin = Math.max(1, Math.round((it.start - prev.end) / 60000));
  Nav.push(ActivityEditor, { typeId: 'transport', initValues: { from: prev.place.id, to: it.place.id, by: 'Araba' }, startAt: it.start, presetDur: gapMin });
}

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
  const pp = placeParent(p);
  if (p && !inPlace) lines.push(['📍', [p.name, pp && pp.name, p.city].filter(Boolean).join(', ')]);
  else if (p && pp) lines.push(['🏬', p.name]);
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
    <span class="tl-dot">${Q.emoji(a, t)}</span>
    <span class="tl-card">
      <span class="tl-title"><b>${title}</b>${Q.planned(a) ? html` <span class="tag plan">Planlı</span>` : ''}${s !== null ? html`<span class=${'tl-cost num ' + (s < 0 ? 'expense' : 'income')}>${(s < 0 ? '−' : '+') + F.money(Math.abs(s))}</span>` : ''}</span>
      ${lines.map(([ic, txt]) => html`<span class="tl-line"><i>${ic}</i>${txt}</span>`)}
    </span>
  </button>`;
}

/** Nereden-nereye alanı olan tür (seyahat): mekân değil yolculuk sayılır. */
const fromToType = (a) => { const t = Store.get('types', a.typeId); return !!t && (t.fields || []).some((f) => /^(nereden|nereye)/i.test(f.name)); };
/** Mekân odaklı görünümde mekânı girilmemiş kayıt da bir "mekân" kutusu olur (uydurulmaz; dokununca kayıt açılır, mekân eklenir). */
const NOPLACE = { name: 'Mekân girilmemiş', emoji: '❔' };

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
    if (t.transport || moveOf(a)) { out.push({ kind: 'move', a }); continue; }
    const pid = actPlaceId(a), p = pid && Store.get('places', pid);
    const last = out[out.length - 1];
    // Gece yarısını aşan birleşme yalnız Ev'de (dün son kayıt evde, bugün ilk kayıt evde: hiç çıkmamış gibi).
    // v0.53: AVM ziyareti sürerken içindeki dükkânda yapılan, AVM kutusunun içinde görünür.
    const inside = p && p.inId && last && last.kind === 'place' && last.place.id !== p.id && placeRootId(p.id) === last.place.id && a.start <= last.end;
    if (p && last && last.kind === 'place' && (last.place.id === p.id || inside) && (p.id === homeId() || dayKey(a.start) <= dayKey(last.end))) { last.acts.push(a); last.end = Math.max(last.end, a.end || a.start); continue; }
    out.push(p ? { kind: 'place', place: p, acts: [a], start: a.start, end: a.end || a.start } : { kind: 'act', a });
  }
  for (let i = 0; i < out.length; i++) {
    const b = out[i]; if (b.kind !== 'place') continue;
    const pv = out[i - 1], nx = out[i + 1];
    if (pv && pv.kind === 'move' && (moveOf(pv.a) || {}).to === b.place.id && pv.a.end) b.start = Math.min(b.start, pv.a.end);
    if (nx && nx.kind === 'move' && (moveOf(nx.a) || {}).from === b.place.id) b.end = Math.max(b.end, nx.a.start);
  }
  return out;
}

/** Seçili günün mekân blokları. Komşu günlerin kayıtları da hesaba katılır: dünün son kaydı da bugünün ilki de
   Ev'deyse Ev kutusu "dünden" başlar (ertesi gün de evdeyse "yarına" uzar). Kutunun içinde yalnız o günün kayıtları görünür. */
function dayBlocks(acts, day) {
  const d0 = new Date(day + 'T00:00:00').getTime(), d1 = addDays(new Date(day + 'T00:00:00'), 1).getTime();
  const w0 = addDays(new Date(d0), -1).getTime(), w1 = addDays(new Date(d1), 1).getTime();
  const mine = new Set(acts.map((a) => a.id));
  const ctx = Q.feedActivities().filter((a) => mine.has(a.id) || (a.start < w1 && (a.end || a.start) >= w0));
  for (const a of acts) if (!ctx.includes(a)) ctx.push(a);
  ctx.sort((a, b) => a.start - b.start);
  return placeBlocks(ctx).map((b) => (b.kind === 'place' ? { ...b, acts: b.acts.filter((a) => mine.has(a.id)) } : b))
    .filter((b) => (b.kind === 'place' ? b.acts.length > 0 : mine.has(b.a.id)));
}

/** Mekân kutusuna dokununca: o mekâna geliş ve oradan ayrılış saati (evden kaçta çıktım gibi).
   "Ziyaret" kaydı olarak saklanır (kutuda zaten varsa o güncellenir); sonraki mekâna kadarki boşluk otomatik yol olur. */
function StayEditor({ block }) {
  const p = block.place;
  const stay = block.acts.find((a) => (Store.get('types', a.typeId) || {}).visit && !a.approx);
  const [s, setS] = useState(block.start), [e, setE] = useState(block.end > block.start ? block.end : null);
  const [err, setErr] = useState('');
  const [rate, setRate] = useState(stay && stay.values ? stay.values.placeRate || null : null);
  const others = block.acts.filter((a) => a !== stay);
  function save() {
    if (!e || e <= s) { setErr('Ayrılış saati, geliş saatinden sonra olmalı.'); return; }
    setErr('');
    const rec = stay ? { ...stay, start: s, end: e, values: { ...(stay.values || {}) } } : { typeId: 'visit', title: '', start: s, end: e, values: {}, note: '', placeId: p.id, cost: null, ticket: null, approx: null, createdAt: Date.now() };
    if (rate > 0 && placeRatable(p)) rec.values.placeRate = rate; else delete rec.values.placeRate;
    if (clashBlock(rec)) return;
    Store.save('activities', rec);
    toast('Kaydedildi'); Nav.pop();
  }
  return html`<${Sheet} title=${(placeEmoji(p) || '📍') + ' ' + p.name} right=${html`<button class="linkbtn" onClick=${save}>Kaydet</button>`}>
    <div class="section-h">Bu mekânda</div>
    <div class="group">
      <div class="field"><label for="stay-start-d">Geliş</label><div class="ctl"><${DateTimeInput} id="stay-start" value=${s} onChange=${(t) => setS(t)} /></div></div>
      <div class="field"><label for="stay-end-d">Ayrılış</label><div class="ctl"><${DateTimeInput} id="stay-end" value=${e} onChange=${(t) => setE(t)} /></div></div>
    </div>
    ${placeRatable(p) && html`<div class="group" style=${{ marginTop: '10px' }}><${PlaceRateRow} value=${rate} onChange=${setRate} /></div><${PlaceRating} place=${p} exceptId=${stay && stay.id} />`}
    ${err && html`<p class="note expense" id="stay-err">${err}</p>`}
    <p class="note">Örneğin evden kaçta çıktığını yaz. Bir sonraki mekâna kadar kalan süre yol olarak gösterilir (otomatik km + süre).</p>
    ${others.length > 0 && html`<div class="section-h">Burada yapılanlar</div>
      <div class="group">${others.map((a) => { const t = Store.get('types', a.typeId) || {}; return html`<button class="row tap" onClick=${() => Nav.push(ActivityDetail, { id: a.id })}>
        <${Badge} emoji=${Q.emoji(a, t)} color=${t.color} size="sm" /><div class="main"><div class="title">${Q.title(a)}</div><div class="sub num">${F.time(a.start)}${a.end && a.end > a.start ? '–' + F.time(a.end) : ''}</div></div><span class="chev"><${Icon} name="right" size=${18} /></span></button>`; })}</div>`}
    <div style=${{ marginTop: '20px' }}><button class="btn primary block" id="stay-save" onClick=${save}>Kaydet</button></div>
    <div style=${{ marginTop: '10px' }}><button class="btn block" id="stay-place" onClick=${() => Nav.push(PlaceSummary, { id: p.id })}>Mekân bilgileri</button></div>
    ${stay && html`<div style=${{ marginTop: '10px' }}><button class="btn block" onClick=${() => Nav.push(ActivityDetail, { id: stay.id })}>Ziyaret kaydını aç</button></div>`}
  <//>`;
}

function PlaceDay({ acts, day }) {
  return html`<div class="tl">${dayBlocks(acts, day).map((b) => {
    if (b.kind === 'act' && !fromToType(b.a)) return html`<div class="tl-place noplace" style=${{ '--c': '#6b7280' }}>
      <button class="tl-phead" onClick=${() => Nav.push(ActivityDetail, { id: b.a.id })}>
        <span class="tl-time num">${tlTime(b.a.start, b.a.end, day)}</span>
        <span class="tl-dot pdot">${NOPLACE.emoji}</span>
        <span class="tl-card pcard"><span class="tl-title"><b>${NOPLACE.name}</b></span><span class="tl-line"><i>👆</i>Mekân eklemek için dokun</span></span>
      </button>
      <div class="tl-sub"><${TlRow} a=${b.a} day=${day} inPlace=${true} /></div>
    </div>`;
    if (b.kind !== 'place') return html`<${TlRow} a=${b.a} day=${day} />`;
    const p = b.place, visits = b.acts.filter((a) => (Store.get('types', a.typeId) || {}).visit), rest = b.acts.filter((a) => !visits.includes(a));
    const t0 = Store.get('types', (rest[0] || b.acts[0]).typeId) || {};
    const pe = placeEmoji(p) || t0.emoji || '📍';
    const cost = b.acts.reduce((s, a) => s + (a.cost && !a.cost.income ? a.cost.amount : 0), 0);
    const note = visits.map((a) => a.note).filter(Boolean).join(' · ');
    const open = () => Nav.push(StayEditor, { block: b });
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
  useAutoRoutes();
  const pb = dayBlocks(acts, day), seq = [];
  // İki mekân arasında ulaşım kaydı yoksa: kesikli çizgiyle otomatik araba (haritadaki gibi; dokununca Ulaşım kaydı açılır).
  pb.forEach((b, i) => {
    seq.push(b);
    const n = pb[i + 1];
    if (b.kind === 'place' && n && n.kind === 'place' && n.place.id !== b.place.id && hasLoc(b.place) && hasLoc(n.place) && n.start > b.end) {
      const r = autoRoute(b.place, n.place), km = r ? r.km : distKm(b.place, n.place);
      if (km >= 0.05 && km <= AUTO_MAX_KM) seq.push({ kind: 'auto', prev: b, next: n, start: b.end, end: n.start, km });
    }
  });
  const bl = seq.map((b) => {
    const s0 = b.a ? b.a.start : b.start, e0 = b.a ? Math.max(b.a.end || b.a.start, b.a.start) : b.end;
    const s = Math.max(s0, d0), e = Math.min(e0, d1);
    return { b, s0, e0, s, e };
  }).filter((x) => x.e >= x.s);
  const startH = bl.length ? Math.floor((Math.min(...bl.map((x) => x.s)) - d0) / 36e5) : 7;
  const endH = Math.min(H, Math.max(startH + 2, Math.ceil((Math.max(...bl.map((x) => x.e), d0) - d0) / 36e5) + 1));
  // Çakışan kayıtlar (gerçek saatlere göre) yan yana sütunlara bölünür.
  bl.sort((p, q) => p.s - q.s || q.e - p.e);
  const clusters = []; let cl = null;
  for (const x of bl) {
    if (!cl || x.s >= cl.e) { cl = { items: [], s: x.s, e: x.e }; clusters.push(cl); }
    const ends = [];
    for (const y of cl.items) ends[y.lane] = Math.max(ends[y.lane] || 0, y.e);
    let lane = 0; while (ends[lane] !== undefined && ends[lane] > x.s) lane++;
    x.lane = lane; cl.items.push(x); cl.e = Math.max(cl.e, x.e);
  }
  for (const c of clusters) { const n = Math.max(...c.items.map((x) => x.lane + 1)); for (const x of c.items) x.n = n; }
  // Kutu içindekiler sığmıyorsa (5 dakikalık alışveriş gibi) kutu büyür, sonraki saatler aşağı kayar.
  const isVisit = (a) => (Store.get('types', a.typeId) || {}).visit;
  const need = (x) => {
    const b = x.b; if (b.kind === 'act' && !fromToType(b.a)) return 53; if (b.kind !== 'place') return DG_MIN;
    const n = b.acts.filter((a) => !isVisit(a)).length + (b.acts.some((a) => isVisit(a) && a.note) ? 1 : 0);
    return n ? 32 + 21 * n : DG_MIN;
  };
  const px = (ms) => (ms / 36e5) * DG_PX;
  const anchors = [[d0 + startH * 36e5, 0]];
  let bottom = 0;
  for (const c of clusters) {
    const [lt, ly] = anchors[anchors.length - 1];
    const y0 = Math.max(ly + px(c.s - lt), bottom + (c.s > lt ? 2 : 0));
    let cb = y0;
    for (const x of c.items) { x.top = y0 + px(x.s - c.s); x.h = Math.max(px(x.e - x.s), need(x)); cb = Math.max(cb, x.top + x.h); }
    anchors.push([c.s, y0], [c.e, Math.max(y0 + px(c.e - c.s), cb)]);
    bottom = cb;
  }
  const Y = (t) => {
    for (let i = 1; i < anchors.length; i++) {
      const [t1, y1] = anchors[i];
      if (t <= t1) { const [t0, y0] = anchors[i - 1]; return t1 > t0 ? y0 + ((t - t0) / (t1 - t0)) * (y1 - y0) : y1; }
    }
    const [lt, ly] = anchors[anchors.length - 1]; return ly + px(t - lt);
  };
  const hours = []; for (let h = startH; h <= endH; h++) hours.push(h);
  const now = Date.now(), nowTop = now >= d0 && now < d1 ? Y(now) : null;
  const totalH = Math.max(Y(d0 + endH * 36e5), bottom);
  const range = (x) => html`${x.s0 < d0 ? html`<small>dünden </small>` : ''}${F.time(x.s0)}${x.e0 > x.s0 ? '–' + F.time(x.e0) : ''}${x.e0 > d1 ? html`<small> yarına</small>` : ''}`;
  return html`<div class="dg" style=${{ height: totalH + 'px' }}>
    ${hours.map((h) => html`<div class="dg-h" style=${{ top: Y(d0 + h * 36e5) + 'px' }}><span class="num">${String(h % 24).padStart(2, '0')}:00</span></div>`)}
    <div class="dg-col">
      ${bl.map((x) => {
        const st = { top: x.top + 'px', height: x.h + 'px', left: `calc(${(x.lane / x.n) * 100}% + 1px)`, width: `calc(${100 / x.n}% - 3px)` };
        const b = x.b;
        if (b.kind === 'place') {
          const p = b.place, visits = b.acts.filter((a) => (Store.get('types', a.typeId) || {}).visit), rest = b.acts.filter((a) => !visits.includes(a));
          const cost = b.acts.reduce((t, a) => t + (a.cost && !a.cost.income ? a.cost.amount : 0), 0);
          const note = visits.map((a) => a.note).filter(Boolean).join(' · ');
          const open = () => Nav.push(StayEditor, { block: b });
          return html`<div class=${'dg-b place' + (x.h < 46 ? ' short' : '')} style=${{ ...st, '--c': `hsl(${hashHue(p.name)} 52% 40%)` }} onClick=${open}>
            <div class="dg-t"><b>${placeEmoji(p) || '📍'} ${p.name}</b><span class="num">${range(x)}</span>${cost ? html`<span class="num"> · ${F.money(cost)}</span>` : ''}</div>
            <div class="dg-acts">${rest.map((a) => { const t = Store.get('types', a.typeId) || {}; return html`<button class="dg-a" onClick=${(e) => { e.stopPropagation(); Nav.push(ActivityDetail, { id: a.id }); }}><span class="num">${F.time(a.start)}</span> ${Q.emoji(a, t)} ${Q.title(a)}${a.placeId && a.placeId !== p.id ? html` <i class="dg-in">· ${(Store.get('places', a.placeId) || {}).name}</i>` : ''}</button>`; })}
              ${note && html`<span class="dg-note">📝 ${note}</span>`}</div>
          </div>`;
        }
        // Ulaşım: kutu değil, iki mekân arasında kesikli çizgi + araç + km + süre.
        if (b.kind === 'move' || b.kind === 'auto') {
          const a = b.a, v = (a && a.values) || {}, m = (a && moveOf(a)) || {}, veh = a ? vehicleOf(m.by) : vehicleOf('Araba');
          const from = a && Store.get('places', m.from), to = a && Store.get('places', m.to);
          const km = a ? (typeof v.km === 'number' ? v.km : a.route && typeof a.route.km === 'number' ? a.route.km : hasLoc(from) && hasLoc(to) ? distKm(from, to) : null) : b.km;
          const min = (x.e0 - x.s0) / 60000, cost = a && a.cost && !a.cost.income ? a.cost.amount : 0;
          return html`<button class=${'dg-mv' + (b.kind === 'auto' ? ' auto' : '')} style=${{ ...st, '--c': veh ? veh[2] : 'var(--muted)' }} onClick=${() => (a ? Nav.push(ActivityDetail, { id: a.id }) : openAutoTrip(b.prev, b.next))}>
            <span class="dg-mv-in"><b>${veh ? veh[1] : '🧭'}</b>${[veh ? veh[0] : 'Yolculuk', km != null ? kmText(km) : null, min >= 1 ? F.dur(min) : null, cost ? F.money(cost) : null].filter(Boolean).join(' · ')}${b.kind === 'auto' ? html` <i>(otomatik)</i>` : ''}${!from && !to && a ? ' · ' + (timelineInfo(a).lines.find(([ic]) => ic !== '⏱️') || ['', ''])[1] : ''}</span>
          </button>`;
        }
        if (b.kind === 'act' && !fromToType(b.a)) {
          const a = b.a, t = Store.get('types', a.typeId) || {};
          return html`<div class=${'dg-b place noplace' + (x.h < 46 ? ' short' : '')} style=${{ ...st, '--c': '#6b7280' }} onClick=${() => Nav.push(ActivityDetail, { id: a.id })}>
            <div class="dg-t"><b>${NOPLACE.emoji} ${NOPLACE.name}</b><span class="num">${range(x)}</span>${Q.planned(a) ? html` <span class="tag plan">Planlı</span>` : ''}</div>
            <div class="dg-acts"><button class="dg-a" onClick=${(e) => { e.stopPropagation(); Nav.push(ActivityDetail, { id: a.id }); }}><span class="num">${F.time(a.start)}</span> ${Q.emoji(a, t)} ${Q.title(a)}</button></div>
          </div>`;
        }
        const a = b.a, { t, title, lines } = timelineInfo(a);
        const sub = lines.find(([ic]) => ic !== '⏱️');
        return html`<button class=${'dg-b ' + b.kind + (x.h < 46 ? ' short' : '')} style=${{ ...st, '--c': t.color || '#475569' }} onClick=${() => Nav.push(ActivityDetail, { id: a.id })}>
          <div class="dg-t"><b>${Q.emoji(a, t)} ${title}</b><span class="num">${range(x)}</span>${Q.planned(a) ? html` <span class="tag plan">Planlı</span>` : ''}</div>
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
      ${Store.mode === 'local' && html`<div class="banner">${DEMO ? 'DEMO: bunlar sahte kayıtlar, gerçek kayıtlarına dokunulmuyor. Çıkmak için Ayarlar › Demodan çık.' : 'Bu görünümde bulut kaydı kapalı: kayıtlar sadece bu tarayıcıda tutuluyor.'}</div>`}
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
    if (moveOf(a)) {
      const v = moveOf(a), from = locPlace(v.from), to = locPlace(v.to);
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

/* Zaman çizelgesi haritası: Google Maps Zaman Çizelgesi gibi solda (telefonda altta) Gün / Yerler / Şehirler / Dünya,
   yanında hepsinin ortak kullandığı tek harita. */
const TM_TABS = [['day', 'Gün', 'cal'], ['places', 'Yerler', 'pin'], ['cities', 'Şehirler', 'city'], ['world', 'Dünya', 'globe'], ['heat', 'Yoğunluk', 'heat']];
const HEAT_RANGES = [['all', 'Tüm zamanlar'], ['year', 'Son 1 yıl'], ['month', 'Son 30 gün']];

/** Yoğunluk (ısı) haritası noktaları: ziyaret edilen mekânlar (ziyaret sayısı kadar ağırlık) ve ulaşımın nereden/nereye
   yerleri. Rota boyunca geçilen yollar v0.32'den beri eklenmez (Ahmet: "yollar olmasın"). */
function heatPoints(range) {
  const since = range === 'year' ? Date.now() - 365 * 864e5 : range === 'month' ? Date.now() - 30 * 864e5 : 0, now = Date.now();
  const pts = [];
  for (const a of Q.mapActivities()) {
    if (a.start > now || Q.planned(a) || (since && (a.approx || a.start < since))) continue;
    const t = Store.get('types', a.typeId);
    if (moveOf(a)) {
      const v = moveOf(a), f = Store.get('places', v.from), to = Store.get('places', v.to);
      // Sadece gidilen yerler; yollar ısınmaz (Ahmet, v0.32: "yollar olmasın" — içinden geçilen yol, zaman geçirilen yer değil).
      if (hasLoc(f)) pts.push([f.lat, f.lon, 1]); if (hasLoc(to)) pts.push([to.lat, to.lon, 1]);
      continue;
    }
    const p = Store.get('places', a.placeId);
    if (hasLoc(p)) pts.push([p.lat, p.lon, 1]);
  }
  return pts;
}

/** Basit ısı katmanı (Google Fotoğraflar haritası gibi): yumuşak lekeler, yoğun yerler kırmızı. */
const HeatLayer = L.Layer.extend({
  initialize(pts) { this._pts = pts; },
  setPoints(pts) { this._pts = pts; if (this._map) this._draw(); },
  onAdd(map) {
    this._c = L.DomUtil.create('canvas', 'lz-heat leaflet-zoom-hide');
    map.getPanes().overlayPane.appendChild(this._c);
    map.on('moveend zoomend resize', this._draw, this);
    this._draw();
  },
  onRemove(map) { map.off('moveend zoomend resize', this._draw, this); L.DomUtil.remove(this._c); },
  _grad() {
    if (this._g) return this._g;
    const c = document.createElement('canvas'); c.width = 1; c.height = 256;
    const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256);
    [[0, 'rgba(70,90,255,0)'], [0.25, '#4f6bff'], [0.45, '#22d3ee'], [0.6, '#4ade80'], [0.75, '#facc15'], [0.9, '#f97316'], [1, '#e2483d']].forEach(([o, col]) => g.addColorStop(o, col));
    x.fillStyle = g; x.fillRect(0, 0, 1, 256);
    return (this._g = x.getImageData(0, 0, 1, 256).data);
  },
  _draw() {
    const map = this._map; if (!map) return;
    const size = map.getSize(), c = this._c;
    L.DomUtil.setPosition(c, map.containerPointToLayerPoint([0, 0]));
    c.width = size.x; c.height = size.y;
    const ctx = c.getContext('2d');
    const z = map.getZoom(), r = Math.max(14, Math.min(34, 10 + z * 1.6)), b = map.getBounds().pad(0.2);
    // Aynı piksele düşen noktalar toplanır (çok nokta varken hızlı kalsın).
    const cell = new Map();
    for (const [la, lo, w] of this._pts) {
      if (!b.contains([la, lo])) continue;
      const p = map.latLngToContainerPoint([la, lo]), k = Math.round(p.x / 3) + ',' + Math.round(p.y / 3);
      const e = cell.get(k); if (e) e[2] += w; else cell.set(k, [p.x, p.y, w]);
    }
    let max = 1; for (const e of cell.values()) max = Math.max(max, e[2]);
    max = Math.max(2, Math.min(max, 6));
    for (const [x, y, w] of cell.values()) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      const a = Math.min(1, w / max);
      g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    if (!cell.size) return;
    const img = ctx.getImageData(0, 0, c.width, c.height), d = img.data, pal = this._grad();
    for (let i = 3; i < d.length; i += 4) {
      const v = d[i]; if (!v) continue;
      const j = v * 4; d[i - 3] = pal[j]; d[i - 2] = pal[j + 1]; d[i - 1] = pal[j + 2]; d[i] = Math.min(255, 90 + v * 0.75);
    }
    ctx.putImageData(img, 0, 0);
  },
});
const TM_SORTS = [['recent', 'En son ziyaret'], ['most', 'En çok ziyaret'], ['name', 'Ada göre']];
const lsGet = (k, d) => { try { return localStorage.getItem(k) || d; } catch (e) { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* yok say */ } };
const esc = (s) => String(s == null ? '' : s).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));

function relAgo(ts) {
  if (!ts) return 'Tarih bilinmiyor';
  const a = new Date(); a.setHours(0, 0, 0, 0);
  const b = new Date(ts); b.setHours(0, 0, 0, 0);
  const days = Math.round((a - b) / 864e5);
  if (days <= 0) return 'Bugün';
  if (days === 1) return 'Dün';
  if (days < 7) return days + ' gün önce';
  if (days < 30) return Math.floor(days / 7) + ' hafta önce';
  if (days < 365) return Math.floor(days / 30) + ' ay önce';
  return Math.floor(days / 365) + ' yıl önce';
}

function hashHue(s) { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; }

/** Ziyaret edilen mekânları türe, şehre ve ülkeye göre toplar. Planlı (henüz olmamış) kayıtlar sayılmaz. */
function visitedIndex() {
  const byPlace = new Map(), now = Date.now();
  const add = (pid, a) => {
    const p = Store.get('places', pid); if (!hasLoc(p)) return;
    let x = byPlace.get(pid);
    if (!x) byPlace.set(pid, x = { p, acts: [], last: 0 });
    if (!x.acts.includes(a)) x.acts.push(a);
    x.last = Math.max(x.last, a.start);
  };
  // Tarihi belirsiz geçmiş ziyaretler de haritada sayılır (takvimde görünmezler).
  for (const a of Q.mapActivities()) {
    if (a.start > now || Q.planned(a)) continue;
    const t = Store.get('types', a.typeId);
    if (moveOf(a)) { const v = moveOf(a); if (v.from) add(v.from, a); if (v.to) add(v.to, a); continue; }
    if (a.placeId) add(a.placeId, a);
  }
  const places = [...byPlace.values()];
  for (const x of places) {
    const counts = {};
    for (const a of x.acts) counts[a.typeId] = (counts[a.typeId] || 0) + 1;
    x.typeId = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
    x.country = placeCountry(x.p);
    x.city = (x.p.city || '').trim() || (x.country === 'TR' ? nearestCity(x.p.lat, x.p.lon) : '') || 'Bilinmeyen';
  }
  const group = (keyFn) => {
    const m = new Map();
    for (const x of places) {
      const k = keyFn(x);
      let g = m.get(k);
      if (!g) m.set(k, g = { key: k, places: [], last: 0, visits: 0 });
      g.places.push(x); g.last = Math.max(g.last, x.last); g.visits += x.acts.length;
    }
    for (const g of m.values()) {
      g.lat = g.places.reduce((s, x) => s + x.p.lat, 0) / g.places.length;
      g.lon = g.places.reduce((s, x) => s + x.p.lon, 0) / g.places.length;
    }
    return m;
  };
  const cats = group((x) => x.typeId);
  for (const g of cats.values()) { g.type = Store.get('types', g.key) || { name: 'Diğer', emoji: '📍', color: '#46535f' }; g.name = g.type.name; }
  const cities = group((x) => x.country + '|' + x.city);
  for (const g of cities.values()) {
    const i = g.key.indexOf('|'); g.country = g.key.slice(0, i); g.name = g.key.slice(i + 1);
    const row = g.country === 'TR' && window.LZ_CITIES.find((r) => r[0] === g.name);
    if (row) { g.lat = row[2]; g.lon = row[3]; g.plate = row[1]; }
  }
  const countries = group((x) => x.country);
  for (const g of countries.values()) {
    g.name = countryName(g.key);
    g.cities = new Set(g.places.map((x) => x.city)).size;
    const w = (window.LZ_WORLD || []).find((c) => c.c === g.key);
    if (w) { g.lat = w.p[0]; g.lon = w.p[1]; g.geo = w.g; }
  }
  return { places, cats, cities, countries };
}

function sortBy(list, sort) {
  const l = [...list];
  if (sort === 'name') return l.sort((a, b) => String(a.name || (a.p && a.p.name)).localeCompare(String(b.name || (b.p && b.p.name)), TR));
  if (sort === 'most') return l.sort((a, b) => (b.visits !== undefined ? b.visits : b.acts.length) - (a.visits !== undefined ? a.visits : a.acts.length) || b.last - a.last);
  return l.sort((a, b) => b.last - a.last);
}

function useMedia(q) {
  const [m, setM] = useState(() => !!(window.matchMedia && window.matchMedia(q).matches));
  useEffect(() => {
    if (!window.matchMedia) return undefined;
    const mq = window.matchMedia(q), f = () => setM(mq.matches);
    if (mq.addEventListener) mq.addEventListener('change', f); else mq.addListener(f);
    return () => { if (mq.removeEventListener) mq.removeEventListener('change', f); else mq.removeListener(f); };
  }, [q]);
  return m;
}

/** Google tarzı kırmızı nokta + yanında ad. */
const gpinIcon = (label, color, count, emoji) => L.divIcon({
  className: '', iconSize: [22, 22], iconAnchor: [11, 11],
  html: `<div class=${emoji ? '"gpin emo"' : '"gpin"'} style="--c:${color || '#d93025'}"><i>${emoji ? `<s>${esc(emoji)}</s>` : ''}</i>${label ? `<b>${esc(label)}</b>` : ''}${count > 1 ? `<em>${count}</em>` : ''}</div>`,
});

function MapTab({ onCalendar }) {
  useStore();
  const wide = useMedia('(min-width: 760px)');
  const [tab, setTabS] = useState(() => { const t = lsGet('lifezone.maptab', 'day'); return TM_TABS.some((x) => x[0] === t) ? t : 'day'; });
  const [sel, setSel] = useState(null);
  const [sort, setSort] = useState('recent');
  const [day, setDay] = useState(dayKey(new Date()));
  const [focus, setFocus] = useState(null);
  const [bm, setBm] = useState(Basemap.pref);
  const [bmState, setBmState] = useState('');
  const [layersOpen, setLayersOpen] = useState(false);
  const [big, setBig] = useState(false);
  const [full, setFull] = useState(false);
  const [heatRange, setHeatRange] = useState('all');
  const ref = useRef(null), mapRef = useRef(null), layerRef = useRef(null), panelRef = useRef(null);
  const setTab = (t) => { setTabS(t); setSel(null); setFocus(null); lsSet('lifezone.maptab', t); };

  const idx = visitedIndex();
  const tl = dayTimeline(day);
  // Ulaşım kaydı olmayan aralar: araba varsayılır, rota yola oturtulur (kayıt oluşturulmaz).
  const autoV = useAutoRoutes();
  for (const it of tl.stops) if (it.prev && !it.via) {
    const r = autoRoute(it.prev.place, it.place);
    if (r) { it.auto = r; tl.km += r.km - it.fromPrev; }
  }
  const dayDate = new Date(day + 'T12:00:00');
  const daysWithPlaces = [...new Set(Q.feedActivities().filter((a) => a.placeId).map((a) => dayKey(a.start)))].sort();

  // Haritada gösterilecek işaretler: sekmeye ve seçime göre.
  let marks = [], shade = [];
  const placeMarks = (list) => list.map((x) => { const t = Store.get('types', x.typeId) || {}; return { k: 'p' + x.p.id, lat: x.p.lat, lon: x.p.lon, label: x.p.name, emoji: placeEmoji(x.p) || t.emoji, n: x.acts.length, go: () => Nav.push(PlaceSummary, { id: x.p.id }) }; });
  const cityMarks = (list, parent) => list.map((g) => ({ k: 'c' + g.key, hide: g.plate && '.cl-' + g.plate, lat: g.lat, lon: g.lon, label: g.name, n: g.places.length, go: () => setSel({ kind: 'city', key: g.key, parent }) }));
  if (tab === 'places') marks = placeMarks(sel && sel.kind === 'cat' ? (idx.cats.get(sel.key) || { places: [] }).places : idx.places);
  else if (tab === 'cities') marks = sel && sel.kind === 'city' ? placeMarks((idx.cities.get(sel.key) || { places: [] }).places) : cityMarks([...idx.cities.values()]);
  else if (tab === 'world') {
    if (sel && sel.kind === 'city') marks = placeMarks((idx.cities.get(sel.key) || { places: [] }).places);
    else if (sel && sel.kind === 'country') marks = cityMarks([...idx.cities.values()].filter((g) => g.country === sel.key), sel);
    else marks = [...idx.countries.values()].map((g) => ({ k: 'w' + g.key, lat: g.lat, lon: g.lon, label: g.name, hide: '.ct-' + g.key, go: () => setSel({ kind: 'country', key: g.key }) }));
    shade = [...idx.countries.values()].filter((g) => g.geo && (!sel || sel.kind !== 'country' || sel.key === g.key));
  }

  const heat = tab === 'heat' ? heatPoints(heatRange) : [];
  const sig = tab === 'heat' ? 'heat|' + heatRange + '|' + heat.length + '|' + heat.reduce((s, p) => s + p[0] + p[1], 0).toFixed(4) : tab === 'day'
    ? 'tl|' + day + '|' + tl.stops.map((s) => s.place.id + ':' + s.place.lat + ':' + s.place.lon + ':' + (placeEmoji(s.place) || '') + ':' + s.acts.length + ':' + (s.acts[0] ? (Store.get('types', s.acts[0].typeId) || {}).emoji : '') + ':' + (s.via ? s.via.id + (s.via.values || {}).by + (s.via.route ? s.via.route.line.length + s.via.route.line.slice(-6) : '') : s.auto ? 'auto' + s.auto.line.length : '')).join('|')
    : tab + '|' + (sel ? sel.kind + sel.key : '') + '|' + marks.map((m) => m.k + ':' + m.lat + ':' + m.lon + ':' + m.label + ':' + (m.n || '') + (m.emoji || '')).join('|') + '|' + shade.map((g) => g.key).join(',');

  useEffect(() => {
    const map = baseMap(ref.current, { minZoom: 2, tiles: false });
    L.control.zoom({ position: 'topright' }).addTo(map);
    mapRef.current = map;
    setTimeout(() => { if (map._container && map._mapPane) map.invalidateSize(); }, 200);
    const onResize = () => map.invalidateSize();
    window.addEventListener('resize', onResize);
    return () => { window.removeEventListener('resize', onResize); try { map.stop(); map.off(); } catch (e) { /* yok say */ } map.remove(); };
  }, []);

  useEffect(() => { const map = mapRef.current; if (map) { map.invalidateSize(); fitAll(); } }, [wide]);
  // Tam ekran: harita bütün ekranı kaplar, panel gizlenir.
  useEffect(() => { const map = mapRef.current; if (map) setTimeout(() => { if (map._container && map._mapPane) map.invalidateSize(); }, 60); }, [full]);
  useEffect(() => { const map = mapRef.current; if (map) Basemap.apply(map, bm, setBmState); }, [bm]);

  useEffect(() => {
    const map = mapRef.current; if (!map) return;
    if (layerRef.current) layerRef.current.remove();
    const g = L.layerGroup();
    if (tab === 'day') {
      const pts = tl.stops.map((s) => [s.place.lat, s.place.lon]);
      const allPts = [...pts];
      // Her ara ayrı çizgi: ulaşım kaydı varsa aracın rengi ve deseni, yoksa düz ana renk.
      for (let i = 1; i < tl.stops.length; i++) {
        const s = tl.stops[i];
        // Kayıtlı rota (yola oturan ya da elle çizilen) varsa onun çizgisi, yoksa düz çizgi.
        const rp = s.via && s.via.route && s.via.route.ends && s.via.route.ends[1] === s.place.id && s.via.route.ends[0] === tl.stops[i - 1].place.id ? routePts(s.via, tl.stops[i - 1].place, s.place) : [];
        const seg = rp.length > 1 ? rp : [pts[i - 1], pts[i]];
        if (rp.length > 2) allPts.push(...rp);
        const auto = !s.via && s.auto && s.auto.line.length > 1 ? s.auto.line : null;
        if (auto) { seg.splice(0, seg.length, ...auto); allPts.push(...auto); }
        const veh = s.via ? vehicleOf((moveOf(s.via) || {}).by) : s.auto ? vehicleOf('Araba') : null;
        L.polyline(seg, { className: 'lz-route-casing', weight: 9, interactive: false }).addTo(g);
        const line = L.polyline(seg, veh ? { color: veh[2], weight: 5, opacity: 0.95, dashArray: veh[3] || null, lineCap: 'round', className: 'lz-veh' } : { className: 'lz-route', weight: 5, interactive: false });
        if (s.via) line.on('click', () => Nav.push(ActivityDetail, { id: s.via.id }));
        else if (s.prev) line.on('click', () => openAutoTrip(s.prev, s));
        line.addTo(g);
      }
      // Aynı mekâna günde iki kez gidildiyse numaralar tek işarette birleşir.
      const at = new Map();
      for (const s of tl.stops) { if (!at.has(s.place.id)) at.set(s.place.id, []); at.get(s.place.id).push(s); }
      for (const list of at.values()) {
        const s = list[0], s0 = list.find((x) => x.acts.length), t = (s0 && Store.get('types', s0.acts[0].typeId)) || { emoji: '📍', color: '#46535f' };
        const nums = list.map((x) => x.no).join(',');
        const m = L.marker([s.place.lat, s.place.lon], {
          title: s.place.name, zIndexOffset: 1000 - s.no,
          icon: L.divIcon({ className: '', iconSize: [40, 40], iconAnchor: [20, 20],
            html: `<div class="stop" style="--c:${t.color || '#46535f'}"><span>${esc(placeEmoji(s.place) || t.emoji || '📍')}</span><em>${nums}</em></div><b class="stoplbl">${esc(s.place.name)}</b>` }),
        });
        m.on('click', () => setFocus(s.no));
        m.addTo(g);
      }
      g.addTo(map);
      layerRef.current = g;
      fitPts(allPts, 15);
      return;
    }
    if (tab === 'heat') {
      const hl = new HeatLayer(heat);
      g.addLayer(hl); g.addTo(map); layerRef.current = g;
      fitAll();
      return;
    }
    // v0.83 (Ahmet): Şehirler sekmesinde gidilen iller il sınırlarıyla boyanır.
    if (tab === 'cities' && !sel && window.LZ_PROV) {
      const on = stayProvinces().final; // v0.83.2: yalnız gece kalınan iller
      const feats = window.LZ_PROV.filter((p) => on.has(p[0])).map(([n, , geo]) => ({ type: 'Feature', properties: { k: 'TR|' + n }, geometry: { type: 'MultiPolygon', coordinates: geo } }));
      if (feats.length) L.geoJSON({ type: 'FeatureCollection', features: feats }, {
        style: () => ({ className: 'lz-prov', weight: 1, fillOpacity: 0.3 }),
        onEachFeature: (f, l) => l.on('click', () => setSel({ kind: 'city', key: f.properties.k })),
      }).addTo(g);
    }
    // Ziyaret edilen ülkeler boyanır.
    if (shade.length) {
      L.geoJSON({ type: 'FeatureCollection', features: shade.map((c) => ({ type: 'Feature', properties: { k: c.key }, geometry: { type: 'MultiPolygon', coordinates: c.geo } })) }, {
        style: () => ({ className: 'lz-visited', weight: 1.5, fillOpacity: 0.28 }),
        onEachFeature: (f, l) => l.on('click', () => setSel({ kind: 'country', key: f.properties.k })),
      }).addTo(g);
    }
    const cl = L.markerClusterGroup({
      maxClusterRadius: 36, showCoverageOnHover: false, zoomToBoundsOnClick: false, spiderfyOnMaxZoom: false,
      iconCreateFunction: (c) => L.divIcon({ className: '', iconSize: [34, 34], html: `<div class="cluster gcl">${c.getChildCount()}</div>` }),
    });
    cl.on('clusterclick', (e) => {
      const ms = e.layer.getAllChildMarkers(), b = e.layer.getBounds();
      if (b.getNorthEast().equals(b.getSouthWest(), 1e-4)) ms[0].options.lzGo();
      else map.fitBounds(b.pad(0.4), { maxZoom: 16 });
    });
    for (const mk of marks) {
      const m = L.marker([mk.lat, mk.lon], { icon: gpinIcon(mk.label, null, 0, mk.emoji), title: mk.label, lzGo: mk.go });
      m.on('click', mk.go);
      cl.addLayer(m);
    }
    cl.addTo(g);
    g.addTo(map);
    layerRef.current = g;
    fitAll();
  }, [sig]);

  useEffect(() => {
    const map = mapRef.current; if (!map || !focus) return;
    if (tab === 'day') {
      const s = tl.stops.find((x) => x.no === focus);
      if (s) map.flyTo([s.place.lat, s.place.lon], Math.max(map.getZoom(), 15), { duration: 0.6 });
      const el = document.getElementById('stop-' + focus);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } else if (focus.lat !== undefined) map.flyTo([focus.lat, focus.lon], Math.max(map.getZoom(), 15), { duration: 0.6 });
  }, [focus]);

  function fitAll() {
    if (tab === 'day') { fitPts(tl.stops.map((s) => [s.place.lat, s.place.lon]), 15); return; }
    if (tab === 'heat') { fitPts(heat.filter((p) => p[2] >= 1).map((p) => [p[0], p[1]]), 13, 13); return; }
    const pts = marks.map((m) => [m.lat, m.lon]);
    const zoomed = sel && sel.kind === 'city';
    fitPts(pts, zoomed ? 14 : tab === 'world' && !sel ? 4 : tab === 'cities' || (sel && sel.kind === 'country') ? 6 : 13, tab === 'world' && !sel ? 5 : zoomed ? 16 : 12);
  }
  /** Noktaları panelin altında kalmayacak şekilde sığdırır. */
  function fitPts(pts, singleZoom, maxZoom = 15) {
    const map = mapRef.current; if (!map) return;
    const panelH = !wide && !full && panelRef.current ? panelRef.current.offsetHeight : 0;
    const opts = { paddingTopLeft: [40, 50], paddingBottomRight: [130, panelH + 30], maxZoom: pts.length === 1 ? singleZoom : maxZoom, animate: false };
    if (pts.length) map.fitBounds(L.latLngBounds(pts), opts);
    else map.fitBounds(TR_BOUNDS, opts);
  }
  const shiftDay = (n) => { setDay(dayKey(addDays(dayDate, n))); setFocus(null); };
  const jumpTo = (k) => { if (k) { setDay(k); setFocus(null); } };
  const prevWith = daysWithPlaces.filter((k) => k < day).pop();
  const nextWith = daysWithPlaces.find((k) => k > day);

  // --- Panel içerikleri
  const sortSel = html`<label class="gsort"><select aria-label="Sıralama ölçütü" value=${sort} onChange=${(e) => setSort(e.target.value)}>
    ${TM_SORTS.map(([k, l]) => html`<option value=${k}>${l}</option>`)}</select><span>Sıralama ölçütü</span><${Icon} name="down" size=${16} /></label>`;
  const sumRow = (n, what) => html`<div class="gsum"><span class="muted"><b class="num">${n}</b> ${what}</span>${sortSel}</div>`;
  const empty = html`<div class="gempty muted small">Henüz konumlu kayıt yok. Aktivite eklerken bir mekân seçtiğinde ya da geçmiş ziyaret eklediğinde burada görünür.</div>`;
  const nApprox = Q.approxActivities().length;
  const pastBar = html`<div class="gpast">
    <button class="btn small" id="gt-addvisit" onClick=${() => Nav.push(VisitEditor, {})}>📍 Geçmiş ziyaret ekle</button>
    ${nApprox > 0 && html`<button class="linkbtn small" id="gt-approx" onClick=${() => Nav.push(ApproxVisits)}>Tarihi belirsiz: ${nApprox}</button>`}</div>`;
  const drillHead = (title, sub, icon) => html`<div class="gdrill">
    <button class="iconbtn" aria-label="Geri" onClick=${() => { setSel(sel.parent || null); setFocus(null); }}><${Icon} name="back" size=${18} /></button>
    ${icon && html`<span class="gdrill-ic">${icon}</span>`}
    <div class="main"><b>${title}</b><div class="small muted">${sub}</div></div></div>`;
  const placeRows = (list) => html`<div class="group">${sortBy(list, sort).map((x) => {
    const t = Store.get('types', x.typeId) || {};
    const pe = placeEmoji(x.p);
    return html`<div class=${'row grow' + (focus && focus.id === x.p.id ? ' on' : '')}>
      <button class="tlbody main" onClick=${() => setFocus({ id: x.p.id, lat: x.p.lat, lon: x.p.lon })} style=${{ display: 'flex', gap: '10px', alignItems: 'center' }}>
        <${Badge} emoji=${pe || t.emoji} color=${t.color} size="sm" />
        <span style=${{ minWidth: 0 }}><div class="title">${x.p.name}</div>
        <div class="sub num">${[x.city, x.acts.length + ' ziyaret', relAgo(x.last)].join(' · ')}</div></span>
      </button>
      <button class="iconbtn" aria-label="Mekân özeti" onClick=${() => Nav.push(PlaceSummary, { id: x.p.id })}><${Icon} name="right" size=${16} /></button>
    </div>`;
  })}</div>`;
  const cityCards = (list, parent) => html`<div class="gcards">${sortBy(list, sort).map((g) => html`
    <button class="gcard photo" style=${{ '--h': hashHue(g.name) }} onClick=${() => setSel({ kind: 'city', key: g.key, parent })}>
      <span class="gart">${g.plate || flagOf(g.country)}</span>
      <span class="gchip num">${g.places.length} yer</span>
      <span class="gcap"><b>${g.name}</b><span>${relAgo(g.last)}</span></span>
    </button>`)}</div>`;

  let body;
  if (tab === 'day') {
    body = html`
      <div class="tlhead gdayhead">
        <button class="iconbtn" aria-label="Önceki gün" onClick=${() => shiftDay(-1)}><${Icon} name="back" size=${18} /></button>
        <label class="tlday">
          <b>${F.dayTitle(dayDate)} <${Icon} name="down" size=${16} /></b>
          <input type="date" id="tl-date" aria-label="Gün seç" value=${day} max=${dayKey(new Date())} onChange=${(e) => jumpTo(e.target.value)} />
        </label>
        <button class="iconbtn" aria-label="Sonraki gün" disabled=${day >= dayKey(new Date())} onClick=${() => shiftDay(1)}><${Icon} name="right" size=${18} /></button>
      </div>
      <div class="gcount small muted num"><${Icon} name="pin" size=${16} /> ${tl.stops.length} ziyaret${tl.km > 0 ? ' · ' + kmText(tl.km) : ''}${tl.spent > 0 ? ' · ' + F.money(tl.spent) : ''}</div>
      <div class="tllist">
        ${tl.items.length === 0 && html`<div class="tlempty">
          <div class="muted small">Bu gün için kayıt yok.</div>
          <div style=${{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center', marginTop: '8px' }}>
            ${prevWith && html`<button class="btn small" onClick=${() => jumpTo(prevWith)}>‹ ${F.dayTitle(new Date(prevWith + 'T12:00:00'))}</button>`}
            ${nextWith && html`<button class="btn small" onClick=${() => jumpTo(nextWith)}>${F.dayTitle(new Date(nextWith + 'T12:00:00'))} ›</button>`}
          </div></div>`}
        ${tl.items.map((it) => {
          const t = (it.acts[0] && Store.get('types', it.acts[0].typeId)) || {};
          const veh = it.via && vehicleOf((it.via.values || {}).by);
          const vd = it.via && Q.duration(it.via), vc = it.via && it.via.cost && !it.via.cost.income ? it.via.cost.amount : 0;
          const vkm = it.via && it.via.values && typeof it.via.values.km === 'number' ? it.via.values.km : it.fromPrev;
          const cost = it.acts.reduce((s, a) => s + (a.cost && !a.cost.income ? a.cost.amount : 0), 0);
          const dur = it.end > it.start ? (it.end - it.start) / 60000 : 0;
          return html`
            ${it.via ? html`<button class="tlmove veh" style=${{ '--c': veh ? veh[2] : 'var(--accent)' }} onClick=${() => Nav.push(ActivityDetail, { id: it.via.id })}>
                <span class=${'tlline' + (veh && veh[3] ? ' dash' : '')}></span>
                <span class="small num"><b>${veh ? veh[1] + ' ' + veh[0] : '🧭 Yolculuk'}</b>${' · ' + [F.time(it.via.start), vd ? F.dur(vd) : null, vkm !== undefined ? kmText(vkm) : null, vc ? F.money(vc) : null].filter(Boolean).join(' · ')}</span></button>`
              : it.fromPrev === undefined ? '' : (it.auto || (it.prev && it.fromPrev >= 0.05 && it.fromPrev <= AUTO_MAX_KM))
                ? html`<button class="tlmove veh auto" title="Ulaşım kaydı olarak kaydet" style=${{ '--c': vehicleOf('Araba')[2] }} onClick=${() => openAutoTrip(it.prev, it)}>
                    <span class="tlline"></span>
                    <span class="small num"><b>🚗 Araba</b> <span class="muted">(otomatik)</span>${' · ' + [kmText(it.auto ? it.auto.km : it.fromPrev), it.gap > 0 ? F.dur(it.gap / 60000) : null].filter(Boolean).join(' · ')}</span></button>`
                : html`<div class="tlmove"><span class="tlline"></span><span class="small muted num">${kmText(it.fromPrev)}${it.gap > 0 ? ' · ' + F.dur(it.gap / 60000) + ' sonra' : ''}</span></div>`}
            <div class=${'tlstop' + (it.no && it.no === focus ? ' on' : '') + (it.place ? '' : ' noplace')} id=${it.no ? 'stop-' + it.no : null}>
              <div class="tltime num">${F.time(it.start)}${dur ? html`<br /><span class="muted">${F.time(it.end)}</span>` : ''}</div>
              <div class="tldot" style=${{ '--c': t.color || (veh ? veh[2] : '#46535f') }}>${it.no || '·'}</div>
              <button class="tlbody" onClick=${() => it.place ? setFocus(it.no) : Nav.push(ActivityDetail, { id: it.acts[0].id })}>
                <div class="title">${it.place ? (placeEmoji(it.place) ? placeEmoji(it.place) + ' ' : '') + it.place.name : 'Konumsuz'}</div>
                <div class="sub">${it.acts.length ? it.acts.map((a) => ((Store.get('types', a.typeId) || {}).emoji || '') + ' ' + Q.title(a)).join(' · ') : it.via ? 'Varış' : 'Çıkış'}</div>
                <div class="sub num">${[dur ? F.dur(dur) : null, cost ? F.money(cost) : null, it.place ? it.place.city : null].filter(Boolean).join(' · ')}</div>
              </button>
              ${it.place && html`<button class="iconbtn" aria-label="Mekân özeti" onClick=${() => Nav.push(PlaceSummary, { id: it.place.id })}><${Icon} name="right" size=${16} /></button>`}
            </div>`;
        })}
      </div>
      <div class="gpast"><button class="btn small" id="gt-dayvisit" onClick=${() => Nav.push(VisitEditor, { day })}>📍 ${day === dayKey(new Date()) ? 'Bugüne' : 'Bu güne'} ziyaret ekle</button></div>`;
  } else if (tab === 'places') {
    if (sel) {
      const list = sel.kind === 'cat' ? (idx.cats.get(sel.key) || { places: [] }).places : idx.places;
      const g = sel.kind === 'cat' && idx.cats.get(sel.key);
      body = html`${drillHead(g ? g.name : 'Ziyaret edilen tüm yerler', list.length + ' yer', g && g.type.emoji)}${sumRow(list.length, 'yer')}${placeRows(list)}`;
    } else if (!idx.places.length) body = empty;
    else {
      body = html`${sumRow(idx.places.length, 'yer ziyaret edildi')}
        <div class="gcards">${sortBy([...idx.cats.values()], sort).map((g) => html`
          <button class="gcard cat" style=${{ '--c': g.type.color || '#46535f' }} onClick=${() => setSel({ kind: 'cat', key: g.key })}>
            <span class="gart">${g.type.emoji}</span>
            <span class="gic">${g.type.emoji}</span>
            <b>${g.name}</b><span class="small muted num">${g.places.length} yer</span>
          </button>`)}</div>
        <button class="btn block gall" onClick=${() => setSel({ kind: 'all', key: 'all' })}>Ziyaret edilen tüm yerleri göster</button>`;
    }
  } else if (tab === 'cities') {
    if (sel) {
      const g = idx.cities.get(sel.key) || { places: [], name: '' };
      body = html`${drillHead(g.name, g.places.length + ' yer · ' + (g.country === 'TR' ? 'Türkiye' : countryName(g.country)), g.plate || flagOf(g.country))}${placeRows(g.places)}`;
    } else if (!idx.places.length) body = empty;
    else body = html`${sumRow(idx.cities.size, 'şehir ziyaret edildi')}${cityCards([...idx.cities.values()])}`;
  } else {
    if (sel && sel.kind === 'city') {
      const g = idx.cities.get(sel.key) || { places: [], name: '' };
      body = html`${drillHead(g.name, g.places.length + ' yer · ' + countryName(g.country), g.plate || flagOf(g.country))}${placeRows(g.places)}`;
    } else if (sel && sel.kind === 'country') {
      const g = idx.countries.get(sel.key) || { places: [], cities: 0 };
      const cl = [...idx.cities.values()].filter((c) => c.country === sel.key);
      body = html`${drillHead(countryName(sel.key), g.cities + ' şehir · ' + g.places.length + ' yer', flagOf(sel.key))}${cityCards(cl, sel)}`;
    } else if (!idx.places.length) body = empty;
    else {
      body = html`${sumRow(idx.countries.size, 'ülke/bölge ziyaret edildi')}
        <div class="gcards">${sortBy([...idx.countries.values()], sort).map((g) => html`
          <button class="gcard photo" style=${{ '--h': hashHue(g.name) }} onClick=${() => setSel({ kind: 'country', key: g.key })}>
            <span class="gart flag">${flagOf(g.key)}</span>
            <span class="gchip num">${g.cities} şehir</span>
            <span class="gcap"><b>${g.name}</b><span>${relAgo(g.last)}</span></span>
          </button>`)}</div>`;
    }
  }

  if (tab === 'heat') {
    const nPlaces = new Set(heat.filter((p) => p[2] >= 1).map((p) => p[0] + ',' + p[1])).size;
    body = html`<div class="chips" style=${{ flexWrap: 'wrap', margin: '10px 0' }}>${HEAT_RANGES.map(([k, l]) => html`<button class=${'chip' + (heatRange === k ? ' on' : '')} onClick=${() => setHeatRange(k)}>${l}</button>`)}</div>
      ${heat.length ? html`<div class="gsum"><span class="muted"><b class="num" id="heat-n">${nPlaces}</b> yer · <b class="num">${heat.filter((p) => p[2] >= 1).length}</b> ziyaret</span></div>
        <div class="heatlegend"><span>Az</span><i></i><span>Çok</span></div>
        <p class="note">Kırmızı yerler en çok bulunduğun bölgeler. Kayıtlı rotaların geçtiği yollar da hafifçe boyanır. Yakınlaştırınca ayrıntı artar.</p>`
        : html`<div class="tlempty muted small">Bu dönemde haritada gösterilecek ziyaret yok.</div>`}`;
  }

  return html`<div class=${'gtl' + (full ? ' full' : '')}>
    <div class="gtl-map">
      <div class="map" ref=${ref}></div>
      ${tab !== 'day' && marks.some((m) => m.hide) && html`<style>${marks.filter((m) => m.hide).map((m) => '.gtl ' + m.hide).join(',')}{display:none}</style>`}
      <div class="gctrl">
        <button class="iconbtn fab" id="map-full" aria-label=${full ? 'Tam ekrandan çık' : 'Tam ekran'} onClick=${() => setFull(!full)}><${Icon} name=${full ? 'shrink' : 'fit'} size=${18} /></button>
        <button class="iconbtn fab" aria-label="Tümünü göster" onClick=${fitAll}><${Icon} name="target" size=${18} /></button>
        <button class=${'iconbtn fab' + (layersOpen ? ' on' : '')} id="map-layers" aria-label="Harita türü" onClick=${() => setLayersOpen(!layersOpen)}><${Icon} name="layers" size=${18} /></button>
        ${layersOpen && html`<div class="glayers" role="menu">
          ${Object.entries(BASEMAPS).map(([k, b]) => html`<button role="menuitemradio" aria-checked=${bm === k} class=${'glayer ' + k + (bm === k ? ' on' : '')} onClick=${() => { Basemap.pref = k; setBm(k); setLayersOpen(false); }}><i></i>${b.name}</button>`)}
          ${bmState === 'blocked' && html`<p class="small muted">İnternet haritası bu sayfada açılamıyor, sade harita gösteriliyor. HTML dosyası tarayıcıda doğrudan açılınca uydu ve sokak haritası görünür.</p>`}
        </div>`}
      </div>
      ${bmState === 'blocked' && bm !== 'plain' && html`<div class="gnote small">Sade harita</div>`}
    </div>
    ${full && html`<div class="gfull-tabs">${TM_TABS.map(([k, l]) => html`<button class=${'chip' + (tab === k ? ' on' : '')} onClick=${() => setTab(k)}>${l}</button>`)}</div>`}
    <aside class=${'gtl-panel' + (big ? ' big' : '')} ref=${panelRef}>
      <button class="ggrab" aria-label=${big ? 'Paneli küçült' : 'Paneli büyüt'} onClick=${() => setBig(!big)}></button>
      <div class="ghead">
        <h2>Zaman Çizelgesi</h2>
        ${onCalendar && html`<button class="iconbtn" id="to-cal" aria-label="Takvime dön" onClick=${onCalendar}><${Icon} name="cal" size=${18} /></button>`}
      </div>
      <div class="gtabs" role="tablist">${TM_TABS.map(([k, l, ic]) => html`<button role="tab" aria-selected=${tab === k} class=${tab === k ? 'on' : ''} id=${'gt-' + k} onClick=${() => setTab(k)}>${tab === k && html`<${Icon} name=${ic} size=${17} />`}${l}</button>`)}</div>
      <div class="gbody">${tab !== 'day' && !sel ? pastBar : ''}${body}</div>
    </aside>
  </div>`;
}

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

/* v0.89 DEMO MODU (Ahmet, 2026-12-21): uygulamayı dolu hâliyle denemek için sahte kayıtlar.
   Gerçek kayıtlara HİÇ dokunmaz: demo açıkken GitHub'a bağlanılmaz, kayıtlar bu cihazda ayrı
   bir yerde (DEMO_KEY) durur. Ayarlar › Demo'dan açılır/kapanır. Buradaki her şey uydurmadır. */

function demoStart() { try { localStorage.setItem(DEMO_FLAG, '1'); localStorage.removeItem(DEMO_KEY); } catch (e) { /* yok say */ } location.reload(); }
function demoExit() { try { localStorage.removeItem(DEMO_FLAG); } catch (e) { /* yok say */ } location.reload(); }
function demoReset() { try { localStorage.removeItem(DEMO_KEY); } catch (e) { /* yok say */ } location.reload(); }

/** Boş demo deposunu ~5 aylık (bazı türlerde birkaç yıllık) sahte kayıtla doldurur. */
function demoFill() {
  let seed = 20261221;
  const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const D = 864e5, d0 = new Date(); d0.setHours(0, 0, 0, 0);
  const at = (ago, h, m = 0) => { const d = new Date(d0); d.setDate(d.getDate() - ago); d.setHours(0, 0, 0, 0); return d.getTime() + (h * 60 + m) * 60e3; };
  const nowT = Date.now();
  let n = 0;
  const put = (c, o) => { const id = o.id || 'demo' + c[0] + (n++); Store.data[c].set(id, { ...o, id, createdAt: o.createdAt || o.start || nowT, updatedAt: nowT, demo: true }); return id; };
  const cost = (amount, main, sub) => ({ amount, income: false, catId: catId(false, main, sub), category: main + (sub ? ' › ' + sub : '') });
  const act = (typeId, start, mins, extra = {}) => { if (start > nowT) return null; return put('activities', { typeId, start, end: mins == null ? null : start + mins * 60e3, values: {}, ...extra }); };

  // ---------- Mekânlar (Ankara, uydurma) ----------
  const P = {};
  const pl = (k, name, kind, lat, lon, extra = {}) => { P[k] = put('places', { id: 'demo-p-' + k, name, kind, lat, lon, city: extra.city || 'Ankara', exact: true, ...extra }); };
  pl('ev', 'Ev', 'Ev', 39.9030, 32.8600);
  pl('is', 'Ofis', 'İş', 39.9208, 32.8541);
  pl('kafe', 'Köşe Kafe', 'Kafe', 39.9101, 32.8622);
  pl('kafe2', 'Kitap Kafe', 'Kafe', 39.8975, 32.8710);
  pl('rest', 'Lezzet Lokantası', 'Restoran', 39.9183, 32.8590);
  pl('rest2', 'Mavi Balık', 'Restoran', 39.8890, 32.8555);
  pl('avm', 'Büyük AVM', 'AVM', 39.9505, 32.8300);
  pl('magaza', 'Spor Mağazası', 'Mağaza', 39.9505, 32.8300, { inId: 'demo-p-avm' });
  pl('market', 'Mahalle Marketi', 'Market', 39.9045, 32.8580);
  pl('berber', 'Usta Berber', 'Berber / kuaför', 39.9060, 32.8635);
  pl('hali', 'Yıldız Halı Saha', 'Halısaha', 39.8870, 32.8420);
  pl('pota', 'Park Basketbol Sahası', 'Basketbol sahası', 39.8950, 32.8500);
  pl('sinema', 'Merkez Sinema', 'Sinema', 39.9500, 32.8302, { inId: 'demo-p-avm' });
  pl('tiyatro', 'Şehir Tiyatrosu', 'Tiyatro', 39.9370, 32.8550);
  pl('konser', 'Açıkhava Sahnesi', 'Konser salonu', 39.9280, 32.8390);
  pl('stad', 'Şehir Stadı', 'Stadyum', 39.9410, 32.8470);
  pl('hastane', 'Şehir Hastanesi', 'Hastane', 39.9620, 32.7600);
  pl('park', 'Büyük Park', 'Park', 39.9140, 32.8470);
  pl('esb', 'Esenboğa Havalimanı (ESB)', 'Havalimanı', 40.128, 32.995);
  pl('saw', 'Sabiha Gökçen Havalimanı (SAW)', 'Havalimanı', 40.898, 29.309, { city: 'İstanbul' });
  pl('ist_otel', 'Boğaz Otel', 'Otel', 41.035, 28.985, { city: 'İstanbul' });
  pl('ist_kafe', 'Sahil Kafe', 'Kafe', 41.040, 29.005, { city: 'İstanbul' });
  pl('izm_kafe', 'Kordon Kafe', 'Kafe', 38.433, 27.141, { city: 'İzmir' });
  pl('okul', 'Sınav Okulu', 'Okul', 39.9150, 32.8700);
  Store.data.meta.set('prefs', { ...(Store.get('meta', 'prefs') || {}), id: 'prefs', homeId: P.ev });

  // ---------- Arşiv öğeleri ----------
  const it = (typeId, title, extra = {}) => put('items', { typeId, title, status: 'active', values: {}, ...extra });
  const tb = it('i_toothbrush', 'Oral-B Vitality', { startedAt: at(150, 9), values: { brand: 'Oral-B', kind: 'Elektrikli' }, buy: { date: at(150, 9), amount: 1200 } });
  it('i_brushhead', 'Oral-B CrossAction', { startedAt: at(70, 9), values: {}, buy: { date: at(70, 9), amount: 350 } });
  const boots = it('i_cleats', 'Nike Phantom', { startedAt: at(140, 9), values: { brand: 'Nike', sole: 'Halı Saha' }, buy: { date: at(140, 9), amount: 2800 } });
  const B = [['Suç ve Ceza', 'Dostoyevski', 687, 'done'], ['Kürk Mantolu Madonna', 'Sabahattin Ali', 160, 'done'], ['Simyacı', 'Paulo Coelho', 188, 'done'], ['Sefiller', 'Victor Hugo', 1200, 'active'], ['Saatleri Ayarlama Enstitüsü', 'Ahmet Hamdi Tanpınar', 400, 'queue'], ['1984', 'George Orwell', 352, 'queue']];
  const books = B.map(([t, a, p, s], i) => it('i_book', t, { status: s, values: { author: a, pages: p, genre: 'Roman' }, createdAt: at(160 - i * 10, 12), ...(s === 'done' ? { finishedAt: at(130 - i * 35, 22) } : {}) }));
  const F = [['Esaretin Bedeli', 1994], ['Baba', 1972], ['Yıldızlararası', 2014], ['Başlangıç', 2010], ['Eşkıya', 1996], ['Kış Uykusu', 2014], ['Joker', 2019], ['Dune: Çöl Gezegeni', 2021], ['Oppenheimer', 2023], ['Ahlat Ağacı', 2018], ['Parazit', 2019], ['Babam ve Oğlum', 2005]];
  const films = F.map(([t, y]) => it('i_film', t, { status: 'done', values: { year: y }, seasons: [] }));
  const series = [it('i_series', 'Behzat Ç.', { values: { numbering: 'Sezon ve bölüm', genre: 'Polisiye' }, seasons: [6, 8, 5] }), it('i_series', 'Dark', { status: 'done', finishedAt: at(40, 23), values: { numbering: 'Sezon ve bölüm', genre: 'Bilim kurgu' }, seasons: [10, 8, 8] }),
    it('i_series', 'Leyla ile Mecnun', { status: 'queue', values: { numbering: 'Sezon ve bölüm', genre: 'Komedi' }, seasons: [26, 26, 27] })];
  const gameBuy = (typeId, title, ago, amount) => it(typeId, title, { status: 'active', buy: { date: at(ago, 15), amount, catId: catId(false, 'Kitap ve Oyun', typeId === 'i_ps5' ? 'PS5 Oyunu' : 'PC Oyunu') } });
  gameBuy('i_ps5', 'EA Sports FC 25', 120, 2100); gameBuy('i_ps5', 'Spider-Man 2', 60, 1900); gameBuy('i_pc', 'Football Manager 2024', 300, 900);
  for (let i = 0; i < 10; i++) it(i % 3 ? 'i_newspaper' : 'i_magazine', i % 3 ? 'Günlük Gazete' : pick(['Atlas', 'Bilim ve Teknik', 'NTV Tarih']), { status: 'done', finishedAt: at(i * 12 + 2, 10), values: {}, buy: { date: at(i * 12 + 2, 10), amount: i % 3 ? 15 : 120, catId: catId(false, 'Eğlence', i % 3 ? 'Gazete' : 'Dergi') } });
  const C = [['Lacivert kazak', 'Kazak', 'Mavi', 'Lacivert', 'Kışlık', 1200], ['Beyaz tişört', 'Tişört', 'LC Waikiki', 'Beyaz', 'Yazlık', 250], ['Siyah tişört', 'Tişört', 'Koton', 'Siyah', 'Yazlık', 300], ['Kot pantolon', 'Pantolon', 'Levi\'s', 'Mavi', 'Dört mevsim', 1800],
    ['Kumaş pantolon', 'Pantolon', 'Network', 'Gri', 'Dört mevsim', 1500], ['Mont', 'Mont / Ceket', 'Columbia', 'Siyah', 'Kışlık', 4500], ['Beyaz gömlek', 'Gömlek', 'Kiğılı', 'Beyaz', 'Dört mevsim', 900], ['Spor ayakkabı', 'Ayakkabı', 'Adidas', 'Beyaz', 'Dört mevsim', 3200],
    ['Eşofman altı', 'Eşofman', 'Nike', 'Siyah', 'Dört mevsim', 1100], ['Şort', 'Şort', 'Defacto', 'Bej', 'Yazlık', 400], ['Çorap (5li)', 'Çorap', 'Penti', 'Siyah', 'Dört mevsim', 200], ['Şapka', 'Aksesuar', 'New Era', 'Siyah', 'Dört mevsim', 600]];
  C.forEach(([t, k, b, c, s, a], i) => it('i_clothes', t, { values: { kind: k, brand: b, color: c, season: s }, buy: { date: at(20 + i * 17, 14), amount: a } }));
  const H = [['Televizyon', 'Elektronik', 'Samsung', 'Salon', 18000], ['Buzdolabı', 'Beyaz eşya', 'Arçelik', 'Mutfak', 24000], ['Kahve makinesi', 'Küçük ev aleti', 'Philips', 'Mutfak', 3500], ['Koltuk takımı', 'Mobilya', 'İstikbal', 'Salon', 30000], ['Masa lambası', 'Aydınlatma', 'IKEA', 'Çalışma odası', 450]];
  H.forEach(([t, k, b, r, a], i) => it('i_home', t, { values: { kind: k, brand: b, room: r }, buy: { date: at(90 + i * 80, 14), amount: a } }));

  // ---------- Her gün ----------
  const SPAN = 150;
  const series0 = { s: 0, e: 0 };
  for (let ago = SPAN; ago >= 0; ago--) {
    const wd = new Date(at(ago, 12)).getDay(), work = wd >= 1 && wd <= 5;
    // uyku (önceki gece)
    const bed = at(ago + 1, 23, ri(0, 75)), up = at(ago, work ? 7 : 8, ri(0, 50));
    act('sleep', bed, Math.round((up - bed) / 60e3), { placeId: P.ev, values: { quality: ri(3, 5) } });
    if (!work && rnd() < 0.3) act('sleep', at(ago, 15, 0), ri(30, 70), { placeId: P.ev });
    // diş, duş, tıraş
    if (rnd() < 0.9) act('brush', at(ago, work ? 7 : 9, 25), 2, { placeId: P.ev, values: { brush: tb } });
    if (rnd() < 0.75) act('brush', at(ago, 23, 5), ri(2, 3), { placeId: P.ev, values: { brush: tb } });
    if (rnd() < 0.6) act('shower', at(ago, rnd() < 0.6 ? 7 : 22, 35), ri(6, 18), { placeId: P.ev });
    if (ago % 4 === 1) act('haircut', at(ago, 8, 0), 10, { placeId: P.ev, values: { where: 'Evde', what: 'Sakal' } });
    if (ago % 21 === 5) act('haircut', at(ago, 11, 0), 35, { placeId: P.berber, values: { where: 'Berberde', what: ago % 42 === 5 ? 'Saç + sakal' : 'Saç', placeRate: ri(4, 5) }, cost: cost(ago % 42 === 5 ? 500 : 400, 'Kişisel Bakım') });
    // yemekler
    act('food', at(ago, work ? 7 : 9, 40), 20, { placeId: P.ev, values: { meal: 'Kahvaltı', source: 'Ev yapımı' } });
    if (work) {
      act('transport', at(ago, 8, 15), 30, { values: { from: P.ev, to: P.is, by: 'Metro', km: 4 }, cost: cost(20, 'Seyahat', 'Ankara Kart Dolum') });
      act('visit', at(ago, 8, 45), 9 * 60 + 15, { placeId: P.is });
      act('food', at(ago, 12, 30), 35, { placeId: rnd() < 0.5 ? P.is : P.rest, values: { meal: 'Öğle yemeği' }, cost: cost(ri(180, 320), 'Yeme-İçme', 'Öğle Yemeği') });
      act('transport', at(ago, 18, 5), 35, { values: { from: P.is, to: P.ev, by: 'Metro', km: 4 } });
    } else if (rnd() < 0.5) act('food', at(ago, 13, 30), 40, { placeId: P.ev, values: { meal: 'Öğle yemeği', source: rnd() < 0.5 ? 'Ev yapımı' : 'Sipariş edildi', from: 'Yemeksepeti', rating: ri(3, 5) } });
    const sip = rnd() < 0.2;
    act('food', at(ago, 19, 30), 40, { placeId: P.ev, values: { meal: 'Akşam yemeği', source: sip ? 'Sipariş edildi' : 'Ev yapımı', ...(sip ? { from: pick(['Yemeksepeti', 'Getir by Uber Eats']), rating: ri(3, 5) } : {}) }, ...(sip ? { cost: cost(ri(250, 450), 'Yeme-İçme', 'Akşam Yemeği') } : {}) });
    if (rnd() < 0.15) act('food', at(ago, 16, 0), 10, { placeId: P.ev, values: { meal: 'Ara öğün', source: 'Ev yapımı' } });
    // kitap, dizi
    if (rnd() < 0.45) act('book', at(ago, 22, 0), ri(20, 50), { placeId: P.ev, values: { book: books[3], pages: ri(10, 30) } });
    if (rnd() < 0.35 && series0.s < 3) {
      act('series_watch', at(ago, 21, 0), 45, { placeId: P.ev, values: { series: series[0], season: series0.s + 1, episode: series0.e + 1, platform: 'BluTV', count: 1, rating: ri(6, 10) } });
      series0.e++; if (series0.e >= [6, 8, 5][series0.s]) { series0.s++; series0.e = 0; }
    }
    // cinsel aktivite
    if (rnd() < 0.18) act('intimacy', at(ago, 23, 30), ri(15, 40), { placeId: P.ev, values: { protection: rnd() < 0.7 ? 'Var' : 'Yok' } });
    // hafta sonu dışarı
    if (!work && rnd() < 0.6) {
      const dest = pick([P.kafe, P.kafe2, P.avm, P.park, P.rest2]);
      act('transport', at(ago, 14, 0), 20, { values: { from: P.ev, to: dest, by: pick(['Araba', 'Yaya', 'Otobüs']), km: ri(1, 8) } });
      if (dest === P.rest2) act('food', at(ago, 14, 30), 60, { placeId: dest, values: { meal: 'Öğle yemeği', placeRate: ri(3, 5) }, cost: cost(ri(400, 900), 'Yeme-İçme', 'Öğle Yemeği') });
      else act('visit', at(ago, 14, 30), ri(60, 150), { placeId: dest, values: { placeRate: ri(3, 5) } });
      act('transport', at(ago, 17, 30), 20, { values: { from: dest, to: P.ev, by: 'Araba', km: ri(1, 8) } });
    }
  }
  // spor: her çarşamba halı saha, ara sıra basketbol
  for (let ago = SPAN; ago >= 0; ago--) {
    const wd = new Date(at(ago, 12)).getDay();
    if (wd === 3) { const us = ri(3, 9), them = ri(3, 9); act('football', at(ago, 21, 0), 60, { placeId: P.hali, values: { scoreUs: us, scoreThem: them, result: us > them ? 'Galibiyet' : us < them ? 'Mağlubiyet' : 'Beraberlik', goals: ri(0, 4), boots, perf: ri(3, 5), placeRate: 4 }, cost: cost(150, 'Spor', 'Halı Saha Ücreti') }); }
    if (wd === 0 && rnd() < 0.4) act('basketball', at(ago, 11, 0), 60, { placeId: P.pota, values: { km: 3, placeRate: 4 } });
  }
  // film: evde ve sinemada
  films.forEach((f, i) => { const ago = 5 + i * 12, cin = i % 3 === 0;
    act('film', at(ago, 20, 30), ri(100, 170), { placeId: cin ? P.sinema : P.ev, values: { film: f, platform: cin ? 'Sinema' : pick(['Netflix', 'Prime Video', 'MUBI']), pay: 'Abonelik', rating: ri(6, 10) }, ...(cin ? { cost: cost(ri(200, 300), 'Eğlence', 'Sinema Bileti') } : {}) }); });
  // tiyatro, konser, maç
  [['Hamlet', 'Trajedi', ['Haluk Bilginer'], 18, 650], ['Cimri', 'Komedi', ['Ferhan Şensoy'], 64, 400], ['Bir Delinin Hatıra Defteri', 'Tek kişilik / Stand-up', ['Genco Erkal'], 120, 350]]
    .forEach(([nm, g, c, ago, a]) => act('theatre', at(ago, 20, 30), 120, { placeId: P.tiyatro, values: { name: nm, genre: g, cast: c, placeRate: 5 }, cost: cost(a, 'Eğlence', 'Tiyatro Bileti'), ticket: { seller: 'Biletix' } }));
  [['Duman', 33, 900], ['Mor ve Ötesi', 99, 750], ['Duman', 400, 600]].forEach(([ar, ago, a]) => act('concert', at(ago, 21, 0), 150, { placeId: P.konser, values: { artist: ar, placeRate: 4 }, cost: cost(a, 'Eğlence', 'Konser Bileti'), ticket: { seller: 'Passo' } }));
  [[25, 'Ankaragücü', 'Gençlerbirliği', 2, 1, true], [53, 'Türkiye', 'Galler', 3, 0, false], [81, 'Ankaragücü', 'Sivasspor', 1, 1, true], [110, 'Galatasaray', 'Fenerbahçe', 2, 2, false]]
    .forEach(([ago, t1, t2, s1, s2, std]) => act('match', at(ago, 19, 0), 120, { ...(std ? { placeId: P.stad } : { placeId: P.ev }), values: { branch: 'Futbol', org: t1 === 'Türkiye' ? 'Milli maç' : 'Süper Lig', where: std ? 'Stadyum / salonda' : 'Evde / TV', team1: t1, team2: t2, score1: s1, score2: s2, ...(std ? {} : { channel: 'beIN Sports' }) }, ...(std ? { cost: cost(500, 'Eğlence', 'Futbol Maç Bileti') } : {}) }));
  // sağlık: hastane, ölçüm
  const L = (nm, v, u, lo, hi) => ({ n: nm, v, u, lo, hi });
  [[140, 14, 'Halsizlik', ['Devit-3']], [30, 38, 'Kontrol', []]].forEach(([ago, dv, dg, dr]) => act('hospital', at(ago, 10, 0), 25, { placeId: P.hastane, values: { inst: 'Şehir Hastanesi', branch: 'İç Hastalıkları', doctor: 'Uzm. Dr. Örnek Doktor', diag: dg, done: ['Muayene', 'Tahlil', 'Reçete'], labs: [L('D vitamini (25-OH)', dv, 'ng/mL', 30, 100), L('B12 vitamini', 250 + dv, 'ng/L', 211, 911), L('Hemoglobin (HGB)', 15, 'g/dL', 12.2, 18.1)], drugs: dr } }));
  act('hospital', at(75, 15, 0), 15, { placeId: P.hastane, values: { inst: 'Şehir Hastanesi', branch: 'Kulak Burun Boğaz', doctor: 'Dr. Örnek', diag: 'Soğuk algınlığı', done: ['Muayene', 'Reçete'], drugs: ['Parol'] } });
  for (let ago = SPAN; ago >= 0; ago -= 14) act('measure', at(ago, 8, 0), null, { values: { weight: Math.round((74 - (SPAN - ago) / 60 + rnd()) * 10) / 10, height: 175, pulse: ri(60, 75) } });
  // eğitim, sınav
  act('education', at(45, 10, 0), 180, { placeId: P.okul, values: { name: 'İlk Yardım Eğitimi', inst: 'Sağlık Bakanlığı', mode: 'Yüz Yüze', cert: 'Sertifikalı' } });
  act('education', at(100, 20, 0), 90, { placeId: P.ev, values: { name: 'Excel', inst: 'BTK Akademi', mode: 'Online', platform: 'BTK Akademi', cert: 'Sertifikasız' } });
  act('exam', at(60, 10, 15), 150, { placeId: P.okul, values: { name: 'YDS', inst: 'ÖSYM' }, cost: cost(950, 'Eğitim', 'Sınav Ücreti') });
  put('schools', { level: 'Lise', name: 'Örnek Anadolu Lisesi', city: 'Ankara', from: 2011, to: 2015, status: 'done', dept: 'Sayısal' });
  put('schools', { level: 'Üniversite', name: 'Örnek Üniversitesi', city: 'Ankara', from: 2015, to: 2019, status: 'done', dept: 'İşletme' });
  // seyahat: İstanbul (uçak), İzmir (otobüs)
  act('transport', at(50, 6, 30), 40, { values: { from: P.ev, to: P.esb, by: 'Taksi', km: 30 }, cost: cost(700, 'Seyahat', 'Taksi Ücreti') });
  act('travel', at(50, 8, 0), 70, { values: { by: 'Uçak', fromAp: P.esb, toAp: P.saw, airline: 'Pegasus' }, cost: cost(1600, 'Seyahat', 'Uçak Bileti'), ticket: { seller: 'flypgs.com', seat: '', code: '' } });
  act('visit', at(50, 11, 0), 60 * 24 * 2, { placeId: P.ist_otel, values: { placeRate: 4 } });
  act('food', at(49, 13, 0), 60, { placeId: P.ist_kafe, values: { meal: 'Öğle yemeği', placeRate: 5 }, cost: cost(600, 'Yeme-İçme', 'Öğle Yemeği') });
  act('travel', at(48, 18, 0), 70, { values: { by: 'Uçak', fromAp: P.saw, toAp: P.esb, airline: 'Pegasus' }, cost: cost(1400, 'Seyahat', 'Uçak Bileti'), ticket: { seller: 'flypgs.com', seat: '', code: '' } });
  act('travel', at(115, 9, 0), 480, { values: { by: 'Otobüs', from: 'Ankara', to: 'İzmir', km: 580 }, cost: cost(800, 'Seyahat', 'Otobüs Bileti') });
  act('visit', at(115, 18, 0), 90, { placeId: P.izm_kafe, values: { placeRate: 5 } });
  act('travel', at(113, 9, 0), 480, { values: { by: 'Otobüs', from: 'İzmir', to: 'Ankara', km: 580 }, cost: cost(800, 'Seyahat', 'Otobüs Bileti') });
  // alışveriş
  for (let ago = SPAN - 3; ago >= 0; ago -= 7) {
    const pr = [{ id: 'l' + ago + 'a', kind: 'Süt', brand: 'Pınar', count: 2, price: 70, dest: 'cons' }, { id: 'l' + ago + 'b', kind: 'Ekmek', count: 2, price: 20, dest: 'cons' }, { id: 'l' + ago + 'c', kind: pick(['Deterjan', 'Peynir', 'Yumurta', 'Makarna']), count: 1, price: ri(60, 250), dest: 'cons' }];
    act('shopping', at(ago, 18, 50), 20, { placeId: P.market, values: { where: 'Mağazada', products: pr, placeRate: 4 }, cost: cost(pr.reduce((t, l) => t + l.price * l.count, 0), 'Yeme-İçme', 'Mutfak Alışverişi') });
  }
  act('shopping', at(12, 15, 0), 45, { placeId: P.magaza, values: { where: 'Mağazada', products: [{ id: 'lsp', kind: 'Ayakkabı', title: 'Spor ayakkabı', count: 1, price: 3200 }], placeRate: 4 }, cost: cost(3200, 'Giyim', 'Ayakkabı') });
  act('shopping', at(8, 21, 0), null, { values: { where: 'İnternetten', site: 'Trendyol', products: [{ id: 'lkt', kind: 'Kitap', title: '1984', count: 1, price: 180 }] }, cost: cost(180, 'Eğitim', 'Kitap') });
  // eşin adet döngüsü
  const kk = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  for (let ago = 140; ago > 0; ago -= 28 + ri(-2, 2)) put('cycles', { start: kk(at(ago, 12)), end: kk(at(ago - 4, 12)) });
  // gelir-gider: maaş, faturalar, kira
  for (let m = 0; m < 6; m++) {
    const d = new Date(d0); d.setMonth(d.getMonth() - m, 15); d.setHours(9, 0, 0, 0);
    if (d.getTime() > nowT) continue;
    const mon = (income, amount, main, sub, note, day) => { const x = new Date(d); x.setDate(day); if (x.getTime() <= nowT) put('money', { kind: income ? 'income' : 'expense', income, amount, date: x.getTime(), note, accountId: 'acc-halk', catId: catId(income, main, sub), category: main + (sub ? ' › ' + sub : '') }); };
    mon(true, 45000, 'Maaş', null, 'Maaş', 15);
    mon(false, 650 + ri(0, 300), 'Faturalar', 'Elektrik Faturası', '', 20);
    mon(false, 300 + ri(0, 150), 'Faturalar', 'Su Faturası', '', 21);
    mon(false, 400, 'Faturalar', 'İnternet Faturası', '', 22);
    mon(false, m % 6 < 3 ? 1800 : 600, 'Faturalar', 'Doğalgaz Faturası', '', 23);
    mon(false, 1500, 'Araba', 'Benzin', '', 10);
  }
}

/* Daha: arşiv ve istatistik, türler. Ve uygulamanın kabuğu. */

function MoreTab() {
  useStore();
  const n = Store.list('activities').length;
  const row = (emoji, color, title, sub, onClick) => html`<button class="row tap" onClick=${onClick}><${Badge} emoji=${emoji} color=${color} size="sm" /><div class="main"><div class="title">${title}</div><div class="sub">${sub}</div></div><span class="chev"><${Icon} name="right" size=${18} /></span></button>`;
  return html`<div class="screen">
    <${TopBar} title="Ayarlar" />
    <div class="wrap">
      <div class="section-h">Aktiviteler ve arşiv</div>
      <div class="group">
        ${row('🧩', '#7c3aed', 'Türler', 'Aktivite ve arşiv türleri, alanları, varsayılan süreler', () => Nav.push(TypesScreen))}
        ${row('📍', '#c2413a', 'Mekânlarım', Store.list('places').length + ' kayıtlı yer', () => Nav.push(PlacesScreen))}
        ${row('🏠', '#c2413a', 'Ev', homeId() ? Store.get('places', homeId()).name : 'Seçilmedi: ev rutinleri için evini seç', () => Nav.push(HomeScreen))}
      </div>
      <div class="section-h">Gelir-gider</div>
      <div class="group">
        ${row('🏦', '#2563eb', 'Hesaplar', M.accounts().length + ' hesap', () => Nav.push(AccountsScreen))}
        ${row('🧾', '#b4452f', 'Gider kategorileri', M.mains(false).length + ' ana, ' + M.cats(false).filter((c) => c.parentId).length + ' alt kategori', () => Nav.push(CategoriesScreen, { income: false }))}
        ${row('💰', '#1f8a4c', 'Gelir kategorileri', M.mains(true).length + ' kategori', () => Nav.push(CategoriesScreen, { income: true }))}
      </div>
      <div class="section-h">Kayıtlar</div>
      <div class="group">
        <div class="field"><span class="lbl">Depolama</span><div class="ctl">${Store.remote ? 'Gizli GitHub deposu' : Store.mode === 'cloud' ? 'Bulut (sadece sen)' : 'Bu tarayıcı'}</div></div>
        <div class="field"><span class="lbl">Aktivite</span><div class="ctl num">${n}</div></div>
        <div class="field"><span class="lbl">Arşiv öğesi</span><div class="ctl num">${Store.list('items').length}</div></div>
        <div class="field"><span class="lbl">Mekân</span><div class="ctl num">${Store.list('places').length}</div></div>
      </div>
      <p class="note">${Store.remote
        ? 'Kayıtların gizli GitHub deponda duruyor; yalnızca senin anahtarınla okunabilir. iPhone, iPad ve bilgisayarda aynı anahtarla açınca hepsinde aynı kayıtları görürsün; bağlantı yokken girdiklerin bağlantı gelince gönderilir. Her kayıt GitHub\'da geçmişiyle saklanır.'
        : Store.mode === 'cloud'
        ? 'Kayıtların Claude hesabındaki gizli alanında duruyor. Bu sayfayı iPhone ve iPad\'de aynı hesapla açınca ikisinde de aynı kayıtları görürsün. Sayfayı paylaşsan bile başkası senin kayıtlarını göremez.'
        : 'Bu görünümde kayıtlar sadece bu tarayıcıda duruyor.'}</p>
      <div class="section-h">Demo</div>
      <div class="group" id="demo-group">${DEMO
        ? html`${row('↩️', '#1f8a4c', 'Demodan çık', 'Gerçek kayıtlarıma dön', demoExit)}
          ${row('🔄', '#7c3aed', 'Demoyu baştan kur', 'Demoda yaptığın değişiklikler silinir, sahte kayıtlar yeniden oluşur', () => askConfirm('Demo baştan kurulsun mu? (Gerçek kayıtların etkilenmez.)', 'Baştan kur', demoReset))}`
        : row('🧪', '#7c3aed', 'Demo verisiyle dene', 'Uygulamayı 5 aylık sahte kayıtlarla açar; gerçek kayıtlarına dokunmaz', demoStart)}</div>
      <p class="note">${DEMO ? 'Şu an DEMO açık: gördüğün kayıtlar sahte ve sadece bu cihazda. Burada ekleyip sildiklerin gerçek kayıtlarına gitmez.' : 'Demo açıkken GitHub\'a hiç bağlanılmaz; gerçek kayıtların olduğu gibi kalır. Çıkınca kaldığın yerden devam edersin.'}</p>
      <${BackupGroup} />
      <p class="note" id="app-version" style=${{ textAlign: 'center', paddingTop: '18px' }}>Lifezone ${APP_VERSION}</p>
    </div>
  </div>`;
}

// v0.66: uygulama her açılışta Akış'ın takvim görünümünde, bugünde başlar; son sekme/görünüm kalıcı hatırlanmaz.
// 'lifezone.tab' / 'lifezone.flowview' yalnızca tek seferlik başlangıç ipucu (testler kullanır): okunur ve silinir, uygulama yazmaz.
const takeOnce = (k) => { try { const v = localStorage.getItem(k); localStorage.removeItem(k); return v; } catch (e) { return null; } };
let flowView = takeOnce('lifezone.flowview') === 'map' ? 'map' : 'cal';
const START_TAB = takeOnce('lifezone.tab');
const RESUME_MS = 30 * 60 * 1000; // arka planda bu kadar kalınca dönüşte Akış/bugün'e sıfırlanır

/** Akış: takvim + gün çizelgesi ya da harita, üstteki düğmeyle geçilir (oturum içinde hatırlanır). */
function FlowTab() {
  const [view, setView] = useState(() => flowView);
  const sw = (v) => { flowView = v; setView(v); };
  return view === 'map' ? html`<${MapTab} onCalendar=${() => sw('cal')} />` : html`<${TimelineTab} onMap=${() => sw('map')} />`;
}

/** Ev: mekânsız girilen ev rutinleri (uyku, duş, diş fırçalama…) akışta ve haritada bu mekânın altına düşer. */
function HomeScreen() {
  useStore();
  const hid = homeId(), p = hid && Store.get('places', hid);
  const pick = (id) => {
    const np = Store.get('places', id);
    if (np && !np.kind) Store.save('places', { ...np, kind: 'Ev' });
    setHome(id); toast('Ev kaydedildi');
  };
  const types = Q.types(true).filter((t) => t.atHome);
  return html`<${Sheet} title="Ev" left=${html`<${Back} />`}>
    <div class="group">
      ${p ? html`<button class="row tap" id="home-place" onClick=${() => Nav.push(PlaceSummary, { id: p.id })}>
          <span class="badge sm" style=${{ '--c': '#c2413a' }}>${placeEmoji(p) || '🏠'}</span>
          <div class="main"><div class="title">${p.name}</div><div class="sub">${[p.kind, p.city, placeIncomplete(p) ? '⚠️ konumu girilmemiş' : null].filter(Boolean).join(' · ')}</div></div>
          <span class="chev"><${Icon} name="right" size=${18} /></span></button>`
        : html`<div class="row muted">Henüz ev seçilmedi.</div>`}
    </div>
    <div style=${{ marginTop: '12px', display: 'grid', gap: '8px' }}>
      <button class="btn primary block" id="home-pick" onClick=${() => Nav.push(PlacePicker, { value: hid, onPick: pick })}>${p ? 'Evi değiştir' : 'Evimi seç'}</button>
      ${p && html`<button class="btn block" id="home-edit" onClick=${() => Nav.push(PlaceEditor, { id: p.id })}>Adresini / konumunu düzenle</button>`}
      ${p && html`<button class="btn block" id="home-clear" onClick=${() => { setHome(null); toast('Ev kaldırıldı'); }}>Evi kaldır</button>`}
    </div>
    <p class="note">Uyku, duş gibi ev rutinlerini eklerken yer olarak ev kendiliğinden seçili gelir; istersen değiştirirsin. Mekân girmeden eklenen ev rutinleri de akışta ve haritada evin altında görünür.</p>
    <div class="section-h">Evde sayılan türler</div>
    <div class="group">${types.length ? types.map((t) => html`<button class="row tap" onClick=${() => Nav.push(TypeEditor, { id: t.id })}>
        <${Badge} emoji=${t.emoji} color=${t.color} size="sm" /><div class="main"><div class="title">${t.name}</div>${t.homeIf ? html`<div class="sub">Yalnız “${t.homeIf[1]}” seçilince</div>` : ''}</div>
        <span class="chev"><${Icon} name="right" size=${18} /></span></button>`) : html`<div class="row muted">Yok</div>`}</div>
    <p class="note">Değiştirmek için türe dokun: “Mekân girilmezse Ev'de say”.</p>
  <//>`;
}

const ArchiveTab = () => html`<${StatsScreen} asTab=${true} />`;

function PlacesScreen() {
  useStore();
  return html`<${Sheet} title="Mekânlarım" right=${html`<button class="linkbtn" onClick=${() => Nav.push(PlaceEditor, {})}>Ekle</button>`}>
    ${Q.places().some(placeIncomplete) && html`<div class="section-h" id="pl-pending-h">Bilgisi girilmemiş mekânlar <span class="right muted num">${Q.places().filter(placeIncomplete).length}</span></div>
      <div class="group">${Q.places().filter(placeIncomplete).map((p) => html`<button class="row tap" onClick=${() => Nav.push(PlaceEditor, { id: p.id })}>
        <span class="badge sm" style=${{ '--c': '#ca8a04' }}>⚠️</span><div class="main"><div class="title">${p.name}</div><div class="sub">Bilgilerini girmek için dokun</div></div>
        <span class="chev"><${Icon} name="right" size=${18} /></span></button>`)}</div><div class="section-h">Tüm mekânlar</div>`}
    ${Q.places().length ? html`<div class="group">${Q.places().map((p) => {
      const { visits, spent } = placeStats(p.id);
      return html`<button class="row tap" onClick=${() => Nav.push(PlaceSummary, { id: p.id })}>
        <span class="badge sm" style=${{ '--c': '#c2413a' }}>${placeEmoji(p) || '📍'}</span>
        <div class="main"><div class="title">${p.name}</div><div class="sub">${[placeIncomplete(p) ? '⚠️ bilgisi eksik' : null, p.kind, p.city, visits.length + ' ziyaret'].filter(Boolean).join(' · ')}</div></div>
        ${spent > 0 && html`<div class="end expense">${F.money(spent)}</div>`}</button>`;
    })}</div>` : html`<${Empty} title="Henüz mekân yok">Sağ üstten ya da aktivite eklerken mekân ekleyebilirsin.<//>`}
  <//>`;
}

function HabitsScreen() {
  useStore();
  const habits = Q.habits(true);
  const today = new Date();
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  return html`<${Sheet} title="Rutinler" right=${html`<button class="linkbtn" onClick=${() => Nav.push(HabitEditor, {})}>Ekle</button>`}>
    <p class="note" style=${{ paddingTop: 0 }}>Daireye dokununca bugün için işaretlenir, eksiye dokununca geri alınır.</p>
    <div class="group" style=${{ marginTop: '8px' }}>${habits.map((h) => {
      const n = Q.habitCount(h.id, today), t = Math.max(1, h.target || 1), st = habitStreak(h);
      return html`<div class="row" style=${{ opacity: h.archived ? 0.5 : 1 }}>
        <button class=${'hchip' + (n >= t ? ' done' : '')} style=${{ '--c': h.color, '--p': Math.min(1, n / t), padding: '4px', boxShadow: 'none', background: 'none' }} aria-label=${h.name + ' işaretle'} onClick=${() => logHabit(h.id, 1)}>
          <span class="ring" style=${{ width: '42px', height: '42px' }}><span style=${{ width: '34px', height: '34px', fontSize: '18px' }}>${n >= t ? '✓' : h.emoji}</span></span></button>
        <div class="main">
          <div class="title">${h.name}${h.archived ? ' (arşiv)' : ''}</div>
          <div class="week" style=${{ '--c': h.color }}>${week.map((d) => { const c = Q.habitCount(h.id, d); return html`<i class=${c >= t ? 'full' : c > 0 ? 'half' : ''} title=${F.shortDate(d)}></i>`; })}
            ${st > 1 && html`<span class="tiny" style=${{ marginLeft: '6px', fontWeight: 700 }}>🔥 ${st} gün</span>`}</div>
        </div>
        <span class="num small muted">${n}/${t}</span>
        <button class="iconbtn" aria-label="Geri al" disabled=${!n} onClick=${() => logHabit(h.id, -1)}>−</button>
        <button class="iconbtn" aria-label="Düzenle" onClick=${() => Nav.push(HabitEditor, { id: h.id })}><${Icon} name="edit" size=${16} /></button>
      </div>`;
    })}</div>
    ${habits.length > 1 && html`<p class="note">Sırayı rutin düzenleme ekranından değiştirebilirsin.</p>`}
  <//>`;
}

function HabitEditor({ id }) {
  const ex = Store.get('habits', id);
  const [s, setS] = useState(ex ? { ...ex } : { name: '', emoji: '✅', color: '#16a34a', target: 1, archived: false, order: Store.list('habits').length });
  const up = (p) => setS((x) => ({ ...x, ...p }));
  const save = () => { Store.save('habits', { ...s, name: s.name.trim() }); Nav.pop(); };
  const move = (dir) => {
    const list = Q.habits(true), i = list.findIndex((x) => x.id === id), j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    list.forEach((x, k) => Store.save('habits', { ...x, order: k }));
    up({ order: j });
  };
  const del = () => askConfirm('Rutin silinsin mi? Geçmiş işaretleri istatistiklerden kalkar.', 'Sil', () => { Store.remove('habits', id); Nav.pop(); });
  return html`<${Sheet} title=${ex ? 'Rutini düzenle' : 'Yeni rutin'} left=${html`<${Back} />`} right=${html`<button class="linkbtn" disabled=${!s.name.trim()} onClick=${save}>Kaydet</button>`}>
    <div class="hero"><${Badge} emoji=${s.emoji} color=${s.color} size="lg" />
      <input class="in" id="h-name" style=${{ textAlign: 'left', fontSize: '19px', fontWeight: 700 }} placeholder="Rutin adı" value=${s.name} onInput=${(e) => up({ name: e.target.value })} /></div>
    <div class="group" style=${{ marginTop: '12px' }}>
      <div class="field"><span class="lbl">Günlük hedef</span><div class="ctl">
        <button class="iconbtn" aria-label="Azalt" onClick=${() => up({ target: Math.max(1, (s.target || 1) - 1) })}>−</button>
        <b class="num" style=${{ minWidth: '28px', textAlign: 'center' }}>${s.target}</b>
        <button class="iconbtn" aria-label="Artır" onClick=${() => up({ target: Math.min(30, (s.target || 1) + 1) })}>+</button></div></div>
      ${ex && html`<div class="field"><span class="lbl">Sıra</span><div class="ctl"><button class="btn small" onClick=${() => move(-1)}>Yukarı</button><button class="btn small" onClick=${() => move(1)}>Aşağı</button></div></div>`}
      ${ex && html`<div class="field"><label for="h-arch">Arşivle</label><div class="ctl"><input type="checkbox" id="h-arch" checked=${!!s.archived} onChange=${(e) => up({ archived: e.target.checked })} /></div></div>`}
    </div>
    <div class="section-h">Simge <span class="right muted">listede yoksa kutuya yaz</span></div>
    <div class="group"><div class="field"><label for="h-emoji">Emoji</label><div class="ctl"><input class="in" id="h-emoji" value=${s.emoji} maxlength="4" onInput=${(e) => e.target.value && up({ emoji: e.target.value })} /></div></div>
      <${PickGrid} items=${EMOJIS} value=${s.emoji} onPick=${(v) => up({ emoji: v })} /></div>
    <div class="section-h">Renk</div>
    <div class="group"><${PickGrid} items=${COLORS} value=${s.color} swatch=${true} onPick=${(v) => up({ color: v })} /></div>
    ${ex && html`<div style=${{ marginTop: '18px' }}><button class="btn danger block" onClick=${del}>Rutini sil</button></div>`}
  <//>`;
}

function TypesScreen() {
  useStore();
  const types = Q.types(true), itemTypes = Q.itemTypes(true);
  const add = (mode) => {
    const base = mode === 'item'
      ? { mode: 'item', name: 'Yeni arşiv türü', usesDuration: false, usesCost: true, usesPlace: false, usesTicket: false, category: 'Alışveriş', fields: [], order: 200 + itemTypes.length }
      : { mode: 'activity', name: 'Yeni tür', usesDuration: true, usesCost: true, usesPlace: true, usesTicket: false, category: 'Diğer', fields: [{ id: newId().slice(0, 8), name: 'Ad', kind: 'text' }], order: types.length };
    const id = Store.save('types', { ...base, emoji: '⭐', color: COLORS[Math.floor(Math.random() * COLORS.length)] });
    Nav.push(TypeEditor, { id });
  };
  const flags = (t) => [t.usesCost ? 'ücretli' : 'ücretsiz', t.usesTicket ? 'biletli' : null].filter(Boolean).join(', ');
  const row = (t, n, unit) => html`<button class="row tap" style=${{ opacity: t.archived ? 0.5 : 1 }} onClick=${() => Nav.push(TypeEditor, { id: t.id })}>
    <${Badge} emoji=${t.emoji} color=${t.color} /><div class="main"><div class="title">${t.name}${t.archived ? ' (gizli)' : ''}</div><div class="sub">${(t.fields || []).length} alan · ${flags(t)} · ${n} ${unit}</div></div>
    <span class="chev"><${Icon} name="right" size=${18} /></span></button>`;
  return html`<${Sheet} title="Türler" left=${html`<${Back} />`}>
    <div class="section-h">Aktivite türleri <span class="right muted">yaptığın şeyler</span></div>
    <div class="group">${types.map((t) => row(t, Store.list('activities').filter((a) => a.typeId === t.id).length, 'kayıt'))}
      <button class="row tap" onClick=${() => add('activity')}><span style=${{ color: 'var(--accent)', fontWeight: 700 }}>+ Yeni aktivite türü</span></button></div>
    <div class="section-h">Arşiv türleri <span class="right muted">sakladığın şeyler</span></div>
    <div class="group">${itemTypes.map((t) => row(t, Store.list('items').filter((i) => i.typeId === t.id).length, 'öğe'))}
      <button class="row tap" onClick=${() => add('item')}><span style=${{ color: 'var(--accent)', fontWeight: 700 }}>+ Yeni arşiv türü</span></button></div>
    <p class="note">Hazır şablonları istediğin gibi değiştir: alan ekle, sil, adını değiştir. Arşiv türleri (kitap, oyun…) bir kere eklenir, sonra aktivitelerde "Arşivden seçim" alanıyla seçilir.</p>
  <//>`;
}

function TypeEditor({ id }) {
  useStore();
  const t = Store.get('types', id);
  const [s, setS] = useState(t ? JSON.parse(JSON.stringify(t)) : null);
  const [adding, setAdding] = useState(false);
  if (!t || !s) return html`<${Sheet} title="Tür"><${Empty} title="Tür bulunamadı">Silinmiş olabilir.<//><//>`;
  const up = (p) => setS((x) => ({ ...x, ...p }));
  const fields = s.fields || [];
  const setFields = (f) => up({ fields: f });
  const moveField = (i, dir) => { const f = [...fields], j = i + dir; if (j < 0 || j >= f.length) return; [f[i], f[j]] = [f[j], f[i]]; setFields(f); };
  const save = () => { Store.save('types', { ...s, name: s.name.trim() || 'Adsız tür' }); toast('Tür kaydedildi'); Nav.pop(); };
  const isItem = s.mode === 'item';
  const coll = isItem ? 'items' : 'activities';
  const count = Store.list(coll).filter((a) => a.typeId === id).length;
  const del = () => askConfirm(`“${t.name}” ve ${count} kaydı silinsin mi? Geçmişi korumak için gizlemeyi düşün.`, 'Sil', () => {
    Nav.pop();
    Store.list(coll).filter((a) => a.typeId === id).forEach((a) => Store.remove(coll, a.id));
    Store.remove('types', id);
  });
  const addField = (kind) => {
    const f = { id: newId().slice(0, 8), name: KINDS[kind], kind };
    if (kind === 'choice') f.options = ['Seçenek 1', 'Seçenek 2'];
    if (kind === 'item') f.itemTypes = Q.itemTypes().slice(0, 1).map((x) => x.id);
    setFields([...fields, f]);
    Nav.push(FieldEditor, { field: f, onSave: (nf) => setS((x) => ({ ...x, fields: x.fields.map((y) => (y.id === nf.id ? nf : y)) })) });
  };
  return html`<${Sheet} title=${s.name || 'Tür'} left=${html`<${Back} />`} right=${html`<button class="linkbtn" onClick=${save}>Kaydet</button>`}>
    <div class="hero"><${Badge} emoji=${s.emoji} color=${s.color} size="lg" />
      <input class="in" id="t-name" style=${{ textAlign: 'left', fontSize: '19px', fontWeight: 700 }} placeholder="Tür adı" value=${s.name} onInput=${(e) => up({ name: e.target.value })} /></div>

    <div class="section-h">Genel</div>
    <div class="group">
      ${!isItem && html`<div class="field"><label for="t-dur">Süre / bitiş saati</label><div class="ctl"><input type="checkbox" id="t-dur" checked=${s.usesDuration} onChange=${(e) => up({ usesDuration: e.target.checked })} /></div></div>`}
      ${!isItem && s.usesDuration && html`<div class="field"><label for="t-durin">Bitiş yerine süre sor</label><div class="ctl"><input type="checkbox" id="t-durin" checked=${!!s.durationInput} onChange=${(e) => up({ durationInput: e.target.checked })} /></div></div>`}
      <div class="field"><label for="t-cost">${isItem ? 'Genelde satın alınır (ücret sorulur)' : 'Ücretli (gelir-gidere yazılır)'}</label><div class="ctl"><input type="checkbox" id="t-cost" checked=${s.usesCost} onChange=${(e) => up({ usesCost: e.target.checked })} /></div></div>
      ${s.usesCost && html`<div class="field"><label for="t-cat">Varsayılan kategori</label><div class="ctl"><${CatButton} id="t-cat" income=${false} value=${M.typeCat(s)} onChange=${(v) => up({ catId: v })} /></div></div>`}
      ${!isItem && html`<div class="field"><label for="t-ticket">Önceden bilet alınabilir</label><div class="ctl"><input type="checkbox" id="t-ticket" checked=${!!s.usesTicket} onChange=${(e) => up({ usesTicket: e.target.checked })} /></div></div>`}
      ${!isItem && html`<div class="field"><label for="t-place">Mekân (haritaya düşer)</label><div class="ctl"><input type="checkbox" id="t-place" checked=${s.usesPlace} onChange=${(e) => up({ usesPlace: e.target.checked })} /></div></div>`}
      ${!isItem && !s.transport && html`<div class="field"><label for="t-home">Mekân girilmezse Ev'de say</label><div class="ctl"><input type="checkbox" id="t-home" checked=${!!s.atHome} onChange=${(e) => up({ atHome: e.target.checked })} /></div></div>`}
      ${!isItem && html`<div class="field"><label for="t-feed">Akışta ve takvimde göster</label><div class="ctl"><input type="checkbox" id="t-feed" checked=${!s.noFeed} onChange=${(e) => up({ noFeed: !e.target.checked })} /></div></div>`}
      ${!isItem && html`<div class="field"><label for="t-map">Haritada göster</label><div class="ctl"><input type="checkbox" id="t-map" checked=${!s.noMap} onChange=${(e) => up({ noMap: !e.target.checked })} /></div></div>`}
      ${!isItem && (s.noFeed || s.noMap) && html`<p class="note" style=${{ padding: '4px 16px 8px' }}>Gizlenen kayıtlar istatistikte, gelir-giderde ve arşivde yine görünür.</p>`}
      <div class="field"><label for="t-arch">Gizle (ekleme listesinde gösterme)</label><div class="ctl"><input type="checkbox" id="t-arch" checked=${!!s.archived} onChange=${(e) => up({ archived: e.target.checked })} /></div></div>
    </div>
    <p class="note">${isItem ? 'Ad, durum (sırada / devam ediyor / bitti), satın alma bilgisi ve not her öğede otomatik olarak var.' : 'Başlangıç zamanı ve not her kayıtta otomatik olarak var. Ücretsiz türlerde ücret sorulmaz. Biletli türlerde bilet alma tarihi, yeri, koltuk ve bilet no girilebilir; ileri tarihli kayıtlar "Yaklaşanlar"da durur.'}</p>

    <div class="section-h">Özel alanlar</div>
    <div class="group">
      ${fields.map((f, i) => html`<div class="row">
        <button class="main" style=${{ border: 0, background: 'none', textAlign: 'left', padding: 0 }} onClick=${() => Nav.push(FieldEditor, { field: f, onSave: (nf) => setS((x) => ({ ...x, fields: x.fields.map((y) => (y.id === nf.id ? nf : y)) })) })}>
          <div class="title">${f.name}</div><div class="sub">${KINDS[f.kind]}${f.unit ? ' · ' + f.unit : ''}${f.kind === 'choice' ? ' · ' + (f.options || []).join(', ') : ''}${f.kind === 'item' ? ' · ' + (f.itemTypes || []).map((x) => (Store.get('types', x) || {}).name).filter(Boolean).join(', ') : ''}</div></button>
        <button class="iconbtn" aria-label="Yukarı taşı" disabled=${i === 0} onClick=${() => moveField(i, -1)}>↑</button>
        <button class="iconbtn" aria-label="Aşağı taşı" disabled=${i === fields.length - 1} onClick=${() => moveField(i, 1)}>↓</button>
        <button class="iconbtn" aria-label="Alanı sil" style=${{ color: 'var(--danger)' }} onClick=${() => setFields(fields.filter((x) => x.id !== f.id))}>✕</button>
      </div>`)}
      ${adding
        ? html`<div class="field" style=${{ flexWrap: 'wrap', gap: '6px' }}>${Object.entries(KINDS).filter(([k]) => !(isItem && k === 'item')).map(([k, l]) => html`<button class="chip" onClick=${() => { setAdding(false); addField(k); }}>${l}</button>`)}</div>`
        : html`<button class="row tap" onClick=${() => setAdding(true)}><span style=${{ color: 'var(--accent)', fontWeight: 700 }}>+ Alan ekle</span></button>`}
    </div>
    <p class="note">Bir alanı silmek eski kayıtlardaki değerini gizler. Değişiklikler Kaydet'e basınca uygulanır.</p>

    <div class="section-h">Simge <span class="right muted">listede yoksa kutuya yaz</span></div>
    <div class="group"><div class="field"><label for="t-emoji">Emoji</label><div class="ctl"><input class="in" id="t-emoji" value=${s.emoji} maxlength="4" onInput=${(e) => e.target.value && up({ emoji: e.target.value })} /></div></div>
      <${PickGrid} items=${EMOJIS} value=${s.emoji} onPick=${(v) => up({ emoji: v })} /></div>
    <div class="section-h">Renk</div>
    <div class="group"><${PickGrid} items=${COLORS} value=${s.color} swatch=${true} onPick=${(v) => up({ color: v })} /></div>
    <div style=${{ display: 'grid', gap: '10px', marginTop: '20px' }}>
      <button class="btn primary block" onClick=${save}>Kaydet</button>
      <button class="btn danger block" onClick=${del}>Türü sil</button>
    </div>
  <//>`;
}

function FieldEditor({ field, onSave }) {
  useStore();
  const [f, setF] = useState({ ...field, options: [...(field.options || [])], itemTypes: [...(field.itemTypes || [])] });
  const [opt, setOpt] = useState('');
  const up = (p) => setF((x) => ({ ...x, ...p }));
  const addOpt = () => { const o = opt.trim(); if (o && !f.options.includes(o)) up({ options: [...f.options, o] }); setOpt(''); };
  const done = () => { onSave({ ...f, name: f.name.trim() || KINDS[f.kind] }); Nav.pop(); };
  return html`<${Sheet} title="Alan" left=${html`<${Back} />`} right=${html`<button class="linkbtn" onClick=${done}>Tamam</button>`}>
    <div class="group">
      <div class="field"><label for="fe-name">Alan adı</label><div class="ctl"><input class="in" id="fe-name" value=${f.name} onInput=${(e) => up({ name: e.target.value })} /></div></div>
      <div class="field"><label for="fe-kind">Tip</label><div class="ctl"><select class="in" id="fe-kind" value=${f.kind} onChange=${(e) => up({ kind: e.target.value })}>${Object.entries(KINDS).map(([k, l]) => html`<option value=${k}>${l}</option>`)}</select></div></div>
      ${f.kind === 'number' && html`<div class="field"><label for="fe-unit">Birim</label><div class="ctl"><input class="in" id="fe-unit" placeholder="sayfa, km, gol…" value=${f.unit || ''} onInput=${(e) => up({ unit: e.target.value })} /></div></div>`}
    </div>
    ${f.kind === 'item' && html`<div class="section-h">Hangi arşivden seçilsin?</div><div class="group">
      ${Q.itemTypes(true).map((it) => html`<div class="field"><label for=${'fe-it-' + it.id}>${it.emoji} ${it.name}</label><div class="ctl">
        <input type="checkbox" id=${'fe-it-' + it.id} checked=${(f.itemTypes || []).includes(it.id)} onChange=${(e) => up({ itemTypes: e.target.checked ? [...(f.itemTypes || []), it.id] : (f.itemTypes || []).filter((x) => x !== it.id) })} /></div></div>`)}</div>`}
    ${f.kind === 'choice' && html`<div class="section-h">Seçenekler</div><div class="group">
      ${f.options.map((o) => html`<div class="row"><div class="main">${o}</div><button class="iconbtn" aria-label=${o + ' sil'} style=${{ color: 'var(--danger)' }} onClick=${() => up({ options: f.options.filter((x) => x !== o) })}>✕</button></div>`)}
      <div class="field"><input class="in" id="fe-opt" style=${{ textAlign: 'left' }} placeholder="Yeni seçenek" value=${opt} onInput=${(e) => setOpt(e.target.value)} onKeyDown=${(e) => e.key === 'Enter' && addOpt()} />
        <button class="btn small" onClick=${addOpt}>Ekle</button></div></div>`}
    <div style=${{ marginTop: '20px' }}><button class="btn primary block" onClick=${done}>Tamam</button></div>
  <//>`;
}

// ---------- Kabuk ----------
const TABS = [['timeline', 'Akış', 'feed'], ['money', 'Gelir-gider', 'money'], ['add', 'Ekle', 'plus'], ['archive', 'Arşiv', 'archive'], ['more', 'Ayarlar', 'settings']];

function App() {
  useStore();
  const [tab, setTab] = useState(() => (START_TAB && START_TAB !== 'map' && START_TAB !== 'add' && TABS.some((x) => x[0] === START_TAB) ? START_TAB : 'timeline'));
  const [launch, setLaunch] = useState(0);
  useEffect(() => {
    let hiddenAt = 0;
    const onVis = () => {
      if (document.hidden) { hiddenAt = Date.now(); return; }
      if (hiddenAt && Date.now() - hiddenAt >= RESUME_MS) { flowView = 'cal'; setTab('timeline'); setLaunch((n) => n + 1); }
      hiddenAt = 0;
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);
  const [sheets, _setSheets] = useState([]);
  const [msg, _setMsg] = useState('');
  const [confirmS, _setConfirm] = useState(null);
  setSheets = _setSheets; setToastMsg = _setMsg; setConfirmState = _setConfirm;
  const go = (k) => {
    // v0.66: düzenleme/ekleme penceresi açıkken sekmelere basılmaz (pencere zaten üstünü kaplar; bu da güvence).
    if (sheets.length || confirmS) return;
    if (k === 'add') { Nav.push(AddFlow, {}); return; }
    // v0.66 (Ahmet): bir sekmeye her basışta (açık olana da) o sekmenin açılış ekranı gelir: Akış takvim + bugün, Arşiv ana liste…
    if (k === 'timeline') flowView = 'cal';
    setTab(k); setLaunch((n) => n + 1);
    try { window.scrollTo(0, 0); } catch (e) { /* yok say */ }
  };
  if (Store.mode === 'auth') return html`<div class="shell"><${LoginScreen} />${msg && html`<div class="toast" role="status">${msg}</div>`}</div>`;
  const Screen = { timeline: FlowTab, money: FinanceTab, archive: ArchiveTab, more: MoreTab }[tab] || FlowTab;
  return html`<div class="shell">
    <${Screen} key=${tab + ':' + launch} />
    <nav class="tabbar" aria-label="Sekmeler"><div class="in">
      ${TABS.map(([k, label, ic]) => k === 'add'
        ? html`<button class="tab add" aria-label="Aktivite ekle" onClick=${() => go(k)}><span class="plus"><${Icon} name=${ic} /></span></button>`
        : html`<button class=${'tab' + (tab === k ? ' on' : '')} aria-current=${tab === k ? 'page' : null} onClick=${() => go(k)}><${Icon} name=${ic} />${label}</button>`)}
    </div></nav>
    ${sheets.map((s) => html`<${s.comp} key=${s.key} ...${s.props} />`)}
    ${confirmS && html`<div class="confirm" onClick=${(e) => e.target === e.currentTarget && _setConfirm(null)}><div class="box">
      <p>${confirmS.text}</p>
      <button class="btn primary block" style=${{ background: 'var(--danger)', color: '#fff' }} onClick=${() => { const f = confirmS.onOk; _setConfirm(null); f(); }}>${confirmS.okLabel}</button>
      <button class="btn block" onClick=${() => _setConfirm(null)}>Vazgeç</button></div></div>`}
    ${msg && html`<div class="toast" role="status">${msg}</div>`}
    ${DEMO && !sheets.length && html`<button class="demo-pill" id="demo-pill" onClick=${() => askConfirm('Demodan çıkıp gerçek kayıtlarına dönülsün mü?', 'Demodan çık', demoExit)}>DEMO · çık</button>`}
  </div>`;
}

render(html`<${App} />`, document.getElementById('app'));
Store.init();
