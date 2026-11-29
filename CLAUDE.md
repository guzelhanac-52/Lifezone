# Lifezone için kurallar

- Kullanıcı Ahmet, Türkçe konuşur. Uygulama yalnızca onun için. Telefondan çalışır; adımları kısa ve tek tek yaz.
- KURAL: Önceki sürümdeki HİÇBİR özellik çıkarılmamalı/unutulmamalı. Her değişiklikten önce ilgili kodu oku; sonra `./runall.sh` ile tüm e2e testlerini çalıştır ve eski özelliklerin durduğunu doğrula (`e2e-test.js` zaten bozuk).
- Bu depo herkese açık (GitHub Pages ücretsiz olsun diye). Koda ASLA kişisel veri, anahtar ya da kayıt koyma. Kayıtlar gizli `guzelhanac-52/lifezone-data` deposunda.
- Değişiklikten sonra `node build.js && node build-site.js`, `docs/` dahil commit + push (main).
- Veri göçleri `src/core.js` içinde `SEED_VERSION` ve `maybeSeed` (`if (v < N && v > 0)`) ile yapılır.
- Her güncellemede `src/core.js` içindeki `APP_VERSION`'ı 0.01 artır (v0.15, v0.16 …; v1.0'a yalnızca Ahmet 'tam istediğim gibi' deyince geçilir) (Ayarlar'ın en altında görünür) ve Ahmet'e yeni sürüm numarasını söyle; böylece güncellemenin geldiğini görür.
