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
