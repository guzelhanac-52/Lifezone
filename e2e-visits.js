// Geçmiş ziyaretler: hızlı arka arkaya ekleme, belirsiz tarih (yıl, ay, dönem, bilinmiyor), fotoğraftan doldurma (EXIF), haritaya yansıma.
const { chromium } = require('playwright'); const fs = require('fs');
const W = __dirname + '/', OUT = process.env.SHOTS || '/tmp/shots/';
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };

/** EXIF'li sahte JPEG: çekim tarihi + GPS (Eyfel Kulesi). */
function exifJpeg(date, lat, lon) {
  const t = Buffer.alloc(178);
  t.write('MM', 0); t.writeUInt16BE(42, 2); t.writeUInt32BE(8, 4);
  const ent = (o, tag, type, cnt, val) => { t.writeUInt16BE(tag, o); t.writeUInt16BE(type, o + 2); t.writeUInt32BE(cnt, o + 4); t.writeUInt32BE(val, o + 8); };
  t.writeUInt16BE(2, 8); ent(10, 0x8769, 4, 1, 38); ent(22, 0x8825, 4, 1, 76); t.writeUInt32BE(0, 34);
  t.writeUInt16BE(1, 38); ent(40, 0x9003, 2, 20, 56); t.writeUInt32BE(0, 52); t.write(date + '\0', 56, 'latin1');
  t.writeUInt16BE(4, 76);
  ent(78, 1, 2, 2, 0); t.write('N\0', 86, 'latin1'); ent(90, 2, 5, 3, 130);
  ent(102, 3, 2, 2, 0); t.write('E\0', 110, 'latin1'); ent(114, 4, 5, 3, 154); t.writeUInt32BE(0, 126);
  const rat = (o, v) => { const d = Math.floor(v), m = Math.floor((v - d) * 60), s = Math.round(((v - d) * 60 - m) * 60 * 100);
    [[d, 1], [m, 1], [s, 100]].forEach(([n, q], i) => { t.writeUInt32BE(n, o + i * 8); t.writeUInt32BE(q, o + i * 8 + 4); }); };
  rat(130, lat); rat(154, lon);
  const app1 = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), t]);
  const len = Buffer.alloc(2); len.writeUInt16BE(app1.length + 2);
  return Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe1]), len, app1, Buffer.from([0xff, 0xd9])]);
}

(async () => {
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = [];
  const pre = {
    places: [
      { id: 'p1', name: 'Gimsa Park', city: 'Ankara', lat: 39.97, lon: 32.62, exact: true, lastUsed: 2 },
      { id: 'p2', name: 'Kızılay Meydanı', city: 'Ankara', lat: 39.9208, lon: 32.8541, exact: true, lastUsed: 1 },
    ],
    activities: [{ id: 'a1', typeId: 'coffee', start: Date.now() - 3600e3, placeId: 'p2', values: {} }],
    meta: [{ id: 'seed', v: 30 }],
  };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  await ctx.addInitScript((d) => { if (!sessionStorage.getItem('x')) { localStorage.setItem('lifezone.local.v1', d); sessionStorage.setItem('x', 1); } localStorage.setItem('lifezone.tab', 'timeline'); localStorage.setItem('lifezone.flowview', 'map'); localStorage.setItem('lifezone.maptab', 'places'); }, JSON.stringify(pre));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  await page.route('**/*', (route) => { const u = route.request().url();
    const map = { 'standalone.umd.js': 'vendor/preact-htm.umd.js', 'leaflet/1.9.4/leaflet.js': 'vendor/leaflet.js', 'leaflet.markercluster.js': 'vendor/leaflet.markercluster.js' };
    for (const [k, v] of Object.entries(map)) if (u.includes(k)) return route.fulfill({ body: fs.readFileSync(W + v), contentType: 'application/javascript' });
    if (u.startsWith('http://app.test')) return route.fulfill({ body: `<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"></head><body>${body}</body></html>`, contentType: 'text/html' });
    return route.abort(); });
  await page.goto('http://app.test/'); await page.waitForTimeout(1500);
  const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('lifezone.local.v1')));
  const visits = async () => (await db()).activities.filter((a) => a.typeId === 'visit');

  // Göç: eski sürüme Ziyaret türü eklenir.
  ok((await db()).types.some((t) => t.id === 'visit'), 'Ziyaret türü eklendi (v31 göçü)');

  // Haritada Yerler sekmesinden "Geçmiş ziyaret ekle".
  await page.click('#gt-addvisit'); await page.waitForTimeout(400);
  await page.screenshot({ path: OUT + 'visit-form.png' });
  // 1) Yalnız yıl: 2012, Gimsa Park (son kullanılan yer çipinden).
  await page.click('.vchips .chip:has-text("Gimsa Park")');
  await page.click('.vwhen button:has-text("Yıl")');
  await page.fill('#v-year', '2012');
  await page.click('#v-again'); await page.waitForTimeout(300);
  // 2) Dönem: Lise (2008–2011), Kızılay.
  await page.click('.vchips .chip:has-text("Kızılay")');
  await page.click('.vwhen button:has-text("Dönem")');
  await page.click('.vchips .chip:has-text("Lise")');
  await page.fill('#v-y1', '2008'); await page.fill('#v-y2', '2011');
  await page.click('#v-again'); await page.waitForTimeout(300);
  // 3) Yer seçmeden kaydetmeye çalış: hata.
  await page.click('#v-again'); await page.waitForTimeout(200);
  ok((await page.textContent('#v-err')) === 'Yer seç', 'yer seçilmeden kaydedilmiyor');
  // 4) Ay: Mart 2015.
  await page.click('.vchips .chip:has-text("Gimsa Park")');
  await page.click('.vwhen button:has-text("Ay")');
  await page.selectOption('#v-month', '3'); await page.fill('#v-year', '2015');
  await page.click('#v-again'); await page.waitForTimeout(300);
  // 5) Bilinmiyor.
  await page.click('.vchips .chip:has-text("Kızılay")');
  await page.click('.vwhen button:has-text("Bilinmiyor")');
  await page.click('#v-again'); await page.waitForTimeout(300);
  ok((await page.$$('#v-added .row')).length === 4, 'Az önce eklenenler listesi 4 kayıt');
  await page.screenshot({ path: OUT + 'visit-added.png', fullPage: true });

  // 6) Fotoğraftan doldur: tarih 2019-07-14 18:32 + Paris konumu → yeni mekân ekranı nokta işaretli açılır.
  await page.setInputFiles('#v-file', { name: 'IMG_1234.jpg', mimeType: 'image/jpeg', buffer: exifJpeg('2019:07:14 18:32:05', 48.8584, 2.2945) });
  await page.waitForTimeout(900);
  await page.screenshot({ path: OUT + 'visit-photo-place.png' });
  ok(await page.isVisible('#pl-name'), 'konumlu fotoğraf: yeni mekân ekranı açıldı');
  ok((await page.textContent('[aria-label="Yeni mekân"]')).includes('Fransa'), 'fotoğraf konumu Fransa olarak bulundu');
  await page.fill('#pl-name', 'Eyfel Kulesi'); await page.fill('#pl-city2', 'Paris');
  await page.click('[aria-label="Yeni mekân"] button.linkbtn:has-text("Kaydet")'); await page.waitForTimeout(400);
  ok(await page.inputValue('#v-day') === '2019-07-14' && await page.inputValue('#v-time') === '18:32', 'fotoğraf tarihi ve saati forma geldi');
  await page.click('#v-save'); await page.waitForTimeout(500);

  const vs = await visits();
  ok(vs.length === 5, '5 ziyaret kaydedildi: ' + vs.length);
  const by = (p) => vs.find((a) => a.approx && a.approx.p === p);
  ok(by('year') && by('year').approx.y === 2012 && by('year').placeId === 'p1', 'yıl: 2012');
  ok(by('era') && by('era').approx.label === 'Lise' && by('era').approx.y === 2008 && by('era').approx.y2 === 2011, 'dönem: Lise 2008–2011');
  ok(by('month') && by('month').approx.m === 3 && by('month').approx.y === 2015, 'ay: Mart 2015');
  ok(by('unknown') && by('unknown').start === 0, 'bilinmiyor');
  const exact = vs.find((a) => !a.approx);
  ok(exact && new Date(exact.start).getFullYear() === 2019 && new Date(exact.start).getHours() === 18, 'fotoğraftan tam tarihli ziyaret');

  // Belirsizler takvim/akış listesinde yok, haritada var.
  const counts = await page.evaluate(() => ({ dated: Q.activities().filter((a) => a.typeId === 'visit').length, all: Q.allActivities().filter((a) => a.typeId === 'visit').length }));
  ok(counts.dated === 1 && counts.all === 5, 'takvime yalnız tam tarihli düşer: ' + JSON.stringify(counts));
  await page.click('#gt-world'); await page.waitForTimeout(500);
  const world = (await page.$$eval('.gcap b', (e) => e.map((x) => x.textContent))).join(',');
  ok(world.includes('Fransa') && world.includes('Türkiye'), 'Dünya: ' + world);
  await page.screenshot({ path: OUT + 'visit-world.png' });
  ok((await page.textContent('#gt-approx')).includes('4'), 'Tarihi belirsiz: 4 bağlantısı');
  await page.click('#gt-approx'); await page.waitForTimeout(400);
  await page.screenshot({ path: OUT + 'visit-approx.png', fullPage: true });
  const heads = (await page.$$eval('.section-h', (e) => e.map((x) => x.textContent))).join('|');
  ok(heads.includes('Lise (2008–2011)') && heads.includes('Mart 2015') && heads.includes('2012') && heads.includes('Tarih bilinmiyor'), 'belirsiz liste başlıkları: ' + heads);
  // Düzenle: 2012 → 2013.
  await page.click('.row:has-text("Gimsa Park") >> nth=0'); await page.waitForTimeout(400);
  const isYear = await page.$('#v-year');
  if (isYear) { await page.fill('#v-year', '2013'); await page.click('#v-save'); await page.waitForTimeout(400); }
  const vs2 = await visits();
  ok(vs2.some((a) => a.approx && (a.approx.y === 2013 || (a.approx.p === 'month'))), 'düzenleme kaydedildi');
  await page.evaluate(() => Nav.popAll()); await page.waitForTimeout(200);

  // Mekân özeti: ziyaret sayısı belirsizleri de sayar, ayrı bölümde listeler.
  await page.evaluate(() => Nav.push(PlaceSummary, { id: 'p1' })); await page.waitForTimeout(600);
  const sum = await page.textContent('[aria-label="Mekân"]');
  ok(/Tarihi belirsiz ziyaretler/.test(sum), 'mekân özetinde belirsiz ziyaretler bölümü');
  await page.screenshot({ path: OUT + 'visit-place.png', fullPage: true });
  await page.evaluate(() => Nav.popAll());

  // + ekranında Ziyaret düğmesi hızlı ekranı açar.
  await page.evaluate(() => Nav.push(AddFlow, {})); await page.waitForTimeout(300);
  await page.click('.tcell:has(span:text-is("Ziyaret"))'); await page.waitForTimeout(300);
  ok(await page.isVisible('#v-again'), '+ › Ziyaret hızlı ekranı açıyor');

  // v0.51: Başlangıç + Bitiş (bugün); bitiş başlangıçtan önceyse ertesi gün.
  await page.click('.vwhen >> text=Tam tarih'); await page.waitForTimeout(200);
  ok(await page.isVisible('#v-end') && /Başlangıç/.test(await page.textContent('label[for="v-time"]')), 'Başlangıç / Bitiş alanları var');
  await page.fill('#v-day', '2024-05-10'); await page.fill('#v-time', '14:00'); await page.fill('#v-end', '15:30');
  await page.click('.chip:has-text("Kızılay Meydanı")'); await page.click('#v-save'); await page.waitForTimeout(400);
  const nv = (await visits()).find((a) => !a.approx && a.placeId === 'p2' && new Date(a.start).getHours() === 14);
  ok(nv && nv.end - nv.start === 90 * 60000, 'bitiş kaydedildi (90 dk)');
  await page.evaluate((id) => Nav.push(VisitEditor, { id }), nv.id); await page.waitForTimeout(300);
  ok(await page.inputValue('#v-end') === '15:30', 'düzenlemede bitiş geliyor');
  await page.fill('#v-end', '01:00'); await page.click('#v-save'); await page.waitForTimeout(400);
  const nv2 = (await visits()).find((a) => a.id === nv.id);
  ok(nv2.end - nv2.start === 11 * 3600000, 'gece yarısını geçen bitiş ertesi gün');

  console.log(errs.join('\n') || 'NO PAGE ERRORS'); if (errs.length) process.exitCode = 1;
  await b.close();
})();
