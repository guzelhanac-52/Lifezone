const fs = require('fs');
const { Document, Packer, Paragraph, TextRun, HeadingLevel, Table, TableRow, TableCell, WidthType, ShadingType, AlignmentType, LevelFormat, TableOfContents, PageBreak, Footer, PageNumber, BorderStyle, Header } = require('docx');

const ACCENT = '0E7C74', INK = '16202A', MUTED = '5E6B78', LINE = 'DBE1E7', SOFT = 'E8F4F2', CODEBG = 'F3F5F7';
const W = 9026; // A4 içerik genişliği (2.5 cm kenar boşluğu ~ 11906-2*1440)
const t = (text, o = {}) => new TextRun({ text, ...o });
// Basit satır içi biçim: `kod` ve **kalın**
function runs(s, base = {}) {
  const out = [];
  const re = /(`[^`]+`|\*\*[^*]+\*\*)/g;
  let i = 0, m;
  while ((m = re.exec(s))) {
    if (m.index > i) out.push(t(s.slice(i, m.index), base));
    const tok = m[0];
    if (tok.startsWith('`')) out.push(t(tok.slice(1, -1), { ...base, font: 'Consolas', size: 19, color: '0B5D57' }));
    else out.push(t(tok.slice(2, -2), { ...base, bold: true }));
    i = m.index + tok.length;
  }
  if (i < s.length) out.push(t(s.slice(i), base));
  return out;
}
const P = (s, o = {}) => new Paragraph({ children: runs(s), spacing: { after: 120, line: 300 }, ...o });
const H1 = (s) => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [t(s)], spacing: { before: 480 } });
const H2 = (s) => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [t(s)] });
const H3 = (s) => new Paragraph({ heading: HeadingLevel.HEADING_3, children: [t(s)] });
const B = (s, level = 0) => new Paragraph({ numbering: { reference: 'bul', level }, children: runs(s), spacing: { after: 60, line: 290 } });
let NI = 0; const NEWLIST = () => { NI++; return []; };
const N = (s) => new Paragraph({ numbering: { reference: 'num', level: 0, instance: NI }, children: runs(s), spacing: { after: 60, line: 290 } });
const CODE = (lines) => lines.map((l, i) => new Paragraph({
  children: [t(l || ' ', { font: 'Consolas', size: 18, color: INK })],
  shading: { type: ShadingType.CLEAR, fill: CODEBG, color: 'auto' },
  spacing: { before: i === 0 ? 80 : 0, after: i === lines.length - 1 ? 160 : 0, line: 260 },
  indent: { left: 200, right: 200 },
}));
const NOTE = (s) => new Paragraph({
  children: runs(s, { color: INK }), shading: { type: ShadingType.CLEAR, fill: SOFT, color: 'auto' },
  border: { left: { style: BorderStyle.SINGLE, size: 18, color: ACCENT, space: 8 } },
  spacing: { before: 120, after: 160, line: 290 }, indent: { left: 160, right: 160 },
});
const border = { style: BorderStyle.SINGLE, size: 4, color: LINE };
const borders = { top: border, bottom: border, left: border, right: border };
function TABLE(widths, head, rows) {
  const total = widths.reduce((a, b) => a + b, 0);
  const cell = (s, w, h) => new TableCell({
    width: { size: w, type: WidthType.DXA }, borders,
    shading: h ? { type: ShadingType.CLEAR, fill: ACCENT, color: 'auto' } : undefined,
    margins: { top: 70, bottom: 70, left: 110, right: 110 },
    children: String(s).split('\n').map((line) => new Paragraph({ children: runs(line, h ? { bold: true, color: 'FFFFFF', size: 19 } : { size: 19 }), spacing: { after: 30, line: 260 } })),
  });
  return [new Table({
    width: { size: total, type: WidthType.DXA }, columnWidths: widths,
    rows: [new TableRow({ tableHeader: true, children: head.map((h, i) => cell(h, widths[i], true)) }),
      ...rows.map((r) => new TableRow({ children: r.map((c, i) => cell(c, widths[i], false)) }))],
  }), new Paragraph({ children: [], spacing: { after: 120 } })];
}

const C = [];
const LINK = 'https://claude.ai/artifact/AmHbBera8GUcWmWntvZPPK';
// ---------- Kapak ----------
C.push(
  new Paragraph({ children: [], spacing: { before: 2400 } }),
  new Paragraph({ children: [t('LIFEZONE', { bold: true, size: 64, color: ACCENT, characterSpacing: 60 })], spacing: { after: 120 } }),
  new Paragraph({ children: [t('Uygulama Rehberi', { size: 40, color: INK })], spacing: { after: 480 } }),
  new Paragraph({ children: [t('Ne yaptık, neler var, nasıl kullanılır? Kod yok, sade anlatım.', { size: 24, color: MUTED })], spacing: { after: 1200, line: 320 } }),
  ...TABLE([2600, 6426], ['Bilgi', 'Değer'], [
    ['Sürüm', 'Web sürümü 3 (arşiv, bilet ve planlı etkinlikler dahil)'],
    ['Tarih', '2 Kasım 2026'],
    ['Sahibi', 'Ahmet'],
    ['Adres', LINK],
    ['Kimler görebilir', 'Yalnızca Ahmet'],
  ]),
  new Paragraph({ children: [new PageBreak()] }),
);

// 1
C.push(H1('1. Lifezone nedir?'),
  P('Lifezone, gün içinde yaptığın her şeyi tek bir yerde kaydettiğin kişisel bir hayat takip uygulaması. Uyku, halısaha, sinema, kahve, seyahat, tıraş... Ne yaptıysan birkaç dokunuşla eklersin, gerisini uygulama düzenler.'),
  H2('Ana fikir: bir kayıt, dört yer'),
  P('Bir aktivite eklediğinde o tek kayıt aynı anda dört yere düşer. Ayrı ayrı yazmana gerek kalmaz.'),
  ...TABLE([2400, 6626], ['Nereye düşer?', 'Ne olur?'], [
    ['Akış ve takvim', 'Kayıt saatine göre zaman çizelgesinde ve takvimde o günün altında görünür.'],
    ['Para', 'Bir ücreti varsa otomatik olarak gider (veya gelir) olarak yazılır.'],
    ['İstatistikler', 'O aktivite türünün sayısına, süresine, harcamasına ve puan ortalamasına eklenir.'],
    ['Harita', 'Bir mekân seçtiysen haritaya iğne olarak düşer ve o günün rotasına eklenir.'],
  ]),
  NOTE('**Örnek:** Akşam halısaha maçı ekledin, ücreti 150 TL, yeri "Yıldız Halısaha", skor 7-5, 2 gol attın. Bu tek kayıt akışta görünür, Para sekmesine "Spor" gideri olarak yazılır, halısaha istatistiklerine golün eklenir ve mekân haritada belirir.'),
  H2('Nasıl buraya geldik?'),
  B('İlk plan iPhone ve iPad için gerçek bir uygulama yapmaktı ve ilk sürümün kodu yazıldı.'),
  B('Ama iPhone uygulaması yüklemek için Mac bilgisayar ve yıllık ücretli Apple hesabı gerekiyor. İkisi de yok.'),
  B('Bu yüzden şimdilik kurulum gerektirmeyen, bağlantıya tıklayınca açılan bir web sayfası yaptık.'),
  B('İleride bu sayfayı gerçek bir uygulamaya dönüştüreceğiz. iPhone kodu yedekte duruyor.'),
);

// 2
C.push(H1('2. Nasıl açılır ve kim görebilir?'),
  H2('Açmak'),
  N('Bağlantıyı aç: ' + LINK),
  N('Claude hesabınla giriş yapmış olman yeterli. Kurulum yok, ücret yok.'),
  N('iPhone ve iPad\'de aynı Claude hesabıyla açarsan veriler ikisinde de aynı görünür (senkron).'),
  H2('Ana ekrana eklemek'),
  P('Her seferinde bağlantıyı aramamak için iPhone veya iPad\'de Safari ile aç, alttaki **Paylaş** düğmesine bas ve **Ana Ekrana Ekle**\'yi seç. Böylece bir uygulama gibi ikonla açılır.'),
  H2('Gizlilik'),
  NOTE('Veriler senin Claude hesabının kişisel alanında saklanır. Sayfa yalnızca sana açıktır. Başka biri bağlantıyı bulsa bile senin kayıtlarını göremez. Claude bile bu kayıtları okuyamaz.'),
);

// 3 Sekmeler
C.push(H1('3. Sekmeler'),
  P('Ekranın altında altı sekme var. Ortadaki **+** düğmesi hızlı ekleme içindir.'),
  ...TABLE([1700, 7326], ['Sekme', 'Ne işe yarar?'], [
    ['Akış', 'Bütün kayıtların gün gün, en yeniden eskiye listesi.'],
    ['Takvim', 'Ay görünümü. Hangi gün ne yaptığını renkli noktalarla gösterir.'],
    ['+ (Ekle)', 'Yeni aktivite ekleme. En hızlı yol.'],
    ['Harita', 'Gittiğin yerler. Günlük rota (zaman çizelgesi) ve tüm mekânlar.'],
    ['Para', 'Aylık gelir, gider ve kalan para.'],
    ['Daha', 'Rutinler, Arşivim, İstatistikler, Türler ve Mekânlarım.'],
  ]),
  H2('3.1 Akış'),
  B('**Yaklaşanlar:** ileri tarihli (planlı) kayıtlar en üstte, kaç gün kaldığıyla birlikte durur. Bilet aldığın sinema, konser, randevu gibi.'),
  B('Altında bugünün rutinleri bir şerit halinde durur. Dokununca işaretlenir.'),
  B('Kayıtlar günlere ayrılmış olarak listelenir. Her kayıtta tür ikonu, saat, süre, ücret ve mekân görünür.'),
  B('Arama kutusuyla kayıtlar içinde arama yapılabilir (ör. bir film adı veya mekân).'),
  B('Tür filtresiyle sadece belli bir türü (ör. sadece Sinema) gösterebilirsin.'),
  B('Bir kayda dokununca ayrıntısı açılır. Buradan düzenleyebilir veya silebilirsin.'),
  H2('3.2 Takvim'),
  B('Ayın her günü bir kutu. O gün yapılan aktiviteler, türlerinin rengiyle küçük noktalar olarak görünür.'),
  B('Bir güne dokununca o günün kayıtları altta listelenir.'),
  B('Oklarla önceki ve sonraki aylara geçilir.'),
  H2('3.3 + (Ekle)'),
  B('**Tekrarla:** En son eklediğin kayıtlar üstte durur. Birine dokunursan aynı bilgilerle (tür, mekân, ücret) yeni bir kayıt hazırlanır. Her gün gittiğin kahveciyi tek dokunuşla eklersin.'),
  B('**Tür seç:** Altta bütün aktivite türleri ikonlarıyla ızgara halinde durur. Birini seçince o türün formu açılır.'),
  B('Formda saat otomatik olarak "şimdi" gelir. İleri bir tarih seçersen kayıt planlı olur.'),
  B('**Arşive ekle:** En altta kitap, dergi, gazete, dizi, PS5 ve PC oyunu gibi arşiv türleri var. Satın aldığın veya listene eklediğin şeyler buradan girilir (Bölüm 5).'),
  H2('3.4 Harita'),
  P('Haritanın iki görünümü var:'),
  B('**Zaman çizelgesi:** Google Haritalar\'daki zaman çizelgesi gibi. Bir gün seçersin. O gün gittiğin yerler sırayla numaralı iğnelerle gösterilir ve aralarına rota çizilir. Yanda saat saat duraklar, her durakta ne yaptığın ve iki durak arası mesafe (km) yazar. Gün içinde toplam kaç km yol yaptığın ve kaç yer gezdiğin üstte görünür. Aynı yerde art arda yapılan aktiviteler tek durakta birleştirilir.'),
  B('**Tüm mekânlar:** Bugüne kadar gittiğin bütün yerler. Yakın iğneler sayılı daireler halinde gruplanır, yaklaştıkça ayrılır. Tarih aralığı, aktivite türü ve "sadece para harcadıklarım" gibi filtreler var.'),
  B('Bir mekâna dokununca o mekânın özeti açılır (bkz. Bölüm 7).'),
  H2('3.5 Para'),
  B('Üstte seçili ayın toplam geliri, toplam gideri ve kalan (net) tutarı yazar.'),
  B('Altında giderlerin kategorilere göre dağılımı çubuklarla gösterilir.'),
  B('Aktivitelerden gelen ücretler buraya kendiliğinden düşer.'),
  B('Aktiviteyle ilgisi olmayan para hareketlerini (maaş, kira, fatura gibi) elle de ekleyebilirsin.'),
  H2('3.6 Daha'),
  P('Daha seyrek kullanılan bölümler burada:'),
  ...TABLE([2300, 6726], ['Bölüm', 'İçinde ne var?'], [
    ['Rutinler', 'Günlük alışkanlık listesi ve takibi (Bölüm 6).'],
    ['Arşivim', 'Kitap, dergi, oyun, dizi koleksiyonun (Bölüm 5).'],
    ['İstatistikler', 'Türlere, mekânlara ve rutinlere göre sayılar (Bölüm 8).'],
    ['Türler', 'Aktivite ve arşiv türlerini düzenleme, yenisini ekleme (Bölüm 4).'],
    ['Mekânlarım', 'Kayıtlı yerlerin listesi ve yeni mekân ekleme (Bölüm 7).'],
  ]),
);

// 4 Aktiviteler
C.push(H1('4. Aktiviteler'),
  H2('4.1 Her aktivitede ortak olanlar'),
  P('Hangi tür olursa olsun her kayıtta şu bilgiler girilebilir:'),
  B('**Zaman:** başlangıç saati, istersen bitiş saati. Süre kendiliğinden hesaplanır.'),
  B('**Ücret:** ne kadar tuttuğu ve hangi kategoriye gireceği (ör. Spor, Kafe).'),
  B('**Mekân:** nerede yapıldığı.'),
  B('**Not:** serbest açıklama.'),
  B('**Bilet (biletli türlerde):** satın alma tarihi, satın alma yeri, koltuk, bilet/PNR no.'),
  H2('4.2 Ücretli, ücretsiz, biletli, anlık'),
  P('Aktiviteler birbirinden farklı çalışır. Uygulama bunu türün ayarlarıyla ayırır:'),
  ...TABLE([2300, 6726], ['Durum', 'Uygulamada ne olur?'], [
    ['Ücretsiz', 'Uyku, duş gibi türlerde ücret hiç sorulmaz.'],
    ['Ücretli', 'Ücret ve kategori sorulur, Para sekmesine gider olarak yazılır.'],
    ['Biletli', 'Sinema, tiyatro, konser, maç ve seyahatte "Önceden bilet aldım" seçilebilir. Ücret, Para sekmesine bileti aldığın gün yazılır, etkinlik günü değil.'],
    ['Planlı', 'Herhangi bir kayda ileri tarih verirsen planlı olur, Akış\'ta "Yaklaşanlar"da durur. Zamanı gelince yapılmış sayılır ve istatistiklere girer.'],
    ['Anlık', 'Bileti olmayan, o an yapılan şeyler (kahve, halısaha). Normal şekilde eklenir.'],
  ]),
  H2('4.3 Hazır gelen aktivite türleri'),
  P('Senin Excel listen esas alınarak 20 hazır tür var:'),
  ...TABLE([2400, 1500, 5126], ['Aktivite türü', 'Ücret', 'Kendine özel alanlar'], [
    ['Uyku', 'Ücretsiz', 'Kalite'],
    ['Duş', 'Ücretsiz', 'Süre'],
    ['Saç / sakal tıraşı', 'Ücretli', 'Ne yapıldı, Memnuniyet'],
    ['Cinsel aktivite', 'Ücretsiz', 'Korunma (Var / Yok)'],
    ['Halısaha', 'Ücretli', 'Skor, Attığım gol, Performans'],
    ['Spor salonu', 'Ücretli', 'Bölge'],
    ['Kitap okuma', 'Ücretsiz', 'Kitap (arşivden), Okunan sayfa'],
    ['Dizi izleme', 'Ücretsiz', 'Dizi (arşivden), Sezon, Bölüm, Puanım'],
    ['Film izleme', 'Biletli', 'Ad, Yıl, Vizyon tarihi, Platform (Sinema dahil), Puanım'],
    ['Oyun oynama', 'Ücretsiz', 'Oyun (arşivden: PS5 veya PC)'],
    ['Tiyatro', 'Biletli', 'Ad, Tür, Puanım'],
    ['Konser', 'Biletli', 'Sanatçı, Puanım'],
    ['Spor müsabakası', 'Biletli', 'Müsabaka, Organizasyon, Branş'],
    ['Seyahat', 'Biletli', 'Nereden, Nereye, Araç türü, Firma, Mesafe'],
    ['Hastane randevusu', 'Ücretli', 'Hastalık / tanı, Kurum, Branş'],
    ['Eğitim', 'Ücretli', 'Ad, Kurum'],
    ['Sınav', 'Ücretli', 'Ad, Kurum, Sonuç puanı, Sonuç sıralama'],
    ['Alışveriş', 'Ücretli', 'Ne aldım (anında kullanılan şeyler için)'],
    ['Yemek / restoran', 'Ücretli', 'Ne yedim, Puan'],
    ['Kahve', 'Ücretli', 'İçecek'],
  ]),
  NOTE('Diş fırçalama, günde birkaç kez dokunarak işaretlenen bir **rutin** olarak kaldı (Bölüm 6). Saatini ve süresini de tutmak istersen aktivite türü olarak da eklenebilir.'),
  H2('4.4 Kendi türünü yapmak'),
  P('Türler sabit değil, şablon gibi. **Daha → Türler** bölümünden var olan bir türü değiştirebilir veya sıfırdan yeni tür ekleyebilirsin. Her türün adı, ikonu (emoji), rengi ve varsayılan para kategorisi seçilir. Ücretli olup olmadığı ve önceden bilet alınıp alınmadığı da buradan açılıp kapanır. Sonra istediğin kadar alan eklersin.'),
  P('Eklenebilecek alan çeşitleri:'),
  ...TABLE([2300, 6726], ['Alan çeşidi', 'Ne için?'], [
    ['Metin', 'Yazı: film adı, kitap adı, kiminle gittiğin.'],
    ['Sayı', 'Rakam: sayfa, gol, km. İstatistikte toplanır.'],
    ['Süre', 'Dakika veya saat cinsinden süre.'],
    ['Para', 'Ek bir tutar.'],
    ['Puan', '1-5 yıldız. İstatistikte ortalaması alınır.'],
    ['Seçim listesi', 'Hazır seçenekler arasından seçme (ör. Netflix, YouTube).'],
    ['Konum', 'Ek bir yer (ör. seyahatte varış noktası).'],
    ['Arşivden seçim', 'Arşivindeki bir öğeyi seçme (ör. Kitap okumada hangi kitap).'],
  ]),
  NOTE('Örnek fikirler: "Diş hekimi", "Konser", "Yüzme", "Araba yıkama" gibi türleri kendin ekleyebilirsin.'),
);

// Arşiv
C.push(H1('5. Arşivim'),
  P('Bazı alışverişler aldığın an kullanılır biter (kahve, market). Bazıları ise saklanır ve tekrar tekrar kullanılır: kitap, dergi, oyun, takip ettiğin dizi. Bunlar için **Arşivim** var.'),
  H2('Nasıl çalışır?'), ...NEWLIST(),
  N('Kitabı satın aldığında + menüsünün altından **Arşive ekle → Kitap** seçersin. Adını, yazarını, sayfa sayısını, ücretini ve nereden aldığını yazarsın.'),
  N('Ücret, Para sekmesine satın alma gününde gider olarak düşer.'),
  N('Okuduğun her gün **Kitap okuma** eklersin ve kitabı arşivden seçersin. Kitabı bir kez yazarsın, sonra hep listeden seçersin.'),
  N('Kitabın sayfasında kaç kez okuduğun, toplam süre, toplam okunan sayfa ve bütün okuma kayıtları görünür.'),
  H2('Hazır arşiv türleri'),
  ...TABLE([2300, 6726], ['Arşiv türü', 'Alanlar'], [
    ['Kitap', 'Yazar, Tür, Yayınevi, Yıl, Baskı yılı, Baskı sayısı, Sayfa sayısı, Puanım'],
    ['Dergi', 'Sayı, Yıl, Yayınevi, Sayfa sayısı'],
    ['Gazete', 'Tür'],
    ['Dizi', 'Çıkış yılı, Tür, Sezon sayısı, Bölüm sayısı, Platform, Yapım şirketi, Puanım'],
    ['PS5 oyunu', 'Tür, Geliştirici, Dağıtıcı, Yıl, Çıkış tarihi'],
    ['PC oyunu', 'Tür, Geliştirici, Dağıtıcı, Yıl, Çıkış tarihi'],
  ]),
  P('Her öğede ayrıca ad, durum (**Sırada**, **Devam ediyor**, **Bitti**), satın alma bilgisi (ücret, tarih, yer) ve not var. Bir kitabı ilk kez okuduğunda durumu kendiliğinden "Devam ediyor" olur.'),
  P('Arşivim ekranında türe ve duruma göre filtreleme, arama ve toplam harcama görünür.'),
);

// Rutinler
C.push(H1('6. Rutinler'),
  P('Rutinler, aktivitelerden ayrı tutulan günlük alışkanlık listesi. Bunlar için form doldurmazsın, sadece işaretlersin. Her rutinin günlük bir hedefi var.'),
  ...TABLE([3200, 2200, 3626], ['Hazır rutin', 'Günlük hedef', 'Açıklama'], [
    ['Diş fırçalama', '2 kez', 'Sabah ve akşam'],
    ['Su', '8 bardak', 'Her bardakta bir dokunuş'],
    ['Vitamin / ilaç', '1 kez', ''],
    ['Yürüyüş', '1 kez', ''],
  ]),
  B('Akış sekmesinin üstündeki şeritten veya Daha → Rutinler\'den işaretlenir.'),
  B('Her rutin için **seri** (kaç gündür aralıksız tamamlandığı) ve **son 7 gün** görünümü var.'),
  B('Rutin ekleyebilir, hedefini değiştirebilir veya silebilirsin.'),
);

// 6 Mekânlar
C.push(H1('7. Mekânlar'),
  P('Gittiğin yerleri bir kere kaydedersin, sonra her aktivitede listeden seçersin.'),
  H2('Mekân nasıl kaydedilir?'), ...NEWLIST(),
  P('Yeni mekân eklerken adını, türünü ve konumunu verirsin. Konumu üç yoldan biriyle belirlersin:'),
  N('**İl seç:** 81 ilden birini seçersin, iğne o ilin merkezine konur.'),
  N('**Haritaya dokun:** haritada yerin olduğu noktaya dokunursun.'),
  N('**Google Haritalar\'dan yapıştır:** Google Haritalar\'da yeri bulup koordinatı veya bağlantıyı kopyalarsın, uygulamaya yapıştırırsın. En kesin yol bu.'),
  H2('Mekân özeti'),
  P('Bir mekâna dokununca şunları görürsün:'),
  B('Kaç kez gittiğin'),
  B('Orada toplam ne kadar harcadığın'),
  B('İlk ve son ziyaret tarihi'),
  B('O mekândaki aktivitelerin listesi'),
);

// 7 Para ve istatistik
C.push(H1('8. Para kategorileri ve istatistikler'),
  H2('8.1 Para kategorileri'),
  ...TABLE([1800, 7226], ['Tür', 'Kategoriler'], [
    ['Gider', 'Spor, Eğlence, Yemek, Kafe, Market, Ulaşım, Seyahat, Kişisel bakım, Sağlık, Fatura, Kira, Alışveriş, Eğitim, Diğer'],
    ['Gelir', 'Maaş, Ek gelir, Satış, Hediye, İade, Diğer'],
  ]),
  H2('8.2 İstatistikler'),
  P('Önce dönemi seçersin (bu hafta, bu ay, bu yıl gibi). Sonra şunları görürsün:'),
  B('**Türlere göre:** her türden kaç kez yaptığın, toplam süre ve toplam harcama.'),
  B('**Alan toplamları:** sayı alanlarının toplamı (ör. toplam okunan sayfa, toplam atılan gol) ve puanların ortalaması (ör. ortalama film puanı).'),
  B('**En çok gidilen mekânlar.**'),
  B('**Rutin tamamlama oranı:** her rutini yüzde kaç oranında yaptığın.'),
  B('**Arşive eklenenler:** dönem içinde kaç kitap, oyun vb. aldığın ve ne kadar harcadığın.'),
  P('Planlı (henüz zamanı gelmemiş) kayıtlar istatistiklere girmez.'),
);

// 8 Sınırlar ve sonrası
C.push(H1('9. Şimdilik olmayanlar ve sıradaki adımlar'),
  H2('Bilinen sınırlar'),
  P('Uygulama şu an bir web sayfası olarak güvenli bir ortamda çalıştığı için bazı şeyler kısıtlı:'),
  B('**Otomatik konum yok:** telefonun nerede olduğunu kendisi bulamıyor. Mekânları elle kaydediyoruz.'),
  B('**Harita sade:** sokak ve bina yok. Sadece Türkiye kıyı çizgileri, sınırlar ve il adları var.'),
  B('**Rotalar düz çizgi:** zaman çizelgesindeki rota yolları takip etmiyor, iki nokta arasını kuş uçuşu bağlıyor. Mesafeler de kuş uçuşu.'),
  B('**Dışa aktarma yok:** verileri Excel veya yedek dosyası olarak indirme henüz yok.'),
  H2('Sıradaki fikirler'),
  B('Verileri yedekleme ve Excel\'e aktarma'),
  B('İstatistiklerde grafikler'),
  B('Aylık bütçe ve harcama sınırı'),
  B('Gerçek uygulamaya geçiş (telefona kurulan uygulama veya iPhone uygulaması). Bununla otomatik konum, gerçek harita ve mekân arama da gelir.'),
);
const doc = new Document({
  creator: 'Lifezone', title: 'Lifezone Uygulama Rehberi', language: 'tr-TR',
  styles: {
    default: { document: { run: { font: 'Calibri', size: 21, color: INK } } },
    paragraphStyles: [
      { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { size: 36, bold: true, color: ACCENT, font: 'Calibri' }, paragraph: { spacing: { before: 0, after: 240 }, outlineLevel: 0 } },
      { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { size: 27, bold: true, color: INK, font: 'Calibri' }, paragraph: { spacing: { before: 300, after: 120 }, outlineLevel: 1 } },
      { id: 'Heading3', name: 'Heading 3', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { size: 23, bold: true, color: MUTED, font: 'Calibri' }, paragraph: { spacing: { before: 220, after: 100 }, outlineLevel: 2 } },
    ],
  },
  numbering: { config: [
    { reference: 'bul', levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540, hanging: 270 } } } },
      { level: 1, format: LevelFormat.BULLET, text: '–', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 1000, hanging: 270 } } } }] },
    { reference: 'num', levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540, hanging: 320 } } } }] },
  ] },
  
  sections: [{
    properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1300, bottom: 1300, left: 1440, right: 1440 } } },
    headers: { default: new Header({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [t('Lifezone · Uygulama Rehberi', { size: 16, color: MUTED })] })] }) },
    footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [t('Sayfa ', { size: 16, color: MUTED }), new TextRun({ children: [PageNumber.CURRENT], size: 16, color: MUTED })] })] }) },
    children: C,
  }],
});
Packer.toBuffer(doc).then((b) => { fs.writeFileSync('Lifezone-Uygulama-Rehberi.docx', b); console.log('ok', b.length); });
