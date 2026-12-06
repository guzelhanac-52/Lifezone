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
  const items = [
    { id: 's1', typeId: 'i_series', title: 'Behzat Ç.', status: 'active', values: { numbering: 'Sezon ve bölüm', platform: 'TV', year: 2010 }, seasons: [3, 4], createdAt: now - 90 * D },
    { id: 's2', typeId: 'i_series', title: 'One Piece', status: 'active', values: { numbering: 'Sıralı bölüm', episodes: 20, platform: 'Netflix' }, createdAt: now - 90 * D },
    { id: 's3', typeId: 'i_series', title: 'Dark', status: 'done', finishedAt: now - 30 * D, values: { numbering: 'Sezon ve bölüm', platform: 'Netflix' }, seasons: [2], createdAt: now - 200 * D }];
  const acts = [];
  const W1 = (id, d, series, season, episode, platform, count) => { const st = now - d * D - 5 * 3600e3; acts.push({ id, typeId: 'series_watch', start: st, end: st + 45 * 60e3, values: { series, season, episode, platform, count } }); };
  W1('w1', 20, 's1', 1, 1, 'TV'); W1('w2', 19, 's1', 1, 2, 'TV'); W1('w3', 10, 's1', 1, 3, 'IP TV'); W1('w4', 5, 's1', 2, 1, 'IP TV');
  W1('w5', 12, 's2', undefined, 1, 'Netflix', 5); W1('w6', 2, 's2', undefined, 6, 'Netflix', 3);
  W1('w7', 40, 's3', 1, 1, 'Netflix', 2); W1('w8', 35, 's3', 2, 1, 'Netflix', 2);
  const pre = { items, activities: acts };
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
  const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('lifezone.local.v1')));
  // 1) Yeni dizi: sezonlu
  await page.click('button[aria-label="Aktivite ekle"]'); await page.click('.tcell:has-text("Dizi") >> nth=-1'); await page.waitForTimeout(200);
  await page.fill('#item-title', 'Leyla ile Mecnun'); await page.fill('#f-year', '2011');
  console.log('buy hidden:', await page.locator('#buy-amount').count() === 0, '| total hidden:', await page.locator('#f-episodes').count() === 0);
  await page.click('#season-add'); await page.fill('#season-1', '10'); await page.click('#season-add'); await page.waitForTimeout(100);
  console.log('s2 copied:', await page.inputValue('#season-2'));
  await page.fill('#season-2', '8'); await page.selectOption('#f-platform', 'Tabii');
  await page.screenshot({ path: S + 'sr1-item.png', fullPage: true });
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(250);
  const lm = (await db()).items.find((i) => i.title === 'Leyla ile Mecnun');
  console.log('lm:', JSON.stringify({ seasons: lm.seasons, v: lm.values, buy: lm.buy }));
  // Sıralı seçince toplam bölüm alanı çıkar
  await page.click('button[aria-label="Aktivite ekle"]'); await page.click('.tcell:has-text("Dizi") >> nth=-1'); await page.waitForTimeout(200);
  await page.click('.sheet:last-child .seg button:has-text("Sıralı bölüm")'); await page.waitForTimeout(100);
  console.log('flat: total shown', await page.locator('#f-episodes').count() === 1, '| seasons hidden', await page.locator('#season-add').count() === 0);
  await page.click('.sheet:last-child .sheet-h button >> nth=0').catch(() => {}); await page.keyboard.press('Escape');
  await page.goto('http://app.test/'); await page.waitForTimeout(900);
  // 2) İzleme: Behzat Ç. son 2x1 → sıradaki 2x2, platform IP TV
  await page.click('button[aria-label="Aktivite ekle"]'); await page.click('.tcell:has-text("Dizi izleme")'); await page.waitForTimeout(200);
  console.log('prefill series:', await page.textContent('#f-series'));
  await page.click('#f-series'); await page.click('.sheet >> nth=-1 >> .row:has-text("Behzat")'); await page.waitForTimeout(200);
  console.log('next:', await page.inputValue('#f-season'), await page.inputValue('#f-episode'), '| count hidden', await page.locator('#f-count').count() === 0, '| plat', await page.inputValue('#f-platform'), '| dur', await page.inputValue('#act-dur-m'));
  console.log('card:', (await page.textContent('#ep-progress')).replace(/\s+/g, ' '));
  await page.screenshot({ path: S + 'sr2-watch.png', fullPage: true });
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(600);
  console.log('s1 status after 2x2-4:', (await db()).items.find((i) => i.id === 's1').status);
  // 3) Tekrarla → sıradaki bölüm (finished, so next null)
  // 4) One Piece (sıralı): sezon alanı yok, sıradaki 9
  await page.click('button[aria-label="Aktivite ekle"]'); await page.click('.tcell:has-text("Dizi izleme")'); await page.waitForTimeout(200);
  await page.click('#f-series'); await page.click('.sheet >> nth=-1 >> .row:has-text("One Piece")'); await page.waitForTimeout(200);
  console.log('flat watch: season hidden', await page.locator('#f-season').count() === 0, '| ep', await page.inputValue('#f-episode'));
  console.log('card flat:', (await page.textContent('#ep-progress')).replace(/\s+/g, ' '));
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(600);
  console.log('s2 status:', (await db()).items.find((i) => i.id === 's2').status);
  // 5) Dizi sayfası: ızgara
  await page.click('.tab:has-text("Arşiv")'); await archOpen(page, "Dizi"); await page.waitForTimeout(300);
  await page.evaluate(() => ([...document.querySelectorAll('.sheet-b')].pop() || document.scrollingElement).scrollTo(0, 0)); await page.screenshot({ path: S + 'sr4-stats.png' });
  await page.locator('.section-h:has-text("Bölümler")').scrollIntoViewIfNeeded(); await page.screenshot({ path: S + 'sr5-stats.png' });
  await archOpen(page, "Arşiv"); await page.waitForTimeout(200);
  await page.click('.row:has-text("Leyla ile Mecnun")'); await page.waitForTimeout(300);
  console.log('lm next btn:', await page.textContent('#ep-next'));
  await page.click('.eps >> nth=0 >> .ep >> nth=3'); await page.waitForTimeout(200);
  console.log('grid click → ep:', await page.inputValue('#f-season'), await page.inputValue('#f-episode'));
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(400);
  await page.click('.row:has-text("Behzat")').catch(() => {});
  await page.goto('http://app.test/'); await page.waitForTimeout(900);
  await page.click('.tab:has-text("Arşiv")'); await archOpen(page, "Arşiv"); await page.waitForTimeout(200);
  await page.click('.row:has-text("Behzat")'); await page.waitForTimeout(300);
  await page.screenshot({ path: S + 'sr3-detail.png', fullPage: true });
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); await b.close();
})();
