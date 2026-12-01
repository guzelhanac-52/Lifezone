const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const W = __dirname + '/';
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = [];
  const now = new Date(); const at = (h, m) => { const d = new Date(now); d.setHours(h, m, 0, 0); return d.getTime(); };
  const pre = {
    places: [{ id: 'p1', name: 'Yıldız Halısaha', city: 'İstanbul', lat: 41.04, lon: 29.0 }, { id: 'p2', name: 'Kadıköy Kahve', city: 'İstanbul', lat: 40.99, lon: 29.03 }],
    activities: [
      { id: 'a1', typeId: 'sleep', start: at(2, 0), end: at(8, 0), values: { quality: 4 } },
      { id: 'a2', typeId: 'shower', start: at(8, 0), end: at(8, 15), values: {} },
      { id: 'a3', typeId: 'travel', start: at(10, 30), end: at(11, 45), values: { from: 'İstanbul', to: 'Ankara', by: 'Uçak', company: 'Pegasus' }, cost: { amount: 1450, income: false, category: 'Seyahat' }, ticket: { boughtAt: at(1, 0) - 86400000 * 5, seat: '12C' } },
      { id: 'a4', typeId: 'coffee', start: at(13, 0), placeId: 'p2', values: { drink: 'Latte' }, cost: { amount: 95, income: false, category: 'Kafe' } },
      { id: 'a5', typeId: 'football', start: at(21, 0), end: at(22, 30), placeId: 'p1', values: { goals: 2 }, cost: { amount: 150, income: false, category: 'Spor' } },
      { id: 'a6', typeId: 'sleep', start: at(1, 0) - 86400000, end: at(7, 0) - 86400000, values: {} },
    ],
  };
  for (const scheme of ['light', 'dark']) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: scheme });
    await ctx.addInitScript((d) => { localStorage.setItem('lifezone.local.v1', d); localStorage.setItem('lifezone.tab', 'feed'); }, JSON.stringify(pre));
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
    await page.route('**/*', (route) => { const u = route.request().url();
      const map = { 'standalone.umd.js': 'vendor/preact-htm.umd.js', 'leaflet/1.9.4/leaflet.js': 'vendor/leaflet.js', 'leaflet.markercluster.js': 'vendor/leaflet.markercluster.js' };
      for (const [k, v] of Object.entries(map)) if (u.includes(k)) return route.fulfill({ body: fs.readFileSync(W + v), contentType: 'application/javascript' });
      if (u.startsWith('http://app.test')) return route.fulfill({ body: `<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"></head><body>${body}</body></html>`, contentType: 'text/html' });
      return route.abort(); });
    await page.goto('http://app.test/'); await page.waitForTimeout(900);
    await page.screenshot({ path: `/home/claude/shots/tl-${scheme}.png`, fullPage: false });
    if (scheme === 'light') {
      await page.evaluate(() => document.querySelector('.screen').scrollTo(0, 480)); await page.waitForTimeout(200);
      await page.screenshot({ path: (process.env.SHOTS || '/tmp/shots/') + 'tl-scroll.png' });
      await page.click('button[aria-label="Önceki gün"]'); await page.waitForTimeout(200);
      await page.click('text=gününe ekle'); await page.click('.tcell:has-text("Duş")'); await page.waitForTimeout(200);
      console.log('start field', (await page.inputValue('#act-start-d')) + 'T' + (await page.inputValue('#act-start-t')));
      await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(200);
      await page.screenshot({ path: (process.env.SHOTS || '/tmp/shots/') + 'tl-yesterday.png' });
      await page.click('button[aria-label="Ara"]'); await page.fill('#feed-q', 'latte'); await page.waitForTimeout(200);
      await page.screenshot({ path: (process.env.SHOTS || '/tmp/shots/') + 'tl-search.png' });
    }
    await ctx.close();
  }
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); await b.close();
})();
