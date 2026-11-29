# Lifezone için kurallar

- Kullanıcı Ahmet, Türkçe konuşur. Uygulama yalnızca onun için.
- KURAL: Önceki sürümdeki HİÇBİR özellik çıkarılmamalı/unutulmamalı. Her değişiklikten önce ilgili kodu oku; sonra `./runall.sh` ile tüm e2e testlerini çalıştır ve eski özelliklerin durduğunu doğrula (`e2e-test.js` zaten bozuk).
- Kod da gizli kalmalı: depo private kalır; `functions/_middleware.js` giriş kapısını gevşetme.
- Değişiklikten sonra `node build.js && node build-site.js`, `site/` ve `lib/` dahil commit + push (main). Cloudflare Pages `site/` klasörünü yayınlar.
- Veri göçleri `core.js` içinde `SEED_VERSION` ve `maybeSeed` (`if (v < N && v > 0)`) ile yapılır.
