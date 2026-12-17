const { chromium } = require('playwright'); const fs = require('fs');
const archOpen = async (page, t) => { // v0.59: Arşiv liste; gerekiyorsa geri dön, Sağlık alt bölümleri Sağlık'ın içinde
  for (let i = 0; i < 3 && await page.isVisible('#arch-back'); i++) { await page.click('#arch-back'); await page.waitForTimeout(120); }
  if (['Boy-kilo', 'Tahliller', 'Görüntüleme', 'Tedavi', 'İlaçlar', 'Raporlar', 'Aşılar', 'Alerjiler'].some((h) => t.startsWith(h))) { await page.click('.archlist .row[data-sec="saglik"]'); await page.waitForTimeout(150); }
  await page.click(`.archlist .row:has(.title:has-text("${t}"))`); };
(async () => {
  const W = __dirname + '/', S = (process.env.SHOTS || '/tmp/shots/');
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = [];
  const now = Date.now(), D = 86400e3;
  const items = [{ id: 's1', typeId: 'i_series', title: 'Behzat Ç.', status: 'active', values: { numbering: 'Sezon ve bölüm', platform: 'TV' }, seasons: [3, 4], createdAt: now - 90 * D }];
  const acts = [];
  const W1 = (id, d, season, episode, rating) => { const st = now - d * D - 5 * 3600e3; acts.push({ id, typeId: 'series_watch', start: st, end: st + 45 * 60e3, placeId: 'pc', values: { series: 's1', season, episode, platform: 'TV', count: 1, rating } }); };
  W1('w1', 20, 1, 1, 8); W1('w2', 19, 1, 2, 9); W1('w3', 10, 1, 3, 6);
  const pre = { items, activities: acts, meta: [{ id: 'prefs', homeId: 'ph' }], places: [{ id: 'ph', name: 'Evim', lat: 39.9, lng: 32.8 }, { id: 'pc', name: 'Arkadaşım', lat: 39.95, lng: 32.7 }] };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await ctx.addInitScript((d) => { if (!sessionStorage.getItem('x')) { localStorage.setItem('lifezone.local.v1', d); sessionStorage.setItem('x', 1); } localStorage.setItem('lifezone.tab', 'timeline'); }, JSON.stringify(pre));
  const page = await ctx.newPage(); require('./testpick').pickPatch(page);
  page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  await page.route('**/*', (route) => { const u = route.request().url();
    const map = { 'standalone.umd.js': 'vendor/preact-htm.umd.js', 'leaflet/1.9.4/leaflet.js': 'vendor/leaflet.js', 'leaflet.markercluster.js': 'vendor/leaflet.markercluster.js' };
    for (const [k, v] of Object.entries(map)) if (u.includes(k)) return route.fulfill({ body: fs.readFileSync(W + v), contentType: 'application/javascript' });
    if (u.startsWith('http://app.test')) return route.fulfill({ body: `<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"></head><body>${body}</body></html>`, contentType: 'text/html' });
    return route.abort(); });
  await page.goto('http://app.test/'); await page.waitForTimeout(900);
  const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('lifezone.local.v1')));
  // 1) Yeni dizi: tür hazır listesi, puan alanı yok
  await page.click('button[aria-label="Aktivite ekle"]'); await page.click('.tcell:has-text("Dizi") >> nth=-1'); await page.waitForTimeout(200);
  console.log('series rating field:', await page.locator('.sheet >> nth=-1 >> .stars').count());
  await page.click('#f-genre'); await page.waitForTimeout(100);
  console.log('genres:', (await page.locator('#f-genre-list .row').allTextContents()).slice(0, 5).join(','));
  await page.fill('#item-title', 'Yeni Dizi'); await page.fill('#f-genre', 'Sitcom'); await page.click('#item-title');
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(250);
  await page.click('button[aria-label="Aktivite ekle"]'); await page.click('.tcell:has-text("Dizi") >> nth=-1'); await page.waitForTimeout(200);
  await page.click('#f-genre'); await page.fill('#f-genre', 'sit'); await page.waitForTimeout(100);
  console.log('manual remembered:', (await page.locator('#f-genre-list .row').allTextContents()).join(','));
  await page.goto('http://app.test/'); await page.waitForTimeout(900);
  // 2) Dizi izleme: yer Ev, sezon/bölüm seçim listesi, ortalama puan, 10 yıldız
  await page.click('button[aria-label="Aktivite ekle"]'); await page.click('.tcell:has-text("Dizi izleme")'); await page.waitForTimeout(200);
  console.log('place:', await page.textContent('#act-place .title'));
  console.log('series:', await page.textContent('#f-series'), '| season tag:', await page.evaluate(() => document.getElementById('f-season').tagName), '| ep tag:', await page.evaluate(() => document.getElementById('f-episode').tagName));
  console.log('season opts:', (await page.locator('#f-season option').allTextContents()).join(','), '| ep opts:', (await page.locator('#f-episode option').allTextContents()).join(','));
  console.log('next:', await page.inputValue('#f-season'), await page.inputValue('#f-episode'));
  await page.selectOption('#f-season', '2'); await page.waitForTimeout(100);
  console.log('after season 2:', await page.inputValue('#f-episode'), '| ep opts:', (await page.locator('#f-episode option').allTextContents()).join(','));
  await page.selectOption('#f-episode', '3'); await page.waitForTimeout(100);
  console.log('avg:', (await page.textContent('#series-avg')).replace(/\s+/g, ' '), '| stars:', await page.locator('#f-rating button').count());
  await page.click('#f-rating button >> nth=9'); await page.waitForTimeout(100);
  console.log('rating val:', await page.textContent('#f-rating-val'));
  console.log('card:', (await page.textContent('#ep-progress')).replace(/\s+/g, ' '));
  await page.screenshot({ path: S + 'sr21-watch.png', fullPage: true });
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(600);
  const nw = (await db()).activities.find((a) => a.typeId === 'series_watch' && a.values.season === 2);
  console.log('feed title:', await page.evaluate((id) => Q.title(Store.get('activities', id)), (await db()).activities.find((a) => a.typeId === 'series_watch' && a.values.season === 2).id));
  console.log('saved:', JSON.stringify({ s: nw.values.season, e: nw.values.episode, r: nw.values.rating, home: nw.placeId === 'ph' }));
  await page.click('button[aria-label="Aktivite ekle"]'); await page.click('.tcell:has-text("Dizi izleme")'); await page.waitForTimeout(200);
  console.log('next default:', await page.textContent('#f-series'), await page.inputValue('#f-season'), await page.inputValue('#f-episode'), '| count hidden', await page.locator('#f-count').count() === 0,
    '| opts:', (await page.locator('#f-season option').allTextContents()).join(','), '/', (await page.locator('#f-episode option').allTextContents()).join(','));
  await page.screenshot({ path: S + 'sr23-next.png', fullPage: true });
  await page.goto('http://app.test/'); await page.waitForTimeout(900);
  // 3) Dizinin sayfası: ortalama dizi puanım
  await page.evaluate(() => {}); await page.click('.tab:has-text("Arşiv")'); await archOpen(page, "Dizi"); await page.waitForTimeout(300);
  await page.click('.row:has-text("Behzat")'); await page.waitForTimeout(300);
  console.log('item avg:', (await page.textContent('#item-avg')).replace(/\s+/g, ' '));
  await page.screenshot({ path: S + 'sr22-item.png', fullPage: true });
  // 4) Göç: seed 49 → 50 (eski 5 yıldız ×2, repeatLast kalkar, dizi puanı alanı kalkar, tür listesi)
  await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('lifezone.local.v1'));
    d.meta = d.meta.map((m) => (m.id === 'seed' ? { ...m, v: 49 } : m));
    d.types = d.types.map((t) => (t.id === 'series_watch' ? { ...t, repeatLast: true, atHome: undefined, fields: t.fields.map((f) => { const { max, ...r } = f; return r; }) }
      : t.id === 'i_series' ? { ...t, fields: [...t.fields.map((f) => { const { suggest, ...r } = f; return r; }), { id: 'rating', name: 'Puanım', kind: 'rating' }] } : t));
    d.activities = d.activities.map((a) => (a.id === 'w1' ? { ...a, values: { ...a.values, rating: 4 } } : a));
    localStorage.setItem('lifezone.local.v1', JSON.stringify(d)); });
  await page.goto('http://app.test/'); await page.waitForTimeout(900);
  const mt = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('lifezone.local.v1')); const sw = d.types.find((t) => t.id === 'series_watch'), is = d.types.find((t) => t.id === 'i_series');
    return { atHome: sw.atHome, rl: sw.repeatLast, max: sw.fields.find((f) => f.id === 'rating').max, w1: d.activities.find((a) => a.id === 'w1').values.rating, irating: is.fields.some((f) => f.id === 'rating'), g: (is.fields.find((f) => f.id === 'genre').suggest || []).length, seed: d.meta.find((m) => m.id === 'seed').v }; });
  console.log('migrated:', JSON.stringify(mt));
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); await b.close();
})();
