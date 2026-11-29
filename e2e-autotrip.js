// v0.17: iki mekân arası ulaşım kaydı yoksa otomatik araba rotası (yola oturan), kendi mekân türü, Ankara varsayılanı, Yerler'de emoji.
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const W = __dirname + '/', S = (process.env.SHOTS || '/tmp/shots/');
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = []; const osrm = [];
  const d0 = new Date(); d0.setHours(0, 0, 0, 0); const T = (h, m = 0) => d0.getTime() + (h * 60 + m) * 60e3;
  const places = [{ id: 'kua', name: 'Orhan kuaför', city: 'Ankara', lat: 39.900, lon: 32.780, exact: true, kind: 'Berber / kuaför' },
    { id: 'avm', name: 'Avm', city: 'Ankara', lat: 39.930, lon: 32.740, exact: true, emoji: '🛍️' }];
  const activities = [{ id: 'a1', typeId: 'haircut', start: T(0, 4), end: T(0, 34), placeId: 'kua', values: { where: 'Berberde', what: 'Saç' } },
    { id: 'a2', typeId: 'coffee', start: T(0, 39), placeId: 'avm', values: {} }];
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  await ctx.addInitScript((d) => { if (!sessionStorage.getItem('x')) { localStorage.setItem('lifezone.local.v1', d); sessionStorage.setItem('x', 1); } localStorage.setItem('lifezone.tab', 'timeline'); localStorage.setItem('lifezone.maptab', 'day'); }, JSON.stringify({ places, activities }));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  const enc = (pts) => { let o = '', pa = 0, pb = 0; const e = (v) => { v = v < 0 ? ~(v << 1) : v << 1; let s = ''; while (v >= 0x20) { s += String.fromCharCode((0x20 | (v & 0x1f)) + 63); v >>= 5; } return s + String.fromCharCode(v + 63); };
    for (const [a, c] of pts) { const x = Math.round(a * 1e5), y = Math.round(c * 1e5); o += e(x - pa) + e(y - pb); pa = x; pb = y; } return o; };
  const J = (o) => ({ body: JSON.stringify(o), contentType: 'application/json', headers: { 'access-control-allow-origin': '*' } });
  await page.route('**/*', (route) => { const u = route.request().url();
    const map = { 'standalone.umd.js': 'vendor/preact-htm.umd.js', 'leaflet/1.9.4/leaflet.js': 'vendor/leaflet.js', 'leaflet.markercluster.js': 'vendor/leaflet.markercluster.js' };
    for (const [k, v] of Object.entries(map)) if (u.includes(k)) return route.fulfill({ body: fs.readFileSync(W + v), contentType: 'application/javascript' });
    if (u.startsWith('http://app.test')) return route.fulfill({ body: `<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"></head><body>${body}</body></html>`, contentType: 'text/html' });
    if (u.includes('photon.komoot.io')) return route.fulfill(J({ features: [] }));
    if (u.includes('/route/v1/')) {
      const c = decodeURIComponent(u.split('/driving/')[1].split('?')[0]).split(';').map((x) => x.split(',').map(Number).reverse());
      osrm.push(c.length);
      const line = []; for (let i = 0; i < c.length; i++) { if (i) { line.push([c[i - 1][0], c[i][1] + 0.01]); line.push([c[i][0], c[i][1] + 0.01]); } line.push(c[i]); }
      return route.fulfill(J({ code: 'Ok', routes: [{ geometry: enc(line), distance: 6200 }] }));
    }
    return route.abort(); });
  const ok = (cond, msg) => console.log((cond ? 'OK   ' : 'FAIL ') + msg);
  const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('lifezone.local.v1')));
  await page.goto('http://app.test/'); await page.waitForTimeout(900);
  await page.click('#to-map'); await page.waitForTimeout(1200);
  ok(osrm.length >= 1, 'ara için OSRM istendi');
  const rows = await page.$$eval('.tlmove.auto', (x) => x.map((e) => e.textContent));
  ok(rows.length === 1 && rows[0].includes('Araba') && rows[0].includes('otomatik') && rows[0].includes('6,2 km'), 'listede otomatik araba yolculuğu: ' + rows.join('|'));
  const segs = await page.$$eval('path.lz-veh', (x) => x.map((e) => (e.getAttribute('d').match(/L/g) || []).length));
  ok(segs.length === 1 && segs[0] > 2, 'haritada yola oturan çizgi: ' + segs.join(','));
  ok((await page.textContent('.gcount')).includes('6,2 km'), 'günün km toplamı rotadan: ' + await page.textContent('.gcount'));
  await page.screenshot({ path: S + 'at1-day.png' });
  const n0 = (await db()).activities.length;
  ok(n0 === 2, 'otomatik yolculuk kayıt oluşturmadı');
  // Dokununca Ulaşım kaydı: Araba, nereden/nereye dolu, rota yola oturmuş.
  await page.click('.tlmove.auto'); await page.waitForTimeout(800);
  ok((await page.textContent('#f-from')) === 'Orhan kuaför' && (await page.textContent('#f-to')) === 'Avm' && await page.inputValue('#f-by') === 'Araba', 'düzenleyici: Orhan kuaför → Avm, Araba');
  ok((await page.textContent('#route-label')).includes('Yola oturan'), 'rota yola oturmuş');
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(400);
  const tr = (await db()).activities.find((a) => a.typeId === 'transport');
  ok(tr && tr.start === new Date(new Date().setHours(0, 34, 0, 0)).getTime() && tr.end === new Date(new Date().setHours(0, 39, 0, 0)).getTime() && tr.route && tr.route.mode === 'road', 'kayıt: 00:34–00:39, yol rotası');
  ok(await page.locator('.tlmove.auto').count() === 0 && await page.locator('.tlmove.veh').count() === 1, 'artık gerçek ulaşım kaydı olarak görünüyor');

  // Yerler sekmesi: mekân emojisi.
  await page.click('.gtabs button:has-text("Yerler"), button:has-text("Yerler") >> nth=0'); await page.waitForTimeout(600);
  await page.click('.row:has-text("Tüm"), .gcat >> nth=0').catch(() => {}); await page.waitForTimeout(400);
  const pins = await page.$$eval('.gpin.emo s', (x) => x.map((e) => e.textContent));
  const badges = await page.$$eval('.row.grow .badge', (x) => x.map((e) => e.textContent.trim()));
  ok(pins.includes('🛍️') || badges.includes('🛍️'), 'Yerler: mekân emojisi görünüyor: ' + pins.join('') + ' / ' + badges.join(''));
  await page.screenshot({ path: S + 'at2-places.png' });
  await page.evaluate(() => Nav.popAll());

  // Yeni mekân: Ankara seçili; kendi türünü ekleme.
  await page.click('.tab:has-text("Ayarlar")'); await page.click('.row:has-text("Mekânlarım")'); await page.waitForTimeout(200);
  await page.click('.sheet:last-child .linkbtn:has-text("Ekle")'); await page.waitForTimeout(300);
  ok(await page.inputValue('#pl-city') === 'Ankara', 'yeni mekânda il Ankara seçili');
  await page.fill('#pl-name', 'Kuran kursu yanı çay ocağı');
  await page.selectOption('#pl-kind', '__new'); await page.waitForTimeout(100);
  await page.fill('#pl-kind-new', 'Çay ocağı'); await page.fill('#pl-emoji', '🫖');
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(300);
  let p = (await db()).places.find((x) => x.kind === 'Çay ocağı');
  ok(p && p.kindEmoji === '🫖' && p.city === 'Ankara', 'kendi türü kaydedildi');
  await page.click('.sheet:last-child .linkbtn:has-text("Ekle")'); await page.waitForTimeout(300);
  const opts = await page.$$eval('#pl-kind option', (x) => x.map((o) => o.textContent));
  ok(opts.some((o) => o.includes('🫖') && o.includes('Çay ocağı')), 'yeni tür sonraki mekânda listede');
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); await b.close();
})();
