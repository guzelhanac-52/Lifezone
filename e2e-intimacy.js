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
    if (rnd() < 0.3) { const st = t + (rnd() < 0.6 ? 7.5 : 21) * 3600e3; acts.push({ id: 's' + i, typeId: 'intimacy', start: st, end: st + (10 + Math.floor(rnd() * 40)) * 60e3, values: { protection: rnd() < 0.7 ? 'Var' : 'Yok' } }); }
  }
  const kk = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const cycles = [{ id: 'c0', start: kk(now - 33 * D), end: kk(now - 29 * D) }, { id: 'c1', start: kk(now - 4 * D), end: kk(now - 1 * D) }];
  const pre = { activities: acts, cycles, meta: [{ id: 'seed', v: 7 }],
    types: [{ id: 'sleep', name: 'Uyku', emoji: '😴', mode: 'activity', usesDuration: true, durationInput: true, fields: [], order: 0 }, { id: 'intimacy', name: 'Cinsel aktivite', emoji: '❤️', color: '#db2777', mode: 'activity', usesDuration: true, fields: [{ id: 'protection', name: 'Korunma', kind: 'choice', options: ['Var', 'Yok'] }], order: 1 }] };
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
  await page.click('button[aria-label="Aktivite ekle"]'); await page.click('.tcell:has-text("Cinsel")'); await page.waitForTimeout(200);
  console.log('default dur:', await page.inputValue('#act-dur-m'), 'end:', await page.inputValue('#act-endtime'));
  const d = new Date(); d.setMinutes(d.getMinutes() - 40); const p = (n) => String(n).padStart(2, '0');
  await fillDT(page, '#act-start', `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`);
  const e = new Date(d.getTime() + 17 * 60e3);
  await page.fill('#act-endtime', `${p(e.getHours())}:${p(e.getMinutes())}`); await page.dispatchEvent('#act-endtime', 'change');
  console.log('dur after end:', await page.inputValue('#act-dur-m'));
  await page.selectOption('#act-dur-m', '12'); console.log('end after dur 12:', await page.inputValue('#act-endtime'));
  await page.screenshot({ path: S + 'in1-form.png' }); console.log('fields:', await page.$$eval('.sheet:last-child label', (x) => x.map((e) => e.textContent).join('|')));
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(200);
  await page.screenshot({ path: S + 'in2-tl.png' });
  await page.click('.tab:has-text("Arşiv")'); await archOpen(page, "Cinsel"); await page.waitForTimeout(300);
  await page.screenshot({ path: S + 'in3-stats.png' });
  // v0.68: tikli aylık takvim (🛡️ korunmalı, ⚠️ korunmasız), adet günleri kırmızı; Haftalık/Aylık/Yıllık süre grafiği
  let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
  ok(await page.isVisible('#int-ticks'), 'tikli takvim var');
  const tm = await page.$$eval('#int-ticks .tk .m', (x) => x.map((e) => e.textContent).join(''));
  const mStart = new Date(); mStart.setDate(1); mStart.setHours(0, 0, 0, 0);
  const nV = acts.filter((a) => a.start >= mStart.getTime() && a.values.protection === 'Var').length, nY = acts.filter((a) => a.start >= mStart.getTime() && a.values.protection === 'Yok').length;
  ok((tm.match(/🛡️/g) || []).length === nV && (tm.match(/⚠️/g) || []).length === nY, `korunmalı ${nV}, korunmasız ${nY} sayısı doğru`);
  const per = await page.$$eval('#int-ticks .tk.per', (x) => x.map((e) => e.dataset.k));
  const expPer = [4, 3, 2, 1].map((i) => kk(now - i * D)).filter((k) => k >= kk(mStart.getTime()));
  ok(expPer.every((k) => per.includes(k)) && per.length === expPer.length, 'adet günleri kırmızı: ' + per.join(','));
  ok((await page.textContent('#int-ticks')).includes('eşimin adet günleri'), 'açıklama var');
  ok((await page.$$eval('.chips[data-trend] .chip', (x) => x.map((e) => e.textContent).join('|'))) === 'Haftalık|Aylık|Yıllık', 'süre grafiği Haftalık/Aylık/Yıllık');
  await page.$eval('#int-ticks', (e) => e.scrollIntoView()); await page.waitForTimeout(150);
  await page.screenshot({ path: S + 'in-ticks.png' });
  for (const u of ['Haftalık', 'Yıllık']) { await page.click(`.chips[data-trend] .chip:has-text("${u}")`); await page.waitForTimeout(100); }
  ok(await page.isVisible('#int-ticks'), 'grafik değişince takvim duruyor');
  console.log(fails ? fails + ' FAIL' : 'ALL OK');
  await page.evaluate(() => ([...document.querySelectorAll('.sheet-b')].pop() || document.scrollingElement).scrollTo(0, 700)); await page.waitForTimeout(150);
  await page.screenshot({ path: S + 'in4-stats2.png' });
  await page.evaluate(() => ([...document.querySelectorAll('.sheet-b')].pop() || document.scrollingElement).scrollTo(0, 1500)); await page.waitForTimeout(150);
  await page.screenshot({ path: S + 'in5-stats3.png' });
  await page.click('button[aria-label="Önceki ay"]'); await page.waitForTimeout(150); console.log('prev month ok');
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); await b.close();
})();
