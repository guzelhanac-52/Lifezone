const { chromium } = require('playwright'); const fs = require('fs');
const archOpen = async (page, t) => { // v0.59: Arşiv liste; gerekiyorsa geri dön, Sağlık alt bölümleri Sağlık'ın içinde
  for (let i = 0; i < 3 && await page.isVisible('#arch-back'); i++) { await page.click('#arch-back'); await page.waitForTimeout(120); }
  if (['Boy-kilo', 'Tahliller', 'Görüntüleme', 'Tedavi', 'İlaçlar', 'Raporlar', 'Aşılar', 'Alerjiler'].some((h) => t.startsWith(h))) { await page.click('.archlist .row[data-sec="saglik"]'); await page.waitForTimeout(150); }
  await page.click(`.archlist .row:has(.title:has-text("${t}"))`); };
(async () => {
  const W = __dirname + '/', S = (process.env.SHOTS || '/tmp/shots/');
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = [];
  let seed = 9; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const now = Date.now(), D = 86400e3, acts = [];
  const places = [{ id: 'p1', name: 'Berber Ali', city: 'İstanbul', lat: 41, lon: 29 }, { id: 'p2', name: 'Ev', city: 'İstanbul', lat: 41, lon: 29 }];
  for (let i = 1; i < 200; i++) {
    const t = new Date(now - i * D); t.setHours(0, 0, 0, 0);
    const st = t.getTime() + 11 * 3600e3;
    if (i % 4 === 0) acts.push({ id: 'b' + i, typeId: 'haircut', start: st, end: st + 10 * 60e3, placeId: 'p2', values: { where: 'Evde', what: 'Sakal' } });
    if (i % 25 === 0) acts.push({ id: 'h' + i, typeId: 'haircut', start: st + 3600e3, end: st + 3600e3 + 35 * 60e3, placeId: 'p1', values: { where: 'Berberde', what: 'Saç + sakal' }, cost: { amount: 400, income: false, category: 'Kişisel bakım' } });
  }
  const pre = { activities: acts, places, meta: [{ id: 'seed', v: 8 }],
    types: [{ id: 'haircut', name: 'Saç / sakal tıraşı', emoji: '💈', color: '#0d9488', mode: 'activity', usesDuration: true, usesCost: true, usesPlace: true, fields: [{ id: 'what', name: 'Ne yapıldı', kind: 'choice', options: ['Saç', 'Sakal', 'Saç + sakal'] }, { id: 'happy', name: 'Memnuniyet', kind: 'rating' }], order: 0 }] };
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
  await page.click('button[aria-label="Aktivite ekle"]'); await page.click('.tcell:has-text("tıraş")'); await page.waitForTimeout(200);
  const seg = async () => page.$$eval('.sheet:last-child .seg button.on', (x) => x.map((e) => e.textContent).join(','));
  const placeTxt = async () => page.textContent('.sheet:last-child .row.tap:has(.badge) .title');
  console.log('prefill seg:', await seg(), '| place:', await placeTxt(), '| dur:', await page.inputValue('#act-dur-m'));
  await page.click('.sheet:last-child .seg button:has-text("Berberde")'); await page.waitForTimeout(100);
  console.log('after Berberde place:', await placeTxt());
  await page.click('.sheet:last-child .seg button:text-is("Saç")');
  await page.fill('#act-amount', '450');
  await page.screenshot({ path: S + 'hc1-form.png', fullPage: true });
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(250);
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem('lifezone.local.v1')));
  const last = st.activities.find((a) => a.createdAt);
  console.log('saved:', JSON.stringify({ v: last.values, p: last.placeId, c: last.cost && last.cost.amount, cat: last.cost && last.cost.category }));
  await page.click('.tab:has-text("Gelir-gider")'); await page.waitForTimeout(250); await page.screenshot({ path: S + 'hc2-money.png' });
  console.log('money shows 450:', (await page.textContent('body')).includes('450'));
  await page.click('.tab:has-text("Arşiv")'); await page.waitForTimeout(300);
  // v0.67 (Ahmet): Sakal tıraşı ve Saç tıraşı arşivde ayrı bölüm; 'Saç + sakal' ikisinde de.
  const cnt = (k) => page.$eval(`.archlist .row[data-sec="${k}"] .sub`, (e) => e.textContent);
  const nB = parseInt(await cnt('beard')), nH = parseInt(await cnt('hair'));
  const all2 = (await page.evaluate(() => JSON.parse(localStorage.getItem('lifezone.local.v1')))).activities.filter((a) => a.typeId === 'haircut' && a.start <= Date.now());
  const exB = all2.filter((a) => /Sakal|sakal/.test(a.values.what)).length, exH = all2.filter((a) => /Saç/.test(a.values.what)).length;
  console.log((nB === exB && nH === exH ? 'OK   ' : 'FAIL ') + `ayrı sayım sakal ${nB}/${exB} saç ${nH}/${exH}`);
  await archOpen(page, "Sakal tıraşı"); await page.waitForTimeout(300);
  const tb = await page.innerText('body');
  console.log((/ortalama sakal tıraşı süresi/i.test(tb.toLocaleLowerCase('tr')) && !/saç kaç günde bir/i.test(tb.toLocaleLowerCase('tr')) ? 'OK   ' : 'FAIL ') + 'Sakal tıraşı bölümü');
  console.log((/Tüm sakal tıraşı verilerimi göster \(\d+\)/.test(tb) ? 'OK   ' : 'FAIL ') + 'Tüm sakal tıraşı verilerimi göster');
  // v0.67.2 (Ahmet): sakal tıraşında süre grafiği yerine duştaki gibi tikli takvim.
  console.log((await page.isVisible('#beard-ticks') && !(await page.isVisible('#rh-units')) ? 'OK   ' : 'FAIL ') + 'Sakal: tikli takvim var, grafik yok');
  await page.$eval('#beard-ticks', (e) => e.scrollIntoView()); await page.screenshot({ path: S + 'hc3b-beard.png' });
  await archOpen(page, "Saç tıraşı"); await page.waitForTimeout(300);
  // v0.67.3 (Ahmet: 'saç tıraşında süre önemli değil'): süre kutuları/grafiği yok; tıraş arası gün + berber ücreti grafikleri.
  const th = (await page.innerText('body')).toLocaleLowerCase('tr');
  console.log((th.includes('kaç gün arayla saç kestirdim') && !th.includes('ortalama saç tıraşı süresi') && !(await page.isVisible('#rh-units')) ? 'OK   ' : 'FAIL ') + 'Saç tıraşı bölümü: süre yok');
  console.log((await page.isVisible('#hair-gaps svg') && !(await page.isVisible('#hair-price')) ? 'OK   ' : 'FAIL ') + 'Saç: tıraş arası gün grafiği var, ücret grafiği yok (v0.67.4)');
  console.log((await page.isVisible('#hair-progress') && (await page.locator('#hair-progress .hair-fill').count()) === 1 && (await page.locator('#hair-progress .mark21').count()) === 1 && (await page.locator('#hair-progress .mark28').count()) === 1 && !(await page.isVisible('#hair-rule')) && (await page.locator('#hair-gaps line.target').count()) === 1 ? 'OK   ' : 'FAIL ') + 'Saç: dolan çizgi (21 küçük, 28 büyük kesik), uyma oranı yok');
  await page.$eval('#hair-progress', (e) => e.scrollIntoView({ block: 'center' })); await page.screenshot({ path: S + 'hc3c-hair.png' });
  for (const dd of [14, 24, 31]) { await page.evaluate((x) => { window.__hairDemo = x; }, dd); await archOpen(page, 'Sakal tıraşı'); await archOpen(page, 'Saç tıraşı'); await page.waitForTimeout(150); await page.$eval('#hair-progress', (e) => e.scrollIntoView({ block: 'center' })); await page.locator('#hair-progress').screenshot({ path: S + 'hc-prog' + dd + '.png' }); }
  await page.screenshot({ path: S + 'hc3-stats.png' });
  await page.evaluate(() => ([...document.querySelectorAll('.sheet-b')].pop() || document.scrollingElement).scrollTo(0, 750)); await page.waitForTimeout(150);
  await page.screenshot({ path: S + 'hc4-stats2.png' });
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); await b.close();
})();
