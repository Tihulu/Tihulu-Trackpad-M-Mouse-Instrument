# Tihulu Instrument · Telefon ve tablet çalım planı

4 Aralık 2026 · Tasarım önerisi · Başlangıç sürümü [#573](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/573)

Mac oturumu, MIDI hedeflerini ve davetleri yönetir. Telefon tek elle çalınabilen bir enstrüman, hareket kumandası ya da sabit kamera olabilir. Tablet aynı oturuma daha geniş bir çalım yüzeyi ile katılır. Cihazdaki **Synth** sesi ile **Mac → Logic** çıkışının hangisinin seçildiği her iki ekranda da görünür.

[Etkileşimli ekran taslağı](mobile-ui-plan.html) · [Doğrulanmış Preview ve kurulum](../webcam-lan-logic/preview.md) · [#573 Türkçe çalım rehberi](../webcam-lan-logic/calim.md)

## Müzisyenin göreceği ekranlar

| Ekran | Telefon | Tablet |
| --- | --- | --- |
| Bağlan | Oturuma giriş, kendi oyuncu adı ve görevi. Davet eskidiyse Mac’ten yenisini isteme. | Aynı davet ve oyuncu akışı. İlk ses kurulumu bitince sahne düzenini seçme. |
| Çal | Tek bir büyük yüzey. Üstte hedef, elde veya stantta kullanım, altta kendi kontrollerini bırakma. Kalibrasyon yalnız seçilen enstrümanda görünür. | Dikeyde büyük bir yüzey ve açılabilir kontrol şeridi. Yatayda ana enstrüman ve isteğe bağlı yardımcı panel. Mod değişimi veya döndürme sırasında basılı notalar ve pedallar güvenle bırakılmalı. |
| Düzenle | Pad seçme, atanmış görev ve hedefi inceleme. Düzenleme çalım durduğu zaman yapılır. | X/Y davul haritası, panel sırası, boyutları, Helper seçimi ve kişisel düzen kaydı. MIDI atamalarının sahibi Mac’tir. Bir pad’i taşımak sesini veya MIDI kanalını değiştirmez. |

**Telefon için başlangıç setleri**

- **Drum Pads.** Ekrana dokunarak kick, snare, hi-hat gibi atanmış sesleri çal. İlk sette az sayıda büyük pad kullan. Bir vuruşta dokunulan pad aydınlansın. Çalarken yüzeye dokunmak yerini değiştirmesin.
- **Air Stick.** Telefon elde. Önce atanmış davulu seç, sonra havada kısa vuruş yap. İki telefon varsa her oyuncu kendi davetine ve seçtiği davula sahip olsun. #573’te vuruş seçili pad’i tetikler. Konuma göre kendiliğinden başka davula geçme sonraki Spatial Drum Kit işidir.
- **Keys / Chords.** Telefon düz zeminde veya elde. Görünen aralıkta nota veya akor çal, gerektiğinde oktavı değiştir. İlk ekranda sustain ve bırakma erişilebilir olsun.
- **Keyboard Helper.** Notaları USB klavye çalar. Telefonun X/Y yüzeyi veya açıkça seçilen hareket ekseni bend, CC1 ya da filtreyi yönetir. İlk ayarda tek hareket ve tek hedef göster. Bend bırakışta merkez, momentary sustain bırakışta kapalı olmalı.
- **Webcam Music.** Telefon sabit. Bir veya iki el, ardından Notes, Helper veya yerel Synth seç. Kadraj, hazır/kalibrasyon durumu, algılanan bölge ve Stop aynı ekranda kalsın. Tarayıcı görüntüdeki bölgesel değişimi kullanır. El iskeleti veya ölçülmüş Z bu ekranın göstergesi değildir.

**Tablet için ilk iki düzen**

1. **Keys + Expression.** Yatay ekranda geniş piyano veya akor pedleri ve yanda sustain, bend, CC1. Sol el bir nota veya akor tutarken sağ el efekti değiştirir. Sağ elin kalkması sol eldeki notayı kesmemeli. Dikeyde kontroller çalınabilir alanı kaplamadan alta geçer.
2. **Drum Kit + Controls.** Ana alanda davul setinin sahnedeki yerleşimi, yanda seçilen parçanın ayarı. Çalım ve düzenleme ayrı eylemler olur. Düzenlemede pad’ler X/Y taşınır, çalımda aynı pad’lere vurulur. İkinci kontrol şeridi yalnız Mac’te atanmış hedefleri gösterir. Bir Logic kanal şeridinin gerçek seviyesini göstermek ileride ayrıca DAW geri bildirimi gerektirir.

#573’ün web sayfası 720 CSS piksel ve üzerinde iki sütun gösterebiliyor. Varsayılan çalım kuralı bir dokunmatik yüzeyle en fazla iki hareket sensörüne izin veriyor. Ayrı piyano ve pedal/Helper yüzeylerini birlikte çaldırmak için önce tek bir desteklenen kombinasyon, ayrı parmak sahipliği ve her hata yolunda bırakma doğrulanmalı. Tabletin iki paneli gösterebilmesi bu provanın yerini tutmaz.

## Gerçek LAN bağlantısı ve önerilen sihirbaz

1. Mac ve mobil cihaz aynı özel ağa bağlanır. Mac kablolu, telefon Wi-Fi’da olabilir. Mac’te Play Setup → Webcam Music → Phone or tablet → Logic over LAN… tek oyuncuyu hazırlar. İki bağımsız oyuncu için Webcam Music Duo kullanılır.
2. İlk kurulumda Mac’in seçili yerel IP’si için güvenilir TLS kimliği gerekir. Preview’daki Prepare camera certificates… akışı bu dosyaları hazırlayabilir. Mac-Identity.p12 Mac’te kalır. Cihaza yalnızca Camera-Root.cer aktarılır ve parmak izi doğrulanır. Adres değiştiğinde veya kimliğin süresi dolduğunda bu adım yeniden gerekebilir. iOS/iPadOS’te profil kurulumu ve o köke SSL güveni ayrı adımlardır.
3. Mac’te Mac-only listener ile TLS/source kontrolü tamamlanır. Özel LAN adresi seçilir. DAW hedefleniyorsa Send paired controls to the DAW açıkken LAN dinleyicisi başlatılır. Tarayıcı sayfası https://<Mac-IP>:9444/ adresinden gelir. Eşleşen çalım kontrolleri WSS üzerinden 9443 numaralı porta gider. Mac’in kendi yerel oynatıcısındaki 127.0.0.1 adresi yalnız o Mac’te kullanılabilir.
4. Telefon veya tablet Mac’teki adres QR kodunu okur veya adresi yazar. QR yalnız adres taşır. Mac bir oyuncu için ayrı, tek kullanımlık 60 saniyelik davet oluşturur. Önce o oyuncunun “bağlandı” onayı alınır, sonra sıradaki davet oluşturulur. Bugünkü tek bekleyen davet kuralı, sihirbazdaki bu sıralamayı gerekli kılar.
5. Mac rota kartında gerçek çıkışı gösterir. Paylaşılan hedef TIHULU Instrument Builder’dır. Ayrı çıkışları destekleyen iki oyunculu düzende TIHULU Jam Phone ve TIHULU Jam Tablet görünür. Bunlar oyuncu yuvalarıdır. İki fiziksel telefon kullanmak mümkündür. Cihaza rota ayrıntıları ancak Mac’te ilgili paylaşım açılmışsa gösterilir.
6. Önerilen ilk ses denetiminde eşleşmiş cihazdan kamerayı açmadan, oyuncunun gerçekten atanmış bir notasını deneme eylemi olur. Eşleşmiş istemcide bu özellik geliştirme sırasındadır. #573’teki kısa test notası doğrudan Web MIDI çıkışı kullanan yerel tarayıcı modunda bulunur. Yalnız Helper atanmışsa hazır hedef üzerinde bir klavye notası tutulur ve atanmış CC/bend izlenir. Yerel Synth seçildiyse beklenen ses telefon veya tabletten gelir.

Bağlantı ekranının üç farklı sonucu anlaşılır olmalı. **Eşleşti** Mac’in oyuncuyu kabul ettiğini, **kontrol alındı** Mac’in girdiyi gördüğünü belirtir. **Logic’te duydum** müzisyenin ayrı doğrulamasıdır. Sayfa açılıp eşleşme tamamlanamazsa davet ve kontrol bağlantısı gösterilir. Mac girdiyi gördüğü hâlde ses gelmiyorsa kayıt için etkin yazılım enstrümanı izi, MIDI çıkışı ve kanal gösterilir. Tarayıcı bekleme süresini ses gecikmesi diye etiketlememeli.

## Jam provası

| Oyuncu | Örnek hareket | Mac / Logic hedefi | Bırakma kontrolü |
| --- | --- | --- | --- |
| A, birinci telefon | Webcam Notes ile ses tutar | Webcam Duo, TIHULU Jam Phone, kanal 1 | A elini çekince yalnız kendi sesi bırakılır. |
| B, tablet veya ikinci telefon | Bağımsız bas notası tutar | Webcam Duo, TIHULU Jam Tablet, kanal 2 | A bağlantıyı kesse bile B’nin notası tutulur. |
| Tek kişilik alternatif | USB klavyeyle akor tutar, mobil Helper ile CC1 veya bend verir | Aynı Logic yazılım enstrümanı, her iki kaynağı alan giriş ve eşleşen kanal | Helper bırakılınca hedef etkisi nötre döner, klavye akoru sürer. |

Çok oyunculu sette her izin port ve kanalı açıkça seçilir. “All” girişi iki kaynağı tek izde birleştiren solo Helper senaryosu içindir. Gamepad ve Trackpad de eklenen karma Jam ayrıca prova edilir. İki mobil oyuncuya ayrılmış çıkış seçeneği, #573’te desteklenen, çakışmayan kanallı mobil eşlemelere bağlıdır.

## Kamera, hareket ve derinlik

| Fiziksel yerleşim | Kullanım | Arayüzde gerekli bilgi |
| --- | --- | --- |
| Telefon elde | Air Stick vuruşu veya telefonu eğerek Helper | Atanan ses/efekt, nötr konum, son vuruş; kamera izni gerektirmeyen kullanım |
| Telefon/tablet sabit, kamera ele bakıyor | Tarayıcı Webcam Music | Kadraj, bir/iki bölge, izin ve Stop; görüntü cihaz üzerinde işlenir |
| Desteklenen arka sensör sabit, el sensörün önünde | Native D-Beam XYZ | Sensör türü, yakın/uzak kalibrasyonu, takip güveni, kayıpta bırakma. Ölçülmüş derinlik, tahmini derinlik ve yalnız RGB ayrı gösterilir. |
| Sabit harici kamera + bir/iki baget | Önerilen Spatial Drum Kit | Önce ortak çalım alanını ve davul konumlarını kalibre et, sonra konum eşlemesini ve peş peşe vuruşları doğrula. Bu özellik için gerçek mekânda prova gerekir. |

## Geliştirme sırası ve kabul

| Sıra | Teslim | Çıkış ölçütü |
| --- | --- | --- |
| 1 | Mac bağlantı sihirbazı, oyuncu adları ve kameradan bağımsız ilk ses denetimi | Müzisyen mobil tarayıcıyı eşleştirir, hedef izi bulur ve tek nota veya Helper hareketini doğrular. Yanlış IP, eski davet ve MIDI kapalı durumlarında doğru adım görünür. |
| 2 | Telefonda tek ana yüzey; Drum Pads, Keys ve Helper | Küçük dikey ekranda bas/bırak, sustain, bağlantı kesme ve tekrar eşleşme denenir. Canlı çalımda Stop ulaşılabilir kalır. |
| 3 | Tablette Keys + Expression ve Drum Kit + Controls | Dikey/yatay kullanım, eşzamanlı dokunuş, odak kaybı ve döndürme denenir. Bir oyuncunun bırakması diğerinin sesini kesmez. |
| 4 | İki oyuncu ve iki Air Stick provası | Davetler sırayla çalışır, iki ayrı Logic izi doğru port/kanalı alır. Birinci oyuncu ayrılıp yeniden katılırken ikinci ses sürer. |
| 5 | Spatial Drum Kit ve native D-Beam | Uygun cihazda gerçek derinlik ve kalibrasyon, uyumsuz cihazda kullanılabilir XY/RGB seçeneği, takip kaybı ve yeniden hazır duruma geçiş ayrı kaydedilir. |

İlk gereksinim fiziksel bir telefon, Mac ve Logic ile kısa bir çalım kaydıdır. İkinci cihaz bundan sonra eklenir. Rapor cihaz/işletim sistemi, kullanılan sürüm, MIDI alıcısındaki olaylar ve duyulan sonucu belirtir. Ağ onayı, MIDI teslimi ve ses gözlemi ayrı kanıtlardır. #573 için genel kabul 17/44, fiziksel cihaz/DAW/ilk ses 0/12, bağımsız UX kapanışı 0/53. Bu plan yeni kabul puanı eklemez.
