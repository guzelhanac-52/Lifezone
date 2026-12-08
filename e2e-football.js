const { chromium } = require('playwright'); const fs = require('fs');
const archOpen = async (page, t) => { // v0.59: Arşiv liste; gerekiyorsa geri dön, Sağlık alt bölümleri Sağlık'ın içinde
  for (let i = 0; i < 3 && await page.isVisible('#arch-back'); i++) { await page.click('#arch-back'); await page.waitForTimeout(120); }
  if (['Boy-kilo', 'Tahliller', 'Görüntüleme', 'Tedavi', 'İlaçlar', 'Raporlar', 'Aşılar', 'Alerjiler'].some((h) => t.startsWith(h))) { await page.click('.archlist .row[data-sec="saglik"]'); await page.waitForTimeout(150); }
  await page.click(`.archlist .row:has(.title:has-text("${t}"))`); };
(async () => {
  const W = __dirname + '/', S = (process.env.SHOTS || '/tmp/shots/');
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = [];
  const now = Date.now(), D = 86400e3, acts = [];
  const places = [{ id: 'p1', name: 'Yıldız Halısaha', city: 'İstanbul', lat: 41, lon: 29 }, { id: 'p2', name: 'Arena Spor', city: 'İstanbul', lat: 41, lon: 29 }];
  const R = ['Galibiyet', 'Beraberlik', 'Mağlubiyet'];
  for (let i = 2; i < 200; i += 4) {
    const t = new Date(now - i * D); t.setHours(21, 0, 0, 0);
    acts.push({ id: 'f' + i, typeId: 'football', start: t.getTime(), end: t.getTime() + (i % 3 ? 60 : 90) * 60e3, placeId: i % 5 ? 'p1' : 'p2', values: { score: '5-3', goals: i % 4, result: R[i % 3] }, cost: { amount: 150, income: false, category: 'Spor' } });
  }
  const pre = { activities: acts, places, meta: [{ id: 'seed', v: 9 }],
    types: [{ id: 'gym', name: 'Spor salonu', emoji: '🏋️', mode: 'activity', fields: [], order: 1 }, { id: 'i_newspaper', name: 'Gazete', emoji: '🗞️', mode: 'item', usesCost: true, fields: [{ id: 'genre', name: 'Tür', kind: 'choice', options: ['Günlük', 'Haftalık'] }], order: 30 }, { id: 'football', name: 'Halısaha', emoji: '⚽', color: '#16a34a', mode: 'activity', usesCost: true, usesPlace: true, fields: [{ id: 'score', name: 'Skor', kind: 'text' }, { id: 'goals', name: 'Attığım gol', kind: 'number' }, { id: 'perf', name: 'Performans', kind: 'rating' }], order: 0 }] };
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
  console.log('type name:', await page.evaluate(() => JSON.parse(localStorage.getItem('lifezone.local.v1')).types.find((t) => t.id === 'football').name));
  await page.click('button[aria-label="Aktivite ekle"]'); await page.click('.tcell:has-text("Futbol")'); await page.waitForTimeout(200);
  console.log('dur:', await page.inputValue('#act-dur-h'), 'h', await page.inputValue('#act-dur-m'), '| place:', await page.textContent('.sheet:last-child .row.tap:has(.badge) .title'), '| fee:', await page.inputValue('#act-amount'));
  await page.click('.sheet:last-child .seg button:has-text("Galibiyet")');
  await page.click('#f-boots'); await page.click('.btn:has-text("+ Yeni krampon")'); await page.fill('#item-title', 'Nike Phantom'); await page.waitForTimeout(100);
  await page.screenshot({ path: S + 'fb0-cleat.png', fullPage: true });
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(200);
  console.log('boots:', await page.textContent('#f-boots'));
  await page.screenshot({ path: S + 'fb1-form.png', fullPage: true });
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(250);
  const last = await page.evaluate(() => JSON.parse(localStorage.getItem('lifezone.local.v1')).activities.find((a) => a.createdAt));
  console.log('saved:', JSON.stringify({ v: last.values, p: last.placeId, c: last.cost && last.cost.amount }));
  await page.click('button[aria-label="Aktivite ekle"]'); await page.waitForTimeout(150);
  console.log('gym hidden:', await page.locator('.tcell:has-text("Spor salonu")').count() === 0);
  await page.click('.tcell:has-text("Futbol")'); await page.waitForTimeout(150); console.log('boots prefilled:', await page.textContent('#f-boots'));
  await page.click('.sheet >> nth=-1 >> .linkbtn:has-text("Geri")'); await page.waitForTimeout(150);
  await page.evaluate(() => Nav.push(ItemEditor, { typeId: 'i_newspaper', closeAll: true })); await page.waitForTimeout(150);
  await page.fill('#item-title', 'Sözcü'); console.log('np date:', await page.inputValue('#f-pubDate'));
  await page.fill('#buy-amount', '20'); await page.fill('#buy-seller', 'Bakkal');
  await page.screenshot({ path: S + 'np1-form.png', fullPage: true });
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(250);
  const np = await page.evaluate(() => JSON.parse(localStorage.getItem('lifezone.local.v1')).items.find((i) => i.title === 'Sözcü'));
  console.log('np saved:', JSON.stringify({ s: np.status, v: np.values.pubDate > 0, b: np.buy && np.buy.amount, sel: np.buy && np.buy.seller }));
  await page.click('.tab:has-text("Arşiv")'); await archOpen(page, "Futbol"); await page.waitForTimeout(300);
  { const r = await page.evaluate(() => ({ m: !!document.querySelector('#fb-monthly svg'), tr: !!document.querySelector('#rh-units'), f: [...document.querySelectorAll('#fb-form .res')].map((b) => b.className.split(' ')[1] + ':' + b.textContent).join(',') }));
    console.log((r.m && !r.tr ? 'OK' : 'FAIL') + ' v0.70 aylık maç sayısı grafiği (haftalık/yıllık yok)');
    console.log((r.f.split(',').length === 10 && /win:G/.test(r.f) && /draw:B/.test(r.f) && /loss:M/.test(r.f) ? 'OK' : 'FAIL') + ' v0.70 son 10 maç G/B/M renkli: ' + r.f);
    await page.locator('#fb-monthly').scrollIntoViewIfNeeded(); await page.screenshot({ path: S + 'fb-v070-monthly.png' });
    await page.locator('#fb-form').scrollIntoViewIfNeeded(); await page.screenshot({ path: S + 'fb-v070-form.png' });
    await page.click('#fb-monthly-units .chip:has-text("Yıllık")'); await page.waitForTimeout(200);
    const ar = await page.evaluate(() => document.querySelector('#fb-monthly svg').getAttribute('aria-label'));
    console.log((/^Yıllara göre maç sayısı: [1-9]\d* maç$/.test(ar) ? 'OK' : 'FAIL') + ' v0.71.1 futbol Yıllık: ' + ar);
    await page.locator('#fb-monthly').scrollIntoViewIfNeeded(); await page.screenshot({ path: S + 'fb-v0711-yearly.png' });
    await page.click('#fb-monthly-units .chip:has-text("Aylık")'); await page.waitForTimeout(150); }
  await page.locator('.section-h:has-text("Kramponlarım")').scrollIntoViewIfNeeded(); await page.evaluate(() => ([...document.querySelectorAll('.sheet-b')].pop() || document.scrollingElement).scrollBy(0, 250)); await page.waitForTimeout(150);
  await page.screenshot({ path: S + 'fb2-stats.png' });
  await page.evaluate(() => ([...document.querySelectorAll('.sheet-b')].pop() || document.scrollingElement).scrollTo(0, 1400)); await page.waitForTimeout(150);
  await page.screenshot({ path: S + 'fb3-stats.png' });
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); await b.close();
})();
