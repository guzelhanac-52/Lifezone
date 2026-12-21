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
