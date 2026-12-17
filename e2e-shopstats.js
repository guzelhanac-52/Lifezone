const { chromium } = require('playwright'); const fs = require('fs');
// v0.84 (Ahmet): Arşiv › Alışveriş istatistikleri
const archOpen = async (page, t) => { for (let i = 0; i < 3 && await page.isVisible('#arch-back'); i++) { await page.click('#arch-back'); await page.waitForTimeout(120); }
  await page.click(`.archlist .row:has(.title:text-is("${t}"))`); };
(async () => {
  const W = __dirname + '/', S = (process.env.SHOTS || '/tmp/shots/');
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = [];
  const now = Date.now(), D = 86400e3, acts = [];
  // [nereden, mekân/site, tutar, süre dk, gün önce, ürünler]
  const P = [['Mağazada', 'p1', 450, 40, 3, [{ id: 'l1', kind: 'Kola', brand: 'Coca Cola', count: 2, price: 100 }, { id: 'l2', kind: 'Ekmek', count: 1, price: 20 }]],
    ['İnternetten', 'Trendyol', 1200, 0, 10, [{ id: 'l3', kind: 'Krampon', title: 'Nike Phantom', count: 1, price: 1200, itemId: 'it1', typeId: 'i_cleats' }]],
    ['Mağazada', 'p2', 300, 90, 40, [{ id: 'l4', kind: 'Kola', brand: 'Coca Cola', count: 3, price: 150 }]],
    ['İnternetten', 'trendyol', 0, 0, 400, []], ['Mağazada', 'p1', 80, 20, 500, []]];
  P.forEach(([w, x, cost, len, ago, products], i) => { const t = now - ago * D;
    acts.push({ id: 'a' + i, typeId: 'shopping', start: t, end: len ? t + len * 60e3 : null, placeId: w === 'Mağazada' ? x : null,
      values: { where: w, ...(w === 'İnternetten' ? { site: x } : { placeRate: x === 'p1' ? 4 : 5 }), products }, ...(cost ? { cost: { amount: cost, income: false, category: 'Alışveriş' } } : {}) }); });
  const pre = { items: [{ id: 'it1', typeId: 'i_cleats', title: 'Nike Phantom' }], activities: acts, meta: [{ id: 'prefs', homeId: 'ph' }],
    places: [{ id: 'mall', name: 'Gimsa Park AVM', lat: 41.05, lon: 28.99 }, { id: 'p1', name: 'Migros', inId: 'mall', lat: 41.05, lon: 28.99 }, { id: 'p2', name: 'Decathlon', lat: 41.1, lon: 29.0 }, { id: 'ph', name: 'Evim', lat: 39.9, lon: 32.8 }] };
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
  await page.click('.tab:has-text("Arşiv")'); await archOpen(page, 'Alışveriş'); await page.waitForTimeout(300);
  const ok = (c, m) => console.log((c ? 'OK ' : 'FAIL ') + m);
  const tx = (s) => page.evaluate((s) => { const e = document.querySelector(s); return e ? e.textContent.replace(/\s+/g, ' ').trim() : null; }, s);
  const st = await tx('#sh-stats');
  ok(/Toplam alışveriş\s*5/.test(st), 'toplam 5'); ok(/Alınan ürün\s*7 adet/.test(st), 'alınan ürün 7 adet');
  ok(/Toplam harcama\s*₺2\.030/.test(st), 'toplam harcama 2.030'); ok(/Farklı mağaza \/ site\s*3/.test(st), 'farklı mağaza 3 (Trendyol/trendyol birleşti): ' + st.match(/Farklı[^0-9]*\d+/));
  ok(/Migros/.test(await tx('#sh-last')) && /3 gün önce/.test(await tx('#sh-last')), 'son alışveriş: ' + await tx('#sh-last'));
  ok(/Trendyol/.test(await tx('#sh-biggest')) && /1\.200/.test(await tx('#sh-biggest')), 'en büyük: ' + await tx('#sh-biggest'));
  ok(/Mağazada\s*3 kez.*İnternetten\s*2 kez/.test(await tx('#sh-where')), 'mağaza/internet: ' + await tx('#sh-where'));
  ok(/^Mağaza.*Migros\s*2/.test(await tx('#sh-stores')), 'mağazalar tablosu: ' + (await tx('#sh-stores')).slice(0, 80));
  ok(/Gimsa Park AVM\s*2 alışveriş/.test(await tx('#sh-malls')), 'AVM: ' + await tx('#sh-malls'));
  ok(/Kola · Coca Cola\s*5 adet/.test(await tx('#sh-prods')), 'ürünler: ' + await tx('#sh-prods'));
  ok(/Nike Phantom/.test(await tx('#sh-arch')), 'arşive giren eşya');
  ok(/1 sa 30/.test(await tx('#sh-longest')) || /90/.test(await tx('#sh-longest')), 'en uzun: ' + await tx('#sh-longest'));
  ok(/Decathlon\s*5/.test(await tx('#sh-rate')), 'mağaza puanı: ' + await tx('#sh-rate'));
  ok(await tx('#sh-cats') !== null, 'kategoriler: ' + await tx('#sh-cats'));
  ok(await page.locator('#sh-days').count() === 1 && await page.locator('#sh-hours').count() === 1, 'gün/saat');
  await page.evaluate(() => { document.querySelectorAll('*').forEach((e) => { if (e.scrollTop) e.scrollTop = 0; }); }); await page.waitForTimeout(100); await page.screenshot({ path: S + 'sh-v084-1.png' });
  await page.locator('#sh-count').scrollIntoViewIfNeeded(); await page.screenshot({ path: S + 'sh-v084-2.png' });
  await page.locator('#sh-stores').scrollIntoViewIfNeeded(); await page.screenshot({ path: S + 'sh-v084-3.png' });
  await page.click('#sh-what .chip:has-text("Harcama")'); await page.waitForTimeout(150);
  await page.click('#sh-units .chip:has-text("Yıllık")'); await page.waitForTimeout(150);
  const ar2 = await page.evaluate(() => document.querySelector('#sh-count svg').getAttribute('aria-label')); ok(/Yıllara göre/.test(ar2), 'yıllık harcama: ' + ar2);
  await page.click('#sh-filter .chip:has-text("İnternetten")'); await page.waitForTimeout(150);
  ok(/Toplam alışveriş\s*2/.test(await tx('#sh-stats')) && await page.locator('#sh-where').count() === 0, 'internetten süzgeci');
  await page.click('#sh-filter .chip:has-text("Mağazada")'); await page.waitForTimeout(150);
  ok(/Toplam alışveriş\s*3/.test(await tx('#sh-stats')), 'mağazada süzgeci');
  ok(await page.locator('.evstats.ev-shopping').count() === 1, 'eski alışveriş istatistiği duruyor');
  ok(await page.locator('text=/Tüm .*verilerimi göster/').count() > 0, 'Tüm verilerimi göster düğmesi duruyor');
  await page.click('#sh-last'); await page.waitForTimeout(200); ok(await page.locator('.sheet').count() > 0, 'son alışverişe dokununca kayıt');
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); await b.close();
})();
