const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const W = __dirname + '/', S = (process.env.SHOTS || '/tmp/shots/');
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = [];
  const now = Date.now();
  // v2 verisi: eski düz kategoriler
  const pre = {
    meta: [{ id: 'seed', v: 2 }],
    types: [{ id: 'coffee', name: 'Kahve', emoji: '☕', color: '#92400e', mode: 'activity', usesCost: true, usesPlace: true, category: 'Kafe', fields: [{ id: 'drink', name: 'İçecek', kind: 'text' }], order: 1 },
            { id: 'film', name: 'Film izleme', emoji: '🎬', color: '#dc2626', mode: 'activity', usesCost: true, usesTicket: true, category: 'Eğlence', fields: [{ id: 'name', name: 'Ad', kind: 'text' }], order: 2 }],
    activities: [{ id: 'a1', typeId: 'coffee', start: now - 3600e3, values: { drink: 'Latte' }, cost: { amount: 95, income: false, category: 'Kafe' } }],
    money: [{ id: 'm1', amount: 42000, income: true, category: 'Maaş', date: now - 7200e3, note: 'Ekim maaşı' }, { id: 'm2', amount: 900, income: false, category: 'Fatura', date: now - 5000e3, note: 'Elektrik' }],
    habits: [{ id: 'teeth', name: 'Diş', emoji: '🪥', target: 2 }],
  };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await ctx.addInitScript((d) => { if (!sessionStorage.getItem('x')) { localStorage.setItem('lifezone.local.v1', d); sessionStorage.setItem('x', 1); } localStorage.setItem('lifezone.tab', 'money'); }, JSON.stringify(pre));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  await page.route('**/*', (route) => { const u = route.request().url();
    const map = { 'standalone.umd.js': 'vendor/preact-htm.umd.js', 'leaflet/1.9.4/leaflet.js': 'vendor/leaflet.js', 'leaflet.markercluster.js': 'vendor/leaflet.markercluster.js' };
    for (const [k, v] of Object.entries(map)) if (u.includes(k)) return route.fulfill({ body: fs.readFileSync(W + v), contentType: 'application/javascript' });
    if (u.startsWith('http://app.test')) return route.fulfill({ body: `<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"></head><body>${body}</body></html>`, contentType: 'text/html' });
    return route.abort(); });
  await page.goto('http://app.test/'); await page.waitForTimeout(900);
  const st = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('lifezone.local.v1')); return { cats: d.cats.length, accounts: d.accounts.length, meta: d.meta }; });
  console.log('SEEDED', JSON.stringify(st));
  await page.screenshot({ path: S + 'f1.png' });
  // Gider: Araba › Benzin, İş Bankası Kredi Kartı
  await page.click('.money-actions .btn:has-text("Gider")');
  await page.fill('#m-amount', '1.250');
  await page.click('#m-cat'); await page.waitForTimeout(250);
  await page.click('button[aria-label="Araba alt kategorileri"]'); await page.waitForTimeout(150);
  await page.screenshot({ path: S + 'f2-catpicker.png' });
  await page.click('.row.sub:has-text("Benzin")');
  await page.selectOption('#m-acc', { label: 'İş Bankası Kredi Kartı' });
  await page.screenshot({ path: S + 'f3-expense.png' });
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(200);
  // Transfer: Halkbank vadesiz -> İş kredi kartı 1000
  await page.click('.money-actions .btn:has-text("Transfer")');
  await page.fill('#m-amount', '1000');
  await page.selectOption('#m-acc', { label: 'Halkbank Vadesiz Hesap' });
  await page.selectOption('#m-to', { label: 'İş Bankası Kredi Kartı' });
  await page.fill('#m-note', 'Kart ödemesi');
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(200);
  // Kategori ekle: Araba altına Otopark
  await page.click('button[aria-label="Hesaplar ve kategoriler"]'); await page.click('text=Gider kategorileri'); await page.waitForTimeout(250);
  await page.click('text=+ Araba altına ekle'); await page.fill('#ce-name', 'Otopark');
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(200);
  await page.screenshot({ path: S + 'f4-cats.png' });
  await page.click('.sheet >> nth=-1 >> .linkbtn:has-text("Geri")'); await page.click('.sheet >> nth=-1 >> .linkbtn:has-text("Kapat")');
  // Aktivite ücreti: hesap seçimi
  await page.click('button[aria-label="Aktivite ekle"]'); await page.evaluate(() => Nav.push(ActivityEditor, { typeId: 'coffee', closeAll: true }));
  await page.fill('#act-amount', '80');
  console.log('activity default cat:', await page.textContent('#act-cat'), '| acc:', await page.$eval('#act-acc', (e) => e.options[e.selectedIndex].text));
  await page.selectOption('#act-acc', { label: 'Nakit' });
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(250);
  await page.screenshot({ path: S + 'f5-tab.png' });
  await page.evaluate(() => document.querySelector('.screen').scrollTo(0, 420)); await page.waitForTimeout(150);
  await page.click('.row.tap:has-text("Araba")'); await page.waitForTimeout(150);
  await page.screenshot({ path: S + 'f6-tab-scroll.png' });
  const bal = await page.$$eval('.acc', (els) => els.slice(0, 11).map((e) => e.querySelector('.acc-n').textContent + '=' + (e.querySelector('.acc-b') || {}).textContent));
  console.log(bal.join(' | '));
  await page.click('.acc:has-text("İş Bankası Kredi Kartı")'); await page.waitForTimeout(150);
  await page.screenshot({ path: S + 'f7-filter.png' });
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); await b.close();
})();
