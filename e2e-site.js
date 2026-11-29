// Kendi sitesi (docs/, GitHub Pages): anahtar girişi, gizli GitHub deposuna senkron (sahte GitHub API),
// başka cihazdan gelen değişiklik, çakışma birleştirme, çevrimdışı kuyruk, yedek indir/yükle, artifact yedek düğmesi.
// Önce: node build.js && node build-site.js
const { chromium } = require('playwright'); const fs = require('fs'); const crypto = require('crypto');
const W = __dirname + '/', OUT = process.env.SHOTS || '/tmp/shots/';
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };

// Sahte GitHub: veri deposunun data/*.json dosyaları.
const GH = { files: {}, blobs: {}, puts: 0, down: false, isPrivate: true, token: 'github_pat_dogru' };
const putFile = (name, text) => { const sha = crypto.createHash('sha1').update(text).digest('hex'); GH.blobs[sha] = text; GH.files[name] = sha; return sha; };
const readFile = (name) => GH.files[name] ? JSON.parse(GH.blobs[GH.files[name]]) : null;
async function github(route) {
  const req = route.request(); const u = new URL(req.url());
  if (GH.down) return route.abort('internetdisconnected');
  const json = (status, obj) => route.fulfill({ status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(obj) });
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' } });
  if (req.headers().authorization !== 'Bearer ' + GH.token) return json(401, { message: 'Bad credentials' });
  const p = u.pathname.replace('/repos/guzelhanac-52/lifezone-data', '');
  if (!u.pathname.startsWith('/repos/guzelhanac-52/lifezone-data')) return json(404, { message: 'Not Found' });
  if (p === '') return json(200, { private: GH.isPrivate, permissions: { push: true } });
  if (p === '/contents/data') {
    const names = Object.keys(GH.files);
    if (!names.length) return json(404, { message: 'Not Found' });
    return json(200, names.map((n) => ({ type: 'file', name: n + '.json', sha: GH.files[n] })));
  }
  let m = p.match(/^\/git\/blobs\/(\w+)$/);
  if (m) return GH.blobs[m[1]] ? json(200, { content: Buffer.from(GH.blobs[m[1]]).toString('base64'), encoding: 'base64' }) : json(404, {});
  m = p.match(/^\/contents\/data\/(\w+)\.json$/);
  if (m && req.method() === 'PUT') {
    const body = JSON.parse(req.postData());
    if ((body.sha || null) !== (GH.files[m[1]] || null)) return json(409, { message: 'sha mismatch' });
    GH.puts++;
    return json(200, { content: { sha: putFile(m[1], Buffer.from(body.content, 'base64').toString('utf8')) } });
  }
  return json(404, { message: 'Not Found' });
}

function serve(page) {
  return page.route('**/*', (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === 'api.github.com') return github(route);
    if (u.hostname !== 'app.test') return route.fulfill({ status: 404, body: '' });
    let p = u.pathname.replace(/^\/lifezone/, '');
    if (p === '/' || p === '') p = '/index.html';
    if (p === '/sw.js') return route.fulfill({ status: 404, body: '' });
    const f = W + 'docs' + p;
    if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: '' });
    const ct = p.endsWith('.html') ? 'text/html' : p.endsWith('.js') ? 'text/javascript' : p.endsWith('.png') ? 'image/png' : 'application/json';
    return route.fulfill({ status: 200, contentType: ct, body: fs.readFileSync(f) });
  });
}

(async () => {
  const b = await chromium.launch(); const errs = [];
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, acceptDownloads: true });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  await serve(page);
  const html = fs.readFileSync(W + 'docs/index.html', 'utf8');
  ok(/LZ_CONFIG/.test(html) && /href="manifest\.webmanifest"/.test(html) && /apple-touch-icon/.test(html) && /noindex/.test(html), 'index.html: ayar, göreli manifest, ana ekran simgesi, noindex');
  ok(!/github_pat_|token/i.test(html) && fs.existsSync(W + 'docs/icon-512.png') && fs.existsSync(W + 'docs/.nojekyll'), 'sitede anahtar yok; simge ve .nojekyll var');

  // 1) Anahtar yok: giriş ekranı; yanlış anahtar ve herkese açık depo reddedilir.
  await page.goto('http://app.test/lifezone/'); await page.waitForTimeout(800);
  ok(await page.locator('#li-token').count() === 1 && await page.inputValue('#li-repo') === 'guzelhanac-52/lifezone-data', 'anahtar ekranı, veri deposu önceden dolu');
  await page.screenshot({ path: OUT + 'site-login.png' });
  await page.fill('#li-token', 'github_pat_yanlis'); await page.click('button:has-text("Bağlan")'); await page.waitForTimeout(400);
  ok(await page.locator('text=Anahtar geçersiz').count() === 1, 'yanlış anahtar uyarısı');
  GH.isPrivate = false;
  await page.fill('#li-token', GH.token); await page.click('button:has-text("Bağlan")'); await page.waitForTimeout(400);
  ok(await page.locator('text=herkese açık').count() === 1, 'veri deposu herkese açıksa bağlanmıyor');
  GH.isPrivate = true;
  await page.click('button:has-text("Bağlan")'); await page.waitForTimeout(4000);
  ok(await page.locator('nav.tabbar').count() === 1, 'doğru anahtarla uygulama açıldı');
  const types = readFile('types');
  ok(types && Object.keys(types).length > 20 && readFile('meta') && readFile('meta').seed, 'ilk açılışta hazır türler GitHub deposuna yazıldı (' + (types ? Object.keys(types).length : 0) + ')');

  // 2) Kayıt ekle -> GitHub'a gider.
  await page.evaluate(() => Store.save('activities', { id: 'x1', typeId: 'coffee', start: Date.now() - 3600e3, values: {} }));
  await page.waitForTimeout(2500);
  ok(!!(readFile('activities') || {}).x1, 'yeni kayıt GitHub deposuna yazıldı');

  // 3) Başka cihazdan gelen değişiklik: uygulamaya dönünce görünür.
  const acts = readFile('activities'); acts.r1 = { typeId: 'coffee', start: Date.now() - 7200e3, values: {}, note: 'iPad' }; putFile('activities', JSON.stringify(acts));
  await page.evaluate(() => Store.sync()); await page.waitForTimeout(800);
  ok(await page.evaluate(() => !!Store.get('activities', 'r1')), 'başka cihazdan eklenen kayıt göründü');

  // 4) Çakışma: başka cihaz yazmışken bu cihaz da yazar -> ikisi de kalır.
  const a2 = readFile('activities'); a2.ipad2 = { typeId: 'coffee', start: Date.now() - 9000e3, values: {} }; putFile('activities', JSON.stringify(a2));
  await page.evaluate(() => Store.save('activities', { id: 'iphone2', typeId: 'coffee', start: Date.now() - 8000e3, values: {} }));
  await page.waitForTimeout(3000);
  const a3 = readFile('activities');
  ok(a3.ipad2 && a3.iphone2 && a3.x1 && a3.r1, 'iki cihaz aynı anda yazınca ikisinin kaydı da korundu');
  ok(await page.evaluate(() => !!Store.get('activities', 'ipad2')), 'birleştirilen kayıt ekranda');

  // 5) Silme.
  await page.evaluate(() => Store.remove('activities', 'r1')); await page.waitForTimeout(2500);
  ok(!readFile('activities').r1, 'silinen kayıt GitHub\'dan da silindi');

  // 6) Çevrimdışı: kuyrukta bekler, yenilemeden sonra da durur, bağlantı gelince gider.
  GH.down = true;
  await page.evaluate(() => Store.save('activities', { id: 'off1', typeId: 'coffee', start: Date.now() - 600e3, values: {} }));
  await page.waitForTimeout(2500);
  ok(!readFile('activities').off1 && await page.evaluate(() => Store.pending.has('activities/off1')), 'bağlantı yokken kayıt kuyrukta');
  await page.reload(); await page.waitForTimeout(1500);
  ok(await page.evaluate(() => !!Store.get('activities', 'off1') && !!Store.get('activities', 'x1')), 'bağlantısız yenilemede önbellek + kuyruk ekranda');
  GH.down = false;
  await page.evaluate(() => Store.sync()); await page.waitForTimeout(3000);
  ok(!!readFile('activities').off1 && await page.evaluate(() => Store.pending.size === 0), 'bağlantı gelince kuyruk GitHub\'a gönderildi');

  // 7) Yedeği indir.
  await page.click('.tabbar >> text=Ayarlar'); await page.waitForTimeout(300);
  ok(await page.locator('text=Gizli GitHub deposu').count() === 1, 'Ayarlar: depolama gizli GitHub deposu');
  ok(/^Lifezone v\d+\.\d+$/.test(await page.textContent('#app-version')), 'Ayarlar: sürüm numarası görünüyor (' + await page.textContent('#app-version') + ')');
  await page.screenshot({ path: OUT + 'site-settings.png', fullPage: true });
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }), page.click('#backup-dl')]);
  const file = OUT + 'yedek.json'; await dl.saveAs(file);
  const bk = JSON.parse(fs.readFileSync(file, 'utf8'));
  ok(bk.app === 'lifezone' && bk.data.activities.some((a) => a.id === 'x1') && bk.data.types.length > 20, 'yedek dosyası tüm kayıtları içeriyor (' + dl.suggestedFilename() + ')');

  // 8) Yedekten yükle (artifact'tan taşıma): yerine geçer.
  const art = JSON.parse(JSON.stringify(bk));
  art.data.activities = [{ id: 'old1', typeId: 'coffee', start: Date.now() - 86400e3 * 3, values: {}, note: 'artifactten' }];
  art.data.places = [{ id: 'pp', name: 'Gimsa Park', city: 'Ankara', lat: 39.97, lon: 32.62 }];
  fs.writeFileSync(OUT + 'artifact-yedek.json', JSON.stringify(art));
  await page.setInputFiles('#backup-up', OUT + 'artifact-yedek.json');
  await page.waitForTimeout(300);
  ok(await page.locator('.confirm >> text=1 aktivite').count() === 1, 'yükleme öncesi sayılarla onay soruluyor');
  await page.click('.confirm button:has-text("Yedeği yükle")'); await page.waitForTimeout(3500);
  const ids = await page.evaluate(() => Store.list('activities').map((a) => a.id).join());
  ok(ids === 'old1' && Object.keys(readFile('activities')).join() === 'old1' && readFile('places').pp, 'yedek yüklendi; eski kayıtlar yerine geçti, GitHub da aynı');

  // 9) Anahtar iptal edilirse giriş ekranına döner.
  GH.token = 'github_pat_yeni';
  await page.evaluate(() => Store.sync()); await page.waitForTimeout(800);
  ok(await page.locator('text=süresi dolmuş').count() === 1, 'geçersiz anahtarda yeniden anahtar isteniyor');
  await page.fill('#li-token', 'github_pat_yeni'); await page.click('button:has-text("Bağlan")'); await page.waitForTimeout(2000);
  ok(await page.locator('nav.tabbar').count() === 1, 'yeni anahtarla devam');

  // 10) Çıkış.
  await page.click('.tabbar >> text=Ayarlar'); await page.waitForTimeout(200);
  await page.click('#sign-out'); await page.click('.confirm button:has-text("Çıkış yap")');
  await page.waitForTimeout(1200);
  ok(await page.locator('#li-token').count() === 1 && await page.evaluate(() => !localStorage.getItem('lifezone.gh.auth') && !localStorage.getItem('lifezone.gh.cache')), 'çıkışta anahtar ve önbellek silindi');

  // 11) Artifact sürümü: yedek düğmeleri orada da var, GitHub kodu çalışmıyor.
  const art2 = await ctx.newPage(); art2.on('pageerror', (e) => errs.push('PAGEERR(artifact) ' + e.message));
  await art2.route('**/*', (route) => { const u = route.request().url();
    const map = { 'standalone.umd.js': 'vendor/preact-htm.umd.js', 'leaflet/1.9.4/leaflet.js': 'vendor/leaflet.js', 'leaflet.markercluster.js': 'vendor/leaflet.markercluster.js' };
    for (const k in map) if (u.includes(k)) return route.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(W + map[k]) });
    if (u.startsWith('http://art.test')) return route.fulfill({ status: 200, contentType: 'text/html', body: fs.readFileSync(W + 'dist/lifezone.html', 'utf8') });
    return route.fulfill({ status: 404, body: '' }); });
  await art2.goto('http://art.test/'); await art2.waitForTimeout(800);
  await art2.click('.tabbar >> text=Ayarlar'); await art2.waitForTimeout(300);
  ok(await art2.locator('#backup-dl').count() === 1 && await art2.locator('#sign-out').count() === 0, 'artifact: Yedeği indir var, Çıkış yok');
  const [dl2] = await Promise.all([art2.waitForEvent('download', { timeout: 5000 }), art2.click('#backup-dl')]);
  ok(/^lifezone-yedek-\d{4}-\d{2}-\d{2}\.json$/.test(dl2.suggestedFilename()), 'artifact: yedek indiriliyor');

  console.log(errs.length ? errs.join('\n') : 'NO PAGE ERRORS');
  if (errs.length) process.exitCode = 1;
  await b.close();
})();
