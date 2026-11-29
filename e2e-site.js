// Kendi sitesi (site/): giriş ekranı, Supabase senkronu (sahte sunucu), çevrimdışı kuyruk, yedek indir/yükle.
// Önce: node build-site.js
const { chromium } = require('playwright'); const fs = require('fs');
const W = __dirname + '/', OUT = process.env.SHOTS || '/tmp/shots/';
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };

// Tarayıcıda çalışan sahte Supabase istemcisi (window.__srv = sunucu tablosu).
const FAKE = `
window.__srv = window.__srv || { rows: JSON.parse(localStorage.getItem('__srv') || '[]'), ups: 0, dels: 0, down: false, subs: [] };
(function(){
  var S = window.__srv;
  function persist(){ localStorage.setItem('__srv', JSON.stringify(S.rows)); }
  function q(table){
    var st = { filters: [] };
    var api = {
      select: function(){ st.op='select'; return api; },
      order: function(){ return api; },
      range: function(a,b){ st.range=[a,b]; return api; },
      eq: function(k,v){ st.filters.push(function(r){ return r[k]===v; }); return api; },
      in: function(k,vs){ st.filters.push(function(r){ return vs.indexOf(r[k])>=0; }); return api; },
      upsert: function(rows){ st.op='upsert'; st.rows=rows; return api; },
      delete: function(){ st.op='delete'; return api; },
      then: function(res, rej){
        if (S.down) return Promise.resolve({ data:null, error:{ message:'offline', code:'net' } }).then(res, rej);
        var out;
        if (st.op==='select') { var all = S.rows.slice().sort(function(a,b){ return (a.coll+a.id) < (b.coll+b.id) ? -1 : 1; }); out = { data: all.slice(st.range[0], st.range[1]+1).map(function(r){ return { coll:r.coll, id:r.id, body:r.body }; }), error:null }; }
        else if (st.op==='upsert') { S.ups += st.rows.length; st.rows.forEach(function(r){ S.rows = S.rows.filter(function(x){ return !(x.coll===r.coll && x.id===r.id); }); S.rows.push(JSON.parse(JSON.stringify(r))); }); persist(); out = { data:null, error:null }; }
        else if (st.op==='delete') { var before=S.rows.length; S.rows = S.rows.filter(function(r){ return !st.filters.every(function(f){ return f(r); }); }); S.dels += before-S.rows.length; persist(); out = { data:null, error:null }; }
        return Promise.resolve(out).then(res, rej);
      }
    };
    return api;
  }
  var session = JSON.parse(localStorage.getItem('__sess') || 'null');
  window.supabase = { createClient: function(){ return {
    auth: {
      getSession: function(){ return Promise.resolve({ data: { session: session } }); },
      setSession: function(t){ session = { access_token: t.access_token, user: { id: 'u1' } }; localStorage.setItem('__sess', JSON.stringify(session)); return Promise.resolve({ data: { session: session } }); },
      signInWithPassword: function(c){ if (c.password !== 'dogru') return Promise.resolve({ data:{}, error:{ message:'Invalid login credentials' } }); session = { user: { id: 'u1' } }; localStorage.setItem('__sess', JSON.stringify(session)); return Promise.resolve({ data: { user: session.user, session: session }, error: null }); },
      signOut: function(){ session = null; localStorage.removeItem('__sess'); return Promise.resolve({}); },
    },
    from: q,
    channel: function(){ var ch = { on: function(a,b,fn){ S.subs.push(fn); return ch; }, subscribe: function(){ return ch; } }; return ch; },
  }; } };
})();`;

(async () => {
  const b = await chromium.launch(); const errs = [];
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, acceptDownloads: true });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts|Failed to load resource/.test(m.text())) errs.push('CONSOLE ' + m.text()); });
  await page.route('**/*', (route) => {
    const u = new URL(route.request().url());
    if (u.hostname !== 'app.test') return route.fulfill({ status: 404, body: '' });
    let p = u.pathname === '/' ? '/index.html' : u.pathname;
    if (p === '/vendor/supabase.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: FAKE });
    if (p === '/sw.js') return route.fulfill({ status: 404, body: '' });
    const f = W + 'site' + p;
    if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: '' });
    const ct = p.endsWith('.html') ? 'text/html' : p.endsWith('.js') ? 'text/javascript' : p.endsWith('.png') ? 'image/png' : 'application/json';
    return route.fulfill({ status: 200, contentType: ct, body: fs.readFileSync(f) });
  });
  const html = fs.readFileSync(W + 'site/index.html', 'utf8');
  ok(/LZ_CONFIG/.test(html) && /manifest\.webmanifest/.test(html) && /apple-touch-icon/.test(html), 'index.html: ayar, manifest, ana ekran simgesi');
  ok(fs.existsSync(W + 'site/icon-512.png') && fs.existsSync(W + 'site/sw.js') && fs.existsSync(W + 'lib/lz-config.js'), 'simge, service worker, kapı ayarı üretildi');

  // 1) Oturum yok: giriş ekranı.
  await page.goto('http://app.test/'); await page.waitForTimeout(800);
  ok(await page.locator('#li-email').count() === 1, 'oturum yokken giriş ekranı');
  await page.fill('#li-email', 'ahmet@example.com'); await page.fill('#li-pw', 'yanlis'); await page.click('button:has-text("Giriş yap")');
  await page.waitForTimeout(300);
  ok(await page.locator('text=E-posta ya da şifre yanlış').count() === 1, 'yanlış şifre uyarısı');
  await page.fill('#li-pw', 'dogru'); await page.click('button:has-text("Giriş yap")');
  await page.waitForTimeout(1500);
  ok(await page.locator('nav.tabbar').count() === 1, 'doğru şifreyle uygulama açıldı');
  const seeded = await page.evaluate(() => window.__srv.rows.length);
  ok(seeded > 20, 'ilk açılışta hazır türler sunucuya yazıldı (' + seeded + ')');
  ok(await page.evaluate(() => window.__srv.rows.some((r) => r.coll === 'meta' && r.id === 'seed')), 'meta/seed sunucuda');

  // 2) Kayıt ekle -> sunucuya gider.
  await page.evaluate(() => Store.save('activities', { id: 'x1', typeId: 'coffee', start: Date.now() - 3600e3, values: {} }));
  await page.waitForTimeout(800);
  ok(await page.evaluate(() => window.__srv.rows.some((r) => r.coll === 'activities' && r.id === 'x1')), 'yeni kayıt sunucuya yazıldı');

  // 3) Başka cihazdan gelen değişiklik (gerçek zamanlı).
  await page.evaluate(() => { const row = { coll: 'activities', id: 'r1', body: { typeId: 'coffee', start: Date.now() - 7200e3, values: {}, note: 'iPad' } }; window.__srv.rows.push(row); window.__srv.subs.forEach((f) => f({ eventType: 'INSERT', new: row })); });
  await page.waitForTimeout(300);
  ok(await page.evaluate(() => !!Store.get('activities', 'r1')), 'başka cihazdan gelen kayıt göründü');
  await page.evaluate(() => { window.__srv.rows = window.__srv.rows.filter((r) => r.id !== 'r1'); window.__srv.subs.forEach((f) => f({ eventType: 'DELETE', old: { coll: 'activities', id: 'r1' } })); });
  await page.waitForTimeout(200);
  ok(await page.evaluate(() => !Store.get('activities', 'r1')), 'başka cihazda silinen kayıt kalktı');

  // 4) Çevrimdışı: kuyrukta bekler, yenilemeden sonra da durur, bağlantı gelince gider.
  await page.evaluate(() => { window.__srv.down = true; Store.save('activities', { id: 'off1', typeId: 'coffee', start: Date.now() - 600e3, values: {} }); });
  await page.waitForTimeout(1500);
  ok(await page.evaluate(() => !window.__srv.rows.some((r) => r.id === 'off1') && Store.pending.has('activities/off1')), 'bağlantı yokken kayıt kuyrukta');
  await page.reload(); await page.waitForTimeout(400);
  await page.evaluate(() => { window.__srv.down = false; });
  await page.evaluate(() => Store.flush()); await page.waitForTimeout(1200);
  ok(await page.evaluate(() => window.__srv.rows.some((r) => r.id === 'off1') && !!Store.get('activities', 'off1') && Store.pending.size === 0), 'yenilemeden sonra kuyruk sunucuya gönderildi');
  ok(await page.evaluate(() => !!Store.get('activities', 'x1')), 'yenileyince kayıtlar sunucudan geldi');

  // 5) Yedeği indir.
  await page.click('.tabbar >> text=Ayarlar'); await page.waitForTimeout(300);
  ok(await page.locator('text=Supabase (sadece sen)').count() === 1, 'Ayarlar: depolama Supabase');
  await page.screenshot({ path: OUT + 'site-settings.png', fullPage: true });
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }), page.click('#backup-dl')]);
  const file = OUT + 'yedek.json'; await dl.saveAs(file);
  const bk = JSON.parse(fs.readFileSync(file, 'utf8'));
  ok(bk.app === 'lifezone' && bk.data.activities.some((a) => a.id === 'x1') && bk.data.types.length > 20, 'yedek dosyası tüm kayıtları içeriyor (' + dl.suggestedFilename() + ')');

  // 6) Yedekten yükle: yerine geçer.
  const art = JSON.parse(JSON.stringify(bk));
  art.data.activities = [{ id: 'old1', typeId: 'coffee', start: Date.now() - 86400e3 * 3, values: {}, note: 'artifactten' }];
  art.data.places = [{ id: 'pp', name: 'Gimsa Park', city: 'Ankara', lat: 39.97, lon: 32.62 }];
  fs.writeFileSync(OUT + 'artifact-yedek.json', JSON.stringify(art));
  await page.setInputFiles('#backup-up', OUT + 'artifact-yedek.json');
  await page.waitForTimeout(300);
  ok(await page.locator('.confirm >> text=1 aktivite').count() === 1, 'yükleme öncesi sayılarla onay soruluyor');
  await page.click('.confirm button:has-text("Yedeği yükle")'); await page.waitForTimeout(1500);
  const after = await page.evaluate(() => ({ ids: Store.list('activities').map((a) => a.id), srv: window.__srv.rows.filter((r) => r.coll === 'activities').map((r) => r.id), place: !!Store.get('places', 'pp') }));
  ok(after.ids.join() === 'old1' && after.srv.join() === 'old1' && after.place, 'yedek yüklendi; eski kayıtlar yerine geçti, sunucu da aynı');

  // 7) Çıkış.
  await page.click('#sign-out'); await page.click('.confirm button:has-text("Çıkış yap")');
  await page.waitForTimeout(500);
  ok(/\/logout$/.test(page.url()), 'çıkış /logout adresine gitti');

  // 8) Artifact sürümü: yedek düğmeleri orada da var, bulut kodu karışmıyor.
  const art2 = await ctx.newPage(); art2.on('pageerror', (e) => errs.push('PAGEERR(artifact) ' + e.message));
  await art2.route('**/*', (route) => { const u = route.request().url();
    const map = { 'standalone.umd.js': 'vendor/preact-htm.umd.js', 'leaflet/1.9.4/leaflet.js': 'vendor/leaflet.js', 'leaflet.markercluster.js': 'vendor/leaflet.markercluster.js' };
    for (const k in map) if (u.includes(k)) return route.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(W + map[k]) });
    if (u.startsWith('http://app.test')) return route.fulfill({ status: 200, contentType: 'text/html', body: fs.readFileSync(W + 'dist/lifezone.html', 'utf8') });
    return route.fulfill({ status: 404, body: '' }); });
  await art2.goto('http://app.test/'); await art2.waitForTimeout(800);
  await art2.click('.tabbar >> text=Ayarlar'); await art2.waitForTimeout(300);
  ok(await art2.locator('#backup-dl').count() === 1 && await art2.locator('#sign-out').count() === 0, 'artifact: Yedeği indir var, Çıkış yok');
  const [dl2] = await Promise.all([art2.waitForEvent('download', { timeout: 5000 }), art2.click('#backup-dl')]);
  ok(/^lifezone-yedek-\d{4}-\d{2}-\d{2}\.json$/.test(dl2.suggestedFilename()), 'artifact: yedek indiriliyor');

  console.log(errs.length ? errs.join('\n') : 'NO PAGE ERRORS');
  if (errs.length) process.exitCode = 1;
  await b.close();
})();
