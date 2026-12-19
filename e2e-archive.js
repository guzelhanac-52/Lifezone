const { chromium } = require('playwright'); const fs = require('fs');
// v0.59: Arşiv liste + türlerin istatistiği. v0.34: Arşiv bölümleri veri olmasa da hep görünür (Genel / Aktiviteler / Sağlık); hiçbiri boşken hata vermez.
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const W = __dirname + '/', S = (process.env.SHOTS || '/tmp/shots/');
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = [];
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => { localStorage.setItem('lifezone.tab', 'timeline'); });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  await page.route('**/*', (route) => { const u = route.request().url();
    const map = { 'standalone.umd.js': 'vendor/preact-htm.umd.js', 'leaflet/1.9.4/leaflet.js': 'vendor/leaflet.js', 'leaflet.markercluster.js': 'vendor/leaflet.markercluster.js' };
    for (const [k, v] of Object.entries(map)) if (u.includes(k)) return route.fulfill({ body: fs.readFileSync(W + v), contentType: 'application/javascript' });
    if (u.startsWith('http://app.test')) return route.fulfill({ body: `<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"></head><body>${body}</body></html>`, contentType: 'text/html' });
    return route.abort(); });
  await page.goto('http://app.test/'); await page.waitForTimeout(900);
  await page.click('.tab:has-text("Arşiv")'); await page.waitForTimeout(300);
  // v0.59: Arşiv liste: üstte Genel/Para/Arşiv/Gardırop/Ürünler, sonra + ekranının temel sırası; Sağlık tek satır.
  const rows = await page.$$eval('.archlist .row', (x) => x.map((e) => e.dataset.sec));
  console.log('bölümler:', rows.join(' | '));
  ok(rows.slice(-4).join() === 'acts,wardrobe,products,consum' && !rows.includes('money') && !rows.includes('items'), 'v0.88: Genel, Gardırop, Eşyalar en altta');
  ok(rows.slice(0, 9).join() === 'sleep,brush,shower,beard,hair,intimacy,breakfast,lunch,dinner', '+ ekranı sırası (Uyku, Diş, Duş, Sakal tıraşı, Saç tıraşı, Cinsel, Kahvaltı, Öğle, Akşam)');
  ok(!rows.includes('food') && !rows.includes('snack'), 'v0.69: tek Yemek bölümü yok; ara öğün kaydı yokken Ara öğün yok');
  ok(!rows.includes('haircut'), 'v0.67: tek Tıraş bölümü yok, Sakal ve Saç ayrı');
  ok(rows.length === 30 && rows.slice(-8, -4).join() === 'visit,magazine,newspaper,games', 'v0.73.1: veri yokken 30 satır; Dergi ve Gazete ayrı, + ekranında olmadıkları için en altta (Ziyaret\'ten sonra)');
  ok(rows.indexOf('games') === rows.length - 5, 'v0.73.2: Oyunlar da en altta (Gazete\'den sonra)');
  await page.screenshot({ path: S + 'arch1-empty.png' });
  for (const k of rows) {
    const before = errs.length;
    await page.click(`.archlist .row[data-sec="${k}"]`); await page.waitForTimeout(150);
    const okOpen = errs.length === before && await page.isVisible('#arch-back');
    if (k === 'saglik') {
      const subs = await page.$$eval('.archlist .row', (x) => x.map((e) => e.dataset.sec));
      ok(subs.length === 8, 'Sağlık içinde 8 alt bölüm');
      for (const h of subs) { const b2 = errs.length; await page.click(`.archlist .row[data-sec="${h}"]`); await page.waitForTimeout(120);
        ok(errs.length === b2 && await page.isVisible('#arch-back:has-text("Sağlık")'), 'Sağlık › ' + h); await page.click('#arch-back'); await page.waitForTimeout(100); }
    }
    ok(okOpen, 'boş bölüm açılıyor: ' + k);
    await page.click('#arch-back'); await page.waitForTimeout(100);
  }
  await page.click('.archlist .row[data-sec="intimacy"]'); await page.waitForTimeout(200);
  ok(await page.isVisible('#cyc-open'), 'Cinsel aktivite › Eşimin adet döngüsü (veri yokken)');
  await page.screenshot({ path: S + 'arch2-intimacy.png' });
  await page.click('#cyc-open'); await page.waitForTimeout(200);
  await page.screenshot({ path: S + 'arch3-cycle-empty.png' });
  await page.goto('http://app.test/'); await page.waitForTimeout(900);
  // Türlerin kendi istatistiği
  await page.evaluate(() => {
    const d = (n, h) => { const x = new Date(); x.setDate(x.getDate() - n); x.setHours(h, 0, 0, 0); return x.getTime(); };
    const fid = Store.save('items', { typeId: 'i_film', title: 'Test Filmi', status: 'done', values: {}, seasons: [] });
    Store.save('activities', { typeId: 'film', start: d(3, 20), end: d(3, 22), values: { film: fid, platform: 'Netflix', rating: 8 } });
    Store.save('activities', { typeId: 'film', start: d(1, 20), end: d(1, 22), values: { film: fid, platform: 'Sinema', rating: 6 }, cost: { amount: 200, catId: null } });
    Store.save('activities', { typeId: 'food', start: d(2, 13), end: d(2, 13) + 1800e3, values: { meal: 'Öğle yemeği', source: 'Sipariş edildi', from: 'Yemeksepeti' } });
    Store.save('activities', { typeId: 'exam', start: d(5, 10), end: d(5, 12), values: { name: 'YDS', inst: 'ÖSYM', score: 77.5, rank: 1200 } });
    Store.save('activities', { typeId: 'concert', start: d(4, 21), end: d(4, 23), values: { artist: 'Test Sanatçı' } });
  });
  await page.click('.tab:has-text("Arşiv")'); await page.waitForTimeout(300);
  for (let i = 0; i < 3 && await page.isVisible('#arch-back'); i++) await page.click('#arch-back');
  ok((await page.textContent('.archlist .row[data-sec="film"] .sub')).includes('2 kayıt'), 'satırda özet: 2 kayıt');
  await page.click('.archlist .row[data-sec="film"]'); await page.waitForTimeout(200);
  ok(await page.isVisible('.section-h:has-text("Filmlerim")') && await page.isVisible('#items-q'), 'v0.61: filmler Film bölümünde');
  const ft = await page.textContent('.evstats');
  ok(ft.includes('Ortalama puanım') && ft.includes('7 / 10') && ft.includes('Farklı film') && ft.includes('Test Filmi') && ft.includes('Netflix'), 'Film: ortalama puan, farklı film, tekrar izlenen, platform');
  await page.screenshot({ path: S + 'arch4-film.png' });
  // v0.63.3: her bölümün en altında 'Tüm … verilerimi göster'
  ok((await page.textContent('#all-recs')).includes('Tüm film izleme verilerimi göster (2)'), 'v0.73 Film izleme: tüm verilerimi göster düğmesi');
  await page.click('#all-recs'); await page.waitForTimeout(200);
  ok((await page.locator('#all-log .row').count()) === 2, 'Film: tüm kayıtlar sayfası');
  await page.screenshot({ path: S + 'arch4b-all.png' });
  await page.click('.sheet >> nth=-1 >> .linkbtn:has-text("Geri")'); await page.waitForTimeout(200);
  await page.click('#arch-back'); await page.click('.archlist .row[data-sec="lunch"]'); await page.waitForTimeout(200);
  const fo = await page.textContent('.mealstats');
  ok(fo.includes('Sipariş edildi') && fo.includes('Yemeksepeti'), 'v0.69 Öğle yemeği: nasıl, nereden');
  await page.click('#arch-back'); await page.click('.archlist .row[data-sec="exam"]'); await page.waitForTimeout(200);
  ok(await page.isVisible('#exam-table') && (await page.textContent('#exam-table')).includes('YDS'), 'Sınav: sonuç tablosu');
  await page.click('#arch-back'); await page.click('.archlist .row[data-sec="concert"]'); await page.waitForTimeout(200);
  ok((await page.textContent('.evstats')).includes('Test Sanatçı'), 'Konser: sanatçı');
  await page.screenshot({ path: S + 'arch5-concert.png' });
  ok((await page.textContent('#all-recs')).includes('Tüm konser verilerimi göster'), 'Konser: tüm verilerimi göster düğmesi');
  await page.click('#arch-back'); await page.click('.archlist .row[data-sec="acts"]'); await page.waitForTimeout(200);
  ok((await page.textContent('#all-recs')).startsWith('Tüm verilerimi göster'), 'Genel: tüm verilerimi göster');
  // v0.59.1: Gelir-gider sekmesinde İstatistik
  await page.click('.tab:has-text("Gelir")'); await page.waitForTimeout(300); await page.click('#money-stats'); await page.waitForTimeout(300);
  ok(await page.isVisible('#money-period') && (await page.textContent('.sheet')).includes('Gider'), 'Gelir-gider › İstatistik açılıyor');
  await page.screenshot({ path: S + 'arch6-money.png' });
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); console.log(fails ? fails + ' FAIL' : 'ALL OK'); await b.close();
})();
