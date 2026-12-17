const { chromium } = require('playwright'); const fs = require('fs');
// v0.86 (Ahmet): Arşiv › Dergi / Gazete / Oyunlar istatistikleri
const archOpen = async (page, t) => { for (let i = 0; i < 3 && await page.isVisible('#arch-back'); i++) { await page.click('#arch-back'); await page.waitForTimeout(120); }
  await page.click(`.archlist .row:has(.title:text-is("${t}"))`); };
(async () => {
  const W = __dirname + '/', S = (process.env.SHOTS || '/tmp/shots/');
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = [];
  const now = Date.now(), D = 86400e3;
  const it = (id, typeId, title, price, ago, extra = {}) => ({ id, typeId, title, status: 'done', values: extra.values || {}, buy: price === null ? null : { amount: price, date: now - ago * D, seller: extra.seller || '' }, ...(extra.acq ? { acq: extra.acq, gotAt: now - ago * D, buy: null } : {}) });
  const items = [it('m1', 'i_magazine', 'National Geographic', 120, 2, { values: { publisher: 'Doğan' }, seller: 'D&R' }), it('m2', 'i_magazine', 'National Geographic', 110, 40, { values: { publisher: 'Doğan' } }), it('m3', 'i_magazine', 'Bilim ve Teknik', 60, 400, { values: { publisher: 'TÜBİTAK' } }),
    it('n1', 'i_newspaper', 'Hürriyet', 15, 1, { values: { genre: 'Günlük' } }), it('n2', 'i_newspaper', 'Fanatik', 10, 3, { values: { genre: 'Spor' } }), it('n3', 'i_newspaper', 'Hürriyet', 12, 30, { values: { genre: 'Günlük' } }),
    it('g1', 'i_ps5', 'Astro Bot', 1999, 5, { values: { genre: 'Platform', dev: 'Team Asobi', pub: 'Sony', year: 2024 }, seller: 'PlayStation Store' }), it('g2', 'i_pc', 'Hades', 300, 200, { values: { genre: 'Roguelike', dev: 'Supergiant', year: 2020 }, seller: 'Steam' }),
    it('g3', 'i_ps5', 'Hediye Oyun', null, 100, { acq: 'gift' }), it('g4', 'i_ps5', 'Mağaza Oyunu', null, 7)];
  items[9].buy = { amount: null, date: now - 7 * D, shopId: 's1' };
  const acts = [{ id: 's1', typeId: 'shopping', start: now - 7 * D, end: now - 7 * D + 30 * 60e3, placeId: 'p1', values: { where: 'Mağazada', products: [{ id: 'l1', kind: 'PS5 oyunu', title: 'Mağaza Oyunu', count: 1, price: 2500, itemId: 'g4', typeId: 'i_ps5' }] }, cost: { amount: 2500, income: false } }];
  const pre = { items, activities: acts, places: [{ id: 'p1', name: 'MediaMarkt', lat: 41.05, lon: 28.99 }] };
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
  const ok = (c, m) => console.log((c ? 'OK ' : 'FAIL ') + m);
  const tx = (s) => page.evaluate((s) => { const e = document.querySelector(s); return e ? e.textContent.replace(/\s+/g, ' ').trim() : null; }, s);
  await page.click('.tab:has-text("Arşiv")'); await archOpen(page, 'Dergi'); await page.waitForTimeout(300);
  let st = await tx('#mg-stats');
  ok(/Toplam dergi\s*3/.test(st), 'toplam dergi 3'); ok(/En çok aldığım dergi\s*National Geographic 2 kez/.test(st), 'en çok dergi: ' + await tx('#mg-top'));
  ok(/National Geographic/.test(await tx('#mg-dear')) && /120/.test(await tx('#mg-dear')), 'en pahalı dergi: ' + await tx('#mg-dear'));
  ok(/Toplam harcama\s*₺290/.test(st), 'harcama 290');
  ok(await page.locator('#mg-count').count() === 1, 'aylık grafik');
  ok(/Doğan\s*2 dergi/.test(await tx('#mg-pubs')), 'yayınevi: ' + await tx('#mg-pubs'));
  ok((await tx('#mg-years')).includes(String(new Date().getFullYear())), 'yıl tablosu: ' + await tx('#mg-years'));
  ok(await page.locator('.section-h:text-is("Dergilerim")').count() === 1, 'dergi listesi duruyor');
  await page.evaluate(() => { document.querySelectorAll('*').forEach((e) => { if (e.scrollTop) e.scrollTop = 0; }); }); await page.waitForTimeout(100); await page.screenshot({ path: S + 'mg-v086.png' });
  await page.click('#mg-units .chip:has-text("Yıllık")'); await page.waitForTimeout(150);
  ok(/Yıllara göre/.test(await page.evaluate(() => document.querySelector('#mg-count svg').getAttribute('aria-label'))), 'yıllık dergi grafiği');
  await archOpen(page, 'Gazete'); await page.waitForTimeout(300); st = await tx('#np-stats');
  ok(/Toplam gazete\s*3/.test(st) && /Hürriyet 2 kez/.test(await tx('#np-top')), 'gazete: ' + await tx('#np-top'));
  ok(/Günlük\s*2 gazete/.test(await tx('#np-genres')), 'gazete türleri');
  await page.evaluate(() => { document.querySelectorAll('*').forEach((e) => { if (e.scrollTop) e.scrollTop = 0; }); }); await page.waitForTimeout(100); await page.screenshot({ path: S + 'np-v086.png' });
  await archOpen(page, 'Oyunlar'); await page.waitForTimeout(300); st = await tx('#gm-stats');
  ok(/Toplam oyun\s*4/.test(st), 'toplam oyun 4');
  ok(/Mağaza Oyunu/.test(await tx('#gm-dear')) && /2\.500/.test(await tx('#gm-dear')), 'en pahalı oyun (alışverişten fiyat): ' + await tx('#gm-dear'));
  ok(/Hades/.test(await tx('#gm-cheap')), 'en ucuz: ' + await tx('#gm-cheap'));
  ok(/PS5\s*3 oyun/.test(await tx('#gm-plat')), 'PS5/PC: ' + await tx('#gm-plat'));
  ok(/Hediye\s*1 oyun/.test(await tx('#gm-acq')), 'edinme: ' + await tx('#gm-acq'));
  ok(/MediaMarkt/.test(await tx('#gm-from')) && /Steam/.test(await tx('#gm-from')), 'nereden: ' + await tx('#gm-from'));
  ok(/2024/.test(await tx('#gm-rel')), 'çıkış yılları');
  await page.evaluate(() => { document.querySelectorAll('*').forEach((e) => { if (e.scrollTop) e.scrollTop = 0; }); }); await page.waitForTimeout(100); await page.screenshot({ path: S + 'gm-v086-1.png' });
  await page.locator('#gm-prices').scrollIntoViewIfNeeded(); await page.screenshot({ path: S + 'gm-v086-2.png' });
  await page.click('#gm-filter .chip:has-text("PC")'); await page.waitForTimeout(150);
  ok(/Toplam oyun\s*1/.test(await tx('#gm-stats')), 'PC süzgeci');
  await page.click('#gm-filter .chip:has-text("Tümü")'); await page.waitForTimeout(150);
  ok(await page.locator('.section-h:text-is("Oyunlarım")').count() === 1, 'oyun listesi duruyor');
  await page.click('#gm-dear'); await page.waitForTimeout(250); ok(await page.locator('.sheet').count() > 0, 'en pahalıya dokununca oyun açılır');
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); await b.close();
})();
