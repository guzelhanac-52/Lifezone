// v0.18: tam ekran harita, Yoğunluk (ısı haritası) sekmesi, başlıkta sürüm numarası.
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const W = __dirname + '/', S = (process.env.SHOTS || '/tmp/shots/');
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = [];
  const places = [], activities = [];
  const rnd = (i) => (Math.sin(i * 12.9898) * 43758.5453) % 1;
  for (let i = 0; i < 40; i++) places.push({ id: 'p' + i, name: 'Yer ' + i, city: 'Ankara', lat: 39.92 + rnd(i) * 0.06, lon: 32.80 + rnd(i + 99) * 0.08, exact: true });
  for (let i = 0; i < 160; i++) activities.push({ id: 'a' + i, typeId: 'coffee', start: Date.now() - (i + 1) * 3 * 3600e3, placeId: 'p' + (i % 7 === 0 ? i % 40 : i % 5), values: {} });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  await ctx.addInitScript((d) => { if (!sessionStorage.getItem('x')) { localStorage.setItem('lifezone.local.v1', d); sessionStorage.setItem('x', 1); } localStorage.setItem('lifezone.tab', 'timeline'); localStorage.setItem('lifezone.maptab', 'day'); }, JSON.stringify({ places, activities }));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  await page.route('**/*', (route) => { const u = route.request().url();
    const map = { 'standalone.umd.js': 'vendor/preact-htm.umd.js', 'leaflet/1.9.4/leaflet.js': 'vendor/leaflet.js', 'leaflet.markercluster.js': 'vendor/leaflet.markercluster.js' };
    for (const [k, v] of Object.entries(map)) if (u.includes(k)) return route.fulfill({ body: fs.readFileSync(W + v), contentType: 'application/javascript' });
    if (u.startsWith('http://app.test')) return route.fulfill({ body: `<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"></head><body>${body}</body></html>`, contentType: 'text/html' });
    return route.abort(); });
  const ok = (cond, msg) => console.log((cond ? 'OK   ' : 'FAIL ') + msg);
  await page.goto('http://app.test/'); await page.waitForTimeout(900);
  ok(/^v0\.\d+/.test(await page.textContent('#top-version')), 'başlıkta sürüm: ' + await page.textContent('#top-version'));
  await page.click('#to-map'); await page.waitForTimeout(800);
  // Tam ekran
  await page.click('#map-full'); await page.waitForTimeout(400);
  const box = await page.locator('.gtl').boundingBox();
  ok(box.height >= 840 && !(await page.locator('.gtl-panel').isVisible()), 'tam ekran: harita bütün ekran, panel gizli (' + box.height + ')');
  await page.screenshot({ path: S + 'ht1-full.png' });
  // Tam ekranda Yoğunluk
  await page.click('.gfull-tabs .chip:has-text("Yoğunluk")'); await page.waitForTimeout(700);
  const colored = await page.evaluate(() => { const c = document.querySelector('canvas.lz-heat'); if (!c) return -1; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0, red = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) { n++; if (d[i - 3] > 200 && d[i - 2] < 120) red++; } return [n, red]; });
  ok(colored !== -1 && colored[0] > 1000 && colored[1] > 50, 'ısı haritası çizildi, yoğun yerler kırmızı: ' + colored);
  await page.screenshot({ path: S + 'ht2-heat.png' });
  await page.click('#map-full'); await page.waitForTimeout(400);
  ok(await page.locator('.gtl-panel').isVisible(), 'tam ekrandan çıkınca panel geri geldi');
  ok(+(await page.textContent('#heat-n')) === new Set(activities.map((a) => a.placeId)).size, 'Yoğunluk paneli: yer sayısı ' + await page.textContent('#heat-n'));
  await page.click('.chip:has-text("Son 30 gün")'); await page.waitForTimeout(500);
  ok(await page.locator('canvas.lz-heat').count() === 1, 'dönem değişince katman yenilendi');
  // v0.32: yollar ısınmaz; sadece nereden/nereye yerleri.
  const hp = await page.evaluate(() => {
    const ps = Store.list('places').filter(hasLoc).slice(0, 2);
    const line = [[ps[0].lat, ps[0].lon], [(ps[0].lat + ps[1].lat) / 2 + 0.01, (ps[0].lon + ps[1].lon) / 2], [ps[1].lat, ps[1].lon]];
    const v = { from: ps[0].id, to: ps[1].id, by: 'Araba' };
    Store.save('activities', { typeId: 'transport', start: Date.now() - 3600e3, end: Date.now() - 3000e3, values: v, route: { mode: routeModeOf('Araba'), ends: [ps[0].id, ps[1].id], via: [], line: encodeLine(line), km: 5 } });
    return heatPoints('all').filter((p) => p[2] < 1).length;
  });
  ok(hp === 0, 'rota boyunca nokta yok (yollar ısınmaz): ' + hp);
  await page.screenshot({ path: S + 'ht3-panel.png' });
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); await b.close();
})();
