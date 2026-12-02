// v0.36: Dünün son kaydı da bugünün ilk kaydı da Ev'deyse Akış'ta Ev kutusu gece boyunca kesintisiz (hiç çıkmamış gibi).
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const W = __dirname + '/', S = (process.env.SHOTS || '/tmp/shots/');
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = [];
  const ok = (c, m) => console.log((c ? 'OK ' : 'FAIL ') + m);
  const open = async (pre, dv) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.addInitScript(([d, dv]) => { if (!sessionStorage.getItem('x')) { localStorage.setItem('lifezone.local.v1', d); sessionStorage.setItem('x', 1); } localStorage.setItem('lifezone.dayview', dv); localStorage.setItem('lifezone.tab', 'timeline'); localStorage.setItem('lifezone.flowview', 'cal'); }, [JSON.stringify(pre), dv]);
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
  const at = (back, h, m) => { const d = new Date(); d.setDate(d.getDate() - back); d.setHours(h, m, 0, 0); return d.getTime(); };
  const places = [{ id: 'ph', name: 'Evim', kind: 'Ev', city: 'Ankara', lat: 39.97, lon: 32.63 }, { id: 'p3', name: 'Göksu Parkı', kind: 'Park', city: 'Ankara', lat: 39.96, lon: 32.62 }];
  const meta = [{ id: 'prefs', homeId: 'ph' }];
  // Önceki gün (D-2): 22:40 diş (evde). Dün (D-1): 09:15 duş (evde), sonra 12:00 parkta ziyaret.
  const acts = [
    { id: 'a1', typeId: 'brush', start: at(2, 22, 40), end: at(2, 22, 42), values: {} },
    { id: 'a2', typeId: 'shower', start: at(1, 9, 15), end: at(1, 9, 25), values: {} },
    { id: 'a3', typeId: 'visit', start: at(1, 12, 0), end: at(1, 13, 0), placeId: 'p3', values: {} },
  ];
  const back = async (page, n) => { for (let i = 0; i < n; i++) { await page.click('button[aria-label="Önceki gün"]'); await page.waitForTimeout(250); } };
  const heads = (page) => page.evaluate(() => [...document.querySelectorAll('.tl-place')].map((el) => ({ head: el.querySelector('.tl-phead').textContent, kids: [...el.querySelectorAll('.tl-sub .tl-item b')].map((x) => x.textContent) })));

  // Liste: dün Ev kutusu "dünden 22:40" başlar, içinde yalnız duş.
  let page = await open({ places, activities: acts, meta }, 'list');
  await back(page, 1);
  let h = await heads(page); console.log(JSON.stringify(h));
  ok(/Evim/.test(h[0].head) && /dünden/.test(h[0].head) && /22:40/.test(h[0].head) && /12:00/.test(h[0].head) === false, 'yesterday: home block starts "dünden 22:40"');
  ok(h[0].kids.length === 1 && /Duş/.test(h[0].kids[0]), 'only that day\'s activity inside the block');
  ok(/Göksu/.test(h[1].head), 'park block after home');
  // Önceki gün: Ev kutusu yarına uzar.
  await back(page, 1);
  h = await heads(page); console.log(JSON.stringify(h));
  ok(h.length === 1 && /Evim/.test(h[0].head) && /yarına/.test(h[0].head) && h[0].kids.length === 1 && /Diş/.test(h[0].kids[0]), 'day before: home block continues "yarına"');
  // Kutuya dokununca geliş/ayrılış: geliş dün 22:40, ayrılış bugün 09:25.
  await page.click('.tl-phead:has-text("Evim")'); await page.waitForTimeout(300);
  const v = await page.evaluate(() => [document.querySelector('#stay-start-t').value, document.querySelector('#stay-end-t').value]);
  ok(v[0] === '22:40' && v[1] === '09:25', 'stay editor spans the night ' + v);
  await page.context().close();

  // Saat ızgarası: dün Ev kutusu gece yarısından (00:00) başlar, "dünden" yazar.
  page = await open({ places, activities: acts, meta }, 'grid');
  await back(page, 1);
  await page.screenshot({ path: S + 'overnight-grid.png', fullPage: true });
  const g = await page.evaluate(() => [...document.querySelectorAll('.dg-b.place')].map((el) => el.textContent));
  console.log(JSON.stringify(g));
  ok(/Evim/.test(g[0]) && /dünden/.test(g[0]) && /22:40/.test(g[0]), 'grid: home box from yesterday');
  ok(await page.evaluate(() => document.querySelector('.dg-h .num').textContent) === '00:00', 'grid starts at midnight');
  await page.context().close();

  // Dün son kayıt parktaysa birleşmez; ev dışı mekân geceyi aşarak birleşmez.
  const acts2 = [
    { id: 'b1', typeId: 'visit', start: at(2, 21, 0), end: at(2, 22, 0), placeId: 'p3', values: {} },
    { id: 'b2', typeId: 'shower', start: at(1, 9, 15), end: at(1, 9, 25), values: {} },
    { id: 'b3', typeId: 'visit', start: at(1, 12, 0), end: at(1, 13, 0), placeId: 'p3', values: {} },
  ];
  page = await open({ places, activities: acts2, meta }, 'list');
  await back(page, 1);
  h = await heads(page); console.log(JSON.stringify(h));
  ok(/Evim/.test(h[0].head) && !/dünden/.test(h[0].head) && /09:15/.test(h[0].head), 'yesterday at park: home starts at 09:15');
  const acts3 = [
    { id: 'c1', typeId: 'visit', start: at(2, 20, 0), end: at(2, 21, 0), placeId: 'p3', values: {} },
    { id: 'c2', typeId: 'visit', start: at(1, 10, 0), end: at(1, 11, 0), placeId: 'p3', values: {} },
  ];
  await page.context().close();
  page = await open({ places, activities: acts3, meta }, 'list');
  await back(page, 1);
  h = await heads(page); console.log(JSON.stringify(h));
  ok(h.length === 1 && !/dünden/.test(h[0].head) && /10:00/.test(h[0].head), 'non-home place does not merge across night');
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
})();
