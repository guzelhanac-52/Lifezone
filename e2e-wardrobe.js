const { chromium } = require('playwright'); const fs = require('fs');
const archOpen = async (page, t) => { // v0.59: Arşiv liste; gerekiyorsa geri dön, Sağlık alt bölümleri Sağlık'ın içinde
  for (let i = 0; i < 3 && await page.isVisible('#arch-back'); i++) { await page.click('#arch-back'); await page.waitForTimeout(120); }
  if (['Boy-kilo', 'Tahliller', 'Görüntüleme', 'Tedavi', 'İlaçlar', 'Raporlar', 'Aşılar', 'Alerjiler'].some((h) => t.startsWith(h))) { await page.click('.archlist .row[data-sec="saglik"]'); await page.waitForTimeout(150); }
  await page.click(`.archlist .row:has(.title:has-text("${t}"))`); };
(async () => {
  const W = __dirname + '/', S = (process.env.SHOTS || '/tmp/shots/');
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = [];
  const now = Date.now(), D = 86400e3;
  const items = [], acts = [];
  const pre = { items, activities: acts, places: [{ id: 'p1', name: 'Cinemaximum Kanyon', lat: 41.08, lon: 29.01 }] };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await ctx.addInitScript((d) => { if (!sessionStorage.getItem('x')) { localStorage.setItem('lifezone.local.v1', d); sessionStorage.setItem('x', 1); } localStorage.setItem('lifezone.tab', 'timeline'); }, JSON.stringify(pre));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  await page.route('**/*', (route) => { const u = route.request().url();
    const map = { 'standalone.umd.js': 'vendor/preact-htm.umd.js', 'leaflet/1.9.4/leaflet.js': 'vendor/leaflet.js', 'leaflet.markercluster.js': 'vendor/leaflet.markercluster.js' };
    for (const [k, v] of Object.entries(map)) if (u.includes(k)) return route.fulfill({ body: fs.readFileSync(W + v), contentType: 'application/javascript' });
    if (u.startsWith('http://app.test')) return route.fulfill({ body: `<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"></head><body>${body}</body></html>`, contentType: 'text/html' });
    return route.abort(); });
  await page.goto('http://app.test/'); await page.waitForTimeout(900);
  const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('lifezone.local.v1')));
  for (const [title, kind, brand, amt] of [['Beyaz sneaker', 'Casual Ayakkabı', 'Adidas', '3500'], ['Lacivert kazak', 'Kazak', 'Mavi', '1200'], ['Kot pantolon', 'Kot Pantolon', 'Mavi', '1800']]) {
    await page.click('button[aria-label="Aktivite ekle"]'); await page.evaluate(() => Nav.push(ItemEditor, { typeId: 'i_clothes', closeAll: true })); await page.waitForTimeout(200);
    await page.fill('#item-title', title); await page.selectOption('#f-kind', kind); await page.fill('#f-brand', brand); await page.fill('#buy-amount', amt); await page.waitForTimeout(100);
    if (kind === 'Casual Ayakkabı') { console.log('seg:', (await page.locator('.sheet:last-child .seg >> nth=0 >> button').allTextContents()).join('/'), '| cat:', await page.textContent('#buy-cat')); await page.screenshot({ path: S + 'wd1.png', fullPage: true }); }
    await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(300);
  }
  const its = (await db()).items; console.log('items:', JSON.stringify(its.map((i) => [i.title, i.status, i.buy.category])));
  await page.click('.tab:has-text("Arşiv")'); await archOpen(page, "Gardırop"); await page.waitForTimeout(300); await page.click('#wd-view .chip:has-text("Liste")'); await page.waitForTimeout(200);
  await page.screenshot({ path: S + 'wd2.png', fullPage: true });
  await page.click('.row:has-text("Beyaz sneaker")'); await page.waitForTimeout(300); await page.screenshot({ path: S + 'wd3.png', fullPage: true });
  await page.click('.sheet:last-child .seg button:has-text("Artık yok")'); await page.waitForTimeout(200);
  // v0.88.4: neden + not sorulur
  await page.click('#end-why .chip:has-text("Başkasına verdim")'); await page.fill('#end-note', 'Kardeşime'); await page.click('#end-save'); await page.waitForTimeout(300);
  { const x = (await db()).items.find((i) => i.title === 'Beyaz sneaker'); console.log((x.endReason === 'Başkasına verdim' && x.endNote === 'Kardeşime' && x.finishedAt ? 'OK' : 'FAIL') + ' çıkarma nedeni/not: ' + x.endReason + ' / ' + x.endNote); }
  console.log(((await page.textContent('#item-why')) === 'Başkasına verdim' ? 'OK' : 'FAIL') + ' detayda neden');
  console.log('gone status:', (await db()).items.find((i) => i.title === 'Beyaz sneaker').status);
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); await b.close();
})();
