const { chromium } = require('playwright'); const fs = require('fs');
// v0.78 (Ahmet): Arşiv › Spor müsabakası istatistikleri
const archOpen = async (page, t) => { for (let i = 0; i < 3 && await page.isVisible('#arch-back'); i++) { await page.click('#arch-back'); await page.waitForTimeout(120); }
  await page.click(`.archlist .row:has(.title:has-text("${t}"))`); };
(async () => {
  const W = __dirname + '/', S = (process.env.SHOTS || '/tmp/shots/');
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = [];
  const now = Date.now(), D = 86400e3, acts = [];
  const M = [['Futbol', 'Fenerbahçe', 'Galatasaray', 3, 2, 'Trendyol Süper Lig', 'p1', 1500, 5], ['Futbol', 'Fenerbahçe', 'Beşiktaş', 1, 1, 'Trendyol Süper Lig', 'p1', 1200, 300],
    ['Basketbol', 'Anadolu Efes', 'Fenerbahçe Beko', 88, 92, 'EuroLeague', 'p2', 800, 400], ['Basketbol', 'Anadolu Efes', 'Real Madrid', 101, 99, 'EuroLeague', null, 0, 500], ['Formula 1', null, null, null, null, 'Formula 1', null, 0, 20]];
  M.forEach(([br, t1, t2, s1, s2, org, pl, cost, ago], i) => { const t = now - ago * D;
    acts.push({ id: 'm' + i, typeId: 'match', start: t, end: t + 120 * 60e3, ...(pl ? { placeId: pl } : {}), values: { branch: br, org, where: pl ? 'Stadyum / salonda' : 'Evde / TV', ...(t1 ? { team1: t1, team2: t2, score1: s1, score2: s2 } : { gp: 'Monako Grand Prix' }) }, ...(cost ? { cost: { amount: cost, income: false, category: 'Eğlence' } } : {}) }); });
  const pre = { items: [], activities: acts, meta: [{ id: 'prefs', homeId: 'ph' }], places: [{ id: 'p1', name: 'Ülker Stadyumu', lat: 40.98, lon: 29.03 }, { id: 'p2', name: 'Sinan Erdem', lat: 40.99, lon: 28.83 }, { id: 'ph', name: 'Evim', lat: 39.9, lon: 32.8 }] };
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
  await page.click('.tab:has-text("Arşiv")'); await archOpen(page, 'Spor müsabakası'); await page.waitForTimeout(300);
  const ok = (c, m) => console.log((c ? 'OK ' : 'FAIL ') + m);
  const tx = (s) => page.evaluate((s) => { const e = document.querySelector(s); return e ? e.textContent.replace(/\s+/g, ' ').trim() : null; }, s);
  const st = await tx('#mt-stats');
  ok(/Toplam\s*5 maç/.test(st) && /Stadyumda\s*3 maç/.test(st), 'toplam/stadyum');
  ok(/Futbol\s*2 maç/.test(await tx('#mt-topbr')) || /Basketbol\s*2 maç/.test(await tx('#mt-topbr')), 'en çok branş: ' + await tx('#mt-topbr'));
  ok(/Ülker Stadyumu\s*2 kez/.test(await tx('#mt-topst')), 'en çok stadyum');
  ok(/(Trendyol Süper Lig|EuroLeague)\s*2 maç/.test(await tx('#mt-toporg')), 'en çok organizasyon: ' + await tx('#mt-toporg'));
  ok(/Fenerbahçe\s*2 maç|Anadolu Efes\s*2 maç/.test(await tx('#mt-topteam')), 'en çok takım: ' + await tx('#mt-topteam'));
  ok(/Galatasaray.*3-2 · 5 gol/.test(await tx('#mt-goals')), 'en gollü: ' + await tx('#mt-goals'));
  ok(/Real Madrid.*101-99 · 200 sayı/.test(await tx('#mt-points')), 'en sayılı: ' + await tx('#mt-points'));
  ok(/Formula 1/.test(await tx('#mt-branch')), 'branşlar');
  const ar = await page.evaluate(() => document.querySelector('#mt-count svg').getAttribute('aria-label')); ok(/Yıllara göre/.test(ar) && /5 maç/.test(ar), 'yıllık tümü: ' + ar);
  await page.click('#mt-br .chip:has-text("Basketbol")'); await page.waitForTimeout(150);
  const ar2 = await page.evaluate(() => document.querySelector('#mt-count svg').getAttribute('aria-label')); ok(!/5 maç/.test(ar2), 'basketbol süzgeci: ' + ar2);
  await page.click('#mt-br .chip:has-text("Futbol")'); await page.waitForTimeout(150);
  await page.click('#mt-br .chip:has-text("Tümü")'); await page.waitForTimeout(150);
  await page.evaluate(() => { document.querySelectorAll('*').forEach((e) => { if (e.scrollTop) e.scrollTop = 0; }); }); await page.waitForTimeout(100); await page.screenshot({ path: S + 'mt-v078-1.png' });
  await page.locator('#mt-branch').scrollIntoViewIfNeeded(); await page.screenshot({ path: S + 'mt-v078-2.png' });
  await page.click('#mt-units .chip:has-text("Aylık")'); await page.waitForTimeout(150); ok(await page.locator('#mt-count svg').count() === 1, 'aylık grafik');
  ok(await page.locator('.evstats.ev-match').count() === 1, 'eski müsabaka istatistiği duruyor');
  ok(await page.locator('text=/Tüm .*verilerimi göster/').count() > 0, 'Tüm verilerimi göster düğmesi duruyor');
  await page.click('#mt-goals'); await page.waitForTimeout(200); ok(await page.locator('.sheet:has-text("Galatasaray")').count() > 0, 'maça dokununca kayıt');
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); await b.close();
})();
