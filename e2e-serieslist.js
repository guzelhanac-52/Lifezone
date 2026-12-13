const { chromium } = require('playwright'); const fs = require('fs');
// v0.72: Arşiv › Dizi: izleme listesi (İzliyorum/İzlenecek/Biten/Hepsi, yüzde) + dizi sayfasında sezon kutucukları, bölümler alt alta yeşil tikli.
(async () => {
  const W = __dirname + '/', S = (process.env.SHOTS || '/tmp/shots/');
  fs.mkdirSync(S, { recursive: true });
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = [];
  const now = Date.now(), D = 86400e3;
  const items = [{ id: 's1', typeId: 'i_series', title: 'Behzat Ç.', status: 'active', values: { numbering: 'Sezon ve bölüm' }, seasons: [6, 8, 5], createdAt: now - 90 * D },
    { id: 's2', typeId: 'i_series', title: 'Dark', status: 'done', finishedAt: now - 20 * D, values: { numbering: 'Sezon ve bölüm' }, seasons: [2], createdAt: now - 90 * D },
    { id: 's3', typeId: 'i_series', title: 'Kurtlar Vadisi', status: 'queue', values: { numbering: 'Sezon ve bölüm' }, seasons: [5, 5], createdAt: now - 10 * D }];
  const acts = [];
  const W1 = (d, series, season, episode, platform, rating) => { const st = now - d * D - 5 * 3600e3; acts.push({ id: 'a' + acts.length, typeId: 'series_watch', start: st, end: st + 45 * 60e3, values: { series, season, episode, platform, count: 1, rating } }); };
  for (let e = 1; e <= 6; e++) W1(30 - e, 's1', 1, e, 'TV', e === 3 ? 8 : undefined);
  W1(5, 's1', 2, 1, 'Tabii'); W1(4, 's1', 2, 2, 'Tabii');
  W1(25, 's2', 1, 1, 'Netflix'); W1(24, 's2', 1, 2, 'Netflix');
  const pre = { items, activities: acts, meta: [{ id: 'prefs', homeId: 'ph' }], places: [{ id: 'ph', name: 'Evim', lat: 39.9, lng: 32.8 }] };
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
  await page.click('.tab:has-text("Arşiv")'); await page.waitForTimeout(200); await page.click('.archlist .row:has(.title:text-is("Dizi izleme"))'); await page.waitForTimeout(300);
  const rows = async () => (await page.locator('#series-list .series-row .title').allTextContents()).join(',');
  console.log('tab izliyorum:', await rows(), '|', (await page.textContent('#series-list')).replace(/\s+/g, ' ').trim());
  await page.evaluate(() => document.querySelector('#series-tabs').scrollIntoView({ block: 'center' })); await page.waitForTimeout(150); await page.screenshot({ path: S + 'v0.72-dizi-liste.png' });
  await page.click('#series-tabs .chip[data-k="queue"]'); await page.waitForTimeout(100); console.log('izlenecek:', await rows());
  await page.click('#series-tabs .chip[data-k="done"]'); await page.waitForTimeout(100); console.log('biten:', await rows(), (await page.textContent('#series-list')).includes('%100'));
  await page.click('#series-tabs .chip[data-k="all"]'); await page.waitForTimeout(100); console.log('hepsi:', await rows());
  await page.click('#series-list .series-row:has-text("Behzat")'); await page.waitForTimeout(300);
  console.log('season tabs:', (await page.locator('#season-tabs .season').allTextContents()).map((t) => t.replace(/\s+/g, ' ').trim()).join(' | '));
  console.log('selected:', await page.getAttribute('#season-tabs .season.on', 'data-s'), '| pct:', await page.textContent('#season-pct'), '| eps:', await page.locator('.eps .ep').count(), 'on:', await page.locator('.eps .ep.on').count());
  await page.evaluate(() => document.querySelector('#season-tabs').scrollIntoView()); await page.waitForTimeout(100);
  await page.screenshot({ path: S + 'v0.72-sezon-1.png' });
  await page.click('#season-tabs .season[data-s="2"]'); await page.waitForTimeout(150);
  console.log('s2 pct:', await page.textContent('#season-pct'), '| eps:', await page.locator('.eps .ep').count(), 'on:', await page.locator('.eps .ep.on').count());
  await page.screenshot({ path: S + 'v0.72-sezon-2.png' });
  await page.click('.eps .ep >> nth=2'); await page.waitForTimeout(250);
  console.log('ep click → form:', await page.inputValue('#f-season'), await page.inputValue('#f-episode'));
  console.log(errs.length ? errs.join('\n') : 'NO PAGE ERRORS');
  await b.close();
})();
