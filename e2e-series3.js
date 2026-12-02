const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const W = __dirname + '/', S = (process.env.SHOTS || '/tmp/shots/');
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = [];
  const now = Date.now(), D = 86400e3;
  const items = [{ id: 'd1', typeId: 'i_series', title: 'Dark', status: 'queue', values: { numbering: 'Sezon ve bölüm' }, seasons: [3, 4], createdAt: now - 90 * D },
    { id: 'd2', typeId: 'i_series', title: 'Kurtlar', status: 'queue', values: { numbering: 'Sezon ve bölüm' }, seasons: [5, 5, 5], createdAt: now - 90 * D }];
  const acts = [{ id: 'x1', typeId: 'series_watch', start: now - 2 * D, end: now - 2 * D + 45 * 60e3, values: { series: 'd2', season: 3, episode: 1, rating: 6 } }];
  const pre = { items, activities: acts, meta: [{ id: 'prefs', homeId: 'ph' }], places: [{ id: 'ph', name: 'Evim', lat: 39.9, lng: 32.8 }] };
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
  // 1) Dark: hepsini izledim, yıl 2019, Netflix, 9/10
  await page.evaluate("Nav.push(ItemDetail, { id: 'd1' })"); await page.waitForTimeout(300);
  await page.click('#past-add'); await page.waitForTimeout(200);
  console.log('sum all:', await page.textContent('#past-sum'));
  await page.click('.vwhen button:has-text("Yıl")'); await page.fill('#v-year', '2019'); await page.selectOption('#past-plat', 'Netflix');
  await page.click('#past-rate button >> nth=8');
  await page.screenshot({ path: S + 'sr31-past.png', fullPage: true });
  await page.click('#past-save'); await page.waitForTimeout(400);
  let d = await db(); const p1 = d.activities.find((a) => a.values && a.values.past && a.values.series === 'd1');
  console.log('saved:', JSON.stringify({ approx: p1.approx, v: p1.values, place: p1.placeId }), '| status', d.items.find((i) => i.id === 'd1').status);
  console.log('detail list:', (await page.textContent('#past-list')).replace(/\s+/g, ' '), '| avg:', (await page.textContent('#item-avg')).replace(/\s+/g, ' '));
  console.log('grid on:', await page.locator('.ep.on').count());
  await page.screenshot({ path: S + 'sr32-detail.png', fullPage: true });
  // 2) Kurtlar: 1. sezon (bilinmiyor) + 2. sezonun 3. bölümüne kadar (Lise)
  await page.goto('http://app.test/'); await page.waitForTimeout(800);
  await page.evaluate("Nav.push(ItemDetail, { id: 'd2' })"); await page.waitForTimeout(300);
  await page.click('#past-add'); await page.click('#past-mode button:has-text("Bir sezon")'); await page.waitForTimeout(100);
  console.log('season sum:', await page.textContent('#past-sum'));
  await page.click('#past-save'); await page.waitForTimeout(300);
  await page.click('#past-add'); await page.click('#past-mode button:has-text("Şuraya kadar")'); await page.selectOption('#past-season', '2'); await page.selectOption('#past-ep', '3'); await page.waitForTimeout(100);
  console.log('upto sum:', await page.textContent('#past-sum'));
  await page.click('.vwhen button:has-text("Dönem")'); await page.click('.vchips button:has-text("Lise")');
  await page.click('#past-save'); await page.waitForTimeout(300);
  d = await db(); console.log('d2 status:', d.items.find((i) => i.id === 'd2').status, '| past count', d.activities.filter((a) => a.values && a.values.past && a.values.series === 'd2').length);
  console.log('d2 list:', (await page.textContent('#past-list')).replace(/\s+/g, ' '));
  // 3) Yeni izleme: sıradaki bölüm geçmişten sonra değil, en son izlenenden (3x1) sonra → 3x2; ✅ işaretleri
  await page.goto('http://app.test/'); await page.waitForTimeout(800);
  await page.click('button[aria-label="Aktivite ekle"]'); await page.click('.tcell:has-text("Dizi izleme")'); await page.waitForTimeout(200);
  console.log('watch prefill:', await page.textContent('#f-series'), await page.inputValue('#f-season'), await page.inputValue('#f-episode'), '|', (await page.locator('#f-season option').allTextContents()).join(','));
  await page.selectOption('#f-season', '2'); await page.waitForTimeout(100);
  console.log('s2 →', await page.inputValue('#f-episode'), (await page.locator('#f-episode option').allTextContents()).join(','));
  // 4) Akış, harita ve belirsiz ziyaretlerde görünmez
  const vis = await page.evaluate(() => ({ feed: Q.feedActivities().filter((a) => a.values && a.values.past).length, map: Q.mapActivities().filter((a) => a.values && a.values.past).length, approx: Q.approxActivities().length }));
  console.log('hidden:', JSON.stringify(vis));
  // 5) Düzenle → sil
  await page.goto('http://app.test/'); await page.waitForTimeout(800);
  await page.evaluate("Nav.push(ItemDetail, { id: 'd1' })"); await page.waitForTimeout(300);
  await page.click('#past-list .row'); await page.waitForTimeout(200);
  console.log('edit mode:', await page.locator('#past-mode button.on, #past-mode button[aria-pressed=true]').allTextContents(), '| rate', await page.textContent('#past-rate-val'), '| year', await page.inputValue('#v-year'));
  await page.click('#past-del'); await page.waitForTimeout(200); await page.click('.btn:has-text("Sil") >> nth=-1'); await page.waitForTimeout(400);
  d = await db(); console.log('after del:', d.activities.filter((a) => a.values && a.values.past && a.values.series === 'd1').length, '| status', d.items.find((i) => i.id === 'd1').status);
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); await b.close();
})();
