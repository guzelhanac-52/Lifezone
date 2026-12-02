// v0.38 Krampon: marka hazır liste (Nike/Adidas/Puma, yazılan hatırlanır), taban türü, gider Giyim › Ayakkabı, eski kayıt göçü.
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const W = __dirname + '/', S = (process.env.SHOTS || '/tmp/shots/');
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = []; let fail = 0;
  const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fail++; };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => localStorage.setItem('lifezone.tab', 'timeline'));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  await page.route('**/*', (route) => { const u = route.request().url();
    const map = { 'standalone.umd.js': 'vendor/preact-htm.umd.js', 'leaflet/1.9.4/leaflet.js': 'vendor/leaflet.js', 'leaflet.markercluster.js': 'vendor/leaflet.markercluster.js' };
    for (const [k, v] of Object.entries(map)) if (u.includes(k)) return route.fulfill({ body: fs.readFileSync(W + v), contentType: 'application/javascript' });
    if (u.startsWith('http://app.test')) return route.fulfill({ body: `<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"></head><body>${body}</body></html>`, contentType: 'text/html' });
    return route.abort(); });
  await page.goto('http://app.test/'); await page.waitForTimeout(900);
  const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('lifezone.local.v1')));
  const catPath = (d, id) => { const c = d.cats.find((x) => x.id === id); if (!c) return '?'; const p = c.parentId && d.cats.find((x) => x.id === c.parentId); return p ? p.name + ' › ' + c.name : c.name; };

  // 1) Yeni krampon: Futbol formundan.
  await page.click('button[aria-label="Aktivite ekle"]'); await page.click('.tcell:has-text("Futbol")'); await page.waitForTimeout(200);
  await page.click('#f-boots'); await page.click('.btn:has-text("+ Yeni krampon")'); await page.waitForTimeout(200);
  await page.click('#f-brand'); await page.waitForTimeout(100);
  const l1 = await page.locator('#f-brand-list .row').allTextContents();
  ok(l1.join(',') === 'Nike,Adidas,Puma', 'marka listesi dokununca açılır: ' + l1.join(','));
  await page.fill('#f-brand', 'ad'); await page.waitForTimeout(100);
  ok((await page.locator('#f-brand-list .row').allTextContents()).join(',') === 'Adidas', 'yazdıkça süzülür (ad → Adidas)');
  await page.click('#f-brand-list .row:has-text("Adidas")'); ok(await page.inputValue('#f-brand') === 'Adidas', 'listeden seçildi');
  const soles = await page.locator('#f-kind option').allTextContents().catch(() => []);
  const soleTxt = soles.length ? soles.join(',') : await page.locator('.field:has(label:has-text("Taban türü"))').textContent();
  ok(/Halı Saha/.test(soleTxt) && /Çim Saha/.test(soleTxt) && /Salon/.test(soleTxt), 'Taban türü: ' + soleTxt.replace(/\s+/g, ' '));
  ok(await page.locator('label:has-text("Zemin")').count() === 0, '"Zemin" yazısı kalmadı');
  if (soles.length) await page.selectOption('#f-kind', 'Halı Saha'); else await page.click('.field:has(label:has-text("Taban türü")) button:has-text("Halı Saha")');
  ok(/Giyim.*Ayakkabı/.test(await page.textContent('#buy-cat')), 'gider kategorisi: ' + (await page.textContent('#buy-cat')).trim());
  await page.fill('#item-title', 'Adidas Copa'); await page.fill('#buy-amount', '2500');
  await page.screenshot({ path: S + 'cleats1-form.png', fullPage: true });
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(250);
  let d = await db(); let it = d.items.find((i) => i.title === 'Adidas Copa');
  ok(it && it.values.brand === 'Adidas' && it.values.kind === 'Halı Saha', 'kaydedildi: ' + JSON.stringify(it && it.values));
  ok(it && catPath(d, it.buy.catId) === 'Giyim › Ayakkabı', 'gider: ' + (it && catPath(d, it.buy.catId)));
  ok(/Adidas Copa/.test(await page.textContent('#f-boots')), 'maç formunda seçili krampon');
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(250);

  // 2) Elle yazılan marka sonra listede.
  await page.evaluate(() => { const x = JSON.parse(localStorage.getItem('lifezone.local.v1')); x.items.find((i) => i.title === 'Adidas Copa').values.brand = 'Mizuno'; localStorage.setItem('lifezone.local.v1', JSON.stringify(x)); });
  // Yeni krampon ekranında Mizuno önerilir.
  await page.goto('http://app.test/'); await page.waitForTimeout(900);
  await page.click('button[aria-label="Aktivite ekle"]'); await page.click('.tcell:has-text("Futbol")'); await page.waitForTimeout(200);
  await page.click('#f-boots'); await page.click('.btn:has-text("+ Yeni krampon")'); await page.waitForTimeout(200);
  await page.click('#f-brand'); await page.waitForTimeout(100);
  const l2 = await page.locator('#f-brand-list .row').allTextContents();
  ok(l2.join(',') === 'Nike,Adidas,Puma,Mizuno', 'yazılan marka hatırlandı: ' + l2.join(','));

  // 3) Eski kayıt göçü (v42 → v43).
  await page.evaluate(() => {
    const x = JSON.parse(localStorage.getItem('lifezone.local.v1'));
    const sp = x.cats.find((c) => c.name === 'Spor' && !c.parentId && !c.income);
    const t = x.types.find((t) => t.id === 'i_cleats');
    t.category = 'Spor'; t.fields = t.fields.map((f) => (f.id === 'brand' ? { id: 'brand', name: 'Marka', kind: 'text' } : f.id === 'kind' ? { ...f, name: 'Zemin', options: ['Halısaha', 'Çim', 'Salon'] } : f));
    x.items.push({ id: 'oldc', typeId: 'i_cleats', title: 'Eski Nike', status: 'done', values: { brand: 'Nike', kind: 'Çim' }, buy: { amount: 900, date: Date.now() - 9e9, catId: sp.id, category: 'Spor' } });
    x.items.push({ id: 'oldc2', typeId: 'i_cleats', title: 'Eski Puma', status: 'done', values: { kind: 'Halısaha' } });
    x.meta = x.meta.map((m) => (m.id === 'seed' ? { ...m, v: 42 } : m));
    localStorage.setItem('lifezone.local.v1', JSON.stringify(x));
  });
  await page.goto('http://app.test/'); await page.waitForTimeout(900);
  d = await db();
  const ct = d.types.find((t) => t.id === 'i_cleats'), kf = ct.fields.find((f) => f.id === 'kind');
  ok(ct.fields.find((f) => f.id === 'brand').suggest.join(',') === 'Nike,Adidas,Puma', 'göç: marka önerisi');
  ok(kf.name === 'Taban türü' && kf.options.join(',') === 'Halı Saha,Çim Saha,Salon', 'göç: taban türü ' + kf.name + ' ' + kf.options);
  const o1 = d.items.find((i) => i.id === 'oldc'), o2 = d.items.find((i) => i.id === 'oldc2');
  ok(o1.values.kind === 'Çim Saha' && o2.values.kind === 'Halı Saha', 'göç: eski değerler ' + o1.values.kind + ', ' + o2.values.kind);
  ok(catPath(d, o1.buy.catId) === 'Giyim › Ayakkabı' && o1.buy.amount === 900, 'göç: eski gider ' + catPath(d, o1.buy.catId));
  ok(d.meta.find((m) => m.id === 'seed').v >= 43, 'seed ≥ 43');
  ok(/v0\.38/.test(await page.textContent('body')), 'sürüm v0.38 görünür');
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); console.log(fail ? fail + ' FAIL' : 'ALL OK'); await b.close();
})();
