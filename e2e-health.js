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
  for (let i = 0; i < 14; i++) { const st = Date.now() - (14 - i) * 9 * 86400e3; acts.push({ id: 'm' + i, typeId: 'measure', start: st, values: { weight: Math.round((82 - i * 0.45 + (i % 3) * 0.3) * 10) / 10, ...(i === 0 ? { height: 178 } : {}), ...(i % 4 === 0 ? { pulse: 68 + i, spo2: 97 + (i % 3), temp: 36.4 + (i % 5) / 10, sys: 118 + i, dia: 76 + (i % 4) } : {}) } }); }
  const pre = { items, activities: acts, places: [{ id: 'p1', name: 'Cinemaximum Kanyon', lat: 41.08, lon: 29.01 }] };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await ctx.addInitScript((d) => { if (!sessionStorage.getItem('x')) { localStorage.setItem('lifezone.local.v1', d); sessionStorage.setItem('x', 1); } localStorage.setItem('lifezone.dayview', 'list'); localStorage.setItem('lifezone.tab', 'timeline'); }, JSON.stringify(pre));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  await page.route('**/*', (route) => { const u = route.request().url();
    const map = { 'standalone.umd.js': 'vendor/preact-htm.umd.js', 'leaflet/1.9.4/leaflet.js': 'vendor/leaflet.js', 'leaflet.markercluster.js': 'vendor/leaflet.markercluster.js' };
    for (const [k, v] of Object.entries(map)) if (u.includes(k)) return route.fulfill({ body: fs.readFileSync(W + v), contentType: 'application/javascript' });
    if (u.startsWith('http://app.test')) return route.fulfill({ body: `<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"></head><body>${body}</body></html>`, contentType: 'text/html' });
    return route.abort(); });
  await page.goto('http://app.test/'); await page.waitForTimeout(900);
  const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('lifezone.local.v1')));
  await page.click('button[aria-label="Aktivite ekle"]'); await page.click('.tcell:has-text("Sağlık ölçümü")'); await page.waitForTimeout(200);
  console.log('height prefill:', await page.inputValue('#f-height'), '| weight empty:', await page.inputValue('#f-weight') === '');
  await page.fill('#f-weight', '75,4'); await page.fill('#f-pulse', '64'); await page.waitForTimeout(100);
  console.log('bmi:', await page.textContent('#bmi-card'));
  await page.screenshot({ path: S + 'hl1.png', fullPage: true });
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(300);
  const x = (await db()).activities.filter((q) => q.typeId === 'measure').sort((a, b) => b.start - a.start)[0];
  console.log('saved:', JSON.stringify(x.values));
  // Sağlık ölçümü akışta/takvimde, aramada ve haritada görünmemeli (yalnız Arşiv › Sağlık).
  const inFeed = await page.locator('.tl-item:has-text("Sağlık"), .tl-item:has-text("🩺")').count();
  console.log(inFeed === 0 ? 'OK not in feed' : 'FAIL measure in feed: ' + inFeed);
  const hidden = await page.evaluate(() => [Q.feedActivities().some((a) => a.typeId === 'measure'), Q.mapActivities().some((a) => a.typeId === 'measure'), Q.activities().some((a) => a.typeId === 'measure')]);
  console.log(!hidden[0] && !hidden[1] && hidden[2] ? 'OK hidden from feed+map, kept for stats' : 'FAIL hidden=' + JSON.stringify(hidden));
  await page.click('.tab:has-text("Arşiv")'); await archOpen(page, "Boy-kilo"); await page.waitForTimeout(300);
  await page.screenshot({ path: S + 'hl2.png', fullPage: true });
  await page.click('.chip:has-text("Son 3 ay")'); await page.waitForTimeout(200);
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); await b.close();
})();
