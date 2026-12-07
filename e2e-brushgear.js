const { chromium } = require('playwright'); const fs = require('fs');
const archOpen = async (page, t) => { // v0.59: Arşiv liste; gerekiyorsa geri dön, Sağlık alt bölümleri Sağlık'ın içinde
  for (let i = 0; i < 3 && await page.isVisible('#arch-back'); i++) { await page.click('#arch-back'); await page.waitForTimeout(120); }
  if (['Boy-kilo', 'Tahliller', 'Görüntüleme', 'Tedavi', 'İlaçlar', 'Raporlar', 'Aşılar', 'Alerjiler'].some((h) => t.startsWith(h))) { await page.click('.archlist .row[data-sec="saglik"]'); await page.waitForTimeout(150); }
  await page.click(`.archlist .row:has(.title:has-text("${t}"))`); };
// Başlangıç/bitiş: gün ve saat ayrı kutular (v0.29).
const fillDT = async (pg, sel, v) => { await pg.fill(sel + '-d', v.slice(0, 10)); await pg.fill(sel + '-t', v.slice(11, 16)); };
(async () => {
  const W = __dirname + '/', S = (process.env.SHOTS || '/tmp/shots/');
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = [];
  let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const now = Date.now(), D = 86400e3, acts = [], days = [];
  for (let i = 1; i < 70; i++) {
    const day = new Date(now - i * D); day.setHours(0, 0, 0, 0); const t = day.getTime();
    let n = 0;
    if (rnd() < 0.85) { const st = t + (7 + rnd()) * 3600e3; acts.push({ id: 'm' + i, typeId: 'brush', start: st, end: st + (1 + Math.floor(rnd() * 3)) * 60e3, values: {} }); n++; }
    if (rnd() < 0.7) { const st = t + (22.5 + rnd()) * 3600e3; acts.push({ id: 'e' + i, typeId: 'brush', start: st, end: st + (1 + Math.floor(rnd() * 4)) * 60e3, values: {} }); n++; }
    if (n) days.push({ id: `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`, counts: { teeth: n } });
  }
  acts[0].values = { brush: 'tb1', head: 'hd1' };
  const items = [{ id: 'tb1', typeId: 'i_toothbrush', title: 'Oral-B Pro 3', status: 'active', startedAt: now - 200 * D, values: { brand: 'Oral-B', kind: 'Manuel' }, createdAt: now - 200 * D },
    { id: 'hd1', typeId: 'i_brushhead', title: 'CrossAction', status: 'active', startedAt: now - 40 * D, values: {}, createdAt: now - 40 * D }];
  const pre = { activities: acts, days, items, meta: [{ id: 'seed', v: 4 }],
    types: [{ id: 'sleep', name: 'Uyku', emoji: '😴', mode: 'activity', usesDuration: true, durationInput: true, fields: [], order: 0 }, { id: 'shower', name: 'Duş', emoji: '🚿', mode: 'activity', usesDuration: true, fields: [], order: 1 }],
    habits: [{ id: 'teeth', name: 'Diş fırçalama', emoji: '🪥', color: '#0891b2', target: 2, order: 0 }] };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await ctx.addInitScript((d) => { if (!sessionStorage.getItem('x')) { localStorage.setItem('lifezone.local.v1', d); sessionStorage.setItem('x', 1); } localStorage.setItem('lifezone.tab', 'timeline'); }, JSON.stringify(pre));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  await page.route('**/*', (route) => { const u = route.request().url();
    const map = { 'standalone.umd.js': 'vendor/preact-htm.umd.js', 'leaflet/1.9.4/leaflet.js': 'vendor/leaflet.js', 'leaflet.markercluster.js': 'vendor/leaflet.markercluster.js' };
    for (const [k, v] of Object.entries(map)) if (u.includes(k)) return route.fulfill({ body: fs.readFileSync(W + v), contentType: 'application/javascript' });
    if (u.startsWith('http://app.test')) return route.fulfill({ body: `<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"></head><body>${body}</body></html>`, contentType: 'text/html' });
    return route.abort(); });
  // v0.64: Arşiv › Diş fırçalama: fırçalama saatleri grafiği, fırça istatistikleri, kullanımı sonlandır (neden + tarih), düzenle/sil duruyor.
  let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
  await page.goto('http://app.test/'); await page.waitForTimeout(900);
  await page.click('.tab:has-text("Arşiv")'); await archOpen(page, 'Diş'); await page.waitForTimeout(300);
  ok(await page.isVisible('#br-sched'), 'Fırçalama saatleri grafiği var');
  const dots = await page.locator('#br-sched circle.bar').count(); console.log('nokta:', dots);
  ok(dots > 0, 'grafikte fırçalama noktaları');
  await page.click('#br-sch-units .chip:has-text("Haftalık")'); await page.waitForTimeout(150);
  ok(await page.isVisible('#br-sched text:has-text("Pzt")'), 'haftalık görünüm');
  await page.click('#br-sched rect >> nth=0'); await page.waitForTimeout(100);
  console.log('seçili gün:', await page.textContent('#br-sched .chart-h'));
  await page.click('#br-sch-units .chip:has-text("Aylık")');
  ok(await page.isVisible('#br-ticks') && await page.locator('#br-ticks .tk.ok, #br-ticks .tk.half, #br-ticks .tk.miss').count() > 0, 'v0.64.1: tikli takvim');
  ok(await page.isVisible('.chart-h:has-text("günde kaç dakika")'), 'v0.64.1: günde kaç dakika grafiği');
  await page.click('#br-min-units .chip:has-text("Yıllık")'); await page.waitForTimeout(120); ok(await page.isVisible('.chart-h:has-text("aylık ortalama")'), 'v0.65.1: günde kaç dakika Yıllık');
  await page.locator('#br-min-units').scrollIntoViewIfNeeded(); await page.screenshot({ path: S + 'brm-yearly.png' }); await page.click('#br-min-units .chip:has-text("Aylık")');
  ok(await page.isVisible('.section-h:has-text("Günün hangi saatinde")'), 'eski "Günün hangi saatinde" duruyor');
  ok(await page.isVisible('#br-gear'), 'Fırça istatistikleri');
  ok((await page.textContent('#br-gear')).includes('Fırça') && (await page.textContent('#br-gear')).includes('Başlık'), 'fırça/başlık sayısı');
  ok(await page.isVisible('#all-recs'), 'Tüm verilerimi göster düğmesi duruyor');
  await page.setViewportSize({ width: 390, height: 3600 }); await page.waitForTimeout(200);
  await page.screenshot({ path: S + 'bg1-section.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  // Fırçaya dokun → sonlandır
  await page.click('button.row:has-text("Fırça: Oral-B Pro 3")'); await page.waitForTimeout(200);
  ok(await page.isVisible('.linkbtn:has-text("Düzenle")') && await page.isVisible('.btn.danger:has-text("Arşivden sil")'), 'Düzenle ve Sil duruyor');
  await page.click('#item-end'); await page.waitForTimeout(200);
  await page.screenshot({ path: S + 'bg2-end.png' });
  await page.click('#end-why .chip:has-text("Kırıldı")');
  const d = new Date(Date.now() - 2 * D); const p = (n) => String(n).padStart(2, '0');
  await page.fill('#end-date', `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`);
  await page.click('.btn.primary:has-text("Sonlandır")'); await page.waitForTimeout(250);
  const it = await page.evaluate(() => JSON.parse(localStorage.getItem('lifezone.local.v1')).items.find((x) => x.id === 'tb1'));
  ok(it.status === 'done' && it.endReason === 'Kırıldı' && Math.abs(it.finishedAt - (Date.now() - 2 * 86400e3)) < 86400e3, 'sonlandı: Bitti, neden Kırıldı, 2 gün önce');
  ok((await page.textContent('#item-why')) === 'Kırıldı', 'ayrıntıda Neden: Kırıldı');
  ok((await page.textContent('#item-end')).includes('değiştir'), 'bitmişte neden/gün değiştirme düğmesi');
  await page.screenshot({ path: S + 'bg3-detail.png' });
  await page.click('.sheet >> nth=-1 >> button[aria-label="Kapat"], .sheet >> nth=-1 >> .linkbtn:has-text("Kapat")').catch(() => {});
  await page.goto('http://app.test/'); await page.waitForTimeout(900);
  await page.click('.tab:has-text("Arşiv")'); await archOpen(page, 'Diş'); await page.waitForTimeout(300);
  const st = await page.textContent('body');
  ok(st.includes('Neden bıraktım?') && st.includes('Kırıldı'), 'istatistikte neden bıraktım');
  ok(/Oral-B Pro 3[\s\S]*kullanıldı · Kırıldı/.test(st), 'eskilerde "… kullanıldı · Kırıldı"');
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); if (errs.length) fails++;
  console.log(fails ? fails + ' FAIL' : 'HEPSİ OK'); await b.close(); process.exit(fails ? 1 : 0);
})();
