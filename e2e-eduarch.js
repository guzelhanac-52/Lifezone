const { chromium } = require('playwright'); const fs = require('fs');
// v0.81 (Ahmet): Arşiv › Eğitim: eğitim hayatım (okul/dershane/dil kursu), kurslar, sertifikalar, grafik; Eğitim Türü alanı ve göçü
const archOpen = async (page, t) => { for (let i = 0; i < 3 && await page.isVisible('#arch-back'); i++) { await page.click('#arch-back'); await page.waitForTimeout(120); }
  await page.click(`.archlist .row:has(.title:has-text("${t}"))`); };
(async () => {
  const W = __dirname + '/', S = (process.env.SHOTS || '/tmp/shots/');
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = [];
  const now = Date.now(), D = 86400e3, acts = [];
  // eski kayıtlar (Eğitim Türü yok): 'Excel' 3 ders (biri ücretli), 'Hasta güvenliği' sertifikalı 2 ders, 1 yıl önce
  [[2, 'Excel', 60, 500], [9, 'excel ', 90, 0], [16, 'Excel', 60, 0], [400, 'Hasta güvenliği', 120, 0], [401, 'Hasta güvenliği', 120, 0]].forEach(([d, n, len, cost], i) => { const t = now - d * D;
    acts.push({ id: 'e' + i, typeId: 'education', start: t, end: t + len * 60e3, values: { name: n, inst: n.trim() === 'Excel' ? 'BTK Akademi' : 'Sağlık Bakanlığı', mode: n.trim() === 'Excel' ? 'Online' : 'Yüz Yüze', platform: n.trim() === 'Excel' ? 'BTK Akademi' : undefined, cert: n.startsWith('Hasta') ? 'Sertifikalı' : 'Sertifikasız' }, ...(cost ? { cost: { amount: cost, income: false, category: 'Eğitim' } } : {}) }); });
  const pre = { items: [], activities: acts, meta: [{ id: 'seed', v: 82 }, { id: 'prefs', homeId: 'ph' }], places: [{ id: 'ph', name: 'Evim', lat: 39.9, lon: 32.8 }],
    schools: [{ id: 's1', level: 'Lise', name: 'Atatürk Lisesi', city: 'Ankara', from: 2011, to: 2015, status: 'done', dept: 'Sayısal' }, { id: 's2', level: 'İlkokul', name: 'Cumhuriyet İlkokulu', city: 'Ankara', from: 2003, to: 2008, status: 'done' }] };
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
  const tx = (s) => page.evaluate((s) => { const e = document.querySelector(s); return e ? e.textContent.replace(/\s+/g, ' ').trim() : null; }, s);
  const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('lifezone.local.v1')));
  let d = await db();
  ok(d.activities.filter((a) => a.typeId === 'education').every((a) => a.values.kind === 'Kurs'), 'göç: eski eğitim kayıtları Kurs');
  ok((d.types.find((t) => t.id === 'education').fields || []).some((f) => f.id === 'kind'), 'göç: Eğitim Türü alanı');
  await page.click('.tab:has-text("Arşiv")'); await archOpen(page, 'Eğitim'); await page.waitForTimeout(300);
  const h = await tx('#sch-list');
  ok(/^2003–2008.*İlkokul.*2011–2015.*Lise · Atatürk Lisesi.*Sayısal.*Mezun oldum/.test(h), 'eğitim hayatım sıralı: ' + h.slice(0, 120));
  ok(/9 yıl okul/.test(await tx('#sch-hist .section-h')), 'okul yılı toplamı');
  // dershane ekle (KPSS)
  await page.click('#sch-add'); await page.waitForTimeout(200);
  await page.click('#sch-level .chip:has-text("Dershane")'); await page.fill('#sch-name', 'Yediiklim'); await page.fill('#sch-city', 'Ankara'); await page.fill('#sch-prep', 'KPSS');
  await page.fill('#sch-from', '2020'); await page.fill('#sch-to', '2021');
  ok(await page.locator('#sch-grade').count() === 0 && await page.locator('#sch-dept').count() === 0, 'dershanede not/bölüm yok');
  await page.screenshot({ path: S + 'edu-v081-dershane.png' });
  await page.click('#sch-save'); await page.waitForTimeout(200);
  // dil kursu ekle, devam ediyor, sertifika var
  await page.click('#sch-add'); await page.waitForTimeout(200);
  await page.click('#sch-level .chip:has-text("Dil kursu")'); await page.fill('#sch-name', 'Wall Street English'); await page.fill('#sch-lang', 'İngilizce'); await page.selectOption('#sch-langLevel', 'B1');
  await page.fill('#sch-from', '2019'); await page.click('#sch-status button:has-text("Devam ediyor")'); ok(await page.locator('#sch-to').count() === 0, 'devam ediyorda bitiş yılı yok');
  await page.click('#sch-cert button:has-text("Var")'); await page.click('#sch-save'); await page.waitForTimeout(200);
  d = await db(); const ds = d.schools.find((s) => s.level === 'Dershane'), dk = d.schools.find((s) => s.level === 'Dil kursu');
  ok(ds && ds.prep === 'KPSS' && ds.from === 2020 && ds.to === 2021, 'dershane kaydı: ' + JSON.stringify(ds));
  ok(dk && dk.to === null && dk.status === 'ongoing' && dk.langLevel === 'B1' && dk.cert === 'Var', 'dil kursu kaydı');
  const h2 = await tx('#sch-list'); ok(/2019–….*Dil kursu.*İngilizce B1.*Devam ediyor.*2020–2021.*Dershane · Yediiklim.*KPSS hazırlık/.test(h2), 'liste: ' + h2.slice(80, 260));
  ok(d.activities.length === acts.length, 'okul kaydı Akış\'a düşmedi (aktivite eklenmedi)');
  await page.evaluate(() => { document.querySelectorAll('*').forEach((e) => { if (e.scrollTop) e.scrollTop = 0; }); }); await page.waitForTimeout(100); await page.screenshot({ path: S + 'edu-v081-1.png' });
  // kurs istatistikleri
  const st = await tx('#edu-stats');
  ok(/Farklı eğitim\s*2/.test(st) && /Toplam ders\s*5/.test(st) && /Toplam süre\s*7 sa 30 dk/.test(st), 'kutular: ' + st.slice(0, 120));
  ok(/Sertifika\s*2/.test(st), 'sertifika sayısı (kurs + dil kursu)');
  const cs = await tx('#edu-courses'); ok(/Excel.*Kurs · BTK Akademi · Online.*3 ders.*500.*Devam ediyor.*Hasta güvenliği.*2 ders.*Bitti/.test(cs), 'eğitimlerim: ' + cs);
  const ce = await tx('#edu-certs'); ok(/Hasta güvenliği.*Wall Street English/.test(ce), 'sertifikalarım: ' + ce);
  await page.locator('#edu-courses').scrollIntoViewIfNeeded(); await page.screenshot({ path: S + 'edu-v081-2.png' });
  let ar = await page.evaluate(() => document.querySelector('#edu-chart svg').getAttribute('aria-label')); ok(/ders saati/.test(ar), 'grafik: ' + ar);
  for (const u of ['Haftalık', 'Yıllık']) { await page.click(`#edu-units .chip:has-text("${u}")`); await page.waitForTimeout(100); ok(await page.locator('#edu-chart svg').count() === 1, u + ' grafik'); }
  await page.click('#edu-what .chip:has-text("Ders sayısı")'); await page.waitForTimeout(100); ar = await page.evaluate(() => document.querySelector('#edu-chart svg').getAttribute('aria-label')); ok(/ders sayısı/.test(ar), 'ders sayısı grafiği');
  await page.locator('#edu-chart').scrollIntoViewIfNeeded(); await page.screenshot({ path: S + 'edu-v081-3.png' });
  ok(await page.locator('.evstats.ev-education').count() === 1, 'eski eğitim istatistiği duruyor');
  ok(await page.locator('text=/Tüm .*verilerimi göster/').count() > 0, 'Tüm verilerimi göster duruyor');
  await page.click('#edu-courses .edu-course >> nth=0'); await page.waitForTimeout(200);
  ok(await page.locator('#edu-c-lessons .row').count() === 3, 'eğitime dokununca 3 ders'); await page.click('.sheet >> nth=-1 >> text=Geri'); await page.waitForTimeout(200);
  // düzenle + sil
  await page.click('#sch-list .sch-row[data-lv="İlkokul"]'); await page.waitForTimeout(200); await page.fill('#sch-city', 'Konya'); await page.click('#sch-save'); await page.waitForTimeout(200);
  ok(/Cumhuriyet İlkokulu.*Konya/.test(await tx('#sch-list')), 'düzenleme');
  await page.click('#sch-list .sch-row[data-lv="Dershane"]'); await page.waitForTimeout(200); await page.click('#sch-del'); await page.waitForTimeout(150);
  await page.click('.confirm .btn.danger, .dialog .btn.danger, button:has-text("Sil") >> nth=-1'); await page.waitForTimeout(200);
  ok(!(await db()).schools.some((s) => s.level === 'Dershane'), 'silme');
  // yeni eğitim kaydında Eğitim Türü varsayılan Kurs
  await page.click('button[aria-label="Aktivite ekle"]'); await page.click('.tcell:has(span:text-is("Eğitim"))'); await page.waitForTimeout(200);
  ok(await page.inputValue('#f-kind') === 'Kurs', 'yeni kayıtta Eğitim Türü Kurs');
  await page.selectOption('#f-kind', 'Dil kursu'); await page.fill('#f-name', 'Almanca A1');
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(300);
  ok((await db()).activities.some((a) => a.values && a.values.name === 'Almanca A1' && a.values.kind === 'Dil kursu'), 'Dil kursu türüyle kaydedildi');
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); await b.close();
})();
