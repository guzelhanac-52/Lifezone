// Mekân odaklı akış: mekân blokları + altında aktiviteler, ulaşım arada, Ev varsayılan mekân, mekân sembolü (v0.21).
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const W = __dirname + '/', S = (process.env.SHOTS || '/tmp/shots/');
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = [];
  const ok = (c, m) => console.log((c ? 'OK ' : 'FAIL ') + m);
  const open = async (pre, tab = 'timeline', dv = 'list') => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.addInitScript(([d, tb, dv]) => { if (!sessionStorage.getItem('x')) { if (d) localStorage.setItem('lifezone.local.v1', d); sessionStorage.setItem('x', 1); } if (dv) localStorage.setItem('lifezone.dayview', dv); else if (!sessionStorage.getItem('dv')) { localStorage.removeItem('lifezone.dayview'); sessionStorage.setItem('dv', 1); } localStorage.setItem('lifezone.tab', tb); localStorage.setItem('lifezone.flowview', 'cal'); }, [pre ? JSON.stringify(pre) : null, tab, dv]);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
    await page.route('**/*', (route) => { const u = route.request().url();
      const map = { 'standalone.umd.js': 'vendor/preact-htm.umd.js', 'leaflet/1.9.4/leaflet.js': 'vendor/leaflet.js', 'leaflet.markercluster.js': 'vendor/leaflet.markercluster.js' };
      for (const [k, v] of Object.entries(map)) if (u.includes(k)) return route.fulfill({ body: fs.readFileSync(W + v), contentType: 'application/javascript' });
      if (u.startsWith('http://app.test')) return route.fulfill({ body: `<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"></head><body>${body}</body></html>`, contentType: 'text/html' });
      return route.abort(); });
    await page.goto('http://app.test/'); await page.waitForTimeout(900);
    return page;
  };
  const y = new Date(); y.setDate(y.getDate() - 1);
  const at = (h, m) => { const d = new Date(y); d.setHours(h, m, 0, 0); return d.getTime(); };
  const places = [{ id: 'ph', name: 'Evim', kind: 'Ev', city: 'Ankara', lat: 39.97, lon: 32.63 }, { id: 'p2', name: 'Cumhuriyet Halısahası', kind: 'Halısaha', city: 'Ankara', lat: 39.99, lon: 32.70 },
    { id: 'p3', name: 'Göksu Parkı', kind: 'Park', city: 'Ankara', lat: 39.96, lon: 32.62 }];
  const acts = [
    { id: 'a1', typeId: 'brush', start: at(11, 26), end: at(11, 28), values: {} },
    { id: 'a2', typeId: 'shower', start: at(13, 30), end: at(13, 40), values: {} },
    { id: 'a3', typeId: 'transport', start: at(16, 0), end: at(16, 30), values: { from: 'ph', to: 'p2', by: 'Araba' } },
    { id: 'a4', typeId: 'football', start: at(16, 30), end: at(17, 30), placeId: 'p2', values: {}, cost: { amount: 150 } },
    { id: 'a5', typeId: 'book', start: at(18, 0), end: at(18, 30), values: {} },
    { id: 'a6', typeId: 'haircut', start: at(19, 0), end: at(19, 20), values: { where: 'Berberde', what: 'Saç' } },
    { id: 'a7', typeId: 'visit', start: at(20, 0), placeId: 'p3', values: {}, note: 'Bankta oturdum' },
  ];
  // 1) Ev seçilmemişken: ev rutinleri mekânsız kalır (uydurulmaz).
  let page = await open({ places, activities: acts });
  await page.click('button[aria-label="Önceki gün"]'); await page.waitForTimeout(300);
  let n = await page.evaluate(() => [document.querySelectorAll('.tl-place:not(.noplace)').length, document.querySelectorAll('.tl-item').length]);
  ok(n[0] === 2, 'no home: 2 place blocks (halısaha, park) ' + n);
  await page.context().close();

  // 2) Ev seçilince: Ev bloğu > diş + duş, sonra araba, sonra Halısaha > maç.
  page = await open({ places, activities: acts, meta: [{ id: 'prefs', homeId: 'ph' }] });
  await page.click('button[aria-label="Önceki gün"]'); await page.waitForTimeout(300);
  await page.screenshot({ path: S + 'pd1-feed.png', fullPage: true });
  const blocks = await page.evaluate(() => [...document.querySelectorAll('.tl > *')].map((el) => el.classList.contains('tl-place')
    ? { place: el.querySelector('.tl-phead b').textContent, dot: el.querySelector('.pdot').textContent, head: el.querySelector('.tl-phead').textContent, kids: [...el.querySelectorAll('.tl-sub .tl-item b')].map((x) => x.textContent) }
    : { item: el.querySelector('b').textContent, text: el.textContent }));
  console.log(JSON.stringify(blocks));
  ok(blocks.length === 6, 'six rows');
  ok(blocks[0].place === 'Evim' && blocks[0].dot === '🏠' && blocks[0].kids.length === 2 && /Diş/.test(blocks[0].kids[0]) && /Duş/.test(blocks[0].kids[1]), 'home block with brush + shower');
  ok(/11:26/.test(blocks[0].head) && /16:00/.test(blocks[0].head), 'home block 11:26–16:00 (until car leaves)');
  ok(blocks[1].item && /Araba/.test(blocks[1].text), 'transport between places');
  ok(blocks[2].place === 'Cumhuriyet Halısahası' && blocks[2].dot === '🥅' && blocks[2].kids.length === 1 && /16:30/.test(blocks[2].head) && /17:30/.test(blocks[2].head), 'pitch block 🥅 with match');
  ok(await page.locator('.tl-place:has-text("Cumhuriyet") .tl-sub .tl-dot').first().textContent() === '⚽', 'activity keeps own emoji');
  // v0.41'den beri kitap okuma Ev'de sayılır (atHome): yersiz okuma Ev kutusuna düşer; yersiz berber tıraşı "Mekân girilmemiş".
  ok(blocks[3].place === 'Evim' && /Kitap/.test(blocks[3].kids[0]) && blocks[4].place === 'Mekân girilmemiş' && /Saç/.test(blocks[4].kids[0]), 'placeless book → Ev box, barber haircut inside "Mekân girilmemiş" box');
  ok(blocks[5].place === 'Göksu Parkı' && blocks[5].dot === '🌳' && blocks[5].kids.length === 0 && /Bankta/.test(blocks[5].head), 'visit-only park block with note');
  ok(!(await page.locator('.tl-sub .tl-line:has-text("📍")').count()), 'no redundant place line under block');
  // Mekân bloğuna dokununca mekân özeti; ziyaret bloğunda ziyaret kaydı.
  await page.click('.tl-phead:has-text("Cumhuriyet")'); await page.waitForTimeout(300);
  ok(await page.locator('.sheet >> nth=-1').textContent().then((t) => t.includes('Cumhuriyet')), 'tap block opens place');
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  // Harita Gün: Ev ilk durak, işaretlerde mekân sembolü.
  const tl = await page.evaluate(() => { const k = dayKey(Date.now() - 864e5); const d = dayTimeline(k); return d.stops.map((s) => s.place.id); });
  ok(tl[0] === 'ph' && tl.includes('p2'), 'map day: home stop first ' + tl);
  await page.context().close();

  page = await open({ places, activities: acts, meta: [{ id: 'prefs', homeId: 'ph' }] }, 'timeline');
  await page.click('#to-map'); await page.waitForTimeout(900);
  const pick = page.locator('#tl-date'); if (await pick.count()) { await pick.fill(await page.evaluate(() => dayKey(Date.now() - 864e5))); await page.waitForTimeout(600); }
  await page.screenshot({ path: S + 'pd2-map.png' });
  const marks = await page.evaluate(() => [...document.querySelectorAll('.stop span')].map((x) => x.textContent));
  ok(marks.includes('🏠') && marks.includes('🥅'), 'map markers use place emoji ' + marks);
  await page.context().close();

  // 2b) Saat ızgarası (varsayılan): mekân kutuları süresi kadar, aktiviteler kutunun içinde; Liste'ye geçiş kalır.
  page = await open({ places, activities: acts, meta: [{ id: 'prefs', homeId: 'ph' }] }, 'timeline', null);
  await page.click('button[aria-label="Önceki gün"]'); await page.waitForTimeout(300);
  ok(await page.locator('.dg').count() === 1 && await page.locator('#day-view .seg button.on:has-text("Saat")').count() === 1, 'grid is default');
  await page.locator('.dg').screenshot({ path: S + 'pd5-grid.png' });
  const g = await page.evaluate(() => [...document.querySelectorAll('.dg-b')].map((el) => ({ cls: el.className, t: el.querySelector('.dg-t b').textContent, acts: [...el.querySelectorAll('.dg-a')].map((x) => x.textContent), h: el.offsetHeight, top: el.offsetTop })));
  console.log(JSON.stringify(g));
  const home = g.find((x) => /Evim/.test(x.t)), pitch = g.find((x) => /Halısaha/.test(x.t));
  ok(home && home.t.includes('🏠') && home.acts.length === 2 && /Diş/.test(home.acts[0]) && /Duş/.test(home.acts[1]), 'grid: home box with activities inside');
  ok(pitch && pitch.t.includes('🥅') && /Futbol|Halı Saha Maçı/.test(pitch.acts[0]) && home.h > pitch.h * 3, 'grid: pitch box, heights by duration');
  const mv = await page.locator('.dg-mv').allTextContents(); console.log('MV', JSON.stringify(mv));
  // v0.31'den beri iki mekân arası boşluk otomatik yol olur: halısaha → ev dönüşü "(otomatik)".
  ok(mv.length === 2 && /Araba/.test(mv[0]) && /30 dk/.test(mv[0]) && /km/.test(mv[0]) && /otomatik/.test(mv[1]), 'grid: transport as dashed connector with km + time (+ automatic return)');
  ok(g.length === 5 && g.every((x) => /place/.test(x.cls)) && g.filter((x) => /noplace/.test(x.cls) && /Mekân girilmemiş/.test(x.t)).length === 1 && g.some((x) => /Evim/.test(x.t) && /Kitap/.test(x.acts[0])), 'grid: every box is a place; book in Ev box, haircut in "Mekân girilmemiş"');
  ok(g.every((x, i, arr) => i === 0 || x.top >= arr[i - 1].top), 'grid: ordered by time');
  await page.click('.dg-a:has-text("Duş")'); await page.waitForTimeout(300);
  ok(await page.locator('.sheet >> nth=-1').textContent().then((t) => t.includes('Duş')), 'grid: tap activity opens it');
  await page.evaluate(() => Nav.pop()); await page.waitForTimeout(400);
  await page.click('#day-view .seg button:has-text("Liste")'); await page.waitForTimeout(200);
  ok(await page.locator('.tl-place:not(.noplace)').count() === 4 && await page.evaluate(() => localStorage.getItem('lifezone.dayview')) === 'list', 'list toggle kept');
  await page.context().close();

  // 2c) 5 dakikalık kısa durak: kutu içindekiler sığacak kadar büyür, sonraki kutu üstüne binmez.
  page = await open({ places: [...places, { id: 'p4', name: 'Migros', kind: 'Market', city: 'Ankara', lat: 39.98, lon: 32.66 }], meta: [{ id: 'prefs', homeId: 'ph' }],
    activities: [{ id: 'b1', typeId: 'shopping', start: at(9, 0), end: at(9, 5), placeId: 'p4', values: { where: 'Mağazada', what: 'Ekmek' } },
      { id: 'b2', typeId: 'coffee', start: at(9, 3), placeId: 'p4', values: {} },
      { id: 'b3', typeId: 'football', start: at(9, 10), end: at(10, 0), placeId: 'p2', values: {} }] }, 'timeline', 'grid');
  await page.click('button[aria-label="Önceki gün"]'); await page.waitForTimeout(400);
  await page.locator('.dg').screenshot({ path: S + 'pd6-short.png' });
  const sh = await page.evaluate(() => [...document.querySelectorAll('.dg-b.place')].map((el) => ({ t: el.querySelector('b').textContent, top: el.offsetTop, h: el.offsetHeight, sh: el.scrollHeight, n: el.querySelectorAll('.dg-a').length })));
  console.log(JSON.stringify(sh));
  ok(sh.length === 2 && sh[0].n === 2 && sh[0].sh <= sh[0].h + 1, 'short stop: content fits');
  ok(sh[1].top >= sh[0].top + sh[0].h, 'next box pushed below, no overlap');
  await page.context().close();

  // 3) Ayarlar › Ev: seç / kaldır; tür ayarı.
  page = await open({ places: [{ id: 'q1', name: 'Bizim ev', city: 'Ankara', lat: 39.9, lon: 32.8 }], activities: [] });
  await page.click('.tab:has-text("Ayarlar")'); await page.waitForTimeout(200);
  await page.click('.row:has-text("Ev") >> text=Seçilmedi'); await page.waitForTimeout(300);
  await page.click('#home-pick'); await page.waitForTimeout(300);
  await page.click('.row:has-text("Bizim ev")'); await page.waitForTimeout(300);
  let r = await page.evaluate(() => [homeId(), Store.get('places', 'q1').kind]);
  ok(r[0] === 'q1' && r[1] === 'Ev', 'home picked, kind set ' + r);
  await page.screenshot({ path: S + 'pd3-home.png', fullPage: true });
  ok(await page.locator('.sheet >> nth=-1 >> text=Uyku').count() > 0, 'home types listed');
  await page.click('#home-clear'); await page.waitForTimeout(200);
  ok(await page.evaluate(() => homeId()) === null, 'home cleared');
  await page.context().close();

  // 3b) Uyku eklerken yer alanı ev seçili gelir; tıraşta Berberde seçilince ev gelmez. Ayarlar › Ev'de adres düzenleme.
  page = await open({ places, activities: [], meta: [{ id: 'prefs', homeId: 'ph' }] });
  await page.click('button[aria-label="Aktivite ekle"]'); await page.click('.tcell:has-text("Uyku")'); await page.waitForTimeout(300);
  ok((await page.locator('#act-place').textContent()).includes('Evim'), 'sleep form: place = home');
  await page.screenshot({ path: S + 'pd4-sleep.png', fullPage: true });
  await page.click('.sheet >> nth=-1 >> .btn.primary:has-text("Kaydet")'); await page.waitForTimeout(300);
  r = await page.evaluate(() => Store.list('activities').find((a) => a.typeId === 'sleep').placeId);
  ok(r === 'ph', 'sleep saved at home');
  await page.click('button[aria-label="Aktivite ekle"]'); await page.click('.tcell:has-text("tıraş")'); await page.waitForTimeout(300);
  // v0.30: Sakal tıraşı Evde seçili açılır (yeniden dokunmak seçimi kaldırır, o yüzden dokunulmaz).
  ok(await page.locator('.seg button.on:has-text("Evde")').count() === 1, 'haircut opens with Evde');
  ok((await page.locator('#act-place').textContent()).includes('Evim'), 'haircut Evde: home');
  await page.click('.seg button:has-text("Berberde")'); await page.waitForTimeout(100);
  ok(!(await page.locator('#act-place').textContent()).includes('Evim'), 'haircut Berberde: not home');
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  await page.context().close();
  page = await open({ places, activities: [], meta: [{ id: 'prefs', homeId: 'ph' }] });
  await page.click('.tab:has-text("Ayarlar")'); await page.waitForTimeout(200);
  await page.click('.row:has-text("Evim")'); await page.waitForTimeout(300);
  await page.click('#home-edit'); await page.waitForTimeout(500);
  ok(await page.locator('.sheet >> nth=-1 >> input').first().inputValue() === 'Evim', 'home edit opens place editor');
  await page.context().close();

  // 4) v32'den göç: ev rutinleri atHome alır.
  page = await open({ meta: [{ id: 'seed', v: 32 }], types: [{ id: 'sleep', name: 'Uyku', emoji: '😴', mode: 'activity', fields: [] }, { id: 'haircut', name: 'Tıraş', emoji: '💈', mode: 'activity', fields: [] }], activities: [] });
  r = await page.evaluate(() => [Store.get('types', 'sleep').atHome, JSON.stringify(Store.get('types', 'haircut').homeIf), Store.get('meta', 'seed').v]);
  ok(r[0] === true && r[1] === '["where","Evde"]' && r[2] >= 33, 'migration v33 ' + r);
  await page.click('.tab:has-text("Ayarlar")'); await page.click('text=Türler'); await page.waitForTimeout(300);
  await page.click('.row:has-text("Uyku")'); await page.waitForTimeout(300);
  ok(await page.isChecked('#t-home'), 'type editor home toggle');
  console.log(errs.join('\n') || 'NO PAGE ERRORS'); await b.close();
})();
