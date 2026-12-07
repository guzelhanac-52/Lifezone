const { chromium } = require('playwright'); const fs = require('fs');
const archOpen = async (page, t) => { // v0.59: Arşiv liste; gerekiyorsa geri dön, Sağlık alt bölümleri Sağlık'ın içinde
  for (let i = 0; i < 3 && await page.isVisible('#arch-back'); i++) { await page.click('#arch-back'); await page.waitForTimeout(120); }
  if (['Boy-kilo', 'Tahliller', 'Görüntüleme', 'Tedavi', 'İlaçlar', 'Raporlar', 'Aşılar', 'Alerjiler'].some((h) => t.startsWith(h))) { await page.click('.archlist .row[data-sec="saglik"]'); await page.waitForTimeout(150); }
  await page.click(`.archlist .row:has(.title:has-text("${t}"))`); };
// Başlangıç/bitiş: gün ve saat ayrı kutular (v0.29).
const fillDT = async (pg, sel, v) => { await pg.fill(sel + '-d', v.slice(0, 10)); await pg.fill(sel + '-t', v.slice(11, 16)); };
(async () => {
  const W = __dirname + '/', S = (process.env.SHOTS || '/tmp/shots/');
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = [];
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const now = Date.now(), D = 86400e3, acts = [];
  for (let i = 1; i < 120; i++) {
    const day = new Date(now - i * D); day.setHours(0, 0, 0, 0); const t = day.getTime();
    if (rnd() < 0.55) { const st = t + (rnd() < 0.6 ? 7.5 : 21) * 3600e3; acts.push({ id: 's' + i, typeId: 'shower', start: st, end: st + (6 + Math.floor(rnd() * 18)) * 60e3, values: {} }); }
  }
  const pre = { activities: acts, meta: [{ id: 'seed', v: 6 }],
    types: [{ id: 'sleep', name: 'Uyku', emoji: '😴', mode: 'activity', usesDuration: true, durationInput: true, fields: [], order: 0 }, { id: 'shower', name: 'Duş', emoji: '🚿', color: '#0e7490', mode: 'activity', usesDuration: true, fields: [], order: 1 }] };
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
  await page.click('button[aria-label="Aktivite ekle"]'); await page.click('.tcell:has-text("Duş")'); await page.waitForTimeout(200);
  console.log('default dur:', await page.inputValue('#act-dur-m'), 'end:', await page.inputValue('#act-endtime'));
  const d = new Date(); d.setMinutes(d.getMinutes() - 40); const p = (n) => String(n).padStart(2, '0');
  await fillDT(page, '#act-start', `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`);
  const e = new Date(d.getTime() + 17 * 60e3);
  await page.fill('#act-endtime', `${p(e.getHours())}:${p(e.getMinutes())}`); await page.dispatchEvent('#act-endtime', 'change');
  console.log('dur after end:', await page.inputValue('#act-dur-m'));
  await page.selectOption('#act-dur-m', '12'); console.log('end after dur 12:', await page.inputValue('#act-endtime'));
  await page.screenshot({ path: S + 'sh1-form.png' });
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(200);
  await page.screenshot({ path: S + 'sh2-tl.png' });
  await page.click('.tab:has-text("Arşiv")'); await archOpen(page, "Duş"); await page.waitForTimeout(300);
  await page.screenshot({ path: S + 'sh3-stats.png' });
  await page.evaluate(() => ([...document.querySelectorAll('.sheet-b')].pop() || document.scrollingElement).scrollTo(0, 700)); await page.waitForTimeout(150);
  await page.screenshot({ path: S + 'sh4-stats2.png' });
  await page.evaluate(() => ([...document.querySelectorAll('.sheet-b')].pop() || document.scrollingElement).scrollTo(0, 1500)); await page.waitForTimeout(150);
  await page.screenshot({ path: S + 'sh5-stats3.png' });
  // v0.65: duş süresi Haftalık/Aylık/Yıllık + tikli takvim
  for (const u of ['Haftalık', 'Yıllık', 'Aylık']) { await page.click(`#sh-units .chip:has-text("${u}")`); await page.waitForTimeout(100); console.log('unit', u, 'bars:', await page.locator('.chart:has(+ *) path.bar.shower, .chart path.bar.shower').count()); }
  await page.click('#sh-units .chip:has-text("Yıllık")'); await page.locator('#sh-units').scrollIntoViewIfNeeded(); await page.screenshot({ path: S + 'sh6-yearly.png' });
  console.log('ticks ✓ cells:', await page.locator('#sh-ticks .tk.ok').count(), 'no ✗:', !(await page.locator('#sh-ticks .tk.miss').count()));
  await page.locator('#sh-ticks').scrollIntoViewIfNeeded(); await page.screenshot({ path: S + 'sh7-ticks.png' });
  await page.click('button[aria-label="Önceki ay"]'); await page.waitForTimeout(150); console.log('prev month ok');
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); await b.close();
})();
