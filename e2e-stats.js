const { chromium } = require('playwright'); const fs = require('fs');
const archOpen = async (page, t) => { // v0.59: Arşiv liste; gerekiyorsa geri dön, Sağlık alt bölümleri Sağlık'ın içinde
  for (let i = 0; i < 3 && await page.isVisible('#arch-back'); i++) { await page.click('#arch-back'); await page.waitForTimeout(120); }
  if (['Boy-kilo', 'Tahliller', 'Görüntüleme', 'Tedavi', 'İlaçlar', 'Raporlar', 'Aşılar', 'Alerjiler'].some((h) => t.startsWith(h))) { await page.click('.archlist .row[data-sec="saglik"]'); await page.waitForTimeout(150); }
  await page.click(`.archlist .row:has(.title:has-text("${t}"))`); };
(async () => {
  const W = __dirname + '/', S = (process.env.SHOTS || '/tmp/shots/');
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = [];
  // Rastgele ama sabit 6 aylık geçmiş üret
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const now = Date.now(), D = 86400e3;
  const acts = [], days = [], items = [], money = [];
  items.push({ id: 'b1', typeId: 'i_book', title: 'Suç ve Ceza', status: 'done', finishedAt: now - 10 * D, buy: { amount: 320, date: now - 120 * D }, values: { pages: 687 } });
  items.push({ id: 'b2', typeId: 'i_book', title: 'Sefiller', status: 'active', buy: { amount: 280, date: now - 20 * D }, values: {} });
  items.push({ id: 'g1', typeId: 'i_ps5', title: 'EA FC 26', status: 'active', buy: { amount: 2400, date: now - 60 * D }, values: {} });
  for (let i = 0; i < 180; i++) {
    const day = new Date(now - i * D); day.setHours(0, 0, 0, 0); const t = day.getTime();
    acts.push({ id: 's' + i, typeId: 'sleep', start: t + 1 * 3600e3 + rnd() * 3600e3, end: t + 7.5 * 3600e3, values: { quality: 1 + Math.floor(rnd() * 5) } });
    if (rnd() < 0.5) acts.push({ id: 'c' + i, typeId: 'coffee', start: t + 10 * 3600e3, values: { drink: 'Latte' }, cost: { amount: 80 + Math.round(rnd() * 40), income: false, catId: 'ce-yeme-icme--icecekler', accountId: 'acc-nakit' } });
    if (i % 7 === 2) acts.push({ id: 'f' + i, typeId: 'football', start: t + 21 * 3600e3, end: t + 22.5 * 3600e3, values: { goals: Math.floor(rnd() * 4) }, cost: { amount: 150, income: false, catId: 'ce-spor' } });
    if (rnd() < 0.4) acts.push({ id: 'r' + i, typeId: 'book', start: t + 22.7 * 3600e3, end: t + 23.4 * 3600e3, values: { book: i > 15 ? 'b1' : 'b2', pages: 20 + Math.floor(rnd() * 30) } });
    if (rnd() < 0.3) acts.push({ id: 'g' + i, typeId: 'game_play', start: t + 19 * 3600e3, end: t + 20.5 * 3600e3, values: { game: 'g1' } });
    days.push({ id: `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`, counts: { teeth: Math.floor(rnd() * 3), water: Math.floor(rnd() * 9) } });
    if (day.getDate() === 15) money.push({ id: 'sal' + i, kind: 'income', income: true, amount: 42000, catId: 'ci-maas', date: t + 9 * 3600e3, accountId: 'acc-halk', note: 'Maaş' });
    if (day.getDate() === 5) money.push({ id: 'el' + i, kind: 'expense', income: false, amount: 600 + Math.round(rnd() * 500), catId: 'ce-faturalar--elektrik-faturasi', date: t + 9 * 3600e3, accountId: 'acc-halk' });
    if (day.getDate() % 9 === 0) money.push({ id: 'bz' + i, kind: 'expense', income: false, amount: 1500 + Math.round(rnd() * 800), catId: 'ce-araba--benzin', date: t + 18 * 3600e3, accountId: 'acc-is-kk' });
  }
  const pre = { activities: acts, days, items, money };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await ctx.addInitScript((d) => { if (!sessionStorage.getItem('x')) { localStorage.setItem('lifezone.local.v1', d); sessionStorage.setItem('x', 1); } localStorage.setItem('lifezone.tab', 'more'); }, JSON.stringify(pre));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  await page.route('**/*', (route) => { const u = route.request().url();
    const map = { 'standalone.umd.js': 'vendor/preact-htm.umd.js', 'leaflet/1.9.4/leaflet.js': 'vendor/leaflet.js', 'leaflet.markercluster.js': 'vendor/leaflet.markercluster.js' };
    for (const [k, v] of Object.entries(map)) if (u.includes(k)) return route.fulfill({ body: fs.readFileSync(W + v), contentType: 'application/javascript' });
    if (u.startsWith('http://app.test')) return route.fulfill({ body: `<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"></head><body>${body}</body></html>`, contentType: 'text/html' });
    return route.abort(); });
  await page.goto('http://app.test/'); await page.waitForTimeout(900);
  await page.click('.tab:has-text("Arşiv")'); await page.waitForTimeout(400);
  await archOpen(page, "Genel"); await page.waitForTimeout(200);
  const sb = () => page.evaluate(() => ([...document.querySelectorAll('.sheet-b')].pop() || document.scrollingElement).scrollTo(0, 99999));
  const st = () => page.evaluate(() => ([...document.querySelectorAll('.sheet-b')].pop() || document.scrollingElement).scrollTo(0, 0));
  await page.screenshot({ path: S + 's1.png' });
  await page.click('.chart rect >> nth=10'); await page.waitForTimeout(150);
  await sb(); await page.waitForTimeout(150); await page.screenshot({ path: S + 's2.png' });
  await st(); await page.click('.chip:has-text("Yıl")'); await page.click('.chip:has-text("Harcama")'); await page.waitForTimeout(150); await page.screenshot({ path: S + 's3.png' });
  console.log('year prev disabled:', await page.isDisabled('button[aria-label="Önceki dönem"]'));
  await page.click('.tbl tr.tap >> nth=1'); await page.waitForTimeout(300); await page.screenshot({ path: S + 's4-type.png' });
  await page.click('.sheet >> nth=-1 >> .linkbtn:has-text("Geri")'); await page.waitForTimeout(200);
  await st(); await page.click('.tab:has-text("Gelir")'); await page.click('#money-stats'); await page.waitForTimeout(200); await page.screenshot({ path: S + 's5-money.png' }); await page.click('.sheet >> nth=-1 >> .linkbtn:has-text("Geri")'); await page.click('.tab:has-text("Arşiv")'); await page.waitForTimeout(200);
  await sb(); await page.waitForTimeout(150); await page.screenshot({ path: S + 's6-money2.png' });
  await st(); await archOpen(page, "Genel"); await page.waitForTimeout(200); await page.screenshot({ path: S + 's7-items.png' });

  console.log(errs.join('\n') || 'NO PAGE ERRORS'); await b.close();
})();
