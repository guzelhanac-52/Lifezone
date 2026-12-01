// v0.30: Sakal tıraşı Evde seçili gelir, evde ücret yok; Berberde ücret görünür, gider Kişisel Bakım › Sakal Tıraşı. Eski kayıtlar için göç (seed 37).
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const W = __dirname + '/', S = (process.env.SHOTS || '/tmp/shots/');
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = []; let fails = 0;
  const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
  const open = async (pre) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.addInitScript((d) => { if (!sessionStorage.getItem('x')) { if (d) localStorage.setItem('lifezone.local.v1', d); sessionStorage.setItem('x', 1); } localStorage.setItem('lifezone.tab', 'timeline'); }, pre ? JSON.stringify(pre) : '');
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
    await page.route('**/*', (route) => { const u = route.request().url();
      const map = { 'standalone.umd.js': 'vendor/preact-htm.umd.js', 'leaflet/1.9.4/leaflet.js': 'vendor/leaflet.js', 'leaflet.markercluster.js': 'vendor/leaflet.markercluster.js' };
      for (const [k, v] of Object.entries(map)) if (u.includes(k)) return route.fulfill({ body: fs.readFileSync(W + v), contentType: 'application/javascript' });
      if (u.startsWith('http://app.test')) return route.fulfill({ body: `<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"></head><body>${body}</body></html>`, contentType: 'text/html' });
      return route.abort(); });
    await page.goto('http://app.test/'); await page.waitForTimeout(900);
    return page;
  };
  const flow = async (page, tag) => {
    await page.click('button[aria-label="Aktivite ekle"]'); await page.click('.tcell:has-text("Sakal tıraşı")'); await page.waitForTimeout(200);
    const on = await page.$$eval('.sheet:last-child .seg button.on', (x) => x.map((e) => e.textContent).join(','));
    ok(on.includes('Evde') && on.includes('Sakal'), tag + ' açılışta Evde + Sakal seçili: ' + on);
    ok(!(await page.$('#act-amount')), tag + ' Evde iken ücret alanı yok');
    await page.click('.sheet:last-child .seg button:has-text("Berberde")'); await page.waitForTimeout(100);
    ok(!!(await page.$('#act-amount')), tag + ' Berberde seçilince ücret alanı var');
    await page.fill('#act-amount', '150');
    await page.screenshot({ path: S + 'beard-' + tag + '.png', fullPage: true });
    await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(250);
    const st = await page.evaluate(() => JSON.parse(localStorage.getItem('lifezone.local.v1')));
    const last = st.activities.filter((a) => a.typeId === 'haircut').sort((x, y) => (y.createdAt || 0) - (x.createdAt || 0))[0];
    ok(last && last.cost && last.cost.amount === 150, tag + ' ücret kaydedildi');
    ok(last && last.cost && last.cost.category === 'Kişisel Bakım › Sakal Tıraşı', tag + ' gider kategorisi: ' + (last && last.cost && last.cost.category));
    // Evde: ücret yazılmaz.
    await page.click('button[aria-label="Aktivite ekle"]'); await page.click('.tcell:has-text("Sakal tıraşı")'); await page.waitForTimeout(200);
    await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(250);
    const st2 = await page.evaluate(() => JSON.parse(localStorage.getItem('lifezone.local.v1')));
    const ev = st2.activities.filter((a) => a.typeId === 'haircut').sort((x, y) => (y.createdAt || 0) - (x.createdAt || 0))[0];
    ok(ev && ev.values.where === 'Evde' && !ev.cost, tag + ' evde kayıt ücretsiz, Evde');
    return st2;
  };
  const p1 = await open(null);
  const st = await flow(p1, 'yeni');
  // Eski sürüm (seed 36) verisi: tür ayarı ve alt kategori yok, eski sakal gideri ana kategoride.
  st.types = st.types.map((t) => { if (t.id !== 'haircut') return t; const { costIf, catBy, ...r } = t; return r; });
  st.cats = st.cats.filter((c) => c.id !== 'ce-kisisel-bakim--sakal-tirasi');
  st.activities = st.activities.filter((a) => !a.cost).concat([{ id: 'old1', typeId: 'haircut', start: Date.now() - 5 * 86400e3, end: Date.now() - 5 * 86400e3 + 600e3, values: { where: 'Berberde', what: 'Sakal' }, cost: { amount: 100, income: false, catId: 'ce-kisisel-bakim', category: 'Kişisel Bakım' } }]);
  st.meta = st.meta.map((m) => (m.id === 'seed' ? { ...m, v: 36 } : m));
  const p2 = await open(st);
  const st3 = await p2.evaluate(() => JSON.parse(localStorage.getItem('lifezone.local.v1')));
  const o = st3.activities.find((a) => a.id === 'old1');
  ok(o && o.cost.catId === 'ce-kisisel-bakim--sakal-tirasi', 'göç: eski sakal gideri alt kategoriye taşındı');
  await flow(p2, 'goc');
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); console.log(fails ? fails + ' FAIL' : 'ALL OK'); await b.close();
})();
