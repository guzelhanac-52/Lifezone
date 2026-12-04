// v0.52 Alışveriş: site, arşive eşya ekleme (tek gider), satın alınmış film ücretsiz, oyun alınca biter, Oyun oynama gizli.
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const W = __dirname + '/', S = (process.env.SHOTS || '/tmp/shots/'); fs.mkdirSync(S, { recursive: true });
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = []; let bad = 0;
  const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) bad++; };
  const pre = { meta: [{ id: 'seed', v: 78 }], items: [{ id: 'g0', typeId: 'i_pc', title: 'Eski PC', status: 'queue', values: {} }], activities: [], places: [{ id: 'p1', name: 'D&R Kanyon', lat: 41.08, lon: 29.01 }] };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  await ctx.addInitScript((d) => { if (!sessionStorage.getItem('x')) { localStorage.setItem('lifezone.local.v1', d); sessionStorage.setItem('x', 1); } localStorage.setItem('lifezone.tab', 'timeline'); }, JSON.stringify(pre));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  await page.route('**/*', (route) => { const u = route.request().url();
    const map = { 'standalone.umd.js': 'vendor/preact-htm.umd.js', 'leaflet/1.9.4/leaflet.js': 'vendor/leaflet.js', 'leaflet.markercluster.js': 'vendor/leaflet.markercluster.js' };
    for (const [k, v] of Object.entries(map)) if (u.includes(k)) return route.fulfill({ body: fs.readFileSync(W + v), contentType: 'application/javascript' });
    if (u.startsWith('http://app.test')) return route.fulfill({ body: `<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"></head><body>${body}</body></html>`, contentType: 'text/html' });
    return route.abort(); });
  await page.goto('http://app.test/'); await page.waitForTimeout(900);
  const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('lifezone.local.v1')));
  await page.evaluate(() => seedMoney());
  let d = await db();
  ok(d.items.find((i) => i.id === 'g0').status === 'done', 'migr: eski oyun bitti');
  ok(d.types.find((t) => t.id === 'game_play').archived, 'migr: Oyun oynama gizli');
  ok(d.types.find((t) => t.id === 'shopping').fields.some((f) => f.id === 'site'), 'migr: Site alanı');
  // 1) Mağazada alışveriş: kitap + dergi eklenir, tek gider.
  await page.click('button[aria-label="Aktivite ekle"]'); await page.click('.tcell:has-text("Alışveriş")'); await page.waitForTimeout(200);
  ok(await page.locator('#f-site').count() === 0, 'mağazada site yok');
  await page.click('#shop-add .chip:has-text("Kitap")'); await page.waitForTimeout(200);
  ok(await page.locator('#item-shop').count() === 1 && await page.locator('#buy-amount').count() === 0, 'taslakta ücret sorulmaz');
  await page.fill('#item-title', 'Suç ve Ceza'); await page.fill('#f-pages', '600');
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(200);
  await page.click('#shop-add .chip:has-text("Dergi")'); await page.waitForTimeout(200);
  await page.fill('#item-title', 'Atlas'); await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(200);
  ok((await page.textContent('#shop-items')).includes('Suç ve Ceza'), 'taslak listede');
  ok((await page.textContent('#act-cat')).includes('Kitap'), 'kategori ilk eşyadan: ' + await page.textContent('#act-cat'));
  await page.fill('#act-amount', '450');
  await page.click('#act-place'); await page.waitForTimeout(200); await page.click('.row:has-text("D&R Kanyon")'); await page.waitForTimeout(200);
  await page.screenshot({ path: S + 'shop1.png', fullPage: true });
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(300);
  d = await db();
  const sh = d.activities.find((a) => a.typeId === 'shopping'), bk = d.items.find((i) => i.title === 'Suç ve Ceza'), mg = d.items.find((i) => i.title === 'Atlas');
  ok(sh && sh.cost.amount === 450 && sh.values.bought.length === 2, 'alışveriş kaydı + 2 eşya');
  ok(bk && bk.buy.shopId === sh.id && bk.buy.amount == null && bk.buy.seller === 'D&R Kanyon' && bk.status === 'queue', 'kitap arşivde, ücretsiz bağlı');
  ok(mg && mg.status === 'done', 'dergi alınınca bitti');
  // 2) İnternetten: site + film.
  await page.click('button[aria-label="Aktivite ekle"]'); await page.click('.tcell:has-text("Alışveriş")'); await page.waitForTimeout(200);
  await page.click('.seg button:has-text("İnternetten")'); await page.waitForTimeout(100);
  ok(await page.locator('#f-site').count() === 1, 'internette site');
  await page.fill('#f-site', 'Amazon');
  await page.click('#shop-add .chip:has-text("Film")'); await page.waitForTimeout(200);
  await page.fill('#item-title', 'Yıldızlararası'); await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(200);
  await page.fill('#act-amount', '120'); await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(300);
  d = await db(); const fm = d.items.find((i) => i.title === 'Yıldızlararası');
  ok(fm && fm.buy.seller === 'Amazon', 'film arşivde, site satıcı');
  // 3) Film izleme: satın alınmış filmde Ödeme/ücret yok.
  await page.click('button[aria-label="Aktivite ekle"]'); await page.click('.tcell:has-text("Film")'); await page.waitForTimeout(200);
  await page.click('#f-film'); await page.waitForTimeout(200); await page.click('.row:has-text("Yıldızlararası")'); await page.waitForTimeout(200);
  ok(await page.locator('#film-owned').count() === 1 && await page.locator('#act-amount').count() === 0, 'satın alınmış film: ücret sorulmaz');
  await page.screenshot({ path: S + 'shop2.png', fullPage: true });
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(300);
  // 4) Detay + arşivdeki eşyadan alışverişe.
  await page.evaluate((id) => Nav.push(ItemEditor, { id }), bk.id); await page.waitForTimeout(200);
  ok((await page.textContent('#item-shop')).includes('D&R Kanyon'), 'eşya düzenlemede alışveriş notu');
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(200);
  d = await db(); ok(d.items.find((i) => i.id === bk.id).buy.shopId === sh.id, 'düzenleyince bağ korunur');
  // 5) + ekranında Oyun oynama yok; PS5 oyunu durum sorulmaz.
  await page.click('button[aria-label="Aktivite ekle"]'); await page.waitForTimeout(200);
  for (const n of ['Oyun oynama', 'Kahve', 'Ulaşım', 'PS5 oyunu']) ok(await page.locator('.tcell:has-text("' + n + '")').count() === 0, '+ ekranında ' + n + ' yok');
  await page.evaluate(() => Nav.push(ItemEditor, { typeId: 'i_ps5', closeAll: true })); await page.waitForTimeout(200);
  ok(await page.locator('.sheet >> nth=-1 >> .seg button:has-text("Sırada")').count() === 0, 'oyunda durum yok');
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); console.log(bad ? bad + ' FAIL' : 'ALL OK'); await b.close();
})();
