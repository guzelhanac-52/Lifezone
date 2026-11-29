# Lifezone

Ahmet'in kişisel hayat takip uygulaması (PWA). Gizli depo; kod ve veriler yalnızca Ahmet'e açık.

## Nasıl çalışır
- **Kod:** `src/*.js` (Preact + htm, Leaflet), `src/app.css`.
- **Site:** `node build-site.js` → `site/` (Cloudflare Pages bunu yayınlar; derleme komutu yok, çıktı klasörü `site`).
- **Giriş kapısı:** `functions/_middleware.js` (Cloudflare Pages Functions). Siteye ve koda yalnızca Supabase hesabıyla giriş yapan erişir; 1 yıllık imzalı çerez.
- **Veri:** Supabase `public.docs` tablosu (`user_id, coll, id, body jsonb`), RLS ile yalnızca sahibine açık, Realtime ile cihazlar arası anında senkron. Bağlantı yokken yazımlar kuyrukta bekler.
- **Ayarlar:** `config.js` (Supabase adresi, publishable anahtar, çerez sırrı). `lib/lz-config.js` derlemede üretilir.
- **Eski Claude artifact sürümü:** `node build.js` → `dist/lifezone.html` (aynı kod, Claude db ile). Ayarlar › Kayıtlar › Yedeği indir / Yedekten yükle ile veri taşınır.

## Değişiklik yaparken
1. `src/` içinde değiştir.
2. `node build.js && node build-site.js`
3. Tüm testler: `./runall.sh /tmp/e2e-out` (Playwright). `e2e-site.js` site/giriş/senkron/yedek testidir. `e2e-test.js` eski ve bozuk (2026-11'den beri).
4. `site/` ve `lib/` ile birlikte commit + push; Cloudflare birkaç dakikada yayınlar.

## Supabase kurulumu (bir kez)
```sql
create table public.docs (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  coll text not null, id text not null, body jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, coll, id)
);
alter table public.docs enable row level security;
create policy "sadece_ben" on public.docs for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
alter publication supabase_realtime add table public.docs;
```
Authentication'da tek kullanıcı (Ahmet) elle eklenir, yeni kayıt (sign up) kapatılır.
