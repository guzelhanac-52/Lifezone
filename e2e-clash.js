// v0.29: aynı saatte FARKLI mekânda kayıt kaydedilmez (aynı mekânda / mekânsız serbest).
const { chromium } = require('playwright'); const fs = require('fs');
// Başlangıç/bitiş: gün ve saat ayrı kutular (v0.29).
const fillDT = async (pg, sel, v) => { await pg.fill(sel + '-d', v.slice(0, 10)); await pg.fill(sel + '-t', v.slice(11, 16)); };
(async () => {
  const W = __dirname + '/', S = (process.env.SHOTS || '/tmp/shots/');
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = [];
  const ok = (c, m) => console.log((c ? 'OK   ' : 'FAIL ') + m);
  const d = new Date(); d.setDate(d.getDate() - 1); d.setHours(0, 0, 0, 0); const t0 = d.getTime(), H = 3600e3;
  const pre = { meta: [{ id: 'seed', v: 36 }, { id: 'prefs', homeId: 'p1' }],
    places: [{ id: 'p1', name: 'Ev', lat: 39.9, lng: 32.8 }, { id: 'p2', name: 'Halısaha', lat: 39.95, lng: 32.7 }, { id: 'p3', name: 'Sinema', lat: 39.92, lng: 32.75 }],
    activities: [{ id: 'a1', typeId: 'shower', start: t0 + 8 * H, end: t0 + 8.5 * H, placeId: 'p1', values: {} },
      { id: 'a3', typeId: 'football', start: t0 + 9 * H, end: t0 + 10.5 * H, placeId: 'p2', values: {} }] };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addInitScript((dd) => { if (!sessionStorage.getItem('x')) { localStorage.setItem('lifezone.local.v1', dd); sessionStorage.setItem('x', 1); } localStorage.setItem('lifezone.tab', 'timeline'); }, JSON.stringify(pre));
  const page = await ctx.newPage(); page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  await page.route('**/*', (route) => { const u = route.request().url();
    const map = { 'standalone.umd.js': 'vendor/preact-htm.umd.js', 'leaflet/1.9.4/leaflet.js': 'vendor/leaflet.js', 'leaflet.markercluster.js': 'vendor/leaflet.markercluster.js' };
    for (const [k, v] of Object.entries(map)) if (u.includes(k)) return route.fulfill({ body: fs.readFileSync(W + v), contentType: 'application/javascript' });
    if (u.startsWith('http://app.test')) return route.fulfill({ body: `<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"></head><body>${body}</body></html>`, contentType: 'text/html' });
    return route.abort(); });
  await page.goto('http://app.test/'); await page.waitForTimeout(900);
  const clash = (rec) => page.evaluate((r) => { const c = Q.placeClash(r); return c ? c.id : null; }, rec);
  ok(await clash({ typeId: 'brush', start: t0 + 8.25 * H, end: t0 + 8.25 * H + 120e3, placeId: 'p1' }) === null, 'aynı mekânda (Ev) çakışma serbest');
  ok(await clash({ typeId: 'brush', start: t0 + 9.5 * H, end: t0 + 9.5 * H + 120e3 }) === 'a3', 'mekânsız diş fırçalama Ev sayılır → Halısaha ile çakışır');
  ok(await clash({ typeId: 'film', start: t0 + 10 * H, end: t0 + 12 * H, placeId: 'p3' }) === 'a3', 'farklı mekânda film çakışıyor');
  ok(await clash({ typeId: 'film', start: t0 + 10.5 * H, end: t0 + 12 * H, placeId: 'p3' }) === null, 'bitişik saat (10:30) çakışma değil');
  ok(await clash({ typeId: 'transport', start: t0 + 9 * H, end: t0 + 10 * H }) === null, 'ulaşım sayılmaz');
  ok(await clash({ typeId: 'measure', start: t0 + 9.5 * H, values: {} }) === null, 'mekânsız tür (ölçüm) serbest');
  ok(await clash({ id: 'a3', typeId: 'football', start: t0 + 9 * H, end: t0 + 11 * H, placeId: 'p2' }) === null, 'kendisini düzenlemek çakışma değil');
  // Arayüz: dünü seç, 09:30'da diş fırçalama ekle (Ev) → kaydedilmez, uyarı çıkar.
  const n0 = await page.evaluate(() => JSON.parse(localStorage.getItem('lifezone.local.v1')).activities.length);
  await page.click('button[aria-label="Aktivite ekle"]'); await page.click('.tcell:has-text("Diş fırçalama")'); await page.waitForTimeout(200);
  const p = (n) => String(n).padStart(2, '0');
  await fillDT(page, '#act-start', `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T09:30`); await page.waitForTimeout(100);
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(250);
  const txt = await page.evaluate(() => document.body.innerText);
  ok(/Halısaha/.test(txt) && /iki yerde olunamaz/.test(txt), 'uyarı: Halısaha kaydı ile çakışıyor');
  await page.screenshot({ path: S + 'clash1.png' });
  ok(await page.evaluate(() => JSON.parse(localStorage.getItem('lifezone.local.v1')).activities.length) === n0, 'kaydedilmedi');
  // 08:15 (Ev'de duş sırasında) → kaydedilir
  await page.click('text=Vazgeç').catch(() => {}); await page.waitForTimeout(150);
  await fillDT(page, '#act-start', `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T08:15`); await page.waitForTimeout(100);
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(250);
  ok(await page.evaluate(() => JSON.parse(localStorage.getItem('lifezone.local.v1')).activities.length) === n0 + 1, 'aynı mekânda (duş sırasında) kaydedildi');
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); await b.close();
})();
