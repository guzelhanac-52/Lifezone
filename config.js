// Kendi sitesinin ayarları. Depo gizli (private) olduğu için burada durabilir.
// supabaseKey: Supabase'in "publishable"/"anon" anahtarı (tarayıcıya açık olması normaldir; veriyi RLS korur).
// gateSecret: giriş çerezini imzalar; Cloudflare'de GATE_SECRET ortam değişkeni varsa o kullanılır.
module.exports = {
  supabaseUrl: 'https://YOUR-PROJECT.supabase.co',
  supabaseKey: 'YOUR-PUBLISHABLE-KEY',
  gateSecret: '2e255da7b8393ab435dd9f4e5aaf963e9be7fce078305e5b97f798991e850ad1',
};
