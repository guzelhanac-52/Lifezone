const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const W = __dirname + '/', S = (process.env.SHOTS || '/tmp/shots/');
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = [];
  const d0 = new Date(); d0.setHours(0, 0, 0, 0); const T = (h, m = 0) => d0.getTime() + (h * 60 + m) * 60e3;
  const places = [{ id: 'ev', name: 'Ev', city: 'İstanbul', lat: 41.0055, lon: 28.9770, exact: true }, { id: 'brb', name: 'Berber Ali', city: 'İstanbul', lat: 41.0110, lon: 28.9830, exact: true },
    { id: 'kdk', name: 'Kadıköy Kahve', city: 'İstanbul', lat: 40.9905, lon: 29.0250, exact: true }];
  const acts = [
    { id: 'a1', typeId: 'transport', start: T(9, 40), end: T(9, 55), values: { from: 'ev', to: 'brb', by: 'Yaya' } },
    { id: 'a2', typeId: 'haircut', start: T(10), end: T(10, 30), placeId: 'brb', values: { where: 'Berberde', what: 'Saç' }, cost: { amount: 400 } },
    { id: 'a3', typeId: 'transport', start: T(10, 45), end: T(11, 10), values: { from: 'brb', to: 'kdk', by: 'Vapur' }, cost: { amount: 35 } },
    { id: 'a4', typeId: 'coffee', start: T(11, 20), placeId: 'kdk', values: {} }];
  const pre = { activities: acts, places };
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
  await page.click('button[aria-label="Aktivite ekle"]'); await page.evaluate(() => Nav.push(ActivityEditor, { typeId: 'transport', closeAll: true })); await page.waitForTimeout(200);
  console.log('from prefill:', await page.textContent('#f-from'));
  await page.click('#f-to'); await page.click('.sheet:last-child .row:has-text("Ev")'); await page.waitForTimeout(100);
  await page.selectOption('#f-by', 'Taksi'); await page.fill('#act-amount', '180');
  await page.screenshot({ path: S + 'tr1-form.png', fullPage: true });
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(250);
  await page.screenshot({ path: S + 'tr2-zaman.png' });
  await page.click('.tab:has-text("Akış")'); await page.click('#to-map'); await page.waitForTimeout(800);
  await page.screenshot({ path: S + 'tr3-map.png' });
  console.log('veh lines:', await page.locator('path.lz-veh').count(), '| rows:', await page.$$eval('.tlmove.veh b', (x) => x.map((e) => e.textContent).join('|')));
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); await b.close();
})();
