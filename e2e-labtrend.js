// v0.80: Arşiv › Sağlık: tahlil özeti (son/önceki/değişim/eğilim, referans çubuğu, arama, referans dışı süzgeci), seçili değerin eğilimi; hastane başvuru istatistikleri.
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const W = __dirname + '/', S = (process.env.SHOTS || '/tmp/shots/'); fs.mkdirSync(S, { recursive: true });
  const body = fs.readFileSync(W + 'dist/lifezone.html', 'utf8');
  const b = await chromium.launch(); const errs = [];
  const D = 86400e3, now = Date.now();
  const L = (n, v, u, lo, hi) => ({ n, v, u, lo, hi });
  const visit = (id, ago, labs, extra = {}) => ({ id, typeId: 'hospital', start: now - ago * D, end: now - ago * D + 20 * 60e3, placeId: 'p1', values: { inst: extra.inst || 'Şehir Hastanesi', branch: extra.branch || 'İç Hastalıkları', doctor: extra.doctor || 'Uzm. Dr. Ali KOÇ', diag: extra.diag, done: labs ? ['Muayene', 'Tahlil', 'Reçete'] : ['Muayene', 'Reçete'], labs: labs || undefined, drugs: extra.drugs || ['Parol'] }, cost: extra.cost ? { amount: extra.cost, category: 'Sağlık' } : null });
  const acts = [
    visit('h1', 900, [L('D vitamini (25-OH)', 12, 'ng/mL', 30, 100), L('Folat', 4.1, 'µg/L', 5.38, 34.8), L('B12 vitamini', 190, 'ng/L', 211, 911), L('LDL kolesterol', 150, 'mg/dL', 90, 130), L('Hemoglobin (HGB)', 14.8, 'g/dL', 12.2, 18.1)], { diag: 'Halsizlik', drugs: ['Devit-3', 'Folbiol'] }),
    visit('h2', 560, [L('D vitamini (25-OH)', 21, 'ng/mL', 30, 100), L('Folat', 6.2, 'µg/L', 5.38, 34.8), L('B12 vitamini', 260, 'ng/L', 211, 911), L('LDL kolesterol', 138, 'mg/dL', 90, 130), L('Hemoglobin (HGB)', 15.1, 'g/dL', 12.2, 18.1)], { diag: 'Halsizlik', drugs: ['Devit-3'] }),
    visit('h3', 300, null, { inst: 'Acıbadem', branch: 'Göz Hastalıkları', doctor: 'Dr. Ayşe YILMAZ', diag: 'Soğuk Algınlığı', cost: 1200, drugs: ['Parol', 'Augmentin 1000 mg'] }),
    visit('h4', 200, [L('D vitamini (25-OH)', 34, 'ng/mL', 30, 100), L('Folat', 8.9, 'µg/L', 5.38, 34.8), L('B12 vitamini', 240, 'ng/L', 211, 911), L('LDL kolesterol', 141, 'mg/dL', 90, 130), L('Hemoglobin (HGB)', 14.9, 'g/dL', 12.2, 18.1), L('TSH', 2.1, 'mIU/L', 0.55, 4.78)], { diag: 'Kontrol', drugs: ['Devit-3'] }),
    visit('h5', 20, [L('D vitamini (25-OH)', 41, 'ng/mL', 30, 100), L('Folat', 11.5, 'µg/L', 5.38, 34.8), L('B12 vitamini', 205, 'ng/L', 211, 911), L('LDL kolesterol', 146, 'mg/dL', 90, 130), L('Hemoglobin (HGB)', 15.0, 'g/dL', 12.2, 18.1), L('TSH', 2.4, 'mIU/L', 0.55, 4.78)], { diag: 'Kontrol', drugs: [] }),
  ];
  const pre = { items: [], activities: acts, places: [{ id: 'p1', name: 'Şehir Hastanesi', lat: 41.0, lon: 29.0 }] };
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
  const ok = (c, m) => console.log((c ? 'OK   ' : 'FAIL ') + m);
  await page.click('.tabbar >> text=Arşiv'); await page.waitForTimeout(300);
  await page.click('.archlist .row[data-sec="saglik"]'); await page.waitForTimeout(300);
  const hs = (await page.innerText('#hs-stats')).replace(/\s+/g, ' ');
  ok(hs.includes('Toplam başvuru 5'), 'toplam başvuru 5');
  ok(/Yazılan ilaç 6/.test(hs), 'yazılan ilaç 6: ' + hs.slice(0, 200));
  ok(hs.includes('En çok gidilen kurum Şehir Hastanesi 4 kez') && hs.includes('En çok gidilen branş İç Hastalıkları 4 kez') && hs.includes('Uzm. Dr. Ali KOÇ 4 kez'), 'en çok kurum/branş/hekim');
  ok((await page.locator('#hs-years tbody tr').count()) >= 2, 'yıl yıl tablo');
  await page.click('#hs-kind >> text=Yazılan ilaç'); await page.waitForTimeout(150);
  ok((await page.innerText('#hs-count')).includes('ilaç'), 'ilaç grafiği');
  await page.click('#hs-units >> text=Aylık'); await page.waitForTimeout(150);
  await page.screenshot({ path: S + 'v0.80-hastane-1.png', fullPage: false });
  await page.click('#hs-units >> text=Yıllık'); await page.click('#hs-kind >> text=Başvuru'); await page.waitForTimeout(150);
  await page.screenshot({ path: S + 'v0.80-hastane.png', fullPage: true });
  ok((await page.innerText('#hs-what')).includes('Harcama'), 'başvuruda harcama seçeneği');
  // Tahliller
  await page.click('.archlist .row:has(.title:has-text("Tahliller"))'); await page.waitForTimeout(300);
  const sum = (await page.innerText('#lab-sum')).replace(/\s+/g, ' ');
  console.log('sum:', sum);
  ok(/Folat .*11,5 önce 8,9 ▲ \+2,6 \+%29 ↗/.test(sum), 'folat satırı');
  ok(/B12 vitamini .*Düşük.*205 ↓ önce 240 ▼ −35 −%15/.test(sum), 'B12 düşük satırı');
  ok(sum.includes('Kan sayımı') && sum.includes('Demir, vitaminler'), 'grup başlıkları');
  ok((await page.locator('#lab-sum .labbar').count()) >= 5, 'referans çubukları');
  await page.screenshot({ path: S + 'v0.80-tahlil-ozet.png' });
  await page.fill('#lab-q', 'folik'); await page.waitForTimeout(150);
  ok((await page.locator('#lab-sum tbody tr.tap').count()) === 1, 'folik araması Folat');
  await page.fill('#lab-q', ''); await page.click('#lab-groups >> text=Referans dışı'); await page.waitForTimeout(150);
  const outs = (await page.locator('#lab-sum tbody tr.tap td:first-child').allInnerTexts()).map((x) => x.split('\n')[0]);
  ok(outs.join('|') === 'LDL kolesterol|B12 vitamini', 'referans dışı: ' + outs.join('|'));
  await page.click('#lab-groups >> text=Hepsi');
  await page.click('#lab-sum tr.tap:has-text("D vitamini")'); await page.waitForTimeout(400);
  const tr = await page.innerText('#lab-trend'); console.log('trend:', tr);
  ok(tr.includes('artıyor') && tr.includes('+29') && tr.includes('%242'), 'D vitamini eğilim cümlesi');
  ok((await page.innerText('#lab-cur-tiles')).replace(/\s+/g, ' ').includes('Referans dışı 2 / 4'), 'referans dışı 2/4');
  ok(await page.isVisible('#lab-range'), 'dönem seçimi');
  await page.click('#lab-range >> text=Son 1 yıl'); await page.waitForTimeout(150);
  ok((await page.locator('.chart svg circle[r="3.2"]').count()) === 2, 'son 1 yıl 2 nokta');
  await page.click('#lab-range >> text=Tümü');
  await page.click('#lab-sum tr.tap:has-text("B12")'); await page.waitForTimeout(300);
  const tr2 = await page.innerText('#lab-trend'); console.log('trend B12:', tr2);
  await page.click('#lab-sum tr.tap:has-text("D vitamini")'); await page.waitForTimeout(400);
  await page.screenshot({ path: S + 'v0.80-tahlil-grafik.png' });
  console.log('hist:', (await page.innerText('#lab-hist')).replace(/\s+/g, ' '));
  ok((await page.locator('#lab-cmp').count()) === 1, 'eski iki tahlil karşılaştırma duruyor');
  ok(errs.length === 0, 'hata yok ' + errs.join(' '));
  await b.close();
})();
