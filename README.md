# Lifezone

Ahmet'in kişisel hayat takip uygulaması (PWA, iPhone/iPad/bilgisayar). Bu depo yalnızca KODU içerir; **kayıtlar burada değil**, ayrı gizli depoda.

## Nasıl çalışır
- **Kod:** `src/*.js` (Preact + htm, Leaflet), `src/app.css`.
- **Site:** `node build-site.js` → `docs/`. GitHub Pages: Settings › Pages › main, `/docs`. Adres: https://guzelhanac-52.github.io/Lifezone/
- **Kayıtlar:** gizli depo `guzelhanac-52/lifezone-data`, her koleksiyon `data/<koleksiyon>.json` (`{ id: belge }`). Uygulama GitHub API ile, yalnızca o depoya yetkili kişisel erişim anahtarıyla (fine-grained, Contents: Read and write) okur/yazar (`src/sync.js`). Anahtar yalnızca cihazda (localStorage) durur, sitede/kodda yoktur. Veri deposu herkese açıksa uygulama bağlanmayı reddeder.
- **Senkron:** açılışta ve uygulamaya dönünce + dakikada bir değişen dosyalar indirilir; yazımlar 1,5 sn sonra gönderilir; çakışmada GitHub'daki alınır, bekleyen yazımlar üstüne uygulanır. Bağlantı yokken kuyruk + önbellek.
- **Eski Claude artifact sürümü:** `node build.js` → `dist/lifezone.html` (aynı kod, Claude db ile). Ayarlar › Kayıtlar › Yedeği indir / Yedekten yükle ile veri taşınır.

## Değişiklik yaparken
1. `src/` içinde değiştir.
2. `node build.js && node build-site.js`
3. Tüm testler: `./runall.sh /tmp/e2e-out` (Playwright). `e2e-site.js` site/anahtar/senkron/yedek testidir. `e2e-test.js` eski ve bozuk (2026-11'den beri).
4. `docs/` ile birlikte commit + push (main); GitHub Pages 1-2 dakikada yayınlar.
