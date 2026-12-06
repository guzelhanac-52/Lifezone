const { chromium } = require('playwright'); const fs = require('fs');
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
const archOpen = async (page, t) => { // v0.59: Arşiv liste; gerekiyorsa geri dön, Sağlık alt bölümleri Sağlık'ın içinde
  for (let i = 0; i < 3 && await page.isVisible('#arch-back'); i++) { await page.click('#arch-back'); await page.waitForTimeout(120); }
  if (['Boy-kilo', 'Tahliller', 'Görüntüleme', 'Tedavi', 'İlaçlar', 'Raporlar', 'Aşılar', 'Alerjiler'].some((h) => t.startsWith(h))) { await page.click('.archlist .row[data-sec="saglik"]'); await page.waitForTimeout(150); }
  await page.click(`.archlist .row:has(.title:has-text("${t}"))`); };
(async () => {
  const W = __dirname + '/', S = (process.env.SHOTS || '/tmp/shots/');
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = [];
  const now = Date.now(), D = 86400e3;
  const B = (id, title, author, pages, status, extra = {}) => ({ id, typeId: 'i_book', title, status, values: { author, pages }, createdAt: now - 90 * D, ...extra });
  const items = [B('b1', 'Suç ve Ceza', 'Dostoyevski', 300, 'active', { buy: { amount: 120, date: now - 60 * D } }), B('b2', 'Kürk Mantolu Madonna', 'Sabahattin Ali', 160, 'done', { finishedAt: now - 20 * D, buy: { amount: 80, date: now - 80 * D } }),
    B('b3', 'Tutunamayanlar', 'Oğuz Atay', 724, 'queue', { acq: 'gift', gotAt: now - 10 * D, giftFrom: 'Annem' }), B('b4', 'Sefiller', 'Victor Hugo', 1200, 'queue'), B('b5', 'Simyacı', 'Paulo Coelho', 188, 'done', { finishedAt: now - 120 * D }),
    B('b6', 'Saatleri Ayarlama Enstitüsü', 'Tanpınar', 400, 'done', { finishedAt: now - 3 * D }), B('b7', 'Beyaz Diş', 'Jack London', 220, 'queue')];
  const acts = [];
  for (let i = 1; i < 40; i += 2) { const st = now - i * D - 3 * 3600e3; acts.push({ id: 'r' + i, typeId: 'book', start: st, end: st + 40 * 60e3, values: { book: 'b1', pages: 12 }, placeId: 'pc' }); }
  const pre = { items, activities: acts, meta: [{ id: 'prefs', homeId: 'ph' }], places: [{ id: 'ph', name: 'Evim', lat: 39.9, lng: 32.8 }, { id: 'pc', name: 'Kahveci', lat: 39.95, lng: 32.7 }] };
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
  await page.click('button[aria-label="Aktivite ekle"]'); await page.evaluate(() => Nav.push(ItemEditor, { typeId: 'i_book', closeAll: true })); await page.waitForTimeout(200);
  // v0.41: tür / yayınevi hazır liste, Çıkış yılı + Baskı yılı
  await page.click('#f-genre'); await page.waitForTimeout(100);
  console.log('genre list:', (await page.locator('#f-genre-list .row').allTextContents()).join(','));
  await page.fill('#f-genre', 'fel'); await page.waitForTimeout(100);
  console.log('genre filtered:', (await page.locator('#f-genre-list .row').allTextContents()).join(','));
  await page.click('#f-genre-list .row:has-text("Felsefe")');
  await page.click('#f-publisher'); await page.fill('#f-publisher', 'yap'); await page.waitForTimeout(100);
  console.log('pub filtered:', (await page.locator('#f-publisher-list .row').allTextContents()).join(','));
  await page.fill('#f-publisher', 'Benim Yayınım');
  console.log('labels:', await page.textContent('label[for=f-year]'), '|', await page.textContent('label[for=f-printYear]'));
  await page.fill('#item-title', 'Nutuk'); await page.fill('#f-author', 'Atatürk'); await page.fill('#f-pages', '600');
  await page.click('.sheet:last-child .seg button:has-text("Hediye")'); await page.fill('#got-from', 'Babam');
  console.log('buy hidden:', await page.locator('#buy-amount').count() === 0);
  await page.screenshot({ path: S + 'bk1-item.png', fullPage: true });
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(250);
  const nt = await page.evaluate(() => JSON.parse(localStorage.getItem('lifezone.local.v1')).items.find((i) => i.title === 'Nutuk'));
  console.log('nutuk:', JSON.stringify({ acq: nt.acq, from: nt.giftFrom, got: !!nt.gotAt, buy: nt.buy }));
  console.log('nutuk vals:', nt.values.genre, '|', nt.values.publisher);
  await page.click('button[aria-label="Aktivite ekle"]'); await page.evaluate(() => Nav.push(ItemEditor, { typeId: 'i_book', closeAll: true })); await page.click('#f-publisher'); await page.fill('#f-publisher', 'ben'); await page.waitForTimeout(100);
  console.log('manual remembered:', (await page.locator('#f-publisher-list .row').allTextContents()).join(','));
  await page.goto('http://app.test/'); await page.waitForTimeout(700);
  await page.click('button[aria-label="Aktivite ekle"]'); await page.waitForTimeout(200);
  console.log('main grid has Kitap okuma:', await page.locator('.tgrid >> nth=0 >> .tcell:has-text("Kitap okuma")').count(), '| order:', (await page.locator('.tgrid >> nth=0 >> .tcell span').allTextContents()).join(','));
  await page.click('.tcell:has-text("Kitap okuma")'); await page.waitForTimeout(200);
  console.log('place:', await page.textContent('#act-place .title'));
  await page.goto('http://app.test/'); await page.waitForTimeout(700);
  await page.click('button[aria-label="Aktivite ekle"]'); await page.click('.tcell:has-text("Kitap okuma")'); await page.waitForTimeout(200);
  console.log('book prefill:', await page.textContent('#f-book'), '| dur:', await page.inputValue('#act-dur-m'));
  await page.fill('#f-pages', '25'); await page.waitForTimeout(100);
  console.log('progress:', await page.textContent('.progress-card'));
  await page.screenshot({ path: S + 'bk2-read.png', fullPage: true });
  await page.fill('#f-pages', '60'); await page.waitForTimeout(100);
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(600);
  console.log('b1 status:', await page.evaluate(() => JSON.parse(localStorage.getItem('lifezone.local.v1')).items.find((i) => i.id === 'b1').status));
  await page.click('.tab:has-text("Arşiv")'); await page.waitForTimeout(300);
  for (let i = 0; i < 3 && await page.isVisible('#arch-back'); i++) await page.click('#arch-back');
  ok(!(await page.isVisible('.archlist .row[data-sec="items"]')), 'v0.61: Arşiv içinde ayrı Arşiv bölümü yok');
  await archOpen(page, "Kitap"); await page.waitForTimeout(300);
  ok(await page.isVisible('.shelf') && await page.isVisible('#items-q'), 'v0.59.2: kitaplık Arşiv › Kitap içinde');
  await page.locator('.shelf').scrollIntoViewIfNeeded(); await page.screenshot({ path: S + 'bk3-shelf.png' });
  await archOpen(page, "Kitap"); await page.waitForTimeout(300);
  await page.evaluate(() => ([...document.querySelectorAll('.sheet-b')].pop() || document.scrollingElement).scrollTo(0, 0)); await page.screenshot({ path: S + 'bk4-stats.png' });
  await page.locator('.section-h:has-text("Kitaplar") >> nth=0').scrollIntoViewIfNeeded(); await page.screenshot({ path: S + 'bk5-stats.png' });
  // göç: eski tür tanımları (seed 48) → v0.41
  await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('lifezone.local.v1'));
    d.meta = d.meta.map((m) => (m.id === 'seed' ? { ...m, v: 48 } : m));
    d.types = d.types.map((t) => (t.id === 'book' ? { ...t, repeatLast: true, atHome: undefined } : t.id === 'i_book' ? { ...t, fields: t.fields.map((f) => { const { suggest, ...r } = f; return f.id === 'year' ? { ...r, name: 'Yıl' } : r; }) } : t));
    localStorage.setItem('lifezone.local.v1', JSON.stringify(d)); });
  await page.goto('http://app.test/'); await page.waitForTimeout(900);
  const mt = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('lifezone.local.v1')); const b = d.types.find((t) => t.id === 'book'), ib = d.types.find((t) => t.id === 'i_book');
    return { atHome: b.atHome, rl: b.repeatLast, g: (ib.fields.find((f) => f.id === 'genre').suggest || []).length, p: (ib.fields.find((f) => f.id === 'publisher').suggest || []).length, y: ib.fields.find((f) => f.id === 'year').name, seed: d.meta.find((m) => m.id === 'seed').v }; });
  console.log('migrated:', JSON.stringify(mt));
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); await b.close();
})();
