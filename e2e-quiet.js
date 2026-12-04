// Akış/harita ayarı: sağlık ölçümü ve internetten alışveriş akışta/haritada görünmez; tür düzenleyicide ayar; v31'den göç.
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const W = __dirname + '/', S = (process.env.SHOTS || '/tmp/shots/');
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = [];
  const ok = (c, m) => console.log((c ? 'OK ' : 'FAIL ') + m);
  const open = async (pre) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.addInitScript((d) => { if (!sessionStorage.getItem('x')) { if (d) localStorage.setItem('lifezone.local.v1', d); sessionStorage.setItem('x', 1); } localStorage.setItem('lifezone.dayview', 'list'); localStorage.setItem('lifezone.tab', 'timeline'); }, pre ? JSON.stringify(pre) : null);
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
  const save = async (page) => { await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(300); };
  const hours = Date.now() - 2 * 3600e3;

  // 1) Yeni kurulum: mağazada alışveriş görünür, internetten görünmez ama gelir-giderde var.
  let page = await open({ places: [{ id: 'p1', name: 'Kanyon AVM', lat: 41.08, lon: 29.01 }], activities: [] });
  await page.click('button[aria-label="Aktivite ekle"]'); await page.click('.tcell:has-text("Alışveriş")'); await page.waitForTimeout(200);
  ok(await page.locator('.seg button.on:has-text("Mağazada")').count() === 1, 'default Mağazada');
  await page.fill('#f-what', 'Gömlek'); await save(page);
  await page.click('button[aria-label="Aktivite ekle"]'); await page.click('.tcell:has-text("Alışveriş")'); await page.waitForTimeout(200);
  await page.click('.seg button:has-text("İnternetten")'); await page.waitForTimeout(100);
  await page.fill('#f-what', 'Ayakkabı');
  const amt = page.locator('input[inputmode="decimal"]').first(); if (await amt.count()) await amt.fill('1500');
  await page.screenshot({ path: S + 'q1-online.png', fullPage: true });
  await save(page);
  const st = await page.evaluate(() => { const all = Store.list('activities'); const on = all.find((a) => a.values && a.values.what === 'Ayakkabı'), st = all.find((a) => a.values && a.values.what === 'Gömlek');
    return { on: on && on.values.where, onPlace: on && on.placeId, onFeed: Q.feedActivities().includes(on), onMap: Q.mapActivities().includes(on), stFeed: Q.feedActivities().includes(st), stMap: Q.mapActivities().includes(st), inQ: Q.activities().includes(on) }; });
  console.log(JSON.stringify(st));
  ok(st.on === 'İnternetten' && !st.onPlace, 'online saved without place');
  ok(!st.onFeed && !st.onMap && st.inQ, 'online hidden from feed+map, kept for stats');
  ok(st.stFeed && st.stMap, 'in-store visible');
  const tls = await page.locator('.tl-item').allTextContents(); console.log('TL', JSON.stringify(tls));
  ok(tls.length === 1 && !tls.join().includes('Ayakkabı'), 'feed UI');

  // 2) Tür düzenleyici: Alışveriş akışta gösterme kapatılınca mağazadaki de gizlenir; açınca geri gelir.
  await page.click('.tab:has-text("Ayarlar")'); await page.click('text=Türler'); await page.waitForTimeout(300);
  await page.click('.row:has-text("Alışveriş")'); await page.waitForTimeout(300);
  ok(await page.isChecked('#t-feed') && await page.isChecked('#t-map'), 'shopping toggles on by default');
  await page.uncheck('#t-feed'); await page.waitForTimeout(100);
  await page.screenshot({ path: S + 'q2-type.png', fullPage: true });
  const saveBtn = page.locator('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); if (await saveBtn.count()) { await saveBtn.click(); await page.waitForTimeout(300); }
  let r = await page.evaluate(() => [Store.get('types', 'shopping').noFeed, Q.feedActivities().some((a) => a.typeId === 'shopping'), Q.mapActivities().some((a) => a.typeId === 'shopping')]);
  ok(r[0] === true && !r[1] && r[2], 'type noFeed works: ' + JSON.stringify(r));
  await page.evaluate(() => Store.save('types', { ...Store.get('types', 'shopping'), noFeed: false }));
  r = await page.evaluate(() => [Store.get('types', 'measure').noFeed, Store.get('types', 'measure').noMap]);
  ok(r[0] && r[1], 'measure hidden by default');
  await page.context().close();

  // 3) v31'den göç: eski alışveriş kaydı Mağazada olur, yeri kalır; ölçüm gizlenir.
  page = await open({ meta: [{ id: 'seed', v: 31 }], places: [{ id: 'p1', name: 'Kanyon AVM', lat: 41.08, lon: 29.01 }],
    types: [{ id: 'shopping', name: 'Alışveriş', emoji: '🛍️', usesPlace: true, usesCost: true, fields: [{ id: 'what', label: 'Ne aldım', kind: 'text' }] }, { id: 'measure', name: 'Sağlık ölçümü', emoji: '🩺', measure: true, fields: [] }],
    activities: [{ id: 'a1', typeId: 'shopping', start: hours, placeId: 'p1', values: { what: 'Eski' } }, { id: 'a2', typeId: 'measure', start: hours, values: { weight: 80 } }] });
  r = await page.evaluate(() => { const a = Store.get('activities', 'a1'), t = Store.get('types', 'shopping'); return { where: a.values.where, place: a.placeId, f0: t.fields[0].id, nf: t.fields.length, feed: Q.feedActivities().map((x) => x.id), map: Q.mapActivities().map((x) => x.id), v: Store.get('meta', 'seed').v }; });
  console.log(JSON.stringify(r));
  ok(r.where === 'Mağazada' && r.place === 'p1' && r.f0 === 'where' && r.nf === 3, 'shopping migrated');
  ok(r.feed.join() === 'a1' && r.map.join() === 'a1' && r.v >= 32, 'measure hidden after migration');
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); await b.close();
})();
