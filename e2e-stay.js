// v0.31: mekân kutusuna dokununca geliş/ayrılış saati (evden kaçta çıktım); aradaki boşluk otomatik yol.
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const W = __dirname + '/', S = (process.env.SHOTS || '/tmp/shots/');
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = [];
  let fails = 0; const ok = (c, m) => { console.log((c ? "OK " : "FAIL ") + m); if (!c) fails++; };
  const open = async (pre, tab = 'timeline', dv = 'list') => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.addInitScript(([d, tb, dv]) => { if (!sessionStorage.getItem('x')) { if (d) localStorage.setItem('lifezone.local.v1', d); sessionStorage.setItem('x', 1); } if (dv) localStorage.setItem('lifezone.dayview', dv); else if (!sessionStorage.getItem('dv')) { localStorage.removeItem('lifezone.dayview'); sessionStorage.setItem('dv', 1); } localStorage.setItem('lifezone.tab', tb); localStorage.setItem('lifezone.flowview', 'cal'); }, [pre ? JSON.stringify(pre) : null, tab, dv]);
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
  const y = new Date(); y.setDate(y.getDate() - 1);
  const at = (h, m) => { const d = new Date(y); d.setHours(h, m, 0, 0); return d.getTime(); };
  const fillDT = async (pg, sel, v) => { await pg.fill(sel + '-t', v); await pg.locator(sel + '-t').dispatchEvent('change'); };
  const places = [{ id: 'ph', name: 'Evim', kind: 'Ev', city: 'Ankara', lat: 39.97, lon: 32.63 }, { id: 'pb', name: 'Berber Ali', kind: 'Berber', city: 'Ankara', lat: 39.99, lon: 32.70 }];
  const acts = [
    { id: 's1', typeId: 'shower', start: at(9, 0), end: at(9, 10), values: {}, placeId: 'ph' },
    { id: 'h1', typeId: 'haircut', start: at(13, 0), end: at(13, 30), values: { where: 'Berberde', what: 'Saç' }, placeId: 'pb' },
  ];
  const page = await open({ places, activities: acts, meta: [{ id: 'prefs', homeId: 'ph' }] }, 'timeline', null);
  await page.click('button[aria-label="Önceki gün"]'); await page.waitForTimeout(300);
  const mv0 = (await page.locator('.dg-mv').allTextContents()).join('|');
  console.log('before:', mv0);
  ok(/3 sa 50 dk|3 sa 50/.test(mv0), 'önce: otomatik yol bütün arayı kaplıyor');
  await page.click('.dg-b.place:has-text("Evim")'); await page.waitForTimeout(200);
  ok(await page.locator('#stay-end-t').count() === 1, 'Ev kutusuna dokununca geliş/ayrılış ekranı açılır');
  ok(await page.inputValue('#stay-start-t') === '09:00' && await page.inputValue('#stay-end-t') === '09:10', 'saatler kutudan gelir');
  await page.screenshot({ path: S + 'stay1.png', fullPage: true });
  // Berberdeki saatten sonrası: çakışma, kaydedilmez.
  await fillDT(page, '#stay-end', '13:20'); await page.click('#stay-save'); await page.waitForTimeout(200);
  let st = await page.evaluate(() => Store.list('activities').filter((a) => a.typeId === 'visit').length);
  ok(st === 0, 'berberle çakışan ayrılış kaydedilmez');
  ok((await page.textContent('.confirm')).includes('Berber Ali'), 'çakışma uyarısı berberi söyler');
  await page.click('.confirm button:has-text("Vazgeç")'); await page.waitForTimeout(100);
  await fillDT(page, '#stay-end', '12:40'); await page.click('#stay-save'); await page.waitForTimeout(300);
  const v = await page.evaluate(() => Store.list('activities').filter((a) => a.typeId === 'visit').map((a) => [a.placeId, F.time(a.start), F.time(a.end)]));
  ok(v.length === 1 && v[0].join() === 'ph,09:00,12:40', 'ziyaret kaydı: ' + JSON.stringify(v));
  ok(await page.locator('#stay-end-t').count() === 0, 'kaydedince ekran kapanır');
  const mv1 = (await page.locator('.dg-mv').allTextContents()).join('|');
  const hd = await page.locator('.dg-b.place:has-text("Evim") .dg-t').textContent();
  console.log('after:', mv1, '|', hd);
  ok(/12:40/.test(hd), 'Ev kutusu 12:40\'a kadar');
  ok(/20 dk/.test(mv1) && /otomatik/.test(mv1), 'yol sadece 12:40–13:00 (20 dk, otomatik)');
  await page.locator('.dg').screenshot({ path: S + 'stay2-grid.png' });
  // Tekrar dokununca aynı kayıt güncellenir, yenisi eklenmez.
  await page.click('.dg-b.place:has-text("Evim")'); await page.waitForTimeout(200);
  ok(await page.inputValue('#stay-end-t') === '12:40', 'tekrar açınca 12:40');
  await fillDT(page, '#stay-end', '12:30'); await page.click('#stay-save'); await page.waitForTimeout(300);
  const n = await page.evaluate(() => Store.list('activities').filter((a) => a.typeId === 'visit').map((a) => F.time(a.end)));
  ok(n.join() === '12:30', 'aynı kayıt güncellendi: ' + n);
  // Liste görünümünde de kutuya dokununca aynı ekran; Mekân bilgileri düğmesi eski mekân özetini açar.
  await page.click('#day-view .seg button:has-text("Liste")'); await page.waitForTimeout(200);
  await page.click('.tl-phead:has-text("Evim")'); await page.waitForTimeout(200);
  ok(await page.locator('#stay-end-t').count() === 1, 'listede de açılır');
  await page.click('#stay-place'); await page.waitForTimeout(200);
  ok((await page.textContent('.sheet:last-child')).includes('Evim'), 'Mekân bilgileri açılır');
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); console.log(fails ? fails + ' FAIL' : 'ALL OK'); await b.close();
})();
