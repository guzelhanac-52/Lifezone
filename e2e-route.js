// Mekân ekleme (OSM önerisi, tür, emoji) ve ulaşım rotaları (yola oturan + sürüklenebilir, serbest çizim). Photon ve OSRM taklit edilir.
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const W = __dirname + '/', S = (process.env.SHOTS || '/tmp/shots/');
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = []; const osrmCalls = [];
  const places = [{ id: 'ev', name: 'Ev', city: 'Ankara', lat: 39.9700, lon: 32.6300, exact: true }];
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  await ctx.addInitScript((d) => { if (!sessionStorage.getItem('x')) { localStorage.setItem('lifezone.local.v1', d); sessionStorage.setItem('x', 1); } localStorage.setItem('lifezone.tab', 'timeline'); }, JSON.stringify({ places }));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message + (process.env.STK ? e.stack : '')));
  const enc = (pts) => { let o = '', pa = 0, pb = 0; const e = (v) => { v = v < 0 ? ~(v << 1) : v << 1; let s = ''; while (v >= 0x20) { s += String.fromCharCode((0x20 | (v & 0x1f)) + 63); v >>= 5; } return s + String.fromCharCode(v + 63); };
    for (const [a, c] of pts) { const x = Math.round(a * 1e5), y = Math.round(c * 1e5); o += e(x - pa) + e(y - pb); pa = x; pb = y; } return o; };
  const J = (o) => ({ body: JSON.stringify(o), contentType: 'application/json', headers: { 'access-control-allow-origin': '*' } });
  await page.route('**/*', (route) => { const u = route.request().url();
    const map = { 'standalone.umd.js': 'vendor/preact-htm.umd.js', 'leaflet/1.9.4/leaflet.js': 'vendor/leaflet.js', 'leaflet.markercluster.js': 'vendor/leaflet.markercluster.js' };
    for (const [k, v] of Object.entries(map)) if (u.includes(k)) return route.fulfill({ body: fs.readFileSync(W + v), contentType: 'application/javascript' });
    if (u.startsWith('http://app.test')) return route.fulfill({ body: `<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"></head><body>${body}</body></html>`, contentType: 'text/html' });
    if (u.includes('photon.komoot.io')) return route.fulfill(J({ features: [
      { type: 'Feature', properties: { osm_type: 'W', osm_id: 1, osm_key: 'leisure', osm_value: 'park', name: 'Gimsa Park', street: 'Eryaman', city: 'Etimesgut', state: 'Ankara', countrycode: 'TR' }, geometry: { type: 'Point', coordinates: [32.6517, 39.9650] } },
      { type: 'Feature', properties: { osm_type: 'N', osm_id: 2, osm_key: 'shop', osm_value: 'supermarket', name: 'Gimsa', city: 'Sincan', state: 'Ankara', countrycode: 'TR' }, geometry: { type: 'Point', coordinates: [32.58, 39.97] } }] }));
    if (u.includes('/route/v1/')) {
      const c = decodeURIComponent(u.split('/driving/')[1].split('?')[0]).split(';').map((x) => x.split(',').map(Number).reverse());
      osrmCalls.push(u.includes('routed-bike') ? 'bike' : 'car:' + c.length);
      // Yola oturmuş gibi: her iki nokta arasına köşe noktası eklenir.
      const line = []; for (let i = 0; i < c.length; i++) { if (i) line.push([c[i - 1][0], c[i][1]]); line.push(c[i]); }
      return route.fulfill(J({ code: 'Ok', routes: [{ geometry: enc(line), distance: 4321 + 1000 * (c.length - 2) }] }));
    }
    return route.abort(); });
  const ok = (cond, msg) => console.log((cond ? 'OK   ' : 'FAIL ') + msg);
  const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('lifezone.local.v1')));
  await page.goto('http://app.test/'); await page.waitForTimeout(900);

  // 1) Ulaşım: Nereden → Ara "gim" → OSM önerisi → mekân editörü dolu gelir.
  await page.click('button[aria-label="Aktivite ekle"]'); await page.evaluate(() => Nav.push(ActivityEditor, { typeId: 'transport', closeAll: true })); await page.waitForTimeout(200);
  await page.click('#f-from'); await page.fill('#place-q', 'gim'); await page.waitForTimeout(700);
  ok(await page.locator('.osm-sugg .row:has-text("Gimsa Park")').count() === 1, 'OSM önerisi: gim → Gimsa Park');
  await page.click('.osm-sugg .row:has-text("Gimsa Park")'); await page.waitForTimeout(400);
  ok(await page.inputValue('#pl-name') === 'Gimsa Park', 'ad dolu geldi');
  ok(await page.inputValue('#pl-kind') === 'Park', 'tür OSM etiketinden: Park');
  ok(await page.inputValue('#pl-city') === 'Ankara', 'il Ankara');
  ok((await page.textContent('.sheet:last-child .section-h:has-text("Haritadaki yeri")')).includes('işaretlendi'), 'konum otomatik işaretlendi');
  await page.fill('#pl-emoji', '🎡');
  await page.screenshot({ path: S + 'rt1-place.png', fullPage: true });
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(300);
  ok((await page.textContent('#f-from')) === 'Gimsa Park', 'yeni mekân Nereden olarak seçildi');
  let d = await db(); const gp = d.places.find((p) => p.name === 'Gimsa Park');
  ok(gp && gp.kind === 'Park' && gp.emoji === '🎡' && gp.exact && Math.abs(gp.lat - 39.965) < 1e-4 && gp.osm === 'W1', 'mekân kaydı: tür, emoji, konum, osm');

  // 2) Elle mekân: OSM'de olmayan, haritaya dokunarak.
  await page.click('#f-to'); await page.click('button:has-text("Yeni mekân ekle")'); await page.waitForTimeout(300);
  await page.fill('#pl-name', 'Ahmetin Bahçesi'); await page.waitForTimeout(600);
  ok(await page.locator('.osm-sugg').count() === 1, 'elle eklerken de öneri listesi çıkıyor: ' + await page.locator('.osm-sugg').count() + ' ' + await page.locator('.sheet').count());
  await page.selectOption('#pl-kind', 'Diğer');
  const mb = await page.locator('.sheet:last-child .map.small').boundingBox();
  await page.mouse.click(mb.x + mb.width / 2, mb.y + mb.height / 2); await page.waitForTimeout(200);
  ok((await page.textContent('.sheet:last-child .section-h:has-text("Haritadaki yeri")')).includes('işaretlendi'), 'haritaya dokunarak konum');
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(300);
  await page.click('#f-to'); await page.click('.sheet:last-child .row:has-text("Ev")'); await page.waitForTimeout(100);

  // 3) Taksi: kendiliğinden yola oturur, km dolar.
  await page.selectOption('#f-by', 'Taksi'); await page.waitForTimeout(600);
  ok((await page.textContent('#route-label')).includes('Yola oturan rota'), 'taksi rotası otomatik yola oturdu: ' + await page.textContent('#route-label'));
  ok(await page.inputValue('#f-km') === '4,3' || await page.inputValue('#f-km') === '4.3', 'km rotadan: ' + await page.inputValue('#f-km'));
  // 4) Rotayı değiştir: haritaya dokun → ara nokta → yeniden OSRM (3 nokta).
  await page.click('#route-edit'); await page.waitForTimeout(500);
  const rb = await page.locator('.map.route-big').boundingBox();
  await page.mouse.click(rb.x + rb.width * 0.3, rb.y + rb.height * 0.3); await page.waitForTimeout(500);
  ok(await page.locator('.rvia').count() === 1 && osrmCalls.includes('car:3'), 'dokununca ara nokta ve yeniden yola oturma');
  // ara noktayı sürükle
  const vb = await page.locator('.rvia').boundingBox();
  await page.mouse.move(vb.x + 13, vb.y + 13); await page.mouse.down(); await page.mouse.move(vb.x + 60, vb.y + 40, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(500);
  ok(osrmCalls.filter((x) => x === 'car:3').length >= 2, 'nokta sürüklenince rota yeniden hesaplandı');
  await page.screenshot({ path: S + 'rt2-road.png' });
  await page.click('#route-save'); await page.waitForTimeout(300);
  ok((await page.textContent('#route-label')).includes('değiştirdin'), 'değiştirilen rota kalıcı: ' + await page.textContent('#route-label'));
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(300);
  d = await db(); const ta = d.activities.find((a) => a.typeId === 'transport' && a.values.by === 'Taksi');
  ok(ta && ta.route && ta.route.mode === 'road' && ta.route.edited && ta.route.via.length === 1 && ta.route.line.length > 10, 'taksi rotası kaydedildi (yol, 1 ara nokta)');

  // 5) Otobüs: yola hizalanmaz, parmakla çizilir.
  const n0 = osrmCalls.length;
  await page.click('button[aria-label="Aktivite ekle"]'); await page.evaluate(() => Nav.push(ActivityEditor, { typeId: 'transport', closeAll: true })); await page.waitForTimeout(200);
  await page.click('#f-to'); await page.click('.sheet:last-child .row:has-text("Gimsa Park")'); await page.waitForTimeout(100);
  await page.selectOption('#f-by', 'Otobüs'); await page.waitForTimeout(400);
  ok(osrmCalls.length === n0 && (await page.textContent('#route-label')).includes('Düz çizgi'), 'otobüs: yola oturtulmadı, düz çizgi');
  await page.click('#route-edit'); await page.waitForTimeout(500);
  const fb = await page.locator('.map.route-big').boundingBox();
  await page.mouse.move(fb.x + 80, fb.y + 120); await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(fb.x + 80 + i * 15, fb.y + 120 + Math.sin(i) * 40);
  await page.mouse.up(); await page.waitForTimeout(300);
  await page.screenshot({ path: S + 'rt3-free.png' });
  await page.click('#route-save'); await page.waitForTimeout(300);
  ok((await page.textContent('#route-label')).includes('Elle çizilen'), 'serbest çizim kaydedildi');
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(300);
  d = await db(); const bu = d.activities.find((a) => a.values.by === 'Otobüs');
  ok(bu && bu.route && bu.route.mode === 'free' && bu.route.line.length > 20, 'otobüs rotası: serbest çizgi');

  // 6) Günün haritası kayıtlı rotaları çizer.
  await page.click('.tab:has-text("Akış")'); await page.click('#to-map'); await page.waitForTimeout(900);
  const segs = await page.$$eval('path.lz-veh', (x) => x.map((e) => (e.getAttribute('d').match(/L/g) || []).length));
  ok(segs.length === 2 && segs.every((n) => n > 2), 'günün haritasında rotalar çizgi olarak: ' + segs.join(','));
  await page.screenshot({ path: S + 'rt4-day.png' });
  // 7) Ayrıntı sayfasında rota.
  await page.click('.tlmove.veh >> nth=0'); await page.waitForTimeout(500);
  ok(await page.locator('.route-mini').count() === 1, 'ayrıntıda rota haritası');
  await page.click('.sheet >> nth=-1 >> .head button:has-text("Kapat")').catch(() => {}); await page.evaluate(() => Nav.popAll()); await page.waitForTimeout(200);
  // 8) Acil: mekânı sadece adıyla kaydet, sonra Arşiv'den tamamla.
  await page.click('button[aria-label="Aktivite ekle"]'); await page.evaluate(() => Nav.push(ActivityEditor, { typeId: 'coffee', closeAll: true })).catch(async () => { await page.click('.tcell >> nth=0'); }); await page.waitForTimeout(200);
  const hasPlaceBtn = await page.locator('.sheet:last-child .row:has-text("Yer seç")').count();
  if (hasPlaceBtn) {
    await page.click('.sheet:last-child .row:has-text("Yer seç")'); await page.fill('#place-q', 'Dayımın dükkanı'); await page.waitForTimeout(500);
    await page.click('#place-quick'); await page.waitForTimeout(300);
    ok((await page.textContent('.sheet:last-child')).includes('Dayımın dükkanı'), 'sadece adla kaydedilen mekân seçildi');
    await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(300);
    d = await db(); const qp = d.places.find((p) => p.name === 'Dayımın dükkanı');
    ok(qp && qp.pending && qp.lat === undefined, 'yalnız adla kayıt: konumsuz, bilgisi eksik');
    await page.click('.tab:has-text("Arşiv")'); await page.waitForTimeout(300);
    ok((await page.textContent('#arch-pending')).includes('1 mekân'), 'Arşiv: bilgisi girilmemiş 1 mekân');
    await page.click('#arch-pending'); await page.waitForTimeout(300);
    ok(await page.locator('#pl-pending-h').count() === 1, 'Mekânlarım: bilgisi girilmemişler başlığı');
    await page.click('.sheet:last-child .row:has-text("Dayımın dükkanı") >> nth=0'); await page.waitForTimeout(400);
    await page.selectOption('#pl-kind', 'Mağaza');
    const mb2 = await page.locator('.sheet:last-child .map.small').boundingBox();
    await page.mouse.click(mb2.x + mb2.width / 2, mb2.y + mb2.height / 2); await page.waitForTimeout(200);
    await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(300);
    d = await db(); const qp2 = d.places.find((p) => p.name === 'Dayımın dükkanı');
    ok(qp2 && !qp2.pending && typeof qp2.lat === 'number' && qp2.kind === 'Mağaza', 'bilgileri sonradan tamamlandı');
    ok(await page.locator('#pl-pending-h').count() === 0, 'eksikler listesi boşaldı');
  } else ok(false, 'yer seçilen tür bulunamadı');
  // 9) Mekân listesinde emoji/tür.
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); await b.close();
})();
