const { chromium } = require('playwright'); const fs = require('fs');
const archOpen = async (page, t) => { // v0.59: Arşiv liste; gerekiyorsa geri dön, Sağlık alt bölümleri Sağlık'ın içinde
  for (let i = 0; i < 3 && await page.isVisible('#arch-back'); i++) { await page.click('#arch-back'); await page.waitForTimeout(120); }
  if (['Boy-kilo', 'Tahliller', 'Görüntüleme', 'Tedavi', 'İlaçlar', 'Raporlar', 'Aşılar', 'Alerjiler'].some((h) => t.startsWith(h))) { await page.click('.archlist .row[data-sec="saglik"]'); await page.waitForTimeout(150); }
  await page.click(`.archlist .row:has(.title:has-text("${t}"))`); };
// v0.33: Arşiv › Cinsel › Eşimin adet döngüsü (renkli takvim, istatistik, tahmin kaydırma) + cinsel aktivitede otomatik Gebelik riski.
const fillDT = async (pg, sel, v) => { await pg.fill(sel + '-d', v.slice(0, 10)); await pg.fill(sel + '-t', v.slice(11, 16)); };
const p2 = (n) => String(n).padStart(2, '0');
const key = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const dayOff = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const W = __dirname + '/', S = (process.env.SHOTS || '/tmp/shots/');
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = [];
  const cyc = [[-70, -66], [-41, -37], [-12, -8]].map(([s, e], i) => ({ id: 'c' + i, start: key(dayOff(s)), end: key(dayOff(e)) }));
  const acts = [{ id: 'x1', typeId: 'intimacy', start: dayOff(-20).getTime(), end: dayOff(-20).getTime() + 20 * 60e3, values: { protection: 'Var' } }];
  const pre = { activities: acts, cycles: cyc, meta: [{ id: 'seed', v: 37 }],
    types: [{ id: 'sleep', name: 'Uyku', emoji: '😴', mode: 'activity', usesDuration: true, durationInput: true, fields: [], order: 0 }, { id: 'intimacy', name: 'Cinsel aktivite', emoji: '❤️', color: '#db2777', mode: 'activity', usesDuration: true, durationInput: true, defaultDur: 30, quick: [10, 20, 30], fields: [{ id: 'protection', name: 'Korunma', kind: 'choice', options: ['Var', 'Yok'] }], order: 1 }] };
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
  // Akış: adet hiçbir yerde görünmez.
  ok(!(await page.innerText('#app')).includes('Adet'), 'Akışta adet yok');
  // + › Cinsel: risk otomatik (döngü 29 gün → sonraki adet +17, yumurtlama +3 → bugün Yüksek).
  await page.click('button[aria-label="Aktivite ekle"]'); await page.click('.tcell:has-text("Cinsel")'); await page.waitForTimeout(200);
  const rv = async () => (await page.textContent('#risk-val')).trim();
  ok(!(await page.$('#f-pregRisk')), 'risk seçme kutusu yok');
  ok(await page.isVisible('#act-place'), 'cinsel aktivitede mekân alanı');
  const r0 = await rv(); ok(r0 === 'Yüksek', 'bugün risk otomatik: ' + r0);
  await page.screenshot({ path: S + 'cyc1-form.png' });
  await fillDT(page, '#act-start', key(dayOff(-3)) + 'T10:00'); await page.waitForTimeout(150);
  const r1 = await rv(); ok(r1 === 'Orta', '3 gün önce risk: ' + r1);
  await fillDT(page, '#act-start', key(dayOff(2)) + 'T10:00'); await page.waitForTimeout(150);
  const r2 = await rv(); ok(r2 === 'Çok yüksek', '2 gün sonra risk: ' + r2);
  await fillDT(page, '#act-start', key(dayOff(-10)) + 'T10:00'); await page.waitForTimeout(150);
  const r3 = await rv(); ok(r3 === 'Düşük', 'adet günü risk: ' + r3);
  await fillDT(page, '#act-start', key(dayOff(-2)) + 'T10:00'); await page.waitForTimeout(150);
  await page.selectOption('#f-protection', 'Yok');
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(250);
  // Arşiv › Cinsel › Eşimin adet döngüsü
  await page.click('.tab:has-text("Arşiv")'); await archOpen(page, "Cinsel"); await page.waitForTimeout(300);
  ok(await page.isVisible('#cyc-open'), 'Cinsel bölümünde döngü girişi');
  ok(await page.isVisible('#risk-tiles'), 'riskli gün sayacı');
  await page.click('#arch-back'); await page.waitForTimeout(150); ok(await page.isVisible('.archlist .row[data-sec="saglik"]'), 'Arşivde Sağlık grubu'); await archOpen(page, "Cinsel"); await page.waitForTimeout(200);
  await page.screenshot({ path: S + 'cyc2-intimacy.png' });
  await page.click('#cyc-open'); await page.waitForTimeout(300);
  const st = await page.textContent('#cyc-stats');
  ok(st.includes('29 gün') && st.includes('5 gün'), 'istatistik ort. döngü 29, süre 5');
  const other = dayOff(-10).getMonth() !== new Date().getMonth();
  if (other) { await page.click('#cyc-cal button[aria-label="Önceki ay"]'); await page.waitForTimeout(100); }
  ok((await page.$$('#cyc-cal .day.real')).length >= 4, 'adet günleri kırmızı');
  await page.screenshot({ path: S + 'cyc3b-prev.png' });
  if (other) { await page.click('#cyc-cal button[aria-label="Sonraki ay"]'); await page.waitForTimeout(100); }
  ok((await page.$$('#cyc-cal .day.r5')).length + (await page.$$('#cyc-cal .day.r4')).length >= 1, 'riskli günler renkli');
  ok((await page.$$('#cyc-hist .row')).length === 3, 'geçmiş 3 adet');
  await page.screenshot({ path: S + 'cyc3-screen.png' });
  const goTo = async (k, dir) => { for (let i = 0; i < 4 && !(await page.$(`#cyc-cal [data-k="${k}"]`)); i++) { await page.click(`#cyc-cal button[aria-label="${dir}"]`); await page.waitForTimeout(80); } await page.click(`#cyc-cal [data-k="${k}"]`); await page.waitForTimeout(120); };
  // Tahmini kaydır (düzensizlik): +20
  await goTo(key(dayOff(20)), 'Sonraki ay'); await page.click('#cyc-next'); await page.waitForTimeout(150);
  ok(await page.isVisible('#cyc-reset'), 'elle kaydırılmış tahmin + Sıfırla');
  await page.screenshot({ path: S + 'cyc4-moved.png' });
  await page.click('#cyc-reset'); await page.waitForTimeout(150);
  ok(!(await page.isVisible('#cyc-reset')), 'sıfırlandı');
  // Yeni adet: dün başladı, bugün bitti.
  await goTo(key(dayOff(-1)), 'Önceki ay'); await page.click('#cyc-start'); await page.waitForTimeout(150);
  await goTo(key(dayOff(0)), 'Sonraki ay'); await page.click('#cyc-end'); await page.waitForTimeout(150);
  ok((await page.$$('#cyc-hist .row')).length === 4, 'geçmiş 4 adet');
  ok((await page.textContent('#cyc-hist')).includes('2 gün sürdü'), 'yeni adet 2 gün');
  await page.screenshot({ path: S + 'cyc5-added.png' });
  await goTo(key(dayOff(-1)), 'Önceki ay'); await page.click('#cyc-del'); await page.waitForTimeout(150);
  ok((await page.$$('#cyc-hist .row')).length === 3, 'silindi');
  // + Adet ekle: başlangıç ve bitiş tarihi
  await page.click('#cyc-add'); await page.waitForTimeout(150);
  await page.fill('#per-start', key(dayOff(-100))); await page.fill('#per-end', key(dayOff(-97))); await page.waitForTimeout(100);
  ok((await page.textContent('#per-len')).includes('4 gün'), 'süre 4 gün');
  await page.click('#per-save'); await page.waitForTimeout(150);
  ok((await page.$$('#cyc-hist .row')).length === 4, 'tarihle eklendi');
  await page.click('#cyc-hist .row >> nth=-1'); await page.waitForTimeout(150);
  await page.fill('#per-end', key(dayOff(-99))); await page.click('#per-save'); await page.waitForTimeout(150);
  ok((await page.textContent('#cyc-hist')).includes('2 gün sürdü'), 'bitiş düzenlendi');
  await page.click('#cyc-hist .row >> nth=-1'); await page.waitForTimeout(150);
  await page.click('#per-del'); await page.waitForTimeout(150); await page.click('button:has-text("Sil") >> nth=-1'); await page.waitForTimeout(150);
  ok((await page.$$('#cyc-hist .row')).length === 3, 'tarihli kayıt silindi');
  // Varsayılan döngü ayarı
  await page.fill('#cyc-len', '30'); await page.waitForTimeout(100);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('lifezone.local.v1')));
  ok((saved.meta || []).some((m) => m.id === 'cycle' && m.len === 30), 'varsayılan döngü kaydedildi');
  const it = (saved.types || []).find((t) => t.id === 'intimacy');
  ok(it.atHome && !it.fields.some((f) => f.id === 'pregRisk'), 'göç: mekân (Ev) açık, risk seçimi yok');
  // Akış'a geri: adet yok.
  await page.click('.sheet >> nth=-1 >> button:has-text("Geri")'); await page.waitForTimeout(100);
  await page.click('.tab:has-text("Akış")'); await page.waitForTimeout(2800); // bildirim (toast) kaybolsun
  await page.screenshot({ path: S + 'cyc6-feed.png' });
  ok(!(await page.innerText('#app')).includes('Adet'), 'Akışta hâlâ adet yok');
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); console.log(fails ? fails + ' FAIL' : 'ALL OK'); await b.close();
})();
