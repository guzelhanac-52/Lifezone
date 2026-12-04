const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const W = __dirname + '/', S = (process.env.SHOTS || '/tmp/shots/');
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = [];
  const now = Date.now(), D = 86400e3;
  const items = [], acts = [];
  const pre = { items, activities: acts, places: [{ id: 'p1', name: 'Cinemaximum Kanyon', lat: 41.08, lon: 29.01 }] };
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
  const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('lifezone.local.v1')));
  const D2 = 86400e3, day = (n) => new Date(Date.now() - n * D2).toISOString().slice(0, 10);
  const addVisit = async (dayStr, labs, extra) => {
    await page.click('button[aria-label="Aktivite ekle"]'); await page.click('.tcell:has-text("Hastane")'); await page.waitForTimeout(200);
    if (dayStr) await page.fill('#act-start-d', dayStr).catch(() => {});
    await page.fill('#f-diag', 'Grip'); await page.fill('#f-inst', 'Acıbadem'); await page.selectOption('#f-instType', 'Özel Tıp Merkezi'); await page.click('#f-branch'); await page.waitForTimeout(100);
    console.log('branch list:', await page.locator('#f-branch-list .main').allInnerTexts()); await page.fill('#f-branch', 'Göz Hastalıkları');
    await page.click('#f-diag'); await page.waitForTimeout(100); console.log('diag list:', await page.locator('#f-diag-list .main').allInnerTexts());
    await page.selectOption('#f-doctor-title', 'Uzm. Dr.'); await page.type('#f-doctor', 'Ali KOÇ');
    await page.selectOption('#f-visit', 'Muayene-Tedavi'); console.log('visit opts:', (await page.locator('#f-visit option').allInnerTexts()).join('|'));
    console.log('before choose: labs', await page.locator('#lab-add').count(), 'meds', await page.locator('#f-meds').count());
    await page.click('#f-done >> text=Tahlil'); await page.click('#f-done >> text=Reçete');
    await page.click('#f-labs'); await page.waitForTimeout(250);
    for (const [n, v] of labs) { await page.fill('#lab-add', n); await page.click('#lab-add-btn'); if (v != null) await page.fill('#lab-v-' + labs.findIndex((x) => x[0] === n), String(v)); }
    if (!dayStr) console.log('remembered LDL unit/ref:', await page.inputValue('#lab-u-0'), await page.inputValue('#lab-lo-0'), await page.inputValue('#lab-hi-0'), '| flag', await page.locator('#lab-row-0 .lab-flag').innerText().catch(() => '-'));
    else { await page.fill('#lab-lo-0', '0'); await page.fill('#lab-hi-0', '130'); await page.fill('#lab-u-2', 'g/dL'); await page.fill('#f-labDate', dayStr); console.log('flag first:', await page.locator('#lab-row-0 .lab-flag').innerText()); }
    await page.screenshot({ path: S + 'hp-labsheet-' + (dayStr || 'now') + '.png', fullPage: true });
    await page.click('#lab-done'); await page.waitForTimeout(250); console.log('summary:', (await page.innerText('#f-labs')).replace(/\s+/g, ' '));
    await page.fill('#f-meds', 'Parol'); await page.fill('#f-nextCheck', '2026-11-23'); await page.fill('#act-amount', '1200');
    if (extra) await extra();
    await page.screenshot({ path: S + 'hp-' + (dayStr || 'now') + '.png', fullPage: true });
    await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(300);
  };
  await addVisit(day(95), [['LDL kolesterol', 160], ['B12 vitamini', 180], ['Hemoglobin', null]]);
  await addVisit(null, [['LDL kolesterol', 130], ['B12 vitamini', 320]], async () => {
    await page.click('#f-done >> text=Aşı'); await page.fill('#f-vaccine', 'Grip'); await page.fill('#f-vaxDose', '1');
    await page.click('#f-done >> text=Görüntüleme'); await page.click('#f-imgs'); await page.waitForTimeout(250);
    await page.click('#img-k-0 >> text=MR'); await page.fill('#img-area-0', 'Bel'); await page.click('#img-res-0 >> text=Normal');
    await page.click('#img-add'); await page.click('#img-k-1 >> text=Röntgen'); await page.fill('#img-area-1', 'Akciğer'); await page.click('#img-res-1 >> text=Anormal'); await page.fill('#img-note-1', 'Hafif iz');
    await page.screenshot({ path: S + 'hp-imgsheet.png', fullPage: true });
    await page.click('#img-done'); await page.waitForTimeout(250); console.log('img summary:', (await page.innerText('#f-imgs')).replace(/\s+/g, ' '));
  });
  const all = (await db()).activities.filter((q) => q.typeId === 'hospital').sort((a, b) => a.start - b.start);
  for (const x of all) console.log('saved:', JSON.stringify({ v: x.values, cost: x.cost && x.cost.category }));
  console.log('type name:', (await db()).types.find((t) => t.id === 'hospital').name);
  // Arşiv › Sağlık › Tahliller
  await page.click('.tabbar >> text=Arşiv').catch(async () => { await page.click('text=Arşiv'); }); await page.waitForTimeout(300);
  await page.click('.chip:has-text("Tahliller")'); await page.waitForTimeout(300);
  console.log('cmp table:', (await page.locator('#lab-cmp').innerText()).replace(/\s+/g, ' '));
  await page.click('#lab-names >> text=B12 vitamini'); await page.waitForTimeout(200);
  console.log('hist table:', (await page.locator('#lab-hist').innerText()).replace(/\s+/g, ' '));
  await page.screenshot({ path: S + 'hp-labs.png', fullPage: true });
  await page.click('.chip:has-text("Görüntüleme")'); await page.waitForTimeout(300);
  console.log('img archive:', (await page.innerText('#img-list')).replace(/\s+/g, ' ')); await page.screenshot({ path: S + 'hp-imgarch.png', fullPage: true });
  // eski kayıt göçü: seed 65, Randevu türü Tahlil, reçete yazılı
  const d = await db(); const old = JSON.parse(JSON.stringify(d)); old.meta = (old.meta || []).map((m) => (m.id === 'seed' ? { ...m, v: 65 } : m));
  old.types = old.types.map((t) => (t.id === 'hospital' ? { ...t, fields: t.fields.map((f) => (['diag', 'branch', 'doctor'].includes(f.id) ? { id: f.id, name: f.name, kind: 'text' } : f)) } : t));
  old.types = old.types.map((t) => (t.id === 'hospital' ? { ...t, name: 'Hastane randevusu', fields: t.fields.filter((f) => !['done', 'labs', 'imgs', 'labDate', 'labResDate', 'treat', 'vaccine', 'vaxDose', 'report', 'reportDays'].includes(f.id)) } : t));
  old.activities.push({ ...all[0], id: 'oldk', values: { visit: 'Kontrol' } });
  old.activities.push({ ...all[0], id: 'oldh', values: { imaging: 'Ultrason', diag: 'Kolesterol', visit: 'Tahlil', meds: 'X ilacı', instType: 'Aile sağlığı merkezi', doctor: 'Prof. Dr. Ayşe Yılmaz' } });
  await page.evaluate((o) => { localStorage.setItem('lifezone.local.v1', o); }, JSON.stringify(old)); await page.reload(); await page.waitForTimeout(900);
  const d2 = await db();
  console.log('migr:', d2.types.find((t) => t.id === 'hospital').name, '| doctor titles', !!d2.types.find((t) => t.id === 'hospital').fields.find((f) => f.id === 'doctor').titles, '| fields', d2.types.find((t) => t.id === 'hospital').fields.map((f) => f.id).join(','), '| old values', JSON.stringify(d2.activities.find((a) => a.id === 'oldh').values), '| kontrol →', d2.activities.find((a) => a.id === 'oldk').values.visit);
  await page.evaluate(() => {}); 
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); await b.close();
})();
