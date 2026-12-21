const { chromium } = require('playwright'); const fs = require('fs');
// v0.88 (Ahmet): Arşiv › Genel / Gardırop / Eşyalar en altta; Genel analiz, Gardırop (giysi+ayakkabı+aksesuar, alışverişten gelenler), Eşyalar (kalıcı + tüketilebilir)
const archOpen = async (page, t) => { for (let i = 0; i < 3 && await page.isVisible('#arch-back'); i++) { await page.click('#arch-back'); await page.waitForTimeout(120); }
  await page.click(`.archlist .row:has(.title:text-is("${t}"))`); };
(async () => {
  const W = __dirname + '/', S = (process.env.SHOTS || '/tmp/shots/');
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = [];
  const now = Date.now(), D = 86400e3, acts = [];
  const cat = (a, b2) => 'ce-' + a + (b2 ? '--' + b2 : '');
  const sh = (id, ago, place, products) => acts.push({ id, typeId: 'shopping', start: now - ago * D, end: now - ago * D + 30 * 60e3, placeId: place, values: { where: 'Mağazada', products }, cost: { amount: products.reduce((t, l) => t + (l.price || 0), 0), income: false } });
  sh('s1', 2, 'p1', [{ id: 'l1', kind: 'Süt', brand: 'Pınar', model: 'Tam yağlı', qty: '1 lt', exp: now + 5 * D, count: 2, price: 80, catId: cat('yeme-icme', 'mutfak-alisverisi') }, { id: 'l2', kind: 'Deterjan', brand: 'Ariel', count: 1, price: 300, catId: cat('ev', 'temizlik-urunleri') }]);
  sh('s2', 30, 'p2', [{ id: 'l3', kind: 'Televizyon', brand: 'Samsung', model: 'QN70F', count: 1, price: 30000, catId: cat('ev', 'ev-esyasi') }, { id: 'l4', kind: 'Tişört', brand: 'Mavi', count: 1, price: 400, catId: cat('giyim', 'ust-giyim') }]);
  sh('s3', 400, 'p2', [{ id: 'l5', kind: 'Ayakkabı', brand: 'Nike', count: 1, price: 3000, catId: cat('giyim', 'ayakkabi') }, { id: 'l6', kind: 'Süt', brand: 'Pınar', count: 1, price: 30, catId: cat('yeme-icme', 'mutfak-alisverisi') }]);
  for (let i = 0; i < 5; i++) acts.push({ id: 'sl' + i, typeId: 'sleep', start: now - (i + 1) * D - 8 * 3600e3, end: now - (i + 1) * D, placeId: 'ph' });
  acts.push({ id: 'f1', typeId: 'football', start: now - 1 * D + 3600e3 * 2, end: now - 1 * D + 3600e3 * 3, placeId: 'p2', cost: { amount: 100, income: false } });
  const items = [{ id: 'c1', typeId: 'i_clothes', title: 'Lacivert kazak', status: 'active', values: { kind: 'Kazak', brand: 'Mavi', color: 'Lacivert', season: 'Kışlık', pattern: 'Yatay çizgili', color2: 'Beyaz', logo: '🐊', print: '10' }, buy: { date: now - 100 * D, amount: 1200 } },
    { id: 'c2', typeId: 'i_clothes', title: 'Şapka', status: 'active', values: { kind: 'Aksesuar' }, buy: { date: now - 50 * D, amount: 200 } },
    { id: 'k1', typeId: 'i_cleats', title: 'Nike Phantom', status: 'active', values: { brand: 'Nike' }, buy: { date: now - 200 * D, amount: 2500 } }];
  const pre = { items, activities: acts, meta: [{ id: 'prefs', homeId: 'ph' }],
    places: [{ id: 'p1', name: 'Migros', lat: 41.05, lon: 28.99 }, { id: 'p2', name: 'MediaMarkt', lat: 41.1, lon: 29.0 }, { id: 'ph', name: 'Evim', lat: 39.9, lon: 32.8 }] };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await ctx.addInitScript((d) => { if (!sessionStorage.getItem('x')) { localStorage.setItem('lifezone.local.v1', d); sessionStorage.setItem('x', 1); } localStorage.setItem('lifezone.tab', 'timeline'); }, JSON.stringify(pre));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  await page.route('**/*', (route) => { const u = route.request().url();
    const map = { 'standalone.umd.js': 'vendor/preact-htm.umd.js', 'leaflet/1.9.4/leaflet.js': 'vendor/leaflet.js', 'leaflet.markercluster.js': 'vendor/leaflet.markercluster.js' };
    for (const [k, v] of Object.entries(map)) if (u.includes(k)) return route.fulfill({ body: fs.readFileSync(W + v), contentType: 'application/javascript' });
    if (u.startsWith('http://app.test')) return route.fulfill({ body: `<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"></head><body>${body}</body></html>`, contentType: 'text/html' });
    return route.abort(); });
  await page.goto('http://app.test/'); await page.waitForTimeout(900);
  const ok = (c, m) => console.log((c ? 'OK ' : 'FAIL ') + m);
  const tx = (s) => page.evaluate((s) => { const e = document.querySelector(s); return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; }, s);
  const all = () => page.evaluate(() => [...document.querySelectorAll('.tiles, .section-h')].map((e) => e.textContent.replace(/\s+/g, ' ').trim()).join(' | '));
  const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('lifezone.local.v1')));
  const d0 = await db();
  ok(d0.types.some((t) => t.id === 'i_home') && d0.cats.some((c) => c.id === 'ce-ev--temizlik-urunleri'), 'seed 86: Ev eşyası türü + Temizlik Ürünleri kategorisi');
  await page.click('.tab:has-text("Arşiv")'); await page.waitForTimeout(300);
  const rows = await page.$$eval('.archlist .row', (x) => x.map((e) => e.dataset.sec));
  ok(rows.slice(-4).join() === 'acts,wardrobe,products,consum', 'en altta Genel, Gardırop, Ev eşyaları, Tüketilebilirler: ' + rows.slice(-4).join());
  ok(/Ev eşyaları/.test(await tx('.archlist .row[data-sec="products"]')) && /Tüketilebilirler/.test(await tx('.archlist .row[data-sec="consum"]')), 'v0.88.5: Eşyalar ikiye ayrıldı');
  await page.screenshot({ path: S + 'g-list.png', fullPage: true });
  // Genel
  await archOpen(page, 'Genel'); await page.waitForTimeout(300);
  await page.click('.period .chip:has-text("Tümü")'); await page.waitForTimeout(300);
  const gt = await tx('#gen-tiles');
  ok(/Kayıtlı gün/.test(gt) && /Farklı tür\s*3/.test(gt), 'genel kutular: ' + gt);
  ok(/Futbol/.test(await tx('#gen-dur')) && !/Uyku/.test(await tx('#gen-dur')), 'zaman nereye gitti (uyku hariç): ' + await tx('#gen-dur'));
  ok(/Pzt/.test(await tx('#gen-wd')), 'haftanın günleri');
  { const w = await all(); ok(/En uzun seri\s*\d+ gün/.test(w), 'en uzun seri: ' + (w.match(/En uzun seri.{0,12}/) || [''])[0]); }
  await page.screenshot({ path: S + 'g-genel.png', fullPage: true });
  // Gardırop
  await archOpen(page, 'Gardırop'); await page.waitForTimeout(300);
  { const secs = await page.$$eval('#wd-closet .wd-sec', (x) => x.map((e) => e.dataset.layer)); ok(secs.join() === 'acc,top,shoes', 'v0.88.2: dolap bölümleri üstten alta: ' + secs.join()); }
  ok(await page.isVisible('#wd-closet') && (await page.$$('#wd-closet .wd-hang')).length === 2 && (await page.$$('#wd-closet .wd-floor .wd-shelf-it')).length === 2, 'v0.88.1: dolap görünümü (askıda 2, alt rafta 2 ayakkabı)');
  ok(await page.evaluate(() => !!document.querySelector('#wd-closet .wd-hang [fill="#1e3a8a"]')), 'lacivert kazak laciverte boyalı');
  ok(await page.evaluate(() => !!document.querySelector('#wd-closet pattern') && [...document.querySelectorAll('#wd-closet .wd-print')].some((t) => t.textContent === '10') && [...document.querySelectorAll('#wd-closet .wd-logo')].some((t) => t.textContent === '🐊')), 'v0.88.3: desen + logo + numara çizimde');
  await page.screenshot({ path: S + 'g-closet.png' });
  await page.locator('#wd-closet').screenshot({ path: S + 'g-closet-only.png' });
  await page.click('#wd-view .chip:has-text("Ayrıntılı")'); await page.waitForTimeout(200);
  { const t = await tx('#wd-list'); ok(/Kazak · Mavi · Lacivert/.test(t) && /₺1\.200/.test(t) && /📅/.test(t) && /📍 MediaMarkt/.test(t), 'ayrıntılı: tür/marka/renk + fiyat/yer/tarih: ' + t.slice(0, 160)); }
  await page.screenshot({ path: S + 'g-detail.png' });
  await page.click('#wd-view .chip:has-text("Liste")'); await page.waitForTimeout(200);
  const wl = await tx('#wd-list');
  ok(/Lacivert kazak/.test(wl) && /Nike Phantom/.test(wl) && /Tişört/.test(wl) && /Ayakkabı · Nike/.test(wl), 'gardırop: giysi + krampon + alışverişten tişört/ayakkabı: ' + wl.slice(0, 200));
  ok(!/Televizyon|Süt/.test(wl), 'gardıropta ev eşyası/gıda yok');
  ok(/Gardıropta\s*5 parça/.test(await all()), 'gardıropta 5 parça');
  await page.click('#wd-grp .chip:has-text("Ayakkabı")'); await page.waitForTimeout(200);
  ok((await page.$$('#wd-list > .row')).length === 2, 'Ayakkabılar: 2 (krampon + Nike)');
  await page.click('#wd-grp .chip:has-text("Aksesuar")'); await page.waitForTimeout(200);
  ok(/Şapka/.test(await tx('#wd-list')) && (await page.$$('#wd-list > .row')).length === 1, 'Aksesuarlar: şapka');
  await page.click('#wd-grp .chip:has-text("Hepsi")'); await page.waitForTimeout(200);
  { const secs = await page.$$eval('#wd-closet .wd-sec', (x) => x.map((e) => e.dataset.layer)); }
  await page.click('#wd-view .chip:has-text("Liste")'); await page.waitForTimeout(200);
  { const h = await page.$$eval('#wd-list .wd-layer-h', (x) => x.map((e) => e.textContent.trim())); ok(h.join('|') === '🧢 Aksesuar|👕 Üst giyim|👟 Ayakkabı', 'v0.88.2: liste kategori kategori: ' + h.join('|')); }
  ok(/3\.000/.test(await tx('#wd-exp')), 'en pahalı parçalar');
  await page.click('#wd-list .row:has-text("Tişört")'); await page.waitForTimeout(200); await page.click('#wd-line-gone'); await page.waitForTimeout(200); await page.click('#wd-line-why .chip:has-text("Yırtıldı")'); await page.waitForTimeout(200);
  ok((await db()).activities.find((a) => a.id === 's2').values.products.find((l) => l.id === 'l4').gone === true, 'alışverişten gelen tişört: Artık yok');
  ok((await db()).activities.find((a) => a.id === 's2').values.products.find((l) => l.id === 'l4').goneWhy === 'Yırtıldı', 'v0.88.4: çıkarma nedeni Yırtıldı');
  ok(/Yırtıldı\s*1 parça/.test(await tx('#wd-why')), 'gardıroptan çıkanlar nedenleri: ' + await tx('#wd-why'));
  ok(/Gardıropta\s*4 parça/.test(await all()), 'gardıropta 4 parça');
  await page.screenshot({ path: S + 'g-wardrobe.png', fullPage: true });
  // v0.88.3: giysi formunda canlı önizleme
  await page.click('#wd-add'); await page.waitForTimeout(300);
  ok(await page.isVisible('#wd-preview'), 'formda dolap önizlemesi');
  await page.selectOption('#f-pattern', 'Kareli'); await page.waitForTimeout(150);
  ok(await page.evaluate(() => !!document.querySelector('#wd-preview pattern')), 'önizleme desenle güncellendi');
  await page.screenshot({ path: S + 'g-preview.png' });
  await page.evaluate(() => Nav.pop()); await page.waitForTimeout(200);
  // Eşyalar
  await archOpen(page, 'Ev eşyaları'); await page.waitForTimeout(300);
  const hl = await tx('#home-list');
  ok(/Televizyon/.test(hl) && !/Süt|Deterjan|Tişört/.test(hl), 'kalıcı eşyalar: TV var, gıda/temizlik/giysi yok: ' + hl);
  ok(!/Son kullanma, stok, fiyatlar/.test(await all()), 'Ev eşyalarında SKT/stok yok');
  await page.screenshot({ path: S + 'g-esya1.png', fullPage: true });
  await page.click('#home-add'); await page.waitForTimeout(300);
  await page.fill('#item-title', 'Koltuk takımı'); await page.fill('#buy-amount', '20000'); await page.waitForTimeout(100);
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(400);
  const it = (await db()).items.find((i) => i.title === 'Koltuk takımı');
  ok(it && it.typeId === 'i_home' && it.status === 'active', 'elle eşya eklendi (Evde)');
  ok(it && /ev--ev-esyasi/.test(it.buy.catId || ''), 'eşya gideri Ev › Ev Eşyası: ' + (it && it.buy.catId));
  await page.waitForTimeout(200);
  ok(/Koltuk takımı/.test(await tx('#home-list')), 'listede Koltuk takımı');
  ok(/Evdeki eşya\s*2/.test(await all()), 'evdeki eşya 2');
  await archOpen(page, 'Tüketilebilirler'); await page.waitForTimeout(300);
  ok(/Son kullanma, stok, fiyatlar/.test(await all()) && await page.isVisible('#prod-stats'), 'eski Ürünler (SKT/stok/fiyat) Tüketilebilirler\'de duruyor');
  ok(/Ev › Temizlik Ürünleri/.test(await tx('#cons-cats')) && /Yeme-İçme › Mutfak Alışverişi/.test(await tx('#cons-cats')), 'kategoriler: ' + await tx('#cons-cats'));
  { const t = await tx('#cons-list'); ok(/Süt\s*Pınar · Tam yağlı · 1 lt · 2 adet · SKT/.test(t) && /Deterjan/.test(t), 'v0.88.6: aldıklarım listesi: ' + t.slice(0, 120)); }
  await page.click('#cons-view .chip:has-text("Ayrıntılı")'); await page.waitForTimeout(150);
  ok(/₺80 \(₺40\/adet\) · 📅 .* · 📍 Migros/.test(await tx('#cons-list')), 'ayrıntılı: fiyat, tarih, nereden: ' + (await tx('#cons-list')).slice(0, 160));
  await page.click('#cons-grp .chip:has-text("Temizlik")'); await page.waitForTimeout(150);
  ok((await page.$$('#cons-list .row')).length === 1, 'Temizlik süzgeci');
  await page.screenshot({ path: S + 'g-cons.png' });
  ok(/Süt · Pınar · Tam yağlı\s*2 adet/.test(await tx('#cons-top')), 'en çok aldıklarım: ' + await tx('#cons-top'));
  await page.screenshot({ path: S + 'g-esya2.png', fullPage: true });
  // tüketilebilir ↔ kalıcı elle
  await page.click('#prod-stats .row:has-text("Deterjan")'); await page.waitForTimeout(200);
  await page.click('#prod-nature'); await page.waitForTimeout(200);
  await archOpen(page, 'Ev eşyaları'); await page.waitForTimeout(300);
  ok(/Deterjan/.test(await tx('#home-list')), 'Kalıcı eşya say → Deterjan kalıcıda');
  // v0.88.7: ürün eklerken 'Nereye gider' (cinsten tahmin)
  await page.evaluate(() => Nav.push(ProductEditor, { line: null, onSave: (l) => { window.__pl = l; } })); await page.waitForTimeout(300);
  const dest = async (k) => { await page.fill('#pr-kind', k); await page.waitForTimeout(150); return (await tx('#pr-dest .seg button.on, #pr-dest .on')) || ''; };
  ok(/Gardırop/.test(await dest('Tişört')), 'Tişört → Gardırop');
  ok(/Ev eşyası/.test(await dest('Televizyon')), 'Televizyon → Ev eşyası');
  ok(/Tüketilebilir/.test(await dest('Bulaşık deterjanı')), 'Deterjan → Tüketilebilir');
  ok(/Tüketilebilir/.test(await dest('Fındık kreması')), 'bilinmeyen cins → Tüketilebilir');
  await page.click('#pr-dest button:has-text("Ev eşyası")'); await page.click('#pr-done'); await page.waitForTimeout(200);
  ok(await page.evaluate(() => window.__pl && window.__pl.dest === 'durable'), 'seçilen yer kaydedildi');
  ok(await page.evaluate(() => lineNature({ kind: 'X', catId: 'ce-yeme-icme', dest: 'wear' }) === 'wear'), 'lineNature seçilen yere uyar');
  await page.screenshot({ path: S + 'g-dest.png' });
  // v0.88.8: alışverişte Gardırop'a / Ev eşyalarına giden ürün kendi kaydıyla oluşur
  await page.evaluate(() => Nav.popAll()); await page.waitForTimeout(200);
  await page.click('button[aria-label="Aktivite ekle"]'); await page.click('.tcell:has-text("Alışveriş")'); await page.waitForTimeout(300);
  for (const [k, br, md, pr] of [['Ayakkabı', 'Nike', 'Air Max', '4000'], ['Televizyon', 'LG', '', '20000'], ['Ekmek', '', '', '10']]) {
    await page.click('#prod-add'); await page.waitForTimeout(150); await page.fill('#pr-kind', k); if (br) await page.fill('#pr-brand', br); if (md) await page.fill('#pr-model', md); await page.fill('#pr-price', pr); await page.click('#pr-done'); await page.waitForTimeout(150); }
  // v0.88.9: önce Gardırop seçilir, cins gruplu listeden
  await page.click('#prod-add'); await page.waitForTimeout(150); await page.click('#pr-dest button:has-text("Gardırop")'); await page.waitForTimeout(150);
  ok(await page.evaluate(() => { const e = document.querySelector('#pr-kind'); return e && e.tagName === 'SELECT' && [...e.querySelectorAll('optgroup')].map((g) => g.label).join().startsWith('Ayakkabı,Ev terliği ve çorap,Alt giyim,Üst giyim,Aksesuar'); }), 'Gardırop: cins gruplu ⇕ liste');
  await page.selectOption('#pr-kind', 'Futbol Ayakkabısı (Çim Saha)'); await page.fill('#pr-brand', 'Adidas'); await page.fill('#pr-model', 'Predator'); await page.fill('#pr-price', '3000');
  ok((await page.textContent('#pr-cat')).includes('Giyim › Ayakkabı'), 'gider Giyim › Ayakkabı');
  await page.screenshot({ path: S + 'g-kindlist.png' });
  await page.click('#pr-done'); await page.waitForTimeout(150);
  await page.click('#prod-add'); await page.waitForTimeout(150); await page.click('#pr-dest button:has-text("Gardırop")'); await page.waitForTimeout(150);
  await page.selectOption('#pr-kind', 'Hırka'); await page.fill('#pr-price', '900'); await page.click('#pr-done'); await page.waitForTimeout(150);
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(400);
  { const d = await db(), sh = d.activities.find((a) => a.typeId === 'shopping' && (a.values.products || []).some((l) => l.brand === 'Nike' && l.model === 'Air Max'));
    const shoe = d.items.find((i) => i.title === 'Nike Air Max'), tv = d.items.find((i) => /^LG/.test(i.title || ''));
    ok(shoe && shoe.typeId === 'i_clothes' && shoe.values.kind === 'Ayakkabı' && shoe.buy.shopId === sh.id && shoe.status === 'active', 'ayakkabı Gardırop\'ta kendiliğinden oluştu: ' + JSON.stringify(shoe && [shoe.typeId, shoe.values]));
    ok(tv && tv.typeId === 'i_home', 'televizyon Ev eşyalarında oluştu');
    ok(!d.items.some((i) => /Ekmek/.test(i.title || '')), 'ekmek eşya olmadı (tüketilebilir)');
    ok(sh.values.products.filter((l) => l.itemId).length === 4, 'ürün satırları kayda bağlandı');
    const cl = d.items.find((i) => i.title === 'Adidas Predator'), hk = d.items.find((i) => i.title === 'Hırka');
    ok(cl && cl.typeId === 'i_cleats' && cl.values.kind === 'Çim Saha', 'futbol ayakkabısı krampon oldu (Çim Saha)');
    ok(hk && hk.typeId === 'i_clothes' && hk.values.kind === 'Hırka', 'Hırka gardıropta'); }
  await page.evaluate(() => Nav.popAll()); await page.click('.tab:has-text("Arşiv")'); await page.waitForTimeout(200); await archOpen(page, 'Gardırop'); await page.waitForTimeout(300);
  await page.click('#wd-view .chip:has-text("Liste")'); await page.waitForTimeout(150);
  { const t = await tx('#wd-list'); ok((t.match(/Nike Air Max/g) || []).length === 1 && /₺4\.000/.test(t), 'Gardırop\'ta bir kez, fiyatıyla: ' + t.slice(0, 80)); }
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); await b.close();
})();
