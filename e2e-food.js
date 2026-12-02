// v0.37: Yemek: Kahvaltı/Öğle/Akşam ayrı düğmeler; yer Ev iken "Nasıl" (Ev yapımı/Dışarıdan alındı/Sipariş edildi), ücret yalnız dışarıdan/siparişte;
// başka yerde ücret hep açık. v0.37.3: Ev yapımında puan yok. v0.371: dışarıdan/siparişte "Nereden" (öneri + elle). Gider Yeme-İçme › öğün. "Ne yedim" alanı yok (eski yazılanlar nota taşınır, seed 40).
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
  const state = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('lifezone.local.v1')));
  const lastFood = async (page) => (await state(page)).activities.filter((a) => a.typeId === 'food').sort((x, y) => (y.createdAt || 0) - (x.createdAt || 0))[0];
  const save = async (page) => { await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(250); };
  const add = async (page, label) => { await page.click('button[aria-label="Aktivite ekle"]'); await page.click(`.tcell:has-text("${label}")`); await page.waitForTimeout(200); };
  const H = 3600e3, t0 = Date.now() - 5 * 86400e3;
  const pre = { meta: [{ id: 'seed', v: 39 }, { id: 'prefs', homeId: 'ph' }],
    places: [{ id: 'ph', name: 'Evim', lat: 39.9, lng: 32.8 }, { id: 'pr', name: 'Köfteci Lokantası', lat: 39.95, lng: 32.7 }],
    activities: [{ id: 'old1', typeId: 'food', start: t0, end: t0 + 0.5 * H, placeId: 'pr', values: { meal: 'Öğle yemeği', ate: 'Köfte', rating: 4 }, note: '', cost: { amount: 300, income: false, catId: 'ce-yeme-icme', category: 'Yeme-İçme' } }] };
  // Kategoriler/hesaplar taze kurulumdan gelir; üzerine eski (seed 39) yemek verisi.
  const p0 = await open(null); const fresh = await state(p0); await p0.context().close();
  const page = await open({ ...fresh, ...pre, meta: pre.meta, types: fresh.types.map((t) => { if (t.id !== 'food') return t; const { catBy, homeSrc, defaultVals, ...r } = t; return { ...r, atHome: false, fields: [r.fields[0], { id: 'ate', name: 'Ne yedim', kind: 'text' }, r.fields[2]] }; }) });
  // Göç: eski "Ne yedim" nota taşındı, gider alt kategoriye.
  const o = (await state(page)).activities.find((a) => a.id === 'old1');
  ok(o && o.note === 'Köfte' && !o.values.ate && o.values.placeRate === 4 && o.values.rating == null, 'göç: Ne yedim nota taşındı, Ev dışı puan Mekân puanına taşındı (v0.40): ' + (o && o.note));
  ok(o && o.cost.category === 'Yeme-İçme › Öğle Yemeği', 'göç: eski gider Yeme-İçme › Öğle Yemeği: ' + (o && o.cost.category));
  // + ekranında üç ayrı düğme
  await page.click('button[aria-label="Aktivite ekle"]'); await page.waitForTimeout(150);
  for (const l of ['Kahvaltı', 'Öğle yemeği', 'Akşam yemeği']) ok(await page.isVisible(`.tcell:has-text("${l}")`), '+ ekranında ' + l);
  await page.click('.tcell:has-text("Kahvaltı")'); await page.waitForTimeout(200);
  ok((await page.locator('#act-place').textContent()).includes('Evim'), 'yer varsayılan Ev');
  ok(await page.isVisible('#act-start-d') && await page.isVisible('#act-end-d'), 'başlangıç/bitiş/süre var');
  const on = await page.$$eval('.sheet:last-child .seg button.on', (x) => x.map((e) => e.textContent).join(','));
  ok(on.includes('Kahvaltı') && on.includes('Ev yapımı'), 'Kahvaltı + Ev yapımı seçili: ' + on);
  ok(!(await page.$('#act-amount')), 'Ev yapımı: ücret yok');
  ok(!(await page.$('#f-from')), 'Ev yapımı: Nereden yok');
  ok(!(await page.evaluate(() => document.querySelector('.sheet:last-child').innerText.includes('Puan'))), 'Ev yapımı: puan yok');
  ok(!(await page.evaluate(() => document.querySelector('.sheet:last-child').innerText.includes('Ne yedim'))), '"Ne yedim" alanı yok');
  await page.screenshot({ path: S + 'food-evyapimi.png', fullPage: true });
  await save(page);
  let f = await lastFood(page);
  ok(f && f.values.meal === 'Kahvaltı' && f.values.source === 'Ev yapımı' && !f.cost && f.placeId === 'ph', 'Ev yapımı kahvaltı kaydedildi, ücretsiz');
  // Sipariş → ücret açılır, gider Yeme-İçme › Akşam Yemeği
  await add(page, 'Akşam yemeği');
  await page.click('.sheet:last-child .seg button:has-text("Sipariş edildi")'); await page.waitForTimeout(100);
  ok(!!(await page.$('#act-amount')), 'Sipariş edildi: ücret alanı var');
  ok(!!(await page.$('#f-from')), 'Sipariş: Nereden var');
  ok(await page.evaluate(() => document.querySelector('.sheet:last-child').innerText.includes('Puan')), 'Sipariş: puan var');
  await page.click('#f-from'); await page.waitForTimeout(100);
  const sug = await page.locator('#f-from-list .main').allTextContents();
  ok(['Getir by Uber Eats', 'Trendyol Go by Uber Eats', 'Yemeksepeti', 'Migros Yemek'].every((x) => sug.includes(x)), 'öneriler: ' + sug.join(', '));
  await page.click('#f-from-list .row:has-text("Yemeksepeti")'); await page.waitForTimeout(100);
  await page.fill('#act-amount', '450'); await page.screenshot({ path: S + 'food-siparis.png', fullPage: true });
  await save(page);
  f = await lastFood(page);
  ok(f && f.values.source === 'Sipariş edildi' && f.cost && f.cost.amount === 450 && f.cost.category === 'Yeme-İçme › Akşam Yemeği' && f.values.from === 'Yemeksepeti', 'sipariş Yemeksepeti: 450 ₺, ' + (f && f.cost && f.cost.category));
  // Dışarıdan alındı da ücret açar
  await add(page, 'Öğle yemeği');
  await page.click('.sheet:last-child .seg button:has-text("Dışarıdan alındı")'); await page.waitForTimeout(100);
  ok(!!(await page.$('#act-amount')), 'Dışarıdan alındı: ücret alanı var');
  await page.fill('#f-from', 'Köşedeki Dönerci'); await page.waitForTimeout(100);
  ok((await page.inputValue('#f-from')) === 'Köşedeki Dönerci', 'Nereden elle yazılabiliyor');
  // Başka yer: Nasıl sorulmaz, ücret açık
  await page.click('#act-place'); await page.waitForTimeout(200);
  await page.click('.sheet >> nth=-1 >> text=Köfteci Lokantası'); await page.waitForTimeout(200);
  ok((await page.locator('#act-place').textContent()).includes('Köfteci'), 'yer Lokanta seçildi');
  ok(!(await page.isVisible('.sheet:last-child .seg button:has-text("Ev yapımı")')) && !(await page.$('#f-from')), 'Ev dışında "Nasıl" ve "Nereden" yok');
  ok(!!(await page.$('#act-amount')), 'Ev dışında ücret alanı var');
  ok(await page.evaluate(() => document.querySelector('.sheet:last-child').innerText.includes('Mekân puanı')), 'Ev dışında Mekân puanı var (v0.40)');
  // Aynı saatte iki yerde olunamaz: lokanta yemeği dün öğlen.
  const y = new Date(Date.now() - 86400e3), pd = (n) => String(n).padStart(2, '0');
  await page.fill('#act-start-d', `${y.getFullYear()}-${pd(y.getMonth() + 1)}-${pd(y.getDate())}`); await page.fill('#act-start-t', '12:30'); await page.waitForTimeout(100);
  await page.fill('#act-amount', '320'); await page.screenshot({ path: S + 'food-lokanta.png', fullPage: true });
  await save(page);
  f = await lastFood(page);
  ok(f && f.placeId === 'pr' && !f.values.source && !f.values.from && f.cost && f.cost.category === 'Yeme-İçme › Öğle Yemeği', 'lokanta: Nasıl kaydedilmedi, gider ' + (f && f.cost && f.cost.category));
  // Elle yazılan dükkân sonraki siparişte öneride (kaydedilmiş bir kayıttan).
  await page.evaluate(() => { const a = Store.list('activities').find((x) => x.typeId === 'food' && x.values.from === 'Yemeksepeti'); Store.save('activities', { ...a, values: { ...a.values, from: 'Köşedeki Dönerci' } }); });
  await add(page, 'Akşam yemeği'); await page.click('.sheet:last-child .seg button:has-text("Sipariş edildi")'); await page.waitForTimeout(100);
  await page.click('#f-from'); await page.waitForTimeout(100);
  ok((await page.locator('#f-from-list .main').allTextContents()).includes('Köşedeki Dönerci'), 'elle yazılan sonra öneride');
  await page.screenshot({ path: S + 'food-nereden.png', fullPage: true });
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); console.log(fails ? fails + ' FAIL' : 'ALL OK'); await b.close();
})();
