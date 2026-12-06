const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const W = __dirname + '/', S = (process.env.SHOTS || '/tmp/shots/');
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = [];
  const now = Date.now(), D = 86400e3;
  const items = [], acts = [];
  for (let i = 0; i < 14; i++) { const st = Date.now() - (14 - i) * 9 * 86400e3; acts.push({ id: 'm' + i, typeId: 'measure', start: st, values: { weight: Math.round((82 - i * 0.45 + (i % 3) * 0.3) * 10) / 10, ...(i === 0 ? { height: 178 } : {}), ...(i % 4 === 0 ? { pulse: 68 + i, spo2: 97 + (i % 3), temp: 36.4 + (i % 5) / 10, sys: 118 + i, dia: 76 + (i % 4) } : {}) } }); }
  const pre = { items, activities: acts, places: [{ id: 'p1', name: 'Cinemaximum Kanyon', lat: 41.08, lon: 29.01 }] };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await ctx.addInitScript((d) => { if (!sessionStorage.getItem('x')) { localStorage.setItem('lifezone.local.v1', d); sessionStorage.setItem('x', 1); } localStorage.setItem('lifezone.dayview', 'list'); localStorage.setItem('lifezone.tab', 'timeline'); }, JSON.stringify(pre));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  await page.route('**/*', (route) => { const u = route.request().url();
    const map = { 'standalone.umd.js': 'vendor/preact-htm.umd.js', 'leaflet/1.9.4/leaflet.js': 'vendor/leaflet.js', 'leaflet.markercluster.js': 'vendor/leaflet.markercluster.js' };
    for (const [k, v] of Object.entries(map)) if (u.includes(k)) return route.fulfill({ body: fs.readFileSync(W + v), contentType: 'application/javascript' });
    if (u.startsWith('http://app.test')) return route.fulfill({ body: `<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"></head><body>${body}</body></html>`, contentType: 'text/html' });
    return route.abort(); });
  await page.goto('http://app.test/'); await page.waitForTimeout(900);
  const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('lifezone.local.v1')));
  await page.click('button[aria-label="Aktivite ekle"]'); await page.waitForTimeout(300);
  console.log('cells:', (await page.locator('.sheet .tgrid >> nth=0 >> .tcell').allTextContents()).join(' | '));
  console.log('rest:', (await page.locator('.sheet .tgrid >> nth=1 >> .tcell').allTextContents()).join(' | '));
  console.log('tekrarla:', await page.locator('.section-h:has-text("Tekrarla")').count());
  await page.screenshot({ path: S + 'add1.png', fullPage: true });
  await page.click('.tcell:has-text("Sakal tıraşı")'); await page.waitForTimeout(200);
  console.log('sakal dur:', await page.inputValue('#act-dur-h'), await page.inputValue('#act-dur-m'), '| what:', await page.locator('.sheet:last-child .seg button.on').allTextContents());
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(300);
  await page.click('button[aria-label="Aktivite ekle"]'); await page.click('.tcell:has-text("Kahvaltı")'); await page.waitForTimeout(200);
  console.log('kahvaltı dur:', await page.inputValue('#act-dur-m'), '| meal:', await page.locator('.sheet:last-child .seg button.on').allTextContents());
  // v0.37: "Ne yedim" alanı kaldırıldı (Ahmet istemedi).
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(300);
  console.log('titles:', (await page.locator('.tl-item').allTextContents()).join(' || '));
  // v0.58: dinamik sıra (en çok eklenen üstte), Seyahat/Alışveriş/Ziyaret sonda, süre yazmaz.
  await page.click('button[aria-label="Aktivite ekle"]'); await page.waitForTimeout(200);
  const c2 = await page.locator('.sheet .tgrid >> nth=0 >> .tcell').allTextContents();
  console.log('dyn:', c2.slice(0, 3).join(' | '), '... son:', c2.slice(-3).join(' | '), (c2[0].includes('Sakal') || c2[0].includes('Kahvaltı')) && c2.slice(-3).join('|') === '✈️Şehirlerarası seyahat|🛍️Alışveriş|📍Ziyaret' ? 'OK' : 'FAIL');
  console.log('süre yazısı:', await page.locator('.tcell small').count() === 0 ? 'OK' : 'FAIL');
  await page.keyboard.press('Escape'); await page.goto('http://app.test/'); await page.waitForTimeout(700);
  await page.click('button[aria-label="Aktivite ekle"]'); await page.click('.tcell:has-text("Alışveriş")'); await page.waitForTimeout(200);
  console.log('shop dur:', await page.inputValue('#act-dur-m'), '| cost', await page.locator('#act-amount').count());
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); await b.close();
})();
