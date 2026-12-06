// v0.38.1 Halısaha: krampon seçme listesi (ad - taban türü, ne zamandan beri), son krampon varsayılan, iki skor kutusu, halısaha puanı ortalaması, gider Spor › Halı Saha Ücreti, eski skor göçü.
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
  const D = 86400e3, t0 = new Date('2025-03-22T12:00:00').getTime();
  // Eski düzen: metin skor, Spor gideri, mekân ve iki krampon; seed 43'ten göç.
  await page.evaluate(({ t0, D }) => {
    const x = JSON.parse(localStorage.getItem('lifezone.local.v1'));
    const sp = x.cats.find((c) => c.name === 'Spor' && !c.parentId && !c.income);
    x.cats = x.cats.filter((c) => c.name !== 'Halı Saha Ücreti');
    const fb = x.types.find((t) => t.id === 'football');
    fb.fields = fb.fields.filter((f) => !['scoreUs', 'scoreThem', 'placeRate'].includes(f.id)); fb.fields.splice(2, 0, { id: 'score', name: 'Skor', kind: 'text' }); delete fb.rateBy; delete fb.scorePair;
    x.places = [{ id: 'p1', name: 'Yıldız Halısaha', city: 'Ankara', lat: 39.9, lon: 32.8 }];
    x.items.push({ id: 'c1', typeId: 'i_cleats', title: 'Nike Phantom Elite', status: 'active', startedAt: t0, values: { brand: 'Nike', kind: 'Halı Saha' } });
    x.items.push({ id: 'c0', typeId: 'i_cleats', title: 'Puma Future', status: 'done', startedAt: t0 - 400 * D, finishedAt: t0, values: { kind: 'Çim Saha' } });
    const n = Date.now();
    x.activities.push({ id: 'm1', typeId: 'football', start: n - 9 * D, end: n - 9 * D + 36e5, placeId: 'p1', values: { score: '5-3', boots: 'c1', result: 'Galibiyet', placeRate: 5 }, cost: { amount: 150, income: false, catId: sp.id, category: 'Spor' } });
    x.activities.push({ id: 'm2', typeId: 'football', start: n - 2 * D, end: n - 2 * D + 36e5, placeId: 'p1', values: { score: 'iyi maçtı', boots: 'c1', placeRate: 4 }, cost: { amount: 150, income: false, catId: sp.id, category: 'Spor' } });
    x.meta = x.meta.map((m) => (m.id === 'seed' ? { ...m, v: 43 } : m));
    localStorage.setItem('lifezone.local.v1', JSON.stringify(x));
  }, { t0, D });
  await page.goto('http://app.test/'); await page.waitForTimeout(900);
  let d = await db();
  const m1 = d.activities.find((a) => a.id === 'm1'), m2 = d.activities.find((a) => a.id === 'm2');
  ok(m1.values.scoreUs === 5 && m1.values.scoreThem === 3 && m1.values.score == null, 'göç: 5-3 → 5 / 3');
  ok(m2.values.score == null && /Skor: iyi maçtı/.test(m2.note), 'göç: sayı olmayan skor nota taşındı');
  ok(catPath(d, m1.cost.catId) === 'Spor › Halı Saha Ücreti', 'göç: gider ' + catPath(d, m1.cost.catId));
  const ff = d.types.find((t) => t.id === 'football').fields.map((f) => f.id).join(',');
  ok(/scoreUs,scoreThem/.test(ff) && !/(^|,)score(,|$)/.test(ff) && /perf/.test(ff) && !/placeRate/.test(ff), 'göç: alanlar (Mekân puanı v0.40 ortak satır) ' + ff);

  // Yeni maç.
  await page.click('button[aria-label="Aktivite ekle"]'); await page.click('.tcell:has-text("Futbol")'); await page.waitForTimeout(250);
  ok((await page.textContent('#f-boots')).trim() === 'Nike Phantom Elite - Halı Saha', 'son krampon varsayılan: ' + (await page.textContent('#f-boots')).trim());
  ok(/Spor › Halı Saha Ücreti/.test(await page.textContent('#act-cat')), 'ücret kategorisi Spor › Halı Saha Ücreti');
  ok(/Yıldız Halısaha: 4[.,]5\/5 ⭐ \(2\)/.test(await page.textContent('#place-rating')), 'halısaha ortalaması: ' + (await page.textContent('#place-rating')).trim());
  await page.click('#f-boots'); await page.waitForTimeout(200);
  const rows = await page.locator('.sheet >> nth=-1 >> .row.tap').allTextContents();
  ok(rows.some((r) => r.includes('Nike Phantom Elite - Halı Saha') && r.includes('22.03.2025 tarihinden beri kullanımda · 2 maç')), 'seçme listesi: ' + rows[0]);
  ok(rows.some((r) => r.includes('Puma Future - Çim Saha')), 'eski krampon da listede: ' + rows[1]);
  await page.screenshot({ path: S + 'm2-picker.png' });
  await page.click('.row.tap:has-text("Nike Phantom Elite")'); await page.waitForTimeout(150);
  await page.fill('#f-scoreUs', '7'); await page.fill('#f-scoreThem', '4'); await page.waitForTimeout(100);
  await page.screenshot({ path: S + 'm2-form.png', fullPage: true });
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(250);
  d = await db(); const last = d.activities.filter((a) => a.typeId === 'football').sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))[0];
  ok(last.values.scoreUs === 7 && last.values.scoreThem === 4 && last.values.result === 'Galibiyet', 'kaydedildi: ' + JSON.stringify(last.values));
  ok(last.values.boots === 'c1' && catPath(d, last.cost.catId) === 'Spor › Halı Saha Ücreti', 'krampon + gider');
  ok(d.activities.filter((a) => a.typeId === 'football').length === 3, '3 maç');
  await page.goto('http://app.test/'); await page.waitForTimeout(900);
  await page.evaluate(() => localStorage.setItem('lifezone.dayview', 'list')); await page.goto('http://app.test/'); await page.waitForTimeout(900);
  const feed = await page.evaluate(() => document.body.innerText);
  ok(/Halı Saha Maçı 7-4 \(Galibiyet\)/.test(feed) && !/Futbol oynama: Nike/.test(feed), 'akışta: Halı Saha Maçı 7-4 (Galibiyet), krampon yok');
  await page.screenshot({ path: S + 'm2-feed.png' });
  // v0.38.2: krampon sayfasında skor/gol toplamı ve maç puanı yok, başıboş "0" yok.
  await page.click('.tab:has-text("Arşiv")'); await archOpen(page, "Futbol"); await page.waitForTimeout(300);
  await page.evaluate(() => { const s = [...document.querySelectorAll('.section-h')].find((x) => /Kramponlarım/.test(x.textContent)); s.scrollIntoView(); });
  await page.click('.row.tap:has-text("Nike Phantom Elite")'); await page.waitForTimeout(250);
  const det = await page.locator('.sheet >> nth=-1').textContent();
  ok(!/Toplam|Puanım/.test(det) && /Maç/.test(det), 'krampon sayfası sade (Toplam/Puanım yok, Maç sayısı var)');
  ok(await page.evaluate(() => ![...document.querySelectorAll('.sheet')].pop().querySelector('.sheet-b, .body, div').innerHTML.match(/<\/div>0<div/)), 'başıboş 0 yok');
  await page.screenshot({ path: S + 'm2-cleat-detail.png' });
  // Berber ortalaması da görünür.
  await page.evaluate(() => { const x = JSON.parse(localStorage.getItem('lifezone.local.v1')); x.places.push({ id: 'b1', name: 'Makas Berber', city: 'Ankara', lat: 39.9, lon: 32.8 });
    x.activities.push({ id: 'h1', typeId: 'haircut', start: Date.now() - 20 * 864e5, end: Date.now() - 20 * 864e5 + 18e5, placeId: 'b1', values: { where: 'Berberde', what: 'Saç', placeRate: 3 } }); localStorage.setItem('lifezone.local.v1', JSON.stringify(x)); });
  await page.goto('http://app.test/'); await page.waitForTimeout(900);
  await page.click('button[aria-label="Aktivite ekle"]'); await page.click('.tcell:has-text("Saç Tıraşı")'); await page.waitForTimeout(250);
  const pr = await page.locator('#place-rating').textContent().catch(() => '');
  ok(/Makas Berber: 3\/5 ⭐ \(1\)/.test(pr), 'berber ortalaması: ' + pr);
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); console.log(fail ? fail + ' FAIL' : 'ALL OK'); await b.close();
})();
