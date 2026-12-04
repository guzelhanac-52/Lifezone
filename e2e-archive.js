const { chromium } = require('playwright'); const fs = require('fs');
// v0.34: Arşiv bölümleri veri olmasa da hep görünür (Genel / Aktiviteler / Sağlık); hiçbiri boşken hata vermez.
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
  await page.click('.tab:has-text("Arşiv")'); await page.waitForTimeout(300);
  ok(await page.isVisible('.seclbl:has-text("Aktiviteler")') && await page.isVisible('.seclbl:has-text("Sağlık")'), 'Aktiviteler ve Sağlık grupları');
  await page.screenshot({ path: S + 'arch1-empty.png' });
  const chips = await page.$$eval('.chips.sections .chip', (x) => x.map((e) => e.textContent.trim()));
  console.log('bölümler:', chips.join(' | '));
  ok(chips.length === 17, "veri yokken 17 bölüm görünür (v0.49.5 Görüntüleme)");
  for (const c of chips) {
    const before = errs.length;
    await page.click(`.chips.sections .chip:has-text("${c}")`); await page.waitForTimeout(200);
    ok(errs.length === before && await page.isVisible('.chips.sections .chip.on'), 'boş bölüm açılıyor: ' + c);
  }
  await page.click('.chips.sections .chip:has-text("Cinsel")'); await page.waitForTimeout(200);
  ok(await page.isVisible('#cyc-open'), 'Cinsel aktivite › Eşimin adet döngüsü (veri yokken)');
  await page.screenshot({ path: S + 'arch2-intimacy.png' });
  await page.click('#cyc-open'); await page.waitForTimeout(200);
  await page.screenshot({ path: S + 'arch3-cycle-empty.png' });
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); console.log(fails ? fails + ' FAIL' : 'ALL OK'); await b.close();
})();
