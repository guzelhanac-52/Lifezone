const { chromium } = require('playwright'); const fs = require('fs');
// v0.89 (Ahmet): Ayarlar › Demo: sahte kayıtlarla dolu uygulama; gerçek kayıtlara (lifezone.local.v1 / GitHub) dokunmaz.
(async () => {
  const W = __dirname + '/', S = (process.env.SHOTS || '/tmp/shots/'); fs.mkdirSync(S, { recursive: true });
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = [];
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const real = { activities: [{ id: 'gercek1', typeId: 'sleep', start: Date.now() - 9 * 3600e3, end: Date.now() - 1 * 3600e3, values: {} }] };
  await ctx.addInitScript((d) => { if (!sessionStorage.getItem('x')) { localStorage.setItem('lifezone.local.v1', d); sessionStorage.setItem('x', 1); } }, JSON.stringify(real));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  await page.route('**/*', (route) => { const u = route.request().url();
    const map = { 'standalone.umd.js': 'vendor/preact-htm.umd.js', 'leaflet/1.9.4/leaflet.js': 'vendor/leaflet.js', 'leaflet.markercluster.js': 'vendor/leaflet.markercluster.js' };
    for (const [k, v] of Object.entries(map)) if (u.includes(k)) return route.fulfill({ body: fs.readFileSync(W + v), contentType: 'application/javascript' });
    if (u.startsWith('http://app.test')) return route.fulfill({ body: `<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"></head><body>${body}</body></html>`, contentType: 'text/html' });
    return route.abort(); });
  const ok = (c, m) => console.log((c ? 'OK ' : 'FAIL ') + m);
  await page.goto('http://app.test/'); await page.waitForTimeout(700);
  await page.click('.tab:has-text("Ayarlar")'); await page.waitForTimeout(200);
  ok(await page.isVisible('#demo-group .row:has-text("Demo verisiyle dene")'), 'Ayarlar: Demo verisiyle dene');
  await page.click('#demo-group .row'); await page.waitForTimeout(1500);
  const st = await page.evaluate(() => ({ demo: localStorage.getItem('lifezone.demo'), real: JSON.parse(localStorage.getItem('lifezone.local.v1')).activities.length, n: Store.list('activities').length, i: Store.list('items').length, p: Store.list('places').length, m: Store.list('money').length, c: Store.list('cycles').length, s: Store.list('schools').length, types: [...new Set(Store.list('activities').map((a) => a.typeId))].length }));
  ok(st.demo === '1' && st.n > 1000 && st.i > 30 && st.p > 15 && st.m > 20 && st.c > 3 && st.s === 2, 'demo dolu: ' + JSON.stringify(st));
  ok(st.real === 1, 'gerçek kayıtlar yerinde (1 kayıt)');
  ok(await page.isVisible('#demo-pill'), 'DEMO rozeti');
  await page.screenshot({ path: S + 'demo-akis.png' });
  await page.click('.tab:has-text("Arşiv")'); await page.waitForTimeout(300);
  await page.screenshot({ path: S + 'demo-arsiv.png' });
  const secs = await page.$$eval('.archlist .row .title', (r) => r.map((x) => x.textContent.trim()));
  let crashed = [];
  for (const t of secs) {
    const before = errs.length;
    await page.click(`.archlist .row:has(.title:text-is("${t}"))`); await page.waitForTimeout(250);
    if (errs.length > before) crashed.push(t);
    for (let i = 0; i < 3 && await page.isVisible('#arch-back'); i++) { await page.click('#arch-back'); await page.waitForTimeout(100); }
  }
  ok(secs.length > 15 && !crashed.length, secs.length + ' arşiv bölümü açıldı, hata: ' + crashed.join(', '));
  await page.click('.tab:has-text("Gelir-gider")'); await page.waitForTimeout(300); await page.screenshot({ path: S + 'demo-para.png' });
  await page.click('.tab:has-text("Ayarlar")'); await page.waitForTimeout(200);
  ok(await page.isVisible('#demo-group .row:has-text("Demodan çık")'), 'Demodan çık düğmesi');
  await page.click('#demo-group .row:has-text("Demodan çık")'); await page.waitForTimeout(900);
  const st2 = await page.evaluate(() => ({ demo: localStorage.getItem('lifezone.demo'), n: Store.list('activities').length, kept: !!localStorage.getItem('lifezone.demo.v1') }));
  ok(!st2.demo && st2.n === 1, 'çıkınca gerçek kayıtlar: ' + JSON.stringify(st2));
  ok(!(await page.isVisible('#demo-pill')), 'rozet yok');
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); await b.close();
})();
