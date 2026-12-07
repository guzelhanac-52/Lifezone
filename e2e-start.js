// v0.66: Uygulama her açılışta Akış'ta (takvim) ve bugünde başlar; son sekme hatırlanmaz; arka planda uzun kalınca dönüşte sıfırlanır.
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const W = __dirname + '/';
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = []; let fails = 0;
  const ok = (c, m) => { console.log((c ? 'OK ' : 'FAIL ') + m); if (!c) fails++; };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  await page.route('**/*', (route) => { const u = route.request().url();
    const map = { 'standalone.umd.js': 'vendor/preact-htm.umd.js', 'leaflet/1.9.4/leaflet.js': 'vendor/leaflet.js', 'leaflet.markercluster.js': 'vendor/leaflet.markercluster.js' };
    for (const [k, v] of Object.entries(map)) if (u.includes(k)) return route.fulfill({ body: fs.readFileSync(W + v), contentType: 'application/javascript' });
    if (u.startsWith('http://app.test')) return route.fulfill({ body: `<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"></head><body>${body}</body></html>`, contentType: 'text/html' });
    return route.abort(); });
  const cur = () => page.evaluate(() => (document.querySelector('.tab.on') || {}).textContent || '');
  await page.goto('http://app.test/'); await page.waitForTimeout(900);
  ok((await cur()).includes('Akış'), 'ilk açılış Akış');
  // Arşive geç, haritaya da geçilmiş olsun; yeniden yükle → Akış
  await page.click('.tab:has-text("Arşiv")'); await page.waitForTimeout(300);
  ok((await cur()).includes('Arşiv'), 'Arşiv sekmesine geçildi');
  // eski sürümden kalan kayıt bir kez okunup silinir
  await page.evaluate(() => { localStorage.setItem('lifezone.tab', 'money'); });
  await page.reload(); await page.waitForTimeout(900);
  ok((await cur()).includes('Gelir-gider'), 'eski kalan ipucu bir kez kullanıldı');
  ok(await page.evaluate(() => localStorage.getItem('lifezone.tab') === null), 'ipucu silindi');
  await page.click('.tab:has-text("Ayarlar")'); await page.waitForTimeout(300);
  await page.reload(); await page.waitForTimeout(900);
  ok((await cur()).includes('Akış'), 'Ayarlar açıkken yeniden yükleme → Akış');
  // Başka gün seçip Ayarlar'a geç, sonra uzun süre arka planda kalmış gibi dön
  const days = await page.$$('.day:not(.today)'); if (days.length) await days[0].click();
  await page.click('.tab:has-text("Arşiv")'); await page.waitForTimeout(300);
  await page.evaluate(() => {
    const realNow = Date.now;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
    Date.now = () => realNow() + 31 * 60 * 1000;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForTimeout(400);
  ok((await cur()).includes('Akış'), '30 dk+ arka plandan dönüş → Akış');
  ok(await page.evaluate(() => !!document.querySelector('.day.today.sel')), 'bugün seçili');
  // Kısa arka plan: sekme korunur
  await page.click('.tab:has-text("Arşiv")'); await page.waitForTimeout(300);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForTimeout(300);
  ok((await cur()).includes('Arşiv'), 'kısa arka plan: sekme korunur');
  // Sekmeye basınca açılış ekranı: Arşiv › bölüm açıkken Arşiv'e basınca ana liste
  await page.click('.archlist .row[data-sec]'); await page.waitForTimeout(300);
  ok(!!(await page.$('#arch-back')), 'Arşiv bölümü açıldı');
  await page.click('.tab:has-text("Arşiv")'); await page.waitForTimeout(300);
  ok(!(await page.$('#arch-back')) && !!(await page.$('.archlist')), 'Arşiv sekmesine basınca ana liste');
  await page.click('.archlist .row[data-sec]'); await page.waitForTimeout(300);
  await page.click('.tab:has-text("Ayarlar")'); await page.waitForTimeout(200);
  await page.click('.tab:has-text("Arşiv")'); await page.waitForTimeout(300);
  ok(!(await page.$('#arch-back')), 'başka sekmeden dönünce de Arşiv ana liste');
  // Akış: başka gün seçiliyken Akış'a basınca bugün
  await page.click('.tab:has-text("Akış")'); await page.waitForTimeout(300);
  const d2 = await page.$$('.day:not(.today)'); if (d2.length) await d2[0].click(); await page.waitForTimeout(200);
  await page.click('.tab:has-text("Akış")'); await page.waitForTimeout(300);
  ok(await page.evaluate(() => !!document.querySelector('.day.today.sel')), "Akış'a basınca bugün seçili");
  // Ekleme penceresi açıkken sekmeler basılmaz
  await page.click('.tab.add'); await page.waitForTimeout(400);
  ok(!!(await page.$('.sheet')), 'ekleme penceresi açık');
  await page.evaluate(() => { const b = [...document.querySelectorAll('.tab')].find((x) => x.textContent.includes('Arşiv')); b.click(); });
  await page.waitForTimeout(300);
  ok(!!(await page.$('.sheet')) && (await cur()).includes('Akış'), 'pencere açıkken sekme değişmez');
  const covered = await page.evaluate(() => { const b = [...document.querySelectorAll('.tab')].find((x) => x.textContent.includes('Arşiv')); const r = b.getBoundingClientRect(); const el = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !b.contains(el); });
  ok(covered, 'sekme çubuğu pencerenin altında kalır');
  errs.forEach((e) => console.log(e)); if (errs.length) fails++;
  console.log(fails ? 'FAILS ' + fails : 'ALL OK');
  await b.close(); process.exit(fails ? 1 : 0);
})();
