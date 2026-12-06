const { chromium } = require('playwright'); const fs = require('fs');
const archOpen = async (page, t) => { // v0.59: Arşiv liste; gerekiyorsa geri dön, Sağlık alt bölümleri Sağlık'ın içinde
  for (let i = 0; i < 3 && await page.isVisible('#arch-back'); i++) { await page.click('#arch-back'); await page.waitForTimeout(120); }
  if (['Boy-kilo', 'Tahliller', 'Görüntüleme', 'Tedavi', 'İlaçlar', 'Raporlar', 'Aşılar', 'Alerjiler'].some((h) => t.startsWith(h))) { await page.click('.archlist .row[data-sec="saglik"]'); await page.waitForTimeout(150); }
  await page.click(`.archlist .row:has(.title:has-text("${t}"))`); };
// Başlangıç/bitiş: gün ve saat ayrı kutular (v0.29).
const fillDT = async (pg, sel, v) => { await pg.fill(sel + '-d', v.slice(0, 10)); await pg.fill(sel + '-t', v.slice(11, 16)); };
(async () => {
  const W = __dirname + '/', S = '/tmp/claude-0/sh/';
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = [];
  let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const now = Date.now(), D = 86400e3, acts = [];
  for (let i = 1; i < 120; i++) {
    const day = new Date(now - i * D); day.setHours(0, 0, 0, 0);
    if (rnd() < 0.15) continue;
    const st = day.getTime() - 3600e3 * (1 + rnd() * 2), dur = (5.5 + rnd() * 3.5) * 3600e3 * (i === 9 ? 1.6 : 1);
    if (i % 4 === 0) { const n = day.getTime() + 14.5 * 3600e3; acts.push({ id: 'n' + i, typeId: 'sleep', start: n, end: n + 50 * 60e3 }); }
    acts.push({ id: 's' + i, typeId: 'sleep', start: st, end: st + dur, values: { quality: 3 } });
  }
  const pre = { activities: acts, meta: [{ id: 'seed', v: 3 }], types: [{ id: 'sleep', name: 'Uyku', emoji: '😴', color: '#6366f1', mode: 'activity', usesDuration: true, fields: [{ id: 'quality', name: 'Kalite', kind: 'rating' }], order: 0 }] };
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
  const t = await page.evaluate(() => JSON.parse(localStorage.getItem('lifezone.local.v1')).types.find((x) => x.id === 'sleep'));
  console.log('migrated sleep:', t.durationInput, t.fields.length);
  await page.click('button[aria-label="Aktivite ekle"]'); await page.click('.tcell:has-text("Uyku")'); await page.waitForTimeout(200);
  const d = new Date(); const p = (n) => String(n).padStart(2, '0');
  await fillDT(page, '#act-start', `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T00:30`);
  await page.selectOption('#act-dur-h', '7'); await page.selectOption('#act-dur-m', '15');
  console.log('end shown:', await page.inputValue('#act-endtime'));
  await page.screenshot({ path: S + 'z1-form.png' });
  await page.click('.chip:has-text("8 sa")'); console.log('after chip:', await page.inputValue('#act-endtime'));
  await fillDT(page, '#act-start', `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T23:45`);
  console.log('after start change:', await page.inputValue('#act-endtime'));
  await fillDT(page, '#act-start', `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T00:30`);
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(200);
  await page.screenshot({ path: S + 'z2-timeline.png' });
  await page.click('.tab:has-text("Arşiv")'); await archOpen(page, "Uyku"); await page.waitForTimeout(300);
  await page.screenshot({ path: S + 'z3-stats.png', fullPage: true }); console.log(await page.evaluate(() => [...document.querySelectorAll('.tile')].map((t) => t.innerText.replace(/\n/g, ' ')).join(' | ')));
  await page.click('button[aria-label="Önceki ay"]'); await page.waitForTimeout(150);
  await page.click('.chart rect >> nth=8'); await page.waitForTimeout(150);
  await page.screenshot({ path: S + 'z4-prev.png' });
  // v0.62: Haftalık / Aylık / Yıllık ortalama grafiği (8 sa kesik çizgi), bütün kayıtlar en son en üstte
  let F2 = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) F2++; };
  ok(await page.isVisible('#sl-units') && await page.locator('.chart line.target').count() === 1, 'grafik seçimi ve 8 sa çizgisi');
  await page.click('#sl-units .chip:has-text("Haftalık")'); await page.waitForTimeout(150);
  ok((await page.textContent('.chart')).includes('Pzt'), 'haftalık: günler');
  await page.click('#sl-units .chip:has-text("Yıllık")'); await page.waitForTimeout(150);
  ok((await page.textContent('.chart')).includes('aylık ortalama') && (await page.textContent('.chart')).includes('Ara'), 'yıllık: ay ortalamaları');
  await page.screenshot({ path: S + 'z5-year.png' });
  ok(await page.locator('#sl-log').count() === 0 && await page.isVisible('#sl-all'), 'liste sayfada değil, en altta düğme');
  await page.click('#sl-all'); await page.waitForTimeout(200);
  await page.screenshot({ path: S + 'z7-all.png' });
  const dates = await page.$$eval('#sl-log .row .sub', (x) => x.map((e) => e.textContent));
  ok(dates.length >= 2, 'uyku kayıtları listesi (' + dates.length + ')');
  console.log('ilk kayıtlar:', dates.slice(0, 3).join(' / '));
  if (await page.isVisible('#sl-more')) { await page.click('#sl-more'); await page.waitForTimeout(100); ok((await page.locator('#sl-log .row').count()) > 30, 'daha fazla göster'); }
  await page.click('.sheet >> nth=-1 >> .linkbtn:has-text("Geri")'); await page.waitForTimeout(200);
  ok(await page.isVisible('#sl-sched'), 'geri: uyku sayfası');
  // v0.63.1: yatış–kalkış grafiği
  ok(await page.isVisible('#sl-sched') && await page.locator('#sl-sched path.seg').count() >= 3, 'yatış-kalkış grafiği çubuklar');
  ok((await page.textContent('#sl-sched')).includes('22:00') && (await page.textContent('#sl-sched')).includes('06:00'), 'saat ekseni 22:00 → 22:00');
  await page.click('#sl-sched rect[fill="transparent"] >> nth=3'); await page.waitForTimeout(100);
  console.log('seçilen gün:', await page.textContent('#sl-sched .chart-h'));
  await page.click('#sl-sch-units .chip:has-text("Haftalık")'); await page.waitForTimeout(100);
  ok((await page.textContent('#sl-sched')).includes('Pzt'), 'yatış-kalkış haftalık');
  await page.click('#sl-sch-units .chip:has-text("Aylık")'); await page.click('button[aria-label="Önceki dönem"]'); await page.waitForTimeout(100);
  await page.locator('#sl-sched').screenshot({ path: S + 'z6-sched.png' });
  console.log(F2 ? F2 + ' FAIL' : 'ALL OK');
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); await b.close();
})();
