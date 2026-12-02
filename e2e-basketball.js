// v0.39/v0.39.1 Basketbol oynama: + ekranında, sonuç (beraberlik yok), skor/sayı/performans YOK, isteğe bağlı mesafe, saha puanı ortalaması, gider Spor › Basketbol Sahası Ücreti, akış başlığı, Arşiv bölümü, eski kurulum göçü.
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
  ok(bbf === 'dist,placeRate', 'basketbol alanları: ' + bbf);
  ok(/goals,dist,perf/.test(fbf) && /scoreUs/.test(fbf), 'futbola mesafe eklendi, eskiler duruyor: ' + fbf);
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
  await page.click('.tab:has-text("Arşiv")'); await page.click('.chips.sections .chip:has-text("Basketbol")'); await page.waitForTimeout(300);
  const st = await page.evaluate(() => document.body.innerText);
  ok(/MESAFE VE ÜCRET/i.test(st) && /3,4 km/.test(st) && !/SONUÇLAR/i.test(st) && !/Kramponlarım/.test(st) && !/Beraberlik/.test(st), 'Arşiv › Basketbol istatistiği: ' + ['Sayılar ve ücret', '1G 0M', 'Kramponlarım', 'Beraberlik'].map((x) => x + '=' + st.includes(x)).join(' '));
  await page.screenshot({ path: S + 'bb2-stats.png', fullPage: true });
  // v0.39 kurulumu (skorlu basketbol türü, seed 45) → v0.39.1 göçü.
  await page.evaluate(() => { const x = JSON.parse(localStorage.getItem('lifezone.local.v1')); const t = x.types.find((t) => t.id === 'basketball');
    t.scorePair = ['scoreUs', 'scoreThem']; t.fields = [{ id: 'result', name: 'Sonuç', kind: 'choice', options: ['Galibiyet', 'Mağlubiyet'], seg: true }, { id: 'scoreUs', name: 'Skor · bizim takım', kind: 'number' }, { id: 'scoreThem', name: 'Skor · rakip takım', kind: 'number' }, { id: 'goals', name: 'Attığım sayı', kind: 'number' }, { id: 'perf', name: 'Performans', kind: 'rating' }, t.fields[1]];
    const f = x.types.find((t) => t.id === 'football'); f.fields = f.fields.filter((q) => q.id !== 'dist');
    x.meta = x.meta.map((m) => (m.id === 'seed' ? { ...m, v: 45 } : m)); localStorage.setItem('lifezone.local.v1', JSON.stringify(x)); });
  await page.goto('http://app.test/'); await page.waitForTimeout(900);
  d = await db(); const t2 = d.types.find((t) => t.id === 'basketball');
  ok(t2.fields.map((f) => f.id).join(',') === 'dist,placeRate' && !t2.scorePair, 'göç 45→46: ' + t2.fields.map((f) => f.id).join(','));
  ok(d.types.find((t) => t.id === 'football').fields.some((f) => f.id === 'dist'), 'göç 45→46: futbolda mesafe');
  // v0.39.2: Halısaha puanı / Saha puanı → Mekân puanı.
  await page.evaluate(() => { const x = JSON.parse(localStorage.getItem('lifezone.local.v1'));
    x.types.find((t) => t.id === 'football').fields.find((f) => f.id === 'placeRate').name = 'Halısaha puanı'; x.types.find((t) => t.id === 'basketball').fields.find((f) => f.id === 'placeRate').name = 'Saha puanı';
    x.meta = x.meta.map((m) => (m.id === 'seed' ? { ...m, v: 46 } : m)); localStorage.setItem('lifezone.local.v1', JSON.stringify(x)); });
  await page.goto('http://app.test/'); await page.waitForTimeout(900);
  d = await db();
  ok(['football', 'basketball'].every((id) => d.types.find((t) => t.id === id).fields.find((f) => f.id === 'placeRate').name === 'Mekân puanı'), 'göç 46→47: Mekân puanı');
  await page.click('button[aria-label="Aktivite ekle"]'); await page.click('.tcell:has-text("Futbol")'); await page.waitForTimeout(250);
  ok(await page.locator('label:has-text("Mekân puanı")').count() === 1 && await page.locator('label:has-text("Halısaha puanı")').count() === 0, 'futbol formunda Mekân puanı');
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); console.log(fail ? fail + ' FAIL' : 'ALL OK'); await b.close();
})();
