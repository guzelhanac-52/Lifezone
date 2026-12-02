# Lifezone için kurallar

- Kullanıcı Ahmet, Türkçe konuşur. Uygulama yalnızca onun için. Telefondan çalışır; adımları kısa ve tek tek yaz.
- KURAL: Önceki sürümdeki HİÇBİR özellik çıkarılmamalı/unutulmamalı. Her değişiklikten önce ilgili kodu oku; sonra testleri çalıştır ve eski özelliklerin durduğunu doğrula. TEST HIZI (2026-12-02, Ahmet seçti): küçük değişiklikte sadece ilgili e2e testlerini (değişen özelliğin ve dokunulan ekranların testleri, ör. `node e2e-cycle.js`) çalıştır; `./runall.sh` ile hepsini yalnız büyük/ortak koda (core.js, ui.js, ortak ekranlar) dokunan değişikliklerde çalıştır (`e2e-test.js` zaten bozuk).
- Bu depo herkese açık (GitHub Pages ücretsiz olsun diye). Koda ASLA kişisel veri, anahtar ya da kayıt koyma. Kayıtlar gizli `guzelhanac-52/lifezone-data` deposunda.
- Değişiklikten sonra `node build.js && node build-site.js`, `docs/` dahil commit + push (main).
- Veri göçleri `src/core.js` içinde `SEED_VERSION` ve `maybeSeed` (`if (v < N && v > 0)`) ile yapılır.
- Her güncellemede `src/core.js` içindeki `APP_VERSION`'ı 0.01 artır (v0.15, v0.16 …; v1.0'a yalnızca Ahmet 'tam istediğim gibi' deyince geçilir) (Ayarlar'ın en altında görünür) ve Ahmet'e yeni sürüm numarasını söyle; böylece güncellemenin geldiğini görür. SÜRÜM NUMARASI (2026-12-02, Ahmet): sayı çok artmasın diye AYNI KONUDA art arda düzeltmelerde ara numara kullan, NOKTALI yaz (2026-12-02 Ahmet, ileride karışmasın): v0.37 → v0.37.2 → v0.37.3 …; yeni bir konuya geçince 0.01 artır (v0.38).
