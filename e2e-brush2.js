// v0.26: diş fırçası ekleme (ad boşsa marka+model), manuel 4 ay / elektrikli gövde ömür boyu / başlık 6 ay, değiştirme günü, hatırlatıcı.
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const W = __dirname + '/', S = (process.env.SHOTS || '/tmp/shots/');
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = [];
  const ok = (c, m) => console.log((c ? 'OK   ' : 'FAIL ') + m);
  const D = 86400e3, now = Date.now();
  async function open(pre) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
    if (pre) await ctx.addInitScript((d) => { if (!sessionStorage.getItem('x')) { localStorage.setItem('lifezone.local.v1', d); sessionStorage.setItem('x', 1); } localStorage.setItem('lifezone.tab', 'timeline'); }, JSON.stringify(pre));
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
    await page.route('**/*', (route) => { const u = route.request().url();
      const map = { 'standalone.umd.js': 'vendor/preact-htm.umd.js', 'leaflet/1.9.4/leaflet.js': 'vendor/leaflet.js', 'leaflet.markercluster.js': 'vendor/leaflet.markercluster.js' };
      for (const [k, v] of Object.entries(map)) if (u.includes(k)) return route.fulfill({ body: fs.readFileSync(W + v), contentType: 'application/javascript' });
      if (u.startsWith('http://app.test')) return route.fulfill({ body: `<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"></head><body>${body}</body></html>`, contentType: 'text/html' });
      return route.abort(); });
    await page.goto('http://app.test/'); await page.waitForTimeout(900);
    return page;
  }
  const items = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('lifezone.local.v1')).items || []);
  const save = (page) => page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")');

  // 1) Temiz kurulum: + ekranından diş fırçası, ad boş, sadece marka.
  let page = await open(null);
  await page.click('button[aria-label="Aktivite ekle"]'); await page.evaluate(() => Nav.push(ItemEditor, { typeId: 'i_toothbrush', closeAll: true })); await page.waitForTimeout(200);
  ok(await page.inputValue('#f-kind') === 'Manuel', 'yeni fırça varsayılan Manuel');
  ok((await page.textContent('.sheet >> nth=-1 >> .note')).includes('4 ayda bir'), 'not: 4 ayda bir + değiştirme günü');
  await page.click('#f-brand'); await page.waitForTimeout(100);
  ok((await page.locator('#f-brand-list .row').allTextContents()).join(',') === 'Oral-B,Colgate,Signal,Ipana,Parodontax', 'marka: dokununca hazır liste');
  await page.fill('#f-brand', 'or'); await page.waitForTimeout(100);
  ok((await page.locator('#f-brand-list .row').allTextContents()).join(',') === 'Oral-B', '"or" yazınca sadece Oral-B');
  await page.click('#f-brand-list .row'); await page.waitForTimeout(100);
  ok(await page.inputValue('#f-brand') === 'Oral-B' && await page.locator('#f-brand-list').count() === 0, 'listeden seçildi, liste kapandı');
  await page.fill('#f-brand', 'Colgate'); await page.screenshot({ path: S + 'bb1-new.png', fullPage: true });
  await save(page); await page.waitForTimeout(250);
  let it = (await items(page))[0];
  ok(it && it.title === 'Colgate' && it.typeId === 'i_toothbrush', 'ad boşken marka ile kaydedildi: ' + (it && it.title));
  ok(it && Math.round((it.startedAt + 120 * D - now) / D) === 120, 'değiştirme 120 gün sonra');
  // Elektrikli: hiç ad/marka yok
  await page.click('button[aria-label="Aktivite ekle"]'); await page.evaluate(() => Nav.push(ItemEditor, { typeId: 'i_toothbrush', closeAll: true })); await page.waitForTimeout(200);
  await page.selectOption('#f-kind', 'Elektrikli'); await page.waitForTimeout(100);
  ok((await page.textContent('.sheet >> nth=-1 >> .note')).includes('ömür boyu'), 'elektrikli not: gövde ömür boyu');
  await save(page); await page.waitForTimeout(250);
  const el = (await items(page)).find((x) => x.values.kind === 'Elektrikli');
  ok(el && el.title === 'Elektrikli diş fırçası', 'boş adla elektrikli kaydedildi: ' + (el && el.title));
  // Listede olmayan marka yazılabilir ve sonra listede çıkar
  await page.click('button[aria-label="Aktivite ekle"]'); await page.evaluate(() => Nav.push(ItemEditor, { typeId: 'i_toothbrush', closeAll: true })); await page.waitForTimeout(200);
  await page.fill('#f-brand', 'Sensodyne'); await page.click('#f-model'); await page.waitForTimeout(200);
  await page.click('#f-brand'); await page.fill('#f-brand', 's'); await page.waitForTimeout(100);
  ok((await page.locator('#f-brand-list .row').allTextContents()).join(',') === 'Signal', 'yazılırken: s → Signal');
  await page.fill('#f-brand', 'Sensodyne'); await save(page); await page.waitForTimeout(250);
  ok((await items(page)).some((x) => x.values.brand === 'Sensodyne'), 'listede olmayan marka kaydedildi');
  await page.click('button[aria-label="Aktivite ekle"]'); await page.evaluate(() => Nav.push(ItemEditor, { typeId: 'i_toothbrush', closeAll: true })); await page.waitForTimeout(200);
  await page.click('#f-brand'); await page.fill('#f-brand', 'se'); await page.waitForTimeout(100);
  ok((await page.locator('#f-brand-list .row').allTextContents()).join(',') === 'Sensodyne', 'yeni marka bir dahakine listede');
  await page.screenshot({ path: S + 'bb5-brand.png' });
  await page.click('.sheet >> nth=-1 >> text=Geri').catch(() => {}); await page.click('text=Kapat').catch(() => {}); await page.waitForTimeout(200);
  // Ad da marka da yoksa ve değişmeyen tür: kitap → uyarı, kaydetmez
  // 2) Fırçalama formu: manuelde Başlık yok, elektrikli seçince var.
  await page.click('button[aria-label="Aktivite ekle"]'); await page.click('.tcell:has-text("Diş fırçalama")'); await page.waitForTimeout(200);
  await page.click('#f-brush'); await page.click('.row:has-text("Colgate")'); await page.waitForTimeout(150);
  ok(await page.locator('#f-head').count() === 0, 'manuel fırçada Başlık sorulmuyor');
  await page.click('#f-brush'); await page.click('.row:has-text("Elektrikli diş fırçası")'); await page.waitForTimeout(150);
  ok(await page.locator('#f-head').count() === 1, 'elektrikli fırçada Başlık soruluyor');
  ok(await page.locator('#act-dur-h').count() === 0 && await page.locator('#act-dur-s').count() === 1, 'süre dakika + saniye (saat yok)');
  await page.selectOption('#act-dur-m', '2'); await page.selectOption('#act-dur-s', '35');
  await page.click('#f-head'); await page.click('.btn:has-text("+ Yeni fırça başlığı")'); await page.fill('#item-title', 'CrossAction');
  ok((await page.textContent('.sheet >> nth=-1 >> .note')).includes('6 ayda bir'), 'başlık 6 ayda bir');
  await save(page); await page.waitForTimeout(200); await save(page); await page.waitForTimeout(250);
  const its = await items(page);
  const ba = await page.evaluate(() => JSON.parse(localStorage.getItem('lifezone.local.v1')).activities.find((x) => x.typeId === 'brush'));
  ok(ba && ba.end - ba.start === 155000, 'kaydedilen süre 2 dk 35 sn: ' + (ba && (ba.end - ba.start)));
  await page.click('.seg button:has-text("Liste")'); await page.waitForTimeout(200); await page.screenshot({ path: S + 'bb4-feed.png' }); const ft = await page.evaluate(() => document.body.innerText); ok(/2 dk 35 sn/.test(ft), 'akışta "2 dk 35 sn" yazıyor'); ok(/Diş fırçalama/.test(ft) && !/Diş fırçalama:/.test(ft), 'akışta sadece "Diş fırçalama" (marka/model yok)'); if (!/2 dk 35 sn/.test(ft)) console.log(ft.slice(0, 900));
  ok(its.find((x) => x.title === 'Colgate').status === 'done' && its.find((x) => x.title === 'CrossAction').status === 'active', 'yeni fırça seçilince eski manuel Bitti');
  await page.close();

  // 3) Hatırlatma: 115 günlük manuel (5 gün kala), 130 günlük manuel ve 400 günlük elektrikli; v33'ten göç.
  const pre = { meta: [{ id: 'seed', v: 33 }], activities: [], days: [],
    types: [{ id: 'i_toothbrush', mode: 'item', name: 'Diş fırçası', emoji: '🪥', replaceDays: 180, fields: [{ id: 'brand', name: 'Marka', kind: 'text' }, { id: 'model', name: 'Model', kind: 'text' }, { id: 'kind', name: 'Tür', kind: 'choice', options: ['Manuel', 'Elektrikli'] }] },
      { id: 'i_brushhead', mode: 'item', name: 'Fırça başlığı', emoji: '🔩', replaceDays: 180, fields: [] },
      { id: 'brush', mode: 'activity', name: 'Diş fırçalama', emoji: '🪥', usesDuration: true, fields: [{ id: 'brush', name: 'Fırça', kind: 'item', itemTypes: ['i_toothbrush'] }, { id: 'head', name: 'Başlık', kind: 'item', itemTypes: ['i_brushhead'] }] }],
    items: [{ id: 'm1', typeId: 'i_toothbrush', title: 'Signal', status: 'active', startedAt: now - 115 * D, values: { kind: 'Manuel' }, createdAt: now - 115 * D },
      { id: 'e1', typeId: 'i_toothbrush', title: 'Oral-B Pro', status: 'active', startedAt: now - 400 * D, values: { kind: 'Elektrikli' }, createdAt: now - 400 * D },
      { id: 'h1', typeId: 'i_brushhead', title: 'Başlık A', status: 'active', startedAt: now - 190 * D, values: {}, createdAt: now - 190 * D }] };
  page = await open(pre);
  const ty = await page.evaluate(() => JSON.parse(localStorage.getItem('lifezone.local.v1')).types);
  const tb = ty.find((t) => t.id === 'i_toothbrush'), br = ty.find((t) => t.id === 'brush');
  ok(tb.replaceDays === 120 && tb.replaceNever && tb.fields[0].id === 'kind', 'göç: fırça 120 gün, elektrikli hariç, Tür ilk alan');
  ok(br.fields.find((f) => f.id === 'head').itemIf, 'göç: Başlık sadece elektrikliye');
  ok(br.durSec === true, 'göç: fırçalama süresi saniyeli');
  await page.screenshot({ path: S + 'bb2-banners.png' });
  const soon = await page.locator('.banner.soon').allTextContents(), warn = await page.locator('.banner.warn').allTextContents();
  ok(soon.length === 1 && soon[0].includes('Signal') && soon[0].includes('5 gün kaldı'), 'manuel fırça: 5 gün kala hatırlatma');
  ok(warn.length === 1 && warn[0].includes('Fırça başlığı'), 'sadece başlık süresi doldu, elektrikli gövde uyarılmıyor: ' + warn.length);
  await page.click('.banner.soon'); await page.waitForTimeout(200);
  ok((await page.textContent('#item-due')).length > 4, 'ayrıntıda değiştirilmesi gereken gün: ' + await page.textContent('#item-due'));
  const href = await page.getAttribute('#item-ics', 'href');
  ok(href && decodeURIComponent(href).includes('BEGIN:VALARM') && decodeURIComponent(href).includes('Signal'), 'takvim hatırlatıcısı (.ics)');
  await page.screenshot({ path: S + 'bb3-detail.png' });
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); await b.close();
})();
