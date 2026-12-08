const { chromium } = require('playwright'); const fs = require('fs');
// v0.69 (Ahmet): Arşiv'de Kahvaltı / Öğle yemeği / Akşam yemeği ayrı bölüm + istatistik (MealStats src/stats.js). Ara öğün kaydı varsa 'Ara öğün' bölümü.
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const W = __dirname + '/', S = (process.env.SHOTS || '/tmp/shots/');
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = [];
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => { localStorage.setItem('lifezone.tab', 'timeline'); });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  await page.route('**/*', (route) => { const u = route.request().url();
    const map = { 'standalone.umd.js': 'vendor/preact-htm.umd.js', 'leaflet/1.9.4/leaflet.js': 'vendor/leaflet.js', 'leaflet.markercluster.js': 'vendor/leaflet.markercluster.js' };
    for (const [k, v] of Object.entries(map)) if (u.includes(k)) return route.fulfill({ body: fs.readFileSync(W + v), contentType: 'application/javascript' });
    if (u.startsWith('http://app.test')) return route.fulfill({ body: `<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"></head><body>${body}</body></html>`, contentType: 'text/html' });
    return route.abort(); });
  await page.goto('http://app.test/'); await page.waitForTimeout(900);
  // Veri yokken: bölüm açılıyor, 'Kahvaltı ekle' görünüyor
  await page.click('.tab:has-text("Arşiv")'); await page.waitForTimeout(300);
  await page.click('.archlist .row[data-sec="breakfast"]'); await page.waitForTimeout(200);
  ok(await page.isVisible('#meal-add') && (await page.textContent('#meal-add')).includes('Kahvaltı ekle'), 'boş Kahvaltı: ekle düğmesi');
  await page.click('#meal-add'); await page.waitForTimeout(250);
  ok(await page.isVisible('.sheet:last-child .seg button.on:has-text("Kahvaltı")'), 'ekle → Kahvaltı seçili form');
  await page.goto('http://app.test/'); await page.waitForTimeout(900);
  const n = await page.evaluate(() => {
    const home = Store.list('places')[0] && Store.list('places')[0].id;
    const rid = Store.save('places', { name: 'Köfteci', lat: 39.9, lng: 32.8 });
    const d = (n, h, m = 0) => { const x = new Date(); x.setDate(x.getDate() - n - 1); x.setHours(h, m, 0, 0); return x.getTime(); };
    let c = 0;
    for (let i = 0; i < 40; i++) {
      if (i % 4 !== 3) { Store.save('activities', { typeId: 'food', start: d(i, 8, i % 3 * 15), end: d(i, 8, i % 3 * 15) + 20 * 60e3, placeId: home, values: { meal: 'Kahvaltı', source: i % 5 === 0 ? 'Dışarıdan alındı' : 'Ev yapımı' }, ...(i % 5 === 0 ? { cost: { amount: 150, income: false } } : {}) }); c++; }
      if (i % 2 === 0) Store.save('activities', { typeId: 'food', start: d(i, 13), end: d(i, 13) + 30 * 60e3, placeId: i % 4 === 0 ? rid : home, values: i % 4 === 0 ? { meal: 'Öğle yemeği', placeRate: 4 } : { meal: 'Öğle yemeği', source: 'Sipariş edildi', from: 'Yemeksepeti', rating: 5 }, cost: { amount: 300, income: false } });
      Store.save('activities', { typeId: 'food', start: d(i, 20), end: d(i, 20) + 45 * 60e3, placeId: home, values: { meal: 'Akşam yemeği', source: 'Ev yapımı' } });
    }
    Store.save('activities', { typeId: 'food', start: d(1, 0, 30), end: d(1, 1), placeId: home, values: { meal: 'Akşam yemeği', source: 'Ev yapımı' } }); // gece yarısından sonra
    Store.save('activities', { typeId: 'food', start: d(2, 16), end: d(2, 16) + 600e3, placeId: home, values: { meal: 'Ara öğün', source: 'Ev yapımı' } });
    return c;
  });
  await page.click('.tab:has-text("Arşiv")'); await page.waitForTimeout(300);
  for (let i = 0; i < 3 && await page.isVisible('#arch-back'); i++) await page.click('#arch-back');
  const rows = await page.$$eval('.archlist .row', (x) => x.map((e) => e.dataset.sec));
  ok(rows.join().includes('intimacy,breakfast,lunch,dinner,snack,football'), 'üç öğün ayrı + Ara öğün kaydı olunca Ara öğün: ' + rows.join());
  ok((await page.textContent('.archlist .row[data-sec="breakfast"] .sub')).includes(n + ' kayıt'), 'satır özeti yalnız kahvaltı: ' + n);
  ok((await page.textContent('.archlist .row[data-sec="lunch"] .sub')).includes('20 kayıt'), 'satır özeti yalnız öğle: 20');
  await page.screenshot({ path: S + 'meal0-list.png' });
  // Kahvaltı
  await page.click('.archlist .row[data-sec="breakfast"]'); await page.waitForTimeout(250);
  const bt = await page.textContent('.mealstats');
  ok(await page.isVisible('#meal-count') && bt.includes('Son kahvaltıdan beri') && bt.includes(n + ' kez'), 'Kahvaltı: kaç kez, toplam');
  ok(await page.isVisible('#meal-ticks') && (await page.locator('#meal-ticks .tk.ok').count()) > 0 && (await page.textContent('#meal-ticks')).includes('🏠'), 'tikli takvim (🏠 ev yapımı)');
  ok((await page.textContent('#meal-clock')).includes('08:'), 'ortalama saat 08:xx: ' + (await page.textContent('#meal-clock')));
  ok(await page.isVisible('#meal-sched circle.bar.food'), 'kahvaltı saatleri grafiği');
  ok(await page.isVisible('#meal-how') && (await page.textContent('#meal-how')).includes('Dışarıdan alındı'), 'Nasıl dağılımı');
  ok(await page.isVisible('#meal-spend') && await page.isVisible('#meal-units'), 'harcama ve süre grafiği (Haftalık/Aylık/Yıllık)');
  await page.click('#meal-spend-units .chip:has-text("Yıllık")'); await page.waitForTimeout(100);
  ok(errs.length === 0, 'Yıllık harcama hatasız');
  await page.setViewportSize({ width: 390, height: 3400 }); await page.waitForTimeout(150); await page.screenshot({ path: S + 'meal1-kahvalti.png' }); await page.setViewportSize({ width: 390, height: 844 });
  ok((await page.textContent('#all-recs')).includes('Tüm kahvaltı verilerimi göster (' + n + ')'), 'Tüm kahvaltı verilerim (' + n + ')');
  await page.click('#all-recs'); await page.waitForTimeout(200);
  ok((await page.textContent('.sheet:last-child')).includes(n + ' kayıt'), 'tüm kahvaltı kayıtları sayfası');
  await page.click('.sheet >> nth=-1 >> .linkbtn:has-text("Geri")'); await page.waitForTimeout(200);
  // Öğle: mekân, nereden, puanlar
  await page.click('#arch-back'); await page.click('.archlist .row[data-sec="lunch"]'); await page.waitForTimeout(250);
  const lt = await page.textContent('.mealstats');
  ok(lt.includes('Yemeksepeti') && lt.includes('Köfteci') && lt.includes('Dışarıda yedim') && lt.includes('Mekân puanım') && lt.includes('Ücretli öğün başına'), 'Öğle: nereden, mekân, dışarıda, puan, ücret');
  await page.setViewportSize({ width: 390, height: 3400 }); await page.waitForTimeout(150); await page.screenshot({ path: S + 'meal2-ogle.png' }); await page.setViewportSize({ width: 390, height: 844 });
  // Akşam: gece yarısından sonraki en geç
  await page.click('#arch-back'); await page.click('.archlist .row[data-sec="dinner"]'); await page.waitForTimeout(250);
  ok((await page.textContent('.mealstats')).includes('00:30'), 'Akşam: en geç 00:30 (gece yarısı sonrası)');
  ok((await page.textContent('#all-recs')).includes('(41)'), 'Tüm akşam yemeği (41)');
  await page.screenshot({ path: S + 'meal3-aksam.png', fullPage: true });
  await page.click('#arch-back'); await page.click('.archlist .row[data-sec="snack"]'); await page.waitForTimeout(250);
  ok((await page.textContent('#all-recs')).includes('(1)'), 'Ara öğün (1)');
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); console.log(fails ? fails + ' FAIL' : 'ALL OK'); await b.close();
})();
