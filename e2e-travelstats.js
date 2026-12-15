// v0.83 (Ahmet): Arşiv › Şehirlerarası seyahat: gittiğim iller/ülkeler haritası, kutular, araç türü, grafik, şehirler, güzergâh, rekorlar, firmalar,
// istasyonlar, uçuşlar, bilet nereden, gün/ay, otomatik araba yolculukları (Akış'ta art arda iki mekân farklı ilde), Şehirler sekmesinde il boyama.
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const W = __dirname + '/', S = (process.env.SHOTS || '/tmp/shots/');
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = [];
  const D = 86400e3, d0 = new Date(); d0.setHours(0, 0, 0, 0); const T = (days, h) => d0.getTime() - days * D + h * 3600e3;
  const places = [
    { id: 'ev', name: 'Ev', city: 'Ankara', lat: 39.92, lon: 32.85, exact: true },
    { id: 'esb', name: 'Esenboğa Havalimanı (ESB)', lat: 40.128, lon: 32.995, kind: 'Havalimanı', city: 'Ankara', exact: true },
    { id: 'saw', name: 'Sabiha Gökçen Havalimanı (SAW)', lat: 40.898, lon: 29.309, kind: 'Havalimanı', city: 'İstanbul', exact: true },
    { id: 'adb', name: 'Adnan Menderes Havalimanı (ADB)', lat: 38.292, lon: 27.157, kind: 'Havalimanı', city: 'İzmir', exact: true },
    { id: 'ber', name: 'Berlin Brandenburg (BER)', lat: 52.366, lon: 13.503, kind: 'Havalimanı', city: 'Berlin', country: 'DE', exact: true },
    { id: 'kafe', name: 'Kordon Kafe', city: 'İzmir', lat: 38.43, lon: 27.14, exact: true },
    { id: 'eskk', name: 'Eskişehir Kafe', city: 'Eskişehir', lat: 39.77, lon: 30.52, exact: true },
  ];
  const tr = (id, days, by, f, t, extra = {}) => ({ id, typeId: 'travel', start: T(days, 9), end: T(days, 10.25), values: { by, ...f, ...t, ...(extra.v || {}) }, cost: extra.cost ? { amount: extra.cost, income: false, category: 'Seyahat' } : null, ticket: extra.seller ? { seller: extra.seller, seat: '', code: '' } : null });
  const activities = [
    tr('f1', 40, 'Uçak', { fromAp: 'esb' }, { toAp: 'saw' }, { v: { airline: 'Pegasus' }, cost: 1500, seller: 'flypgs.com' }),
    tr('f2', 38, 'Uçak', { fromAp: 'saw' }, { toAp: 'esb' }, { v: { airline: 'Pegasus' }, cost: 1300, seller: 'flypgs.com' }),
    tr('f3', 400, 'Uçak', { fromAp: 'esb' }, { toAp: 'adb' }, { v: { airline: 'THY' }, cost: 2100, seller: 'THY mobil' }),
    tr('f4', 200, 'Uçak', { fromAp: 'saw' }, { toAp: 'ber' }, { v: { airline: 'THY' }, cost: 6000 }),
    tr('o1', 10, 'Özel Araç', { from: 'Ankara' }, { to: 'Ordu' }, { v: { km: 450 } }),
    // otomatik: Ev (Ankara) → Eskişehir kafe, kayıt yok
    { id: 'v1', typeId: 'visit', start: T(5, 8), end: T(5, 9), placeId: 'ev', values: {} },
    { id: 'v2', typeId: 'visit', start: T(5, 13), end: T(5, 14), placeId: 'eskk', values: {} },
    { id: 'v3', typeId: 'visit', start: T(3, 13), end: T(3, 14), placeId: 'kafe', values: {} },
    // v0.83.2: gece kalınan iller: Ankara (uyku), İzmir (gece yarısını geçen kayıt); Eskişehir yalnız mola
    { id: 's1', typeId: 'sleep', start: T(6, 23), end: T(5, 7), placeId: 'ev', values: {} },
    { id: 'v4', typeId: 'visit', start: T(3, 20), end: T(2, 9), placeId: 'kafe', values: {} },
  ];
  // v3 İzmir'e gidiş arasında uçuş yok → otomatik (Eskişehir → İzmir)
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await ctx.addInitScript((d) => { if (!sessionStorage.getItem('x')) { localStorage.setItem('lifezone.local.v1', d); sessionStorage.setItem('x', 1); } localStorage.setItem('lifezone.tab', 'timeline'); localStorage.setItem('lifezone.maptab', 'cities'); }, JSON.stringify({ places, activities }));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  await page.route('**/*', (route) => { const u = route.request().url();
    const map = { 'standalone.umd.js': 'vendor/preact-htm.umd.js', 'leaflet/1.9.4/leaflet.js': 'vendor/leaflet.js', 'leaflet.markercluster.js': 'vendor/leaflet.markercluster.js' };
    for (const [k, v] of Object.entries(map)) if (u.includes(k)) return route.fulfill({ body: fs.readFileSync(W + v), contentType: 'application/javascript' });
    if (u.startsWith('http://app.test')) return route.fulfill({ body: `<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"></head><body>${body}</body></html>`, contentType: 'text/html' });
    return route.abort(); });
  await page.goto('http://app.test/'); await page.waitForTimeout(900);
  const F = (c, m) => { if (!c) errs.push('FAIL ' + m); else console.log('OK  ', m); };
  await page.click('.tab:has-text("Arşiv")'); await page.waitForTimeout(300);
  await page.click('.archlist .row:has(.title:has-text("Şehirlerarası seyahat"))'); await page.waitForTimeout(500);
  const on = await page.$$eval('#vmap-prov path.on', (x) => x.map((e) => e.dataset.n).sort());
  console.log('iller:', on.join(', '));
  F(await page.locator('#vmap-prov path').count() === 81, '81 il sınırı çizildi');
  F(on.join(',') === 'Ankara,İzmir', 'yalnız gece kalınan iller boyalı (Eskişehir molası, İstanbul aktarma, Ordu sayılmaz)');
  F(/81 ilden 2 ilde konakladım/.test(await page.textContent('#vmap-count')), 'il sayısı');
  F(await page.locator('#vmap-mode .chip:has-text("Yolculuklar")').count() === 0, 'Yolculuklar haritası kalktı');
  await page.dispatchEvent('#vmap-prov path[data-n="İzmir"]', 'click'); await page.waitForTimeout(150);
  const inf = await page.textContent('#vmap-info'); console.log('info:', inf); F(/İzmir/.test(inf) && /Konakladım \(gece/.test(inf), 'ile dokununca bilgi ve neden sayıldığı');
  await page.locator('.vmap-box').screenshot({ path: S + 'v0.83.2-iller.png' });
  await page.dispatchEvent('#vmap-prov path[data-n="Eskişehir"]', 'click'); await page.waitForTimeout(150);
  F(/Gece kalmadın/.test(await page.textContent('#vmap-state')), 'Eskişehir: gece kalmadın');
  await page.click('#vmap-on'); await page.waitForTimeout(150);
  F(/81 ilden 3 ilde/.test(await page.textContent('#vmap-count')) && /elle/.test(await page.textContent('#vmap-state')), 'elle Konakladım, say');
  await page.click('#vmap-off'); await page.waitForTimeout(150);
  await page.dispatchEvent('#vmap-prov path[data-n="İzmir"]', 'click'); await page.waitForTimeout(150);
  await page.click('#vmap-off'); await page.waitForTimeout(150);
  F(/81 ilden 1 ilde/.test(await page.textContent('#vmap-count')), 'elle Sayma');
  await page.click('#vmap-on'); await page.waitForTimeout(150);
  F(/81 ilden 2 ilde/.test(await page.textContent('#vmap-count')), 'geri alındı');
  await page.click('#vmap-mode .chip:has-text("Ülkeler")'); await page.waitForTimeout(200);
  F(await page.locator('#vmap-world path.on[data-c="DE"]').count() === 1 && await page.locator('#vmap-world path.on[data-c="TR"]').count() === 1, 'ülkeler boyalı (TR, DE)');
  await page.locator('.vmap-box').screenshot({ path: S + 'v0.83-ulkeler.png' });
  const tiles = (await page.textContent('#trv-tiles')).replace(/\s+/g, ' '); console.log('tiles', tiles);
  F(/Yolculuk\s?7/.test(tiles) && /Toplam km/.test(tiles), 'kutular (5 kayıt + 2 otomatik)');
  F(/2 araba yolculuğu Akış'tan otomatik/.test(await page.textContent('#trv-auto-note')), 'otomatik araba notu');
  const autoRows = await page.$$eval('.travel-auto .row', (x) => x.map((e) => e.textContent.replace(/\s+/g, ' ')));
  console.log('auto:', JSON.stringify(autoRows));
  F(autoRows.length === 2 && autoRows.some((r) => r.includes('Ev → Eskişehir Kafe') && r.includes('(otomatik)')), 'otomatik satırlar');
  F(await page.locator('.travel-list .row').count() === 5, 'kayıtlı yolculuk listesi duruyor');
  const txt = await page.textContent('body');
  F(/En sık güzergâh/.test(txt) && /Ankara ⇄ İstanbul/.test(txt), 'en sık güzergâh gidiş-dönüş birlikte');
  F(/En uzun yolculuk/.test(txt) && /İstanbul → Berlin/.test(txt), 'rekor en uzun');
  F(/Uçuşlarım/.test(txt) && /Pegasus|THY/.test(await page.textContent('#trv-flights')), 'uçuşlar');
  F(/Firmalar/.test(txt) && /ort\. ₺/.test(txt), 'firmalar ort. bilet');
  F(/Havalimanı, otogar, gar, iskele/.test(txt) && /Bileti nereden aldım/.test(txt) && /flypgs\.com/.test(txt), 'istasyonlar, bilet nereden');
  F(/Haftanın hangi günü/.test(txt) && /Hangi ayda/.test(txt), 'gün/ay');
  await page.click('#trv-what .chip:has-text("Km")'); await page.waitForTimeout(100);
  await page.click('#trv-by .chip:has-text("Uçak")'); await page.waitForTimeout(100);
  await page.click('#trv-units .chip:has-text("Yıllık")'); await page.waitForTimeout(100);
  F(/km/.test(await page.textContent('#trv-chart')), 'grafik km × uçak × yıllık');
  await page.click('#trv-cities .row:has-text("İstanbul")'); await page.waitForTimeout(100);
  F(await page.locator('#trv-cities .group .row').count() >= 1, 'şehre dokununca yolculuklar');
  F(await page.locator('#all-recs').count() === 1 && /Tüm .*verilerimi göster/.test(await page.textContent('#all-recs')), 'Tüm verilerimi göster düğmesi duruyor');
  await page.screenshot({ path: S + 'v0.83-seyahat-tam.png', fullPage: true });
  // Akış haritası Şehirler sekmesi: il boyama
  await page.click('.tab:has-text("Akış")'); await page.waitForTimeout(300);
  await page.click('button:has-text("Harita")'); await page.waitForTimeout(900);
  const nprov = await page.locator('path.lz-prov').count(); F(nprov === 2, 'Şehirler sekmesinde yalnız gece kalınan iller boyalı: ' + nprov);
  await page.screenshot({ path: S + 'v0.83-sehirler-sekmesi.png' });
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); await b.close();
})();
