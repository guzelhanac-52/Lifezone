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
  let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const now = Date.now(), D = 86400e3, acts = [], days = [];
  for (let i = 1; i < 70; i++) {
    const day = new Date(now - i * D); day.setHours(0, 0, 0, 0); const t = day.getTime();
    let n = 0;
    if (rnd() < 0.85) { const st = t + (7 + rnd()) * 3600e3; acts.push({ id: 'm' + i, typeId: 'brush', start: st, end: st + (1 + Math.floor(rnd() * 3)) * 60e3, values: {} }); n++; }
    if (rnd() < 0.7) { const st = t + (22.5 + rnd()) * 3600e3; acts.push({ id: 'e' + i, typeId: 'brush', start: st, end: st + (1 + Math.floor(rnd() * 4)) * 60e3, values: {} }); n++; }
    if (n) days.push({ id: `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`, counts: { teeth: n } });
  }
  acts[0].values = { brush: 'tb1', head: 'hd1' };
  const items = [{ id: 'tb1', typeId: 'i_toothbrush', title: 'Oral-B Pro 3', status: 'active', startedAt: now - 200 * D, values: { brand: 'Oral-B', kind: 'Manuel' }, createdAt: now - 200 * D },
    { id: 'hd1', typeId: 'i_brushhead', title: 'CrossAction', status: 'active', startedAt: now - 40 * D, values: {}, createdAt: now - 40 * D }];
  const pre = { activities: acts, days, items, meta: [{ id: 'seed', v: 4 }],
    types: [{ id: 'sleep', name: 'Uyku', emoji: '😴', mode: 'activity', usesDuration: true, durationInput: true, fields: [], order: 0 }, { id: 'shower', name: 'Duş', emoji: '🚿', mode: 'activity', usesDuration: true, fields: [], order: 1 }],
    habits: [{ id: 'teeth', name: 'Diş fırçalama', emoji: '🪥', color: '#0891b2', target: 2, order: 0 }] };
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
  console.log('types:', await page.evaluate(() => JSON.parse(localStorage.getItem('lifezone.local.v1')).types.map((x) => x.id + ':' + x.order).join(',')));
  await page.click('button[aria-label="Aktivite ekle"]'); await page.click('.tcell:has-text("Diş fırçalama")'); await page.waitForTimeout(200);
  const d = new Date(); d.setMinutes(d.getMinutes() - 30); const p = (n) => String(n).padStart(2, '0');
  await fillDT(page, '#act-start', `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`);
  const e = new Date(d.getTime() + 3 * 60e3);
  await page.fill('#act-endtime', `${p(e.getHours())}:${p(e.getMinutes())}`); await page.dispatchEvent('#act-endtime', 'change');
  console.log('dur after end set:', await page.inputValue('#act-dur-m'), 'm', await page.inputValue('#act-dur-s'), 's', '| no hour select:', await page.locator('#act-dur-h').count() === 0);
  await page.selectOption('#act-dur-m', '2'); console.log('end after dur set:', await page.inputValue('#act-endtime'));
  await page.screenshot({ path: S + 'b1-form.png' });
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(200);
  console.log('warn on timeline:', await page.textContent('.banner.warn b'));
  console.log('hchip gone:', await page.locator('.hchip').count() === 0);
  await page.screenshot({ path: S + 'b4-warn.png' });
  // Yeni fırça: arşivden yeni ekle → eski fırça Bitti olmalı
  await page.click('button[aria-label="Aktivite ekle"]'); await page.click('.tcell:has-text("Diş fırçalama")'); await page.waitForTimeout(200);
  console.log('prefill brush:', await page.textContent('#f-brush'), 'head hidden (manuel):', await page.locator('#f-head').count() === 0);
  await page.click('#f-brush'); await page.click('.btn:has-text("+ Yeni diş fırçası")'); await page.fill('#item-title', 'Colgate 360'); await page.waitForTimeout(100);
  await page.screenshot({ path: S + 'b5-newbrush.png' });
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(250);
  console.log('picked brush:', await page.textContent('#f-brush'));
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(250);
  console.log('old status:', await page.evaluate(() => JSON.parse(localStorage.getItem('lifezone.local.v1')).items.find((x) => x.id === 'tb1').status));
  console.log('warn gone:', await page.locator('.banner.warn').count() === 0);
  await page.click('.tab:has-text("Arşiv")'); await archOpen(page, "Diş"); await page.waitForTimeout(300);
  await page.screenshot({ path: S + 'b2-stats.png' });
  await page.evaluate(() => ([...document.querySelectorAll('.sheet-b')].pop() || document.scrollingElement).scrollTo(0, 620)); await page.waitForTimeout(150);
  await page.screenshot({ path: S + 'b3-stats2.png' });
  await page.evaluate(() => ([...document.querySelectorAll('.sheet-b')].pop() || document.scrollingElement).scrollTo(0, 99999)); await page.waitForTimeout(150);
  await page.screenshot({ path: S + 'b6-brushes.png' });
  console.log('sections:', await page.$$eval('.archlist .row .title', (x) => x.map((e) => e.textContent).join('|')));
  await archOpen(page, "Arşiv"); await page.waitForTimeout(200); await page.screenshot({ path: S + 'b7-archive.png' });
  console.log('types after:', await page.evaluate(() => JSON.parse(localStorage.getItem('lifezone.local.v1')).types.filter((t) => t.id === 'brush').map((t) => JSON.stringify({ h: t.habitId, f: t.fields.map((f) => f.id) }))));
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); await b.close();
})();
