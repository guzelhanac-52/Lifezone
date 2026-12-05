// v0.53: Mekânın "Bulunduğu yer"i (LC Waikiki → Forum AVM). AVM'deyken dükkândaki kayıt çakışma sayılmaz, Akış'ta AVM kutusunda görünür.
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const W = __dirname + '/', S = (process.env.SHOTS || '/tmp/shots/'); fs.mkdirSync(S, { recursive: true });
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = [];
  const ok = (c, m) => console.log((c ? 'OK   ' : 'FAIL ') + m);
  const d = new Date(); d.setHours(0, 0, 0, 0); const t0 = d.getTime(), H = 3600e3;
  const pre = { meta: [{ id: 'seed', v: 79 }, { id: 'prefs', homeId: 'p1' }],
    places: [{ id: 'p1', name: 'Ev', lat: 39.9, lng: 32.8, lon: 32.8 }, { id: 'p2', name: 'Forum AVM', city: 'Ankara', country: 'TR', lat: 39.95, lon: 32.7, exact: true },
      { id: 'p3', name: 'LC Waikiki', city: 'Ankara', lat: 39.91, lon: 32.75 }, { id: 'p4', name: 'Sinema', lat: 39.92, lon: 32.76 }],
    activities: [{ id: 'a1', typeId: 'visit', start: t0 + 1 * H, end: t0 + 3 * H, placeId: 'p2', values: {} }] };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addInitScript((dd) => { if (!sessionStorage.getItem('x')) { localStorage.setItem('lifezone.local.v1', dd); sessionStorage.setItem('x', 1); } localStorage.setItem('lifezone.tab', 'timeline'); }, JSON.stringify(pre));
  const page = await ctx.newPage(); page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  await page.route('**/*', (route) => { const u = route.request().url();
    const map = { 'standalone.umd.js': 'vendor/preact-htm.umd.js', 'leaflet/1.9.4/leaflet.js': 'vendor/leaflet.js', 'leaflet.markercluster.js': 'vendor/leaflet.markercluster.js' };
    for (const [k, v] of Object.entries(map)) if (u.includes(k)) return route.fulfill({ body: fs.readFileSync(W + v), contentType: 'application/javascript' });
    if (u.startsWith('http://app.test')) return route.fulfill({ body: `<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"></head><body>${body}</body></html>`, contentType: 'text/html' });
    return route.abort(); });
  await page.goto('http://app.test/'); await page.waitForTimeout(900);
  const shop = { typeId: 'shopping', start: t0 + 2 * H, end: t0 + 2.25 * H, placeId: 'p3', values: {} };
  const clash = (r) => page.evaluate((r) => { const c = Q.placeClash(r); return c ? c.id : null; }, r);
  ok(await clash(shop) === 'a1', 'bağlanmadan önce LC Waikiki AVM ile çakışır');
  // Mekânı düzenle: Bulunduğu yer = Forum AVM
  await page.evaluate(() => Nav.push(PlaceEditor, { id: 'p3' })); await page.waitForTimeout(400);
  ok(await page.$('#pl-in') !== null, 'Bulunduğu yer alanı var');
  ok(!(await page.$$eval('#pl-in option', (o) => o.map((x) => x.value))).includes('p3'), 'kendisi listede yok');
  await page.selectOption('#pl-in', 'p2'); await page.waitForTimeout(100);
  await page.screenshot({ path: S + 'inplace-editor.png' });
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(300);
  const p3 = await page.evaluate(() => Store.get('places', 'p3'));
  ok(p3.inId === 'p2', 'hatırlandı (inId)');
  ok(p3.lat === 39.95 && p3.lon === 32.7 && p3.exact, 'konum AVM\'den geldi');
  ok(await clash(shop) === null, 'AVM ziyareti sürerken dükkândaki alışveriş çakışmıyor');
  ok(await clash({ ...shop, placeId: 'p4' }) === 'a1', 'başka mekân (Sinema) hâlâ çakışıyor');
  // Akış: alışveriş AVM kutusunun içinde
  await page.evaluate((s) => Store.save('activities', s), shop); await page.waitForTimeout(300);
  const blocks = await page.evaluate((day) => dayBlocks(Q.feedActivities().filter((a) => dayKey(a.start) === day), day).map((b) => b.kind + ':' + (b.place ? b.place.name : '') + ':' + (b.acts ? b.acts.length : 1)), (() => { const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; })());
  ok(blocks.length === 1 && blocks[0] === 'place:Forum AVM:2', 'Akış: tek kutu Forum AVM, içinde alışveriş (' + blocks.join(',') + ')');
  await page.evaluate(() => { while (Nav.stack && Nav.stack.length) Nav.pop(); }).catch(() => {}); await page.waitForTimeout(300);
  const txt = await page.evaluate(() => document.body.innerText);
  ok(/LC Waikiki/.test(txt), 'kutuda dükkân adı yazıyor');
  await page.screenshot({ path: S + 'inplace-feed.png', fullPage: true });
  // Mekân sayfası
  await page.evaluate(() => Nav.push(PlaceSummary, { id: 'p3' })); await page.waitForTimeout(300);
  ok(/Forum AVM içinde/.test(await page.evaluate(() => document.body.innerText)), 'mekân sayfasında "Forum AVM içinde"');
  // AVM'nin üst yeri olarak dükkân seçilemez (döngü yok)
  await page.evaluate(() => Nav.push(PlaceEditor, { id: 'p2' })); await page.waitForTimeout(400);
  ok(!(await page.$$eval('.sheet >> nth=-1 >> #pl-in option', (o) => o.map((x) => x.value))).includes('p3'), 'AVM için LC Waikiki seçeneği yok (döngü engeli)');
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); await b.close();
})();
