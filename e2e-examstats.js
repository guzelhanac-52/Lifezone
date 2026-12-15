const { chromium } = require('playwright'); const fs = require('fs');
// v0.82 (Ahmet): Arşiv › Sınav istatistikleri
const archOpen = async (page, t) => { for (let i = 0; i < 3 && await page.isVisible('#arch-back'); i++) { await page.click('#arch-back'); await page.waitForTimeout(120); }
  await page.click(`.archlist .row:has(.title:has-text("${t}"))`); };
(async () => {
  const W = __dirname + '/', S = (process.env.SHOTS || '/tmp/shots/');
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = [];
  const now = Date.now(), D = 86400e3, acts = [];
  const E = [['KPSS', 900, { resState: 'Bekleniyor' }, 0], ['kpss ', 400, { score: 78.5, rank: 1200, correct: 90, wrong: 20, blank: 10, pass: 'Geçti' }, 0], ['KPSS', 730, { score: 70.2, rank: 5000, correct: 80, wrong: 24 }, 300],
    ['YDS', 500, { score: 65, pass: 'Geçti' }, 250], ['Ehliyet', 1500, { pass: 'Kaldı' }, 0]];
  E.forEach(([n, ago, v, cost], i) => { const t = now - (ago + 3) * D + (i === 0 ? 900 * D - 10 * D : 0);
    acts.push({ id: 'e' + i, typeId: 'exam', start: t, end: t + 120 * 60e3, placeId: 'p1', values: { name: n, inst: 'ÖSYM', ...v }, ...(cost ? { cost: { amount: cost, income: false, category: 'Eğitim' } } : {}) }); });
  const oldType = { id: 'exam', name: 'Sınav', emoji: '✏️', color: '#ca8a04', mode: 'activity', usesCost: true, usesPlace: true, durationInput: true,
    fields: [{ id: 'name', name: 'Ad', kind: 'text' }, { id: 'inst', name: 'Sınavı Düzenleyen Kurum', kind: 'text', suggest: ['ÖSYM'] }, { id: 'reqInst', name: 'Sınav Talep Eden Kurum', kind: 'text', suggest: [] },
      { id: 'score', name: 'Sonuç puanı', kind: 'number' }, { id: 'rank', name: 'Sonuç sıralama', kind: 'number' }, { id: 'myx', name: 'Benim alanım', kind: 'text' }] };
  const pre = { items: [], activities: acts, types: [oldType], meta: [{ id: 'prefs', homeId: 'ph' }, { id: 'seed', v: 83 }], places: [{ id: 'p1', name: 'Ankara Üniversitesi', lat: 39.93, lon: 32.85 }, { id: 'ph', name: 'Evim', lat: 39.9, lon: 32.8 }] };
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
  const fids = await page.evaluate(() => Store.get('types', 'exam').fields.map((f) => f.id).join(','));
  ok(fids === 'name,inst,reqInst,resState,score,rank,correct,wrong,blank,pass,myx', 'göç: alanlar ' + fids);
  await page.click('.tab:has-text("Arşiv")'); await archOpen(page, 'Sınav'); await page.waitForTimeout(300);
  const tx = (s) => page.evaluate((s) => { const e = document.querySelector(s); return e ? e.textContent.replace(/\s+/g, ' ').trim() : null; }, s);
  const st = await tx('#ex-stats');
  ok(/Toplam sınav\s*5/.test(st), 'toplam 5'); ok(/Farklı sınav\s*3/.test(st), 'farklı sınav 3 (KPSS birleşti)');
  ok(/KPSS/.test(await tx('#ex-last')) && /13 gün önce/.test(await tx('#ex-last')), 'son sınav: ' + await tx('#ex-last'));
  ok(/550/.test(st), 'sınav ücreti 550');
  ok(/KPSS/.test(await tx('#ex-pending')), 'sonuç bekleniyor: ' + await tx('#ex-pending'));
  ok(/Geçtim\s*2\s*Kaldım\s*1\s*Başarı oranı\s*%67/.test(await tx('#ex-pass')), 'geçti/kaldı: ' + await tx('#ex-pass'));
  const k = await tx('#ex-cards .exam-card');
  ok(/KPSS\s*3 kez girdim/.test(k) && /En iyi puan: 78,5/.test(k), 'KPSS kartı: ' + k.slice(0, 60));
  ok(/85/.test(k) && /74/.test(k), 'net hesaplandı (90−20/4=85, 80−24/4=74)');
  ok(/✅/.test(k) && /Bekleniyor/.test(k), 'durum ve bekleniyor kartta');
  ok(await page.locator('#ex-cards .exam-card').first().locator('.exam-line svg').count() === 1, 'puan değişim grafiği');
  const ar = await page.evaluate(() => document.querySelector('#ex-count svg').getAttribute('aria-label')); ok(/Yıllara göre/.test(ar), 'yıllık sayı grafiği: ' + ar);
  await page.click('#ex-units .chip:has-text("Aylık")'); await page.waitForTimeout(150); ok(await page.locator('#ex-count svg').count() === 1, 'aylık grafik');
  await page.click('#ex-what .chip:has-text("Ücret")'); await page.waitForTimeout(150); ok(await page.locator('#ex-count svg').count() === 1, 'ücret grafiği');
  ok(await page.locator('.evstats.ev-exam').count() === 1 && await page.locator('#exam-table').count() === 1, 'eski sınav istatistiği + sonuç tablosu duruyor');
  ok(/Sınavı düzenleyen kurum/.test(await tx('.evstats.ev-exam')), 'kurum dağılımı duruyor');
  ok(await page.locator('text=/Tüm .*verilerimi göster/').count() > 0, 'Tüm sınav verilerimi göster düğmesi');
  await page.evaluate(() => { document.querySelectorAll('*').forEach((e) => { if (e.scrollTop) e.scrollTop = 0; }); }); await page.waitForTimeout(100); await page.screenshot({ path: S + 'ex-v082-1.png' });
  await page.locator('#ex-cards').scrollIntoViewIfNeeded(); await page.screenshot({ path: S + 'ex-v082-2.png' });
  // Bekleyen sınava dokun: form açılır, sonuç alanları gizli; Açıklandı seçince görünür.
  await page.click('#ex-pending .row'); await page.waitForTimeout(300);
  const has = (t) => page.locator(`.sheet:last-of-type :text-is("${t}")`).count();
  ok(await has('Sonuç durumu') > 0 && await has('Doğru') === 0, 'bekleniyorken sonuç alanları gizli');
  await page.click('.sheet:last-of-type button:text-is("Açıklandı")'); await page.waitForTimeout(150);
  ok(await has('Doğru') > 0 && await has('Yanlış') > 0 && await has('Boş') > 0 && await has('Geçti / kaldı') > 0 && await has('Sonuç puanı') > 0, 'açıklandı: sonuç alanları görünür');
  await page.screenshot({ path: S + 'ex-v082-form.png' });
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); await b.close();
})();
