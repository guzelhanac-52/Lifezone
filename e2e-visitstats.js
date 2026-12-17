const { chromium } = require('playwright'); const fs = require('fs');
// v0.85 (Ahmet): Arşiv › Ziyaret = bütün mekânların genel istatistiği (en çok gidilen mekân/tür, taşıt km)
const archOpen = async (page, t) => { for (let i = 0; i < 3 && await page.isVisible('#arch-back'); i++) { await page.click('#arch-back'); await page.waitForTimeout(120); }
  await page.click(`.archlist .row:has(.title:text-is("${t}"))`); };
(async () => {
  const W = __dirname + '/', S = (process.env.SHOTS || '/tmp/shots/');
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = [];
  const n = new Date(), d1 = (h, m = 0) => new Date(n.getFullYear(), n.getMonth(), 1, h, m).getTime(), d2 = (h, m = 0) => new Date(n.getFullYear(), n.getMonth(), 2, h, m).getTime();
  const acts = [
    { id: 'a1', typeId: 'food', start: d1(8), end: d1(8, 20), placeId: 'ph', values: { meal: 'Kahvaltı' } },
    { id: 'a2', typeId: 'food', start: d1(10), end: d1(11), placeId: 'p1', values: { meal: 'Öğle yemeği' } },
    { id: 'a3', typeId: 'visit', start: d1(12), end: d1(13), placeId: 'p3', values: {} },
    { id: 'a4', typeId: 'transport', start: d1(13, 10), end: d1(13, 40), values: { from: 'p3', to: 'p1', by: 'Yaya', km: 2 } },
    { id: 'a5', typeId: 'visit', start: d1(14), end: d1(15), placeId: 'p1', values: {} },
    { id: 'a6', typeId: 'shopping', start: d2(15), end: d2(15, 30), placeId: 'p2', values: { where: 'Mağazada' } },
    { id: 'a7', typeId: 'food', start: d2(18), end: d2(19), placeId: 'p1', values: { meal: 'Akşam yemeği' } },
    { id: 'a8', typeId: 'travel', start: d2(21), end: d2(23), values: { by: 'Otobüs', from: 'İstanbul', to: 'Ankara', km: 450 } },
    { id: 'a9', typeId: 'visit', start: new Date(n.getFullYear() - 1, 5, 3, 12).getTime(), end: new Date(n.getFullYear() - 1, 5, 3, 13).getTime(), placeId: 'p3', values: {} },
  ];
  const pre = { activities: acts, meta: [{ id: 'prefs', homeId: 'ph' }],
    places: [{ id: 'ph', name: 'Evim', kind: 'Ev', lat: 41.0, lon: 29.0 }, { id: 'p1', name: 'Kahve Dünyası', kind: 'Kafe', lat: 41.02, lon: 29.01 }, { id: 'pm', name: 'Gimsa Park AVM', kind: 'AVM', lat: 41.05, lon: 28.99 },
      { id: 'p2', name: 'Migros', kind: 'Market', inId: 'pm', lat: 41.05, lon: 28.99 }, { id: 'p3', name: 'Maçka Parkı', kind: 'Park', lat: 41.04, lon: 28.995 }] };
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
  await page.click('.tab:has-text("Arşiv")'); await page.waitForTimeout(200);
  const ok = (c, m) => console.log((c ? 'OK ' : 'FAIL ') + m);
  const tx = (s) => page.evaluate((s) => { const e = document.querySelector(s); return e ? e.textContent.replace(/\s+/g, ' ').trim() : null; }, s);
  ok(/3 farklı mekân/.test(await tx('.archlist .row[data-sec="visit"] .sub')), 'satır özeti: ' + await tx('.archlist .row[data-sec="visit"] .sub'));
  await archOpen(page, 'Ziyaret'); await page.waitForTimeout(300);
  const t1 = await tx('#vs-tiles');
  ok(/Farklı mekân\s*3/.test(t1) && /Mekân ziyareti\s*5/.test(t1) && /İlk kez gittiğim\s*2/.test(t1), 'kutular (Ev hariç): ' + t1);
  ok(/En çok gezdiğim gün\s*2 mekân/.test(await tx('#vs-tiles2')), 'en çok gezilen gün: ' + await tx('#vs-tiles2'));
  ok(/^☕ Kahve Dünyası\s*3 kez/.test(await tx('#vs-places')) && !/Evim/.test(await tx('#vs-places')), 'en çok gidilen mekân: ' + await tx('#vs-places'));
  ok(/Kafe\s*3 kez/.test(await tx('#vs-kinds')) && /Park\s*1 kez/.test(await tx('#vs-kinds')) && /Market\s*1 kez/.test(await tx('#vs-kinds')), 'mekân türleri: ' + await tx('#vs-kinds'));
  const vh = await tx('#vs-veh');
  ok(/^🚌 Otobüs\s*450 km/.test(vh) && /🚶 Yaya\s*2 km/.test(vh) && /🚗 Araba\s*\d+ km 4 yol/.test(vh), 'taşıtlar km (yaya dahil, otomatik araba): ' + vh);
  ok(/Maçka Parkı/.test(await tx('#vs-time')), 'en çok vakit: ' + await tx('#vs-time'));
  ok(/Kahve Dünyası/.test(await tx('#vs-new')) && /Migros/.test(await tx('#vs-new')) && !/Maçka/.test(await tx('#vs-new')), 'ilk kez gidilenler (park geçen yıl): ' + await tx('#vs-new'));
  await page.evaluate(() => { document.querySelectorAll('*').forEach((e) => { if (e.scrollTop) e.scrollTop = 0; }); }); await page.waitForTimeout(100); await page.screenshot({ path: S + 'vs-v085-1.png' });
  await page.locator('#vs-veh').scrollIntoViewIfNeeded(); await page.screenshot({ path: S + 'vs-v085-2.png' });
  await page.click('#vs-units .chip:has-text("Yıllık")'); await page.waitForTimeout(150);
  ok(/Ay ay/.test(await page.textContent('#vs-stats')) && /Kahve Dünyası/.test(await tx('#vs-months')), 'yıllık: ay ay tablo: ' + await tx('#vs-months'));
  await page.locator('#vs-months').scrollIntoViewIfNeeded(); await page.screenshot({ path: S + 'vs-v085-3.png' });
  await page.click('#vs-units .chip:has-text("Tümü")'); await page.waitForTimeout(150);
  ok(/Mekân ziyareti\s*6/.test(await tx('#vs-tiles')) && /Yıl yıl/.test(await page.textContent('#vs-stats')), 'tümü: 6 ziyaret, yıl yıl');
  await page.click('#vs-units .chip:has-text("Aylık")'); await page.waitForTimeout(150);
  await page.click('#vs-places .row'); await page.waitForTimeout(200); ok(await page.locator('.sheet').count() > 0, 'mekâna dokununca mekân özeti');
  ok(await page.locator('.evstats.ev-visit').count() <= 1, 'eski ziyaret listesi altında');
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); await b.close();
})();
