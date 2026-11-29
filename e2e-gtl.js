// Zaman çizelgesi haritası: Gün / Yerler / Şehirler / Dünya sekmeleri (telefon + iPad), sade ve karolu altlık.
const { chromium } = require('playwright'); const fs = require('fs');
const W = __dirname + '/', OUT = process.env.SHOTS || '/tmp/shots/';
(async () => {
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = [];
  const now = new Date(); const at = (h, m, dd = 0) => { const d = new Date(now); d.setHours(h, m, 0, 0); return d.getTime() - dd * 86400000; };
  const ago = (min) => now.getTime() - min * 60000;
  const pre = {
    places: [
      { id: 'p1', name: 'Ev (30 Ağustos)', city: 'Ankara', lat: 39.947, lon: 32.66, exact: true },
      { id: 'p2', name: 'Starbucks', city: 'Ankara', lat: 39.91, lon: 32.85, exact: true },
      { id: 'p3', name: 'Cabir Deluxe Hotel Sapanca', city: 'Sakarya', lat: 40.69, lon: 30.27, exact: true },
      { id: 'p4', name: 'Grand Özeren Otel', city: 'Burdur', lat: 37.72, lon: 30.29, exact: true },
      { id: 'p5', name: 'Dedeman Şanlıurfa', city: 'Şanlıurfa', lat: 37.16, lon: 38.79, exact: true },
      { id: 'p6', name: 'Café de Flore', city: 'Paris', country: 'FR', lat: 48.854, lon: 2.333, exact: true },
    ],
    activities: [
      { id: 'a1', typeId: 'coffee', start: ago(300), placeId: 'p1', values: {} },
      { id: 'a2', typeId: 'coffee', start: ago(200), placeId: 'p2', values: {}, cost: { amount: 120, income: false, category: 'Kafe' } },
      { id: 'a3', typeId: 'football', start: ago(90), end: ago(30), placeId: 'p1', values: {} },
      { id: 'a4', typeId: 'travel', start: at(10, 0, 60), placeId: 'p3', values: {} },
      { id: 'a5', typeId: 'travel', start: at(10, 0, 150), placeId: 'p4', values: {} },
      { id: 'a6', typeId: 'travel', start: at(10, 0, 210), placeId: 'p5', values: {} },
      { id: 'a7', typeId: 'coffee', start: at(10, 0, 400), placeId: 'p6', values: {} },
    ],
  };
  const tiles = process.argv.includes('--tiles');
  for (const [w, h, tag] of [[390, 844, 'phone'], [1180, 820, 'ipad']]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    await ctx.addInitScript((d) => { localStorage.setItem('lifezone.local.v1', d); localStorage.setItem('lifezone.tab', 'feed'); localStorage.setItem('lifezone.flowview', 'map'); localStorage.removeItem('lifezone.maptab'); }, JSON.stringify(pre));
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
    await page.route('**/*', async (route) => { const u = route.request().url();
      const map = { 'standalone.umd.js': 'vendor/preact-htm.umd.js', 'leaflet/1.9.4/leaflet.js': 'vendor/leaflet.js', 'leaflet.markercluster.js': 'vendor/leaflet.markercluster.js' };
      for (const [k, v] of Object.entries(map)) if (u.includes(k)) return route.fulfill({ body: fs.readFileSync(W + v), contentType: 'application/javascript' });
      if (u.startsWith('http://app.test')) return route.fulfill({ body: `<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"></head><body>${body}</body></html>`, contentType: 'text/html' });
      if (tiles && /arcgisonline|openstreetmap/.test(u)) {
        const buf = await new Promise((ok) => require('child_process').execFile('curl', ['-sf', '--max-time', '15', '-A', 'lifezone-test', u], { encoding: 'buffer', maxBuffer: 1 << 24 }, (e, out) => ok(e ? null : out)));
        return buf ? route.fulfill({ body: buf, contentType: /png$/.test(u) ? 'image/png' : 'image/jpeg' }) : route.abort();
      }
      return route.abort(); });
    await page.goto('http://app.test/'); await page.waitForTimeout(tiles ? 4000 : 7000);
    const sfx = `${tag}${tiles ? '-tiles' : ''}`;
    await page.screenshot({ path: `${OUT}gtl-day-${sfx}.png` });
    console.log(sfx, 'day count:', await page.textContent('.gcount'));
    await page.click('#gt-places'); await page.waitForTimeout(tiles ? 2500 : 500);
    await page.screenshot({ path: `${OUT}gtl-places-${sfx}.png` });
    await page.click('.gcard.cat >> nth=0'); await page.waitForTimeout(500);
    await page.screenshot({ path: `${OUT}gtl-placecat-${sfx}.png` });
    await page.click('#gt-cities'); await page.waitForTimeout(tiles ? 2500 : 500);
    console.log(sfx, 'cities:', await page.textContent('.gsum'));
    await page.screenshot({ path: `${OUT}gtl-cities-${sfx}.png` });
    await page.click('#gt-world'); await page.waitForTimeout(tiles ? 2500 : 500);
    console.log(sfx, 'world:', await page.textContent('.gsum'), '|', (await page.$$eval('.gcap b', (e) => e.map((x) => x.textContent))).join(','));
    await page.screenshot({ path: `${OUT}gtl-world-${sfx}.png` });
    await page.click('.gcard.photo >> nth=0'); await page.waitForTimeout(tiles ? 2500 : 600);
    await page.screenshot({ path: `${OUT}gtl-country-${sfx}.png` });
    await page.click('#map-layers'); await page.waitForTimeout(200);
    await page.screenshot({ path: `${OUT}gtl-layers-${sfx}.png` });
    await ctx.close();
  }
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); await b.close();
})();
