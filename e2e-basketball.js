// v0.39/v0.39.1 Basketbol oynama: + ekranında, sonuç (beraberlik yok), skor/sayı/performans YOK, isteğe bağlı mesafe, saha puanı ortalaması, gider Spor › Basketbol Sahası Ücreti, akış başlığı, Arşiv bölümü, eski kurulum göçü.
const archOpen = async (page, t) => { // v0.59: Arşiv liste; gerekiyorsa geri dön, Sağlık alt bölümleri Sağlık'ın içinde
  for (let i = 0; i < 3 && await page.isVisible('#arch-back'); i++) { await page.click('#arch-back'); await page.waitForTimeout(120); }
  if (['Boy-kilo', 'Tahliller', 'Görüntüleme', 'Tedavi', 'İlaçlar', 'Raporlar', 'Aşılar', 'Alerjiler'].some((h) => t.startsWith(h))) { await page.click('.archlist .row[data-sec="saglik"]'); await page.waitForTimeout(150); }
  await page.click(`.archlist .row:has(.title:has-text("${t}"))`); };
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const W = __dirname + '/', S = (process.env.SHOTS || '/tmp/shots/');
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = []; let fail = 0;
  const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fail++; };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => localStorage.setItem('lifezone.tab', 'timeline'));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  await page.route('**/*', (route) => { const u = route.request().url();
    const map = { 'standalone.umd.js': 'vendor/preact-htm.umd.js', 'leaflet/1.9.4/leaflet.js': 'vendor/leaflet.js', 'leaflet.markercluster.js': 'vendor/leaflet.markercluster.js' };
    for (const [k, v] of Object.entries(map)) if (u.includes(k)) return route.fulfill({ body: fs.readFileSync(W + v), contentType: 'application/javascript' });
    if (u.startsWith('http://app.test')) return route.fulfill({ body: `<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"></head><body>${body}</body></html>`, contentType: 'text/html' });
    return route.abort(); });
  await page.goto('http://app.test/'); await page.waitForTimeout(900);
  const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('lifezone.local.v1')));
  const catPath = (d, id) => { const c = d.cats.find((x) => x.id === id); if (!c) return '?'; const p = c.parentId && d.cats.find((x) => x.id === c.parentId); return p ? p.name + ' › ' + c.name : c.name; };


  // Eski kurulum: basketbol türü yok, seed 44 → göç.
  await page.evaluate(() => { const x = JSON.parse(localStorage.getItem('lifezone.local.v1')); x.types = x.types.filter((t) => t.id !== 'basketball'); x.cats = x.cats.filter((c) => c.name !== 'Basketbol Sahası Ücreti');
    x.places = [{ id: 'bp', name: 'Gençlik Parkı Potası', city: 'Ankara', lat: 39.9, lon: 32.8 }];
    x.activities.push({ id: 'old1', typeId: 'football', start: Date.now() - 5 * 864e5, end: Date.now() - 5 * 864e5 + 36e5, values: {} });
    x.meta = x.meta.map((m) => (m.id === 'seed' ? { ...m, v: 44 } : m)); localStorage.setItem('lifezone.local.v1', JSON.stringify(x)); });
  await page.goto('http://app.test/'); await page.waitForTimeout(900);
  let d = await db();
  ok(d.types.some((t) => t.id === 'basketball'), 'göç: basketbol türü eklendi');
  ok(d.cats.some((c) => c.name === 'Basketbol Sahası Ücreti'), 'göç: Spor › Basketbol Sahası Ücreti');
  const bbf = d.types.find((t) => t.id === 'basketball').fields.map((f) => f.id).join(','), fbf = d.types.find((t) => t.id === 'football').fields.map((f) => f.id).join(',');
  ok(bbf === 'dist', 'basketbol alanları: ' + bbf);
  ok(/goals,dist,perf$/.test(fbf) && /scoreUs/.test(fbf), 'futbola mesafe eklendi, eskiler duruyor: ' + fbf);
  await page.click('button[aria-label="Aktivite ekle"]'); await page.waitForTimeout(150);
  const cells = await page.locator('.tcell').allTextContents();
  const fi = cells.findIndex((c) => /Futbol/.test(c)), bi = cells.findIndex((c) => /Basketbol oynama/.test(c));
  ok(bi > 0 && bi === fi + 1, '+ ekranında futboldan hemen sonra: ' + cells[bi]);
  await page.click('.tcell:has-text("Basketbol oynama")'); await page.waitForTimeout(250);
  const segs = await page.locator('.sheet >> nth=-1 >> .seg button').allTextContents();
  ok(!segs.includes('Galibiyet') && !segs.includes('Beraberlik'), 'sonuç yok (v0.39.2): ' + segs.join('/'));
  ok(await page.locator('#f-boots').count() === 0, 'krampon/ayakkabı alanı yok');
  ok(/Spor › Basketbol Sahası Ücreti/.test(await page.textContent('#act-cat')), 'gider kategorisi');
  await page.click('#act-place'); await page.waitForTimeout(200); await page.click('.row.tap:has-text("Gençlik Parkı Potası")'); await page.waitForTimeout(200);
  ok(await page.locator('#f-scoreUs, #f-goals, label:has-text("Performans")').count() === 0, 'skor, sayı, performans yok');
  await page.fill('#f-dist', '3.4');
  await page.click('.field:has(label:has-text("Mekân puanı")) button >> nth=3').catch(() => {});
  await page.fill('#act-amount', '100');
  await page.screenshot({ path: S + 'bb1-form.png', fullPage: true });
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(250);
  d = await db(); const a = d.activities.find((x) => x.typeId === 'basketball');
  ok(a && a.values.result == null && a.values.dist === 3.4 && a.values.scoreUs == null, 'kaydedildi: ' + JSON.stringify(a && a.values));
  ok(a && catPath(d, a.cost.catId) === 'Spor › Basketbol Sahası Ücreti' && a.placeId === 'bp', 'gider + yer');
  // Eşit skorda sonuç Beraberlik olmaz.
  await page.click('button[aria-label="Aktivite ekle"]'); await page.click('.tcell:has-text("Basketbol oynama")'); await page.waitForTimeout(250);
  ok(/Gençlik Parkı Potası/.test(await page.textContent('#act-place')), 'yer son maçtan geldi');
  ok(/Gençlik Parkı Potası: [\d,]+\/5 ⭐ \(1\)/.test(await page.locator('#place-rating').textContent().catch(() => '')), 'saha puanı ortalaması: ' + await page.locator('#place-rating').textContent().catch(() => '-'));
  await page.click('.sheet >> nth=-1 >> .linkbtn:has-text("Geri"), .sheet >> nth=-1 >> .linkbtn:has-text("Kapat")').catch(() => {}); await page.waitForTimeout(150);
  await page.goto('http://app.test/'); await page.waitForTimeout(400);
  await page.evaluate(() => localStorage.setItem('lifezone.dayview', 'list')); await page.goto('http://app.test/'); await page.waitForTimeout(900);
  ok(/Basketbol Maçı(?! \()/.test(await page.evaluate(() => document.body.innerText)), 'akışta: Basketbol Maçı (sonuçsuz)');
  await page.click('.tab:has-text("Arşiv")'); await archOpen(page, "Basketbol"); await page.waitForTimeout(300);
  const st = await page.evaluate(() => document.body.innerText);
  ok(/MESAFE VE ÜCRET/i.test(st) && /3,4 km/.test(st) && !/SONUÇLAR/i.test(st) && !/Kramponlarım/.test(st) && !/Beraberlik/.test(st), 'Arşiv › Basketbol istatistiği: ' + ['Sayılar ve ücret', '1G 0M', 'Kramponlarım', 'Beraberlik'].map((x) => x + '=' + st.includes(x)).join(' '));
  { const m = await page.evaluate(() => ({ m: !!document.querySelector('#bb-monthly svg'), tr: !!document.querySelector('#rh-units'), t: document.body.innerText }));
    ok(m.m && !m.tr && /AYLIK MAÇ SAYISI/i.test(m.t), 'v0.71: basketbolda aylık maç sayısı grafiği: ' + JSON.stringify({ m: m.m, tr: m.tr }));
    await page.locator('#bb-monthly').scrollIntoViewIfNeeded(); await page.screenshot({ path: S + 'bb-v071-monthly.png' });
    await page.click('#bb-monthly-units .chip:has-text("Yıllık")'); await page.waitForTimeout(200);
    const y = await page.evaluate(() => ({ t: document.body.innerText, n: document.querySelectorAll('#bb-monthly svg text.tick').length, ar: document.querySelector('#bb-monthly svg').getAttribute('aria-label') }));
    ok(/YILLIK MAÇ SAYISI/i.test(y.t) && /Yıllara göre maç sayısı: 1 maç/.test(y.ar), 'v0.71.1: basketbol Yıllık: ' + y.ar);
    await page.locator('#bb-monthly').scrollIntoViewIfNeeded(); await page.screenshot({ path: S + 'bb-v0711-yearly.png' }); }
  await page.screenshot({ path: S + 'bb2-stats.png', fullPage: true });
  // v0.39 kurulumu (skorlu basketbol türü, seed 45) → v0.39.1 göçü.
  await page.evaluate(() => { const x = JSON.parse(localStorage.getItem('lifezone.local.v1')); const t = x.types.find((t) => t.id === 'basketball');
    t.scorePair = ['scoreUs', 'scoreThem']; t.fields = [{ id: 'result', name: 'Sonuç', kind: 'choice', options: ['Galibiyet', 'Mağlubiyet'], seg: true }, { id: 'scoreUs', name: 'Skor · bizim takım', kind: 'number' }, { id: 'scoreThem', name: 'Skor · rakip takım', kind: 'number' }, { id: 'goals', name: 'Attığım sayı', kind: 'number' }, { id: 'perf', name: 'Performans', kind: 'rating' }, { id: 'placeRate', name: 'Saha puanı', kind: 'rating' }];
    const f = x.types.find((t) => t.id === 'football'); f.fields = f.fields.filter((q) => q.id !== 'dist');
    x.meta = x.meta.map((m) => (m.id === 'seed' ? { ...m, v: 45 } : m)); localStorage.setItem('lifezone.local.v1', JSON.stringify(x)); });
  await page.goto('http://app.test/'); await page.waitForTimeout(900);
  d = await db(); const t2 = d.types.find((t) => t.id === 'basketball');
  ok(t2.fields.map((f) => f.id).join(',') === 'dist' && !t2.scorePair, 'göç 45→46: ' + t2.fields.map((f) => f.id).join(','));
  ok(d.types.find((t) => t.id === 'football').fields.some((f) => f.id === 'dist'), 'göç 45→46: futbolda mesafe');
  // v0.40: Mekân puanı ortak satır; eski tür alanları (placeRate, Memnuniyet) göçle kalkar, Memnuniyet berberde Mekân puanına, evde nota.
  await page.evaluate(() => { const x = JSON.parse(localStorage.getItem('lifezone.local.v1'));
    x.types.find((t) => t.id === 'football').fields.push({ id: 'placeRate', name: 'Mekân puanı', kind: 'rating' }); x.types.find((t) => t.id === 'football').rateBy = 'placeRate';
    x.types.find((t) => t.id === 'haircut').fields.push({ id: 'happy', name: 'Memnuniyet', kind: 'rating' });
    x.activities = x.activities.filter((a) => a.typeId !== 'basketball' && a.typeId !== 'football');
    x.places.push({ id: 'hb', name: 'Makas Berber', city: 'Ankara', lat: 39.9, lon: 32.8 });
    x.activities.push({ id: 'hc1', typeId: 'haircut', start: Date.now() - 30 * 864e5, end: Date.now() - 30 * 864e5 + 18e5, placeId: 'hb', values: { where: 'Berberde', what: 'Saç', happy: 5 } });
    x.activities.push({ id: 'hc2', typeId: 'haircut', start: Date.now() - 40 * 864e5, end: Date.now() - 40 * 864e5 + 3e5, values: { where: 'Evde', what: 'Sakal', happy: 2 } });
    x.meta = x.meta.map((m) => (m.id === 'seed' ? { ...m, v: 47 } : m)); localStorage.setItem('lifezone.local.v1', JSON.stringify(x)); });
  await page.goto('http://app.test/'); await page.waitForTimeout(900);
  d = await db();
  ok(!d.types.find((t) => t.id === 'football').fields.some((f) => f.id === 'placeRate') && !d.types.find((t) => t.id === 'haircut').fields.some((f) => f.id === 'happy'), 'göç 47→48: tür alanları kalktı');
  const h1 = d.activities.find((a) => a.id === 'hc1'), h2 = d.activities.find((a) => a.id === 'hc2');
  ok(h1.values.placeRate === 5 && h1.values.happy == null, 'göç: berberde Memnuniyet → Mekân puanı');
  ok(h2.values.happy == null && /Memnuniyet: 2\/5/.test(h2.note), 'göç: evde Memnuniyet nota yazıldı');
  await page.click('button[aria-label="Aktivite ekle"]'); await page.click('.tcell:has-text("Saç tıraşı")'); await page.waitForTimeout(250);
  if (!(await page.locator('.sheet >> nth=-1 >> .seg button.on:has-text("Berberde")').count())) { /* son tıraş Berberde: kendiliğinden seçili */ }
  if (!/Makas Berber/.test(await page.textContent('#act-place'))) { await page.click('#act-place'); await page.waitForTimeout(200); await page.click('.sheet >> nth=-1 >> .row.tap:has-text("Makas Berber")'); await page.waitForTimeout(200); }
  ok(await page.locator('label:has-text("Mekân puanı")').count() === 1 && await page.locator('label:has-text("Memnuniyet")').count() === 0, 'tıraşta Memnuniyet yerine Mekân puanı');
  ok(/Makas Berber: 5\/5 ⭐ \(1\)/.test(await page.textContent('#place-rating')), 'berber ortalaması: ' + await page.textContent('#place-rating'));
  await page.click('#place-rate button >> nth=2'); await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(250);
  await page.screenshot({ path: S + 'bb3-haircut.png' });
  d = await db(); const h3 = d.activities.filter((a) => a.typeId === 'haircut' && a.createdAt).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))[0];
  ok(h3.values.placeRate === 3, 'yeni tıraşta mekân puanı kaydedildi: ' + JSON.stringify(h3.values));
  // Evde iken Mekân puanı yok.
  await page.click('button[aria-label="Aktivite ekle"]'); await page.click('.tcell:has-text("Sakal tıraşı")'); await page.waitForTimeout(250);
  ok(await page.locator('label:has-text("Mekân puanı")').count() === 0, 'evde Mekân puanı sorulmaz');
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); console.log(fail ? fail + ' FAIL' : 'ALL OK'); await b.close();
})();
