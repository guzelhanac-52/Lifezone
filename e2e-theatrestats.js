const { chromium } = require('playwright'); const fs = require('fs');
// v0.76 (Ahmet): Arşiv › Tiyatro istatistikleri
const archOpen = async (page, t) => { for (let i = 0; i < 3 && await page.isVisible('#arch-back'); i++) { await page.click('#arch-back'); await page.waitForTimeout(120); }
  await page.click(`.archlist .row:has(.title:has-text("${t}"))`); };
(async () => {
  const W = __dirname + '/', S = (process.env.SHOTS || '/tmp/shots/');
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = [];
  const now = Date.now(), D = 86400e3, acts = [];
  const P = [['Hamlet', 'Trajedi', ['Haluk Bilginer', 'Zerrin Tekindor'], 180, 650, 'p1', 5], ['Kral Lear', 'Trajedi', ['Haluk Bilginer'], 165, 700, 'p1', 4], ['Cimri', 'Komedi', ['Ferhan Şensoy'], 95, 400, 'p2', 3],
    ['Hamlet', 'Trajedi', ['Haluk Bilginer', 'Zerrin Tekindor'], 175, 800, 'p2', 4], ['Bir Delinin Hatıra Defteri', 'Tek kişilik / Stand-up', ['Genco Erkal'], 80, 350, 'p1', 5], ['Fareler ve İnsanlar', 'Dram', ['Haluk Bilginer'], 130, 0, 'p2', 4]];
  P.forEach(([n, g, c, len, cost, pl, r], i) => { const t = now - (10 + i * 60) * D;
    acts.push({ id: 'a' + i, typeId: 'theatre', start: t, end: t + len * 60e3, placeId: pl, values: { name: n, genre: g, cast: c, placeRate: r }, ...(cost ? { cost: { amount: cost, income: false, category: 'Eğlence' } } : {}), ticket: { seller: i % 2 ? 'Gişe' : 'Biletix' } }); });
  const pre = { items: [], activities: acts, meta: [{ id: 'prefs', homeId: 'ph' }], places: [{ id: 'p1', name: 'Zorlu PSM', lat: 41.06, lon: 29.01 }, { id: 'p2', name: 'Harbiye Muhsin Ertuğrul', lat: 41.04, lon: 28.99 }, { id: 'ph', name: 'Evim', lat: 39.9, lon: 32.8 }] };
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
  await page.click('.tab:has-text("Arşiv")'); await archOpen(page, 'Tiyatro'); await page.waitForTimeout(300);
  const ok = (c, m) => console.log((c ? 'OK ' : 'FAIL ') + m);
  const tx = (s) => page.evaluate((s) => { const e = document.querySelector(s); return e ? e.textContent.replace(/\s+/g, ' ').trim() : null; }, s);
  const st = await tx('#th-stats');
  ok(/Toplam gidiş\s*6 oyun/.test(st), 'toplam gidiş 6'); ok(/Farklı oyun\s*5/.test(st), 'farklı oyun 5'); ok(/Tekrar izlenen\s*1 oyun/.test(st), 'tekrar izlenen 1'); ok(/Farklı oyuncu\s*4/.test(st), 'farklı oyuncu 4');
  ok(/Hamlet.*3 sa/.test(await tx('#th-longest')), 'en uzun: ' + await tx('#th-longest')); ok(/Delinin.*1 sa 20 dk/.test(await tx('#th-shortest')), 'en kısa: ' + await tx('#th-shortest'));
  ok(/Hamlet/.test(await tx('#th-priciest')) && /800/.test(await tx('#th-priciest')), 'en pahalı bilet: ' + await tx('#th-priciest'));
  ok(/^Haluk Bilginer\s*4 oyun/.test(await tx('#th-cast')), 'en sık oyuncu: ' + (await tx('#th-cast')).slice(0, 40));
  ok(/^Trajedi\s*3 oyun/.test(await tx('#th-genre')), 'tür: ' + (await tx('#th-genre')).slice(0, 40));
  ok(/Zorlu PSM\s*3 kez/.test(await tx('#th-halls')), 'salonlar'); ok(/Zorlu PSM\s*4,7/.test(await tx('#th-hallrate')), 'salon puanı: ' + await tx('#th-hallrate'));
  ok(/Biletix/.test(st) && /Gişe/.test(st), 'bilet nereden');
  await page.evaluate(() => { document.querySelectorAll('*').forEach((e) => { if (e.scrollTop) e.scrollTop = 0; }); }); await page.waitForTimeout(100); await page.screenshot({ path: S + 'th-v076-1.png' });
  await page.click('#th-units .chip:has-text("Yıllık")'); await page.waitForTimeout(150);
  const ar = await page.evaluate(() => document.querySelector('#th-count svg').getAttribute('aria-label')); ok(/6 oyun/.test(ar), 'yıllık grafik: ' + ar);
  await page.click('#th-what .chip:has-text("Harcama")'); await page.waitForTimeout(150);
  const ar2 = await page.evaluate(() => document.querySelector('#th-count svg').getAttribute('aria-label')); ok(/2\.900/.test(ar2), 'yıllık harcama: ' + ar2);
  await page.locator('#th-count').scrollIntoViewIfNeeded(); await page.screenshot({ path: S + 'th-v076-2.png' });
  await page.locator('#th-cast').scrollIntoViewIfNeeded(); await page.screenshot({ path: S + 'th-v076-3.png' });
  ok(await page.locator('.evstats.ev-theatre').count() === 1 && await page.locator('.section-h:has-text("En sık gidilen salonlar")').count() === 1, 'eski tiyatro istatistiği ve liste duruyor');
  ok(await page.locator('text=/Tüm .*verilerimi göster/').count() > 0, 'Tüm verilerimi göster düğmesi duruyor');
  await page.click('#th-longest'); await page.waitForTimeout(200); ok(await page.locator('.sheet:has-text("Hamlet")').count() > 0, 'en uzun oyuna dokununca kayıt');
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); await b.close();
})();
