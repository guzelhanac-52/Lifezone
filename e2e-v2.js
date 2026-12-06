const { chromium } = require('playwright');
const archOpen = async (page, t) => { // v0.59: Arşiv liste; gerekiyorsa geri dön, Sağlık alt bölümleri Sağlık'ın içinde
  for (let i = 0; i < 3 && await page.isVisible('#arch-back'); i++) { await page.click('#arch-back'); await page.waitForTimeout(120); }
  if (['Boy-kilo', 'Tahliller', 'Görüntüleme', 'Tedavi', 'İlaçlar', 'Raporlar', 'Aşılar', 'Alerjiler'].some((h) => t.startsWith(h))) { await page.click('.archlist .row[data-sec="saglik"]'); await page.waitForTimeout(150); }
  await page.click(`.archlist .row:has(.title:has-text("${t}"))`); };
// Başlangıç/bitiş: gün ve saat ayrı kutular (v0.29).
const fillDT = async (pg, sel, v) => { await pg.fill(sel + '-d', v.slice(0, 10)); await pg.fill(sel + '-t', v.slice(11, 16)); };
const fs = require('fs');
(async () => {
  const W = __dirname + '/';
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const page_html = `<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"></head><body>${body}</body></html>`;
  const b = await chromium.launch();
  const errs = [];
  async function open(preload) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    if (preload) await ctx.addInitScript((d) => { localStorage.setItem('lifezone.local.v1', d); }, JSON.stringify(preload));
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
    page.on('console', (m) => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
    await page.route('**/*', (route) => {
      const u = route.request().url();
      const map = { 'standalone.umd.js': 'vendor/preact-htm.umd.js', 'leaflet/1.9.4/leaflet.js': 'vendor/leaflet.js', 'leaflet.markercluster.js': 'vendor/leaflet.markercluster.js' };
      for (const [k, v] of Object.entries(map)) if (u.includes(k)) return route.fulfill({ body: fs.readFileSync(W + v), contentType: 'application/javascript' });
      if (u.startsWith('http://app.test')) return route.fulfill({ body: page_html, contentType: 'text/html' });
      return route.abort();
    });
    await page.goto('http://app.test/');
    await page.waitForTimeout(800);
    return page;
  }
  const S = (process.env.SHOTS || '/tmp/shots/');
  // ---- 1) Eski sürüm verisiyle göç ----
  const old = {
    types: [
      { id: 'cinema', name: 'Sinema', emoji: '🍿', color: '#dc2626', usesDuration: true, usesCost: true, usesPlace: true, category: 'Eğlence', fields: [{ id: 'film', name: 'Film', kind: 'text' }], order: 3 },
      { id: 'watch', name: 'Film / dizi', emoji: '📺', fields: [], order: 4 },
      { id: 'book', name: 'Kitap okuma', emoji: '📚', color: '#d97706', usesDuration: true, usesCost: true, usesPlace: true, fields: [{ id: 'title', name: 'Kitap adı', kind: 'text' }], order: 1 },
      { id: 'travel', name: 'Seyahat', emoji: '✈️', fields: [{ id: 'from', name: 'Nereden', kind: 'text' }], order: 5 },
      { id: 'custom1', name: 'Bisiklet', emoji: '🚴', fields: [], order: 9 },
    ],
    activities: [{ id: 'a1', typeId: 'cinema', start: Date.now() - 86400000, values: { film: 'Dune' }, cost: { amount: 200, income: false, category: 'Eğlence' } }],
    habits: [{ id: 'teeth', name: 'Diş fırçalama', emoji: '🪥', target: 2 }],
  };
  let page = await open(old);
  const types = await page.evaluate(() => JSON.parse(localStorage.getItem('lifezone.local.v1')).types.map((t) => [t.id, t.mode || '-', !!t.archived, (t.fields || []).length]));
  console.log('MIGRATED', JSON.stringify(types));
  const meta = await page.evaluate(() => JSON.parse(localStorage.getItem('lifezone.local.v1')).meta);
  console.log('META', JSON.stringify(meta));
  await page.click('.tab:has-text("Ayarlar")'); await page.click('text=Türler'); await page.waitForTimeout(300);
  await page.screenshot({ path: S + 'm1-types.png', fullPage: false });
  await page.context().close();

  // ---- 2) Yeni kurulum: arşiv + bilet + planlı ----
  page = await open(null);
  await page.click('button[aria-label="Aktivite ekle"]'); await page.waitForTimeout(300);
  await page.screenshot({ path: S + 'n1-add.png' });
  await page.evaluate(() => ([...document.querySelectorAll('.sheet-b')].pop() || document.scrollingElement).scrollTo(0, 99999)); await page.waitForTimeout(200);
  await page.screenshot({ path: S + 'n2-add-bottom.png' });
  // Kitap satın al
  await page.evaluate(() => Nav.push(ItemEditor, { typeId: 'i_book', closeAll: true }));
  await page.fill('#item-title', 'Suç ve Ceza');
  await page.fill('#f-author', 'Dostoyevski');
  await page.fill('#f-pages', '687');
  await page.fill('#buy-amount', '320');
  await page.fill('#buy-seller', 'D&R');
  await page.screenshot({ path: S + 'n3-item-editor.png' });
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(200);
  // Kitap okuma: arşivden seç
  await page.click('button[aria-label="Aktivite ekle"]');
  await page.click('.tcell:has-text("Kitap okuma")');
  await page.click('.chip:has-text("1 sa")');
  await page.click('#f-book');
  await page.screenshot({ path: S + 'n4-item-picker.png' });
  await page.click('.sheet >> nth=-1 >> .row:has-text("Suç ve Ceza")');
  await page.fill('#f-pages', '45');
  await page.screenshot({ path: S + 'n5-reading.png' });
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(200);
  // Film izleme, sinema, ileri tarih, bilet
  await page.click('button[aria-label="Aktivite ekle"]');
  await page.click('.tcell:has-text("Film izleme")');
  await page.click('#f-film'); await page.fill('#ip-q', 'Yeni Film'); await page.click('button:has-text("+ Yeni film")'); await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(150);
  await page.selectOption('#f-platform', 'Sinema');
  const fut = new Date(Date.now() + 3 * 86400000); fut.setHours(20, 30, 0, 0);
  const p = (n) => String(n).padStart(2, '0');
  await fillDT(page, '#act-start', `${fut.getFullYear()}-${p(fut.getMonth() + 1)}-${p(fut.getDate())}T20:30`);
  await page.fill('#act-amount', '250');
  await page.check('#act-ticket');
  await page.fill('#tk-seller', 'Paribu Cineverse');
  await page.fill('#tk-seat', 'G7');
  await page.waitForTimeout(200);
  await page.evaluate(() => ([...document.querySelectorAll('.sheet-b')].pop() || document.scrollingElement).scrollTo(0, 500));
  await page.screenshot({ path: S + 'n6-ticket.png' });
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(300);
  await page.screenshot({ path: S + 'n7-feed.png' });
  await page.click('.tab:has-text("Gelir-gider")'); await page.waitForTimeout(300);
  await page.screenshot({ path: S + 'n8-money.png' });
  await page.click('.tab:has-text("Arşiv")'); await archOpen(page, "Arşiv"); await page.waitForTimeout(300);
  await page.screenshot({ path: S + 'n9-archive.png' });
  await page.click('.row:has-text("Suç ve Ceza")'); await page.waitForTimeout(300);
  await page.screenshot({ path: S + 'n10-item-detail.png' });
  console.log(errs.length ? errs.join('\n') : 'NO ERRORS');
  await b.close();
})();
