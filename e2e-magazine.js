const { chromium } = require('playwright'); const fs = require('fs');
const archOpen = async (page, t) => { // v0.59: Arşiv liste; gerekiyorsa geri dön, Sağlık alt bölümleri Sağlık'ın içinde
  for (let i = 0; i < 3 && await page.isVisible('#arch-back'); i++) { await page.click('#arch-back'); await page.waitForTimeout(120); }
  if (['Boy-kilo', 'Tahliller', 'Görüntüleme', 'Tedavi', 'İlaçlar', 'Raporlar', 'Aşılar', 'Alerjiler'].some((h) => t.startsWith(h))) { await page.click('.archlist .row[data-sec="saglik"]'); await page.waitForTimeout(150); }
  await page.click(`.archlist .row:has(.title:has-text("${t}"))`); };
(async () => {
  const W = __dirname + '/', S = (process.env.SHOTS || '/tmp/shots/');
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = [];
  const pre = { items: [{ id: 'm1', typeId: 'i_magazine', title: 'Atlas', status: 'queue', values: {}, createdAt: Date.now() - 5e8, buy: { amount: 90, date: Date.now() - 5e8, catId: 'ce-kitap-ve-oyun' } }, { id: 'b1', typeId: 'i_book', title: 'Suç ve Ceza', status: 'active', values: {}, createdAt: Date.now() - 5e8, buy: { amount: 120, date: Date.now() - 5e8, catId: 'ce-kitap-ve-oyun' } }] };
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
  console.log('old migrated:', await page.evaluate(() => JSON.parse(localStorage.getItem('lifezone.local.v1')).items.find((i) => i.id === 'm1').status));
  await page.click('button[aria-label="Aktivite ekle"]'); await page.evaluate(() => Nav.push(ItemEditor, { typeId: 'i_magazine', closeAll: true })); await page.waitForTimeout(200);
  console.log('seg count:', await page.locator('.sheet:last-child .seg').count());
  await page.fill('#item-title', 'National Geographic'); await page.fill('#f-issue', '245'); await page.fill('#f-year', '2026'); await page.fill('#f-publisher', 'Doğan'); await page.fill('#f-pages', '120');
  await page.fill('#buy-amount', '150');
  await page.screenshot({ path: S + 'mg1-form.png', fullPage: true });
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(250);
  const it = await page.evaluate(() => JSON.parse(localStorage.getItem('lifezone.local.v1')).items.find((i) => i.title === 'National Geographic'));
  console.log('cats:', await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('lifezone.local.v1')); return d.items.map((i) => i.title + '=' + i.buy.catId).join(' | ') + ' | edu: ' + d.cats.filter((c) => c.parentId === 'ce-egitim').map((c) => c.name).join(',') + ' | subs: ' + d.cats.filter((c) => c.parentId === 'ce-eglence').map((c) => c.name).join(',') + ' | dupes: ' + (d.cats.length - new Set(d.cats.map((c) => c.id)).size); }));
  console.log('saved:', JSON.stringify({ s: it.status, f: !!it.finishedAt, v: it.values, b: it.buy && it.buy.amount }));
  await page.click('.tab:has-text("Arşiv")'); await archOpen(page, "Dergi"); await page.waitForTimeout(300);
  console.log('row sub:', await page.textContent('.row:has-text("National Geographic") .sub'));
  await page.screenshot({ path: S + 'mg2-archive.png' });
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); await b.close();
})();
