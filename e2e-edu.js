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
  const page = await ctx.newPage(); require('./testpick').pickPatch(page);
  page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  await page.route('**/*', (route) => { const u = route.request().url();
    const map = { 'standalone.umd.js': 'vendor/preact-htm.umd.js', 'leaflet/1.9.4/leaflet.js': 'vendor/leaflet.js', 'leaflet.markercluster.js': 'vendor/leaflet.markercluster.js' };
    for (const [k, v] of Object.entries(map)) if (u.includes(k)) return route.fulfill({ body: fs.readFileSync(W + v), contentType: 'application/javascript' });
    if (u.startsWith('http://app.test')) return route.fulfill({ body: `<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"></head><body>${body}</body></html>`, contentType: 'text/html' });
    return route.abort(); });
  await page.goto('http://app.test/'); await page.waitForTimeout(900);
  const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('lifezone.local.v1')));
  for (const [n, ex] of [['Eğitim', false], ['Sınav', true]]) {
    await page.click('button[aria-label="Aktivite ekle"]'); await page.click(`.tcell:has(span:text-is("${n}"))`); await page.waitForTimeout(200);
    console.log(n, 'place label:', await page.locator('.section-h:has-text("' + n + ' yeri")').count(), '| dur', await page.inputValue('#act-dur-h'), await page.inputValue('#act-dur-m'), '| cost', await page.locator('#act-amount').count(), ex ? '| score ' + await page.locator('#f-score').count() + ' rank ' + await page.locator('#f-rank').count() : '');
    if (ex) { console.log('exam labels:', await page.locator('label:has-text("Sınavı Düzenleyen Kurum")').count(), await page.locator('label:has-text("Sınav Talep Eden Kurum")').count(), '| reqInst', await page.locator('#f-reqInst').count());
      await page.click('#f-inst'); await page.waitForTimeout(150); console.log('ÖSYM option:', await page.locator('text=ÖSYM').count()); await page.fill('#f-inst', 'ÖSYM'); await page.fill('#f-reqInst', 'Adalet Bakanlığı'); await page.fill('#act-amount', '500'); }
    await page.fill('#f-name', n + ' X'); await page.screenshot({ path: S + 'ed-' + (ex ? 'exam' : 'edu') + '.png', fullPage: true });
    await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(300);
  }
  const d = await db(), e = d.activities.find((a) => a.typeId === 'exam');
  console.log('exam saved:', JSON.stringify(e.values), '| cat', e.cost && e.cost.category);
  // eski kayıt göçü: seed 63, eski Kurum alanı ve Eğitim gideri
  const old = JSON.parse(JSON.stringify(d)); old.meta = (old.meta || []).map((m) => (m.id === 'seed' ? { ...m, v: 63 } : m));
  old.types = old.types.map((t) => (t.id === 'exam' ? { ...t, fields: t.fields.filter((f) => f.id !== 'reqInst').map((f) => (f.id === 'inst' ? { id: 'inst', name: 'Kurum', kind: 'text' } : f)) } : t));
  old.cats = old.cats.filter((c) => c.name !== 'Sınav Ücreti'); const edu = old.cats.find((c) => c.name === 'Eğitim' && !c.parentId);
  old.activities = old.activities.map((a) => (a.typeId === 'exam' ? { ...a, id: 'oldx', cost: { ...a.cost, catId: edu.id, category: 'Eğitim' } } : a));
  await page.evaluate((o) => { localStorage.setItem('lifezone.local.v1', o); }, JSON.stringify(old)); await page.reload(); await page.waitForTimeout(900);
  const d2 = await db(), t2 = d2.types.find((t) => t.id === 'exam'), e2 = d2.activities.find((a) => a.id === 'oldx');
  console.log('migr fields:', t2.fields.map((f) => f.name).join(', '), '| suggest', JSON.stringify(t2.fields.find((f) => f.id === 'inst').suggest), '| cat', e2.cost.category, '| inst', e2.values.inst);
  // v0.50 EĞİTİM: alanlar, online → platform (mekân yok), yüz yüze → mekân, gider Eğitim › Eğitim Ücreti, tarihler takvime düşmez
  await page.click('button[aria-label="Aktivite ekle"]'); await page.click('.tcell:has(span:text-is("Eğitim"))'); await page.waitForTimeout(200);
  const lb = async (t) => page.locator('label:has-text("' + t + '")').count();
  console.log('edu labels:', await lb('Eğitim Adı'), await lb('Eğitimi Veren Kurum'), await lb('Eğitim Şekli'), await lb('Sertifika'), await lb('Eğitim genel başlangıç tarihi'), await lb('Eğitim genel bitiş tarihi'), '| platform(yüz yüze)', await page.locator('#f-platform').count(), '| place', await page.locator('.section-h:has-text("Eğitim yeri")').count());
  await page.click('.seg button:text-is("Online")'); await page.waitForTimeout(150);
  console.log('online: platform', await page.locator('#f-platform').count(), '| place', await page.locator('.section-h:has-text("Eğitim yeri")').count());
  await page.click('#f-platform'); await page.waitForTimeout(150); console.log('Udemy/USES/UEK option:', await page.locator('text=Udemy').count(), await page.locator('text=USES').count(), await page.locator('text=Uzaktan Eğitim Kapısı').count());
  await page.fill('#f-name', 'Excel Kursu'); await page.fill('#f-inst', 'Akademi X'); await page.fill('#f-platform', 'Benim Platformum'); await page.click('.seg button:text-is("Sertifikalı")');
  await page.fill('#f-eduStart', '2026-10-01'); await page.fill('#f-eduEnd', '2027-01-15'); await page.fill('#act-amount', '1500');
  await page.screenshot({ path: S + 'ed-edu2.png', fullPage: true });
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(300);
  const d3 = await db(), ed3 = d3.activities.filter((a) => a.typeId === 'education').pop();
  console.log('edu saved:', JSON.stringify(ed3.values), '| place', ed3.placeId || null, '| cat', ed3.cost && ed3.cost.category, '| start day', new Date(ed3.start).toDateString() === new Date().toDateString());
  await page.click('button[aria-label="Aktivite ekle"]'); await page.click('.tcell:has(span:text-is("Eğitim"))'); await page.waitForTimeout(200);
  await page.click('#f-inst'); await page.waitForTimeout(150); console.log('remembered inst:', await page.locator('text=Akademi X').count(), '| Sağlık Bakanlığı', await page.locator('text=Sağlık Bakanlığı').count());
  await page.click('.seg button:text-is("Online")'); await page.click('#f-platform'); await page.waitForTimeout(150); console.log('remembered platform:', await page.locator('text=Benim Platformum').count());
  // eski eğitim kaydı göçü (seed 75)
  const o3 = JSON.parse(JSON.stringify(d3)); o3.meta = o3.meta.map((m) => (m.id === 'seed' ? { ...m, v: 75 } : m));
  o3.types = o3.types.map((t) => (t.id === 'education' ? { ...t, placeIf: undefined, defaultVals: undefined, fields: [{ id: 'name', name: 'Ad', kind: 'text' }, { id: 'inst', name: 'Kurum', kind: 'text' }] } : t));
  o3.cats = o3.cats.filter((c) => c.name !== 'Eğitim Ücreti'); const edu3 = o3.cats.find((c) => c.name === 'Eğitim' && !c.parentId);
  o3.activities.push({ ...ed3, id: 'olded', values: { name: 'Eski kurs', inst: 'K' }, cost: { ...ed3.cost, catId: edu3.id, category: 'Eğitim' } });
  await page.evaluate((o) => { localStorage.setItem('lifezone.local.v1', o); }, JSON.stringify(o3)); await page.reload(); await page.waitForTimeout(900);
  const d4 = await db(), t4 = d4.types.find((t) => t.id === 'education'), e4 = d4.activities.find((a) => a.id === 'olded');
  console.log('edu migr fields:', t4.fields.map((f) => f.name).join(', '), '| values', JSON.stringify(e4.values), '| cat', e4.cost.category);
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); await b.close();
})();
