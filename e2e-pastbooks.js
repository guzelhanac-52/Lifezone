// v0.57: listeden aktarılan eski kitaplar (it.past): ücret gidere yazılmaz, tarihsizler bu ay eklenen/biten sayılmaz, okunan sayfa (readBefore) ilerlemeye sayılır, düzenleyince bayrak/tarih korunur.
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const W = __dirname + '/', S = (process.env.SHOTS || '/tmp/shots/');
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = []; let fails = 0;
  const ok = (c, m) => { console.log((c ? 'OK ' : 'FAIL ') + m); if (!c) fails++; };
  const now = Date.now();
  const B = (id, title, status, extra = {}) => ({ id, typeId: 'i_book', title, status, values: { author: 'Yazar', pages: 400 }, past: true, createdAt: now, ...extra });
  const items = [B('p1', 'Eski Bitmiş', 'done', { finishedAt: null, buy: { amount: 140, date: null, catId: 'ce-egitim--kitap' } }),
    B('p2', 'Eski Yarım', 'active', { values: { author: 'Y', pages: 400, readBefore: 100 }, buy: { amount: 50, date: Date.UTC(2023, 2, 10) } }),
    { id: 'n1', typeId: 'i_book', title: 'Yeni Kitap', status: 'queue', values: { pages: 100 }, createdAt: now, buy: { amount: 99, date: now } }];
  const pre = { items, meta: [{ id: 'prefs', homeId: 'ph' }], places: [{ id: 'ph', name: 'Evim', lat: 39.9, lng: 32.8 }] };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addInitScript((d) => { if (!sessionStorage.getItem('x')) { localStorage.setItem('lifezone.local.v1', d); sessionStorage.setItem('x', 1); } }, JSON.stringify(pre));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  await page.route('**/*', (route) => { const u = route.request().url();
    const map = { 'standalone.umd.js': 'vendor/preact-htm.umd.js', 'leaflet/1.9.4/leaflet.js': 'vendor/leaflet.js', 'leaflet.markercluster.js': 'vendor/leaflet.markercluster.js' };
    for (const [k, v] of Object.entries(map)) if (u.includes(k)) return route.fulfill({ body: fs.readFileSync(W + v), contentType: 'application/javascript' });
    if (u.startsWith('http://app.test')) return route.fulfill({ body: `<!doctype html><html><head><meta charset=utf8></head><body>${body}</body></html>`, contentType: 'text/html' });
    return route.abort(); });
  await page.goto('http://app.test/'); await page.waitForTimeout(900);
  const r = await page.evaluate(() => ({ mv: Q.moneyMoves().filter((m) => m.itemId).map((m) => m.itemId), pr: Q.progress(Store.get('items', 'p2')).pct, got: Q.itemGot(Store.get('items', 'p1')) }));
  ok(JSON.stringify(r.mv) === '["n1"]', 'yalnız yeni kitabın ücreti gider: ' + JSON.stringify(r.mv));
  ok(r.pr === 25, 'readBefore ilerleme %25: ' + r.pr);
  ok(r.got === null, 'tarihsiz eski kitap bu ay eklenen değil');
  await page.evaluate(() => Nav.push(ItemEditor, { id: 'p1' })); await page.waitForTimeout(250);
  await page.fill('#f-author', 'Değişti');
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(250);
  const p1 = await page.evaluate(() => Store.get('items', 'p1'));
  ok(p1.past === true && p1.finishedAt === null && p1.status === 'done' && p1.values.author === 'Değişti', 'düzenleyince past ve boş bitiş korunur');
  await page.evaluate(() => Nav.push(ItemEditor, { id: 'p2' })); await page.waitForTimeout(250);
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(250);
  const p2 = await page.evaluate(() => Store.get('items', 'p2'));
  ok(p2.values.readBefore === 100 && p2.past, 'readBefore korunur');
  errs.forEach((e) => console.log(e)); console.log('fails', fails);
  await b.close();
})();
