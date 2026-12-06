const { chromium } = require('playwright');
const archOpen = async (page, t) => { // v0.59: Arşiv liste; gerekiyorsa geri dön, Sağlık alt bölümleri Sağlık'ın içinde
  for (let i = 0; i < 3 && await page.isVisible('#arch-back'); i++) { await page.click('#arch-back'); await page.waitForTimeout(120); }
  if (['Boy-kilo', 'Tahliller', 'Görüntüleme', 'Tedavi', 'İlaçlar', 'Raporlar', 'Aşılar', 'Alerjiler'].some((h) => t.startsWith(h))) { await page.click('.archlist .row[data-sec="saglik"]'); await page.waitForTimeout(150); }
  await page.click(`.archlist .row:has(.title:has-text("${t}"))`); };
const fs = require('fs');
// Genel duman testi (2026-12-05'te güncellendi): sıfır kurulumda ana akışlar çalışıyor mu. Her adım ayrı; biri takılırsa diğerleri sürer.
(async () => {
  const W = __dirname + '/';
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const page_html = `<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"></head><body>${body}</body></html>`;
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: process.argv[2] || 'light' });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  
  await page.route('**/*', (route) => {
    const u = route.request().url();
    const map = { 'standalone.umd.js': 'vendor/preact-htm.umd.js', 'leaflet/1.9.4/leaflet.js': 'vendor/leaflet.js', 'leaflet.markercluster.js': 'vendor/leaflet.markercluster.js' };
    for (const [k, v] of Object.entries(map)) if (u.includes(k)) return route.fulfill({ body: fs.readFileSync(W + v), contentType: 'application/javascript' });
    if (u.startsWith('http://app.test')) return route.fulfill({ body: page_html, contentType: 'text/html' });
    return route.abort();
  });
  await page.goto('http://app.test/'); await page.waitForTimeout(900);
  let bad = 0; const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) bad++; };
  const step = async (name, fn) => { try { await fn(); } catch (e) { bad++; console.log('FAIL ' + name + ': ' + String(e.message).split('\n')[0]); await page.evaluate(() => Nav.popAll()).catch(() => {}); await page.waitForTimeout(200); } };
  const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('lifezone.local.v1')));
  const save = async () => { await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(300); };
  await step('futbol + yeni mekân', async () => {
    await page.click('button[aria-label="Aktivite ekle"]'); await page.click('.tcell:has-text("Futbol")'); await page.waitForTimeout(200);
    await page.fill('#act-amount', '150'); await page.click('.chip:has-text("1 sa 30 dk")'); await page.fill('#f-goals', '3');
    await page.click('#act-place'); await page.waitForTimeout(200);
    await page.click('text=Yeni mekân ekle'); await page.waitForTimeout(200);
    await page.fill('#pl-name', 'Yıldız Halısaha'); await page.click('#pl-paste-open'); await page.fill('#pl-paste', 'https://www.google.com/maps/place/x/@41.0436,29.0089,17z');
    await page.waitForTimeout(200); ok(await page.inputValue('#pl-city') === 'İstanbul', 'kıyıdaki nokta İstanbul (yurt dışı değil): ' + await page.inputValue('#pl-city'));
    await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(300);
    ok((await page.textContent('#act-place')).includes('Yıldız Halısaha'), 'mekân seçildi');
    await save();
    const d = await db(); const a = d.activities.find((x) => x.typeId === 'football'), pl = d.places.find((x) => x.name === 'Yıldız Halısaha');
    ok(a && a.cost && a.cost.amount === 150 && a.values.goals === 3 && a.end - a.start === 90 * 60000, 'futbol kaydı: ücret, gol, süre');
    ok(pl && Math.abs(pl.lat - 41.0436) < 1e-4 && a.placeId === pl.id, 'mekân linkten konumlu');
  });
  await step('futbol tekrar: yer ve ücret son maçtan', async () => {
    await page.click('button[aria-label="Aktivite ekle"]'); await page.click('.tcell:has-text("Futbol")'); await page.waitForTimeout(200);
    ok((await page.textContent('#act-place')).includes('Yıldız Halısaha') && await page.inputValue('#act-amount') === '150', 'son maçtan yer + ücret');
    await save(); ok((await db()).activities.filter((x) => x.typeId === 'football').length === 2, 'ikinci maç kaydedildi');
  });
  await step('para: gelir + Gelir-gider sekmesi', async () => {
    await page.evaluate(() => Nav.push(MoneyEditor, { kind: 'income' })); await page.waitForTimeout(200);
    await page.fill('#m-amount', '45000'); await page.fill('#m-note', 'Ekim maaşı');
    await page.click('.sheet >> nth=-1 >> .btn.primary'); await page.waitForTimeout(300);
    ok((await db()).money.some((m) => m.amount === 45000), 'gelir kaydedildi');
    const mv = await page.evaluate(() => Q.moneyMoves().filter((m) => m.activityId).length); ok(mv === 2, 'maç ücretleri Para\'da: ' + mv);
    await page.click('.tab:has-text("Gelir-gider")'); await page.waitForTimeout(300);
    ok((await page.textContent('#app')).includes('Ekim maaşı'), 'Gelir-gider sekmesinde görünüyor');
  });
  await step('Akış + harita', async () => {
    await page.click('.tab:has-text("Akış")'); await page.waitForTimeout(300);
    ok((await page.textContent('#app')).includes('Yıldız Halısaha'), 'Akış\'ta mekân kutusu');
    await page.click('#to-map'); await page.waitForTimeout(700);
    ok(await page.locator('.leaflet-container').count() > 0, 'harita açıldı');
    await page.evaluate(() => Nav.popAll()); await page.waitForTimeout(200);
  });
  await step('Arşiv', async () => {
    await page.click('.tab:has-text("Arşiv")'); await page.waitForTimeout(300);
    ok(await page.locator('.archlist .row').count() >= 20, 'Arşiv bölümleri');
    await archOpen(page, "Futbol"); await page.waitForTimeout(200);
    ok((await page.textContent('#app')).includes('Yıldız'), 'Arşiv › Futbol mekân');
  });
  await step('Ayarlar › Türler › alan ekle', async () => {
    await page.click('.tab:has-text("Ayarlar")'); await page.waitForTimeout(200);
    await page.click('.title:text-is("Türler")'); await page.waitForTimeout(400); await page.click('.row:has-text("Kitap okuma")'); await page.waitForTimeout(200);
    await page.click('text=+ Alan ekle'); await page.waitForTimeout(150);
    ok(await page.locator('.chip:has-text("Seçim listesi")').count() > 0, 'alan türleri listesi');
    await page.evaluate(() => Nav.popAll());
  });
  await step('ayrıntı sayfası', async () => {
    const id = (await db()).activities.find((x) => x.typeId === 'football').id;
    await page.evaluate((i) => Nav.push(ActivityDetail, { id: i }), id); await page.waitForTimeout(200);
    ok((await page.textContent('.sheet >> nth=-1')).includes('150'), 'ayrıntıda ücret');
  });
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); if (errs.length) bad++;
  console.log(bad ? bad + ' FAIL' : 'ALL OK');
  await b.close();
})();
