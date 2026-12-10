# Tihulu DAW eklentileri

[English](README.md#guide-english) · Türkçe

DAW’daki bir enstrümanı el hareketlerinle, telefonla, Xbox koluyla, trackpad veya Magic Mouse’la, Touch Bar’la veya kapak pedalıyla çalabilirsin. Mac paketinde uyumlu DAW’lar için dokuz Audio Unit ve aynı dokuz eklentinin VST3 sürümleri bulunur. Linux paketi dokuz VST3 içerir. Bağımsız Mac uygulaması ve web stüdyoları da MIDI kaynağı olarak kullanılabilir.

| Eklenti | DAW’daki yeri | Kullanım |
| --- | --- | --- |
| **Tihulu Scale Piano** | Instrument | Ekrandaki piyano veya MIDI ile 32 sesli synth’i çal. 133 dizi ve makamdan birini seç ya da gelen mikrotonal MIDI’yi kullan. |
| **Tihulu Hand Studio FX** | MIDI FX | Kamerayla melodi, parmak akorları ve ifade kontrolleri çal. Akorun her sesini düzenle, repertuvar seç, preset kaydet veya ekrandaki davul padlerine dokun. |
| **Tihulu Pocket Studio FX** | MIDI FX | Bilgisayardaki Pocket editörünü çal veya telefonunu kablosuz kontrolcü olarak eşleştir. Padleri, akorları, sekansları, hareketi, el kamerasını ve dokunmatik yüzeyi kanala yönlendir. |
| **Tihulu Gamepad Studio FX** | MIDI FX | Dörde kadar uyumlu oyun kumandasını davul, nota, mikrotonal akor ve MIDI kontrollerine eşle. Her oyuncunun tuşlarını, repertuvarını ve sekansını düzenle. |
| **Tihulu Touch Bar** | MIDI FX | Sekiz tuşu, sürekli kontrol veren şeridi, basılı tutulan veya kilitlenen sustain’i kullan. Eklenti penceresinde de çalabilirsin. |
| **Tihulu Lid Pedal** | MIDI FX | Uyumlu Mac’in kapak açısını, elle girdiğin açıyı veya DAW otomasyonunu expression, sustain, pitch bend ya da seçtiğin MIDI kontrolüne çevir. |
| **Tihulu Touch Instrument** | MIDI FX | Trackpad veya Magic Mouse ile eklentideki yüzeyden nota gönder. |
| **Tihulu MIDI Helper** | MIDI FX | Harici MIDI klavyeyle çalarken dokunmatik yüzeyden ifade, pitch bend veya sustain gönder. |
| **Tihulu Vocal Haptics** | Instrument | Yazdığın veya dikte ettiğin heceleri seslendir. Söz, nota veya ikisini birlikte Force Touch trackpad’e yönlendir. |

## Pocket telefonu QR ile eşleştirme

**Bilgisayarın ses bankası.** Pocket Studio FX editöründe **Mikser → Telefon eşleştir · Wi-Fi / İnternet QR** bölümünü aç. **Bu bilgisayarın ses bankasından çal** seçeneğini işaretle. Telefondan bir enstrüman veya davul seti seçtiğinde editör aynı sesi bilgisayarda üretir. İki cihazdan da duymak için telefonda **Telefonda da ses çal** seçeneğini aç. Editörün sesini bilgisayarın ses çıkışından duyarsın. DAW kanalına kaydetmek için aşağıdaki MIDI yönlendirmesini kullan.

**Aynı ağ.** **Telefon bağla** düğmesine bas. Şifrelenmiş eşleşme yanıtı ntfy.sh üzerinden döner. Sonrasında iki cihaz yerel ağda doğrudan haberleşir. İnternet erişimi yoksa önceden açtığın iki Pocket ekranında **İki QR veya kodla eşleştir** seçeneğini kullan.

**Farklı ağlar.** **İnternet QR · Beta** seçeneğini kullan. İki cihazda da internet bağlantısı açık kalmalı. Şifrelenmiş notalar, ses seçimleri ve kontroller herkese açık EMQX test sunucusundan geçer. Ses kaydı gönderilmez. Hizmet kesilebilir ve gecikme değişebilir.

QR kodunu özel tut. İki dakika içinde telefonun kamerasıyla tara ve bağlantıyı aç. İki pencereyi de açık tut.

## Kurulum

**Mac.** DAW’ı kapat, bilgisayarının mimarisine uygun macOS ZIP’inin tamamını çıkar ve içindeki **Install Tihulu.command** dosyasına çift tıkla. **Components**, **VST3** ve sağlama toplamı dosyası kurucuyla aynı klasörde kalsın. Kurucu dosyaları doğrular, eklentileri kullanıcı Library klasörüne kurar ve Apple’ın Audio Unit doğrulamasını çalıştırır. DAW’ını yeniden aç. Logic Pro kullanıyorsan ve bir giriş eksikse **Logic Pro → Settings → Plug-in Manager → Tihulu → Reset & Rescan Selection** seç. Önizleme paketleri Mac’te geçici imzayla (ad hoc) dağıtılır.

Elle kurmak için **Components** içindeki dokuz `.component` paketini `~/Library/Audio/Plug-Ins/Components`, **VST3** içindeki dokuz `.vst3` paketini `~/Library/Audio/Plug-Ins/VST3` içine kopyala. Gerekirse klasörleri oluştur. Linux’ta Linux ZIP’inden çıkan dokuz VST3’ü `~/.vst3` içine yerleştir ve DAW’ın eklentileri yeniden taramasını sağla.

**Windows x64.** Pocket ve Gamepad paketindeki iki `.vst3` klasörünü `C:\Program Files\Common Files\VST3` içine kopyala. DAW’da VST3 taramasını çalıştır. Bluetooth MIDI cihazını Windows’ta eşleştir, ardından Pocket’ın mikserinden girişini veya çıkışını seç.

## İlk sesi al

1. **Logic Pro**. Bir **Software Instrument** kanalı oluştur. **Instrument** yuvasında **AU Instruments → Tihulu → Tihulu Scale Piano → Stereo** seç. Piyano penceresinde bir tuşa tıklayıp sesi kontrol et. Ardından enstrümanın üstündeki **MIDI FX** yuvasına istediğin kontrolcüyü ekle.
2. **REAPER**. Kanalın FX zincirinde kullanacağın **VST3** kontrolcüyü **VST3i: Tihulu Scale Piano** veya başka bir synth’in önüne koy. Harici bir MIDI klavye de kullanıyorsan kanalda MIDI girişini seç, kaydı hazırla ve giriş dinlemeyi aç. Diğer DAW’larda eklentinin ürettiği notalar, CC ve pitch bend mesajları sonraki enstrümana iletilmeli.
3. **Hand, Pocket veya Gamepad**. Eklenti penceresinde **Türkçe**’ye tıkla. **Test notasını basılı tut** düğmesine bas. Sonraki enstrümandan C4 duyarsın. Bırak ve **Tarayıcıda aç**’ı seç. Açılan tam stüdyo editöründeki **DAW track** hedefi bu eklentinin bulunduğu kanala gider. **MIDI channel** ise o hedefte kullanılacak MIDI kanal numarasını seçer.
4. Mac’te **Eklentide aç** ile editörü DAW’ın içinde de açabilirsin. Kamera, kumanda veya telefon bağlantısı bu görünümde kullanılamıyorsa **Tarayıcıda aç**’ı kullan. Aynı eklenti için yeni bir editör açıldığında kontrol yeni pencereye geçer. Çaldığın editörü açık tut. Eklentideki **Durdur** o örneğin çaldığı sesleri bırakır ve editör bağlantısını kapatır.

### Trackpad, Magic Mouse ve klavyeyle ilk titreşim

1. Logic’te bir **Software Instrument** kanalı aç. **Instrument → AU Instruments → Tihulu → Tihulu Vocal Haptics → Stereo** seç. Üstündeki **MIDI FX → Tihulu** menüsünden **Tihulu Touch Instrument** ekle.
2. Touch Instrument’ın çalma alanında soldaki bölmeye basılı tut. Varsayılan başlangıç notası MIDI 60’tır (orta Do). Başka bir bölmeye sürüklediğinde perde değişir. Mac’te parmak konumlarını doğrudan kullanmak için **Trackpad parmak temasları** seçeneğini aç ve işaretçiyi alanın üzerinde tut. Magic Mouse için **Magic Mouse kaydırma** seç. Fareyi oynatmadan yüzeyinde parmağını kaydır. Yatay hareket, bulunduğun yerden daha tiz veya daha pes notaya gider. Tıklayıp sürüklemek için **İşaretçi / tıkla-sürükle** seç.
3. Vocal Haptics’te dili **Türkçe** yap. **Titreşim kaynağı → Söz + Nota** ve **Force Touch’ı etkinleştir** seç. “Merhaba” yazılıyken tek bir notayı basılı tut. Hece göstergesi ilerlerken temel perde sabit kalır. Yeni bir nota çaldığında titreşimin perdesi değişir. Hece hızını **Hece süresi** ile ayarla. Uyumlu bir Mac trackpad’i gerekir. Magic Mouse burada çalma ve kontrol yüzeyidir.
4. USB MIDI klavyeyle çalarken aynı kanalın **MIDI FX** yuvasına **Tihulu MIDI Helper** ekle. Klavyeden notayı tut, Helper’da klavyenin MIDI kanalını seç. Varsayılan dikey hareket expression (CC11) gönderir. Modülasyon, filtre, wah, sustain ve pitch bend de seçilebilir. Ekrandaki sustain düğmelerinden biri basılı tuttuğun sürece, diğeri ikinci tıklamana kadar çalışır. İlgili kontrolü destekleyen bir synth kullan. Vocal Haptics’te expression, tutulan notanın hem sesini hem de titreşim şiddetini değiştirir. Pitch bend perdeyi büker, sustain notayı uzatır.
5. Düz metin için **Dikte alanına git** düğmesine basıp Mac’inde ayarladığın dikte kısayolunu kullan veya yazıyı yapıştır. **Metni kopyala** ile yazıyı başka bir uygulamaya alabilirsin. **Söz → Metni çal** ile klavyeye basmadan cümleyi sentetik hecelerle dinle ve hisset. **Nota** modunda sözler devreye girmez. Yalnızca titreşimi denemek için **Şarkı sesini duy** seçeneğini kapat.

Trackpad’de çaldığın notaları Logic’te düzenleyebilmek için kaydetmek istediğin son MIDI FX’in sağ kenarındaki oklara tıkla ve **Record MIDI to Track Here** seç. Kaydı başlatıp çaldığında notalar ve MIDI kontrolleri kanalın MIDI bölgesine yazılır. [Apple’ın MIDI FX çıkışı kayıt kılavuzu](https://support.apple.com/guide/logicpro/lgcp423beea5/mac)

Metin ve çalma ayarları DAW projesiyle kaydedilir. Alan 4096 karakter saklar, seslendirme ilk 128 heceyi kullanır. CHIMERA tarzı ses yerleşik bir formant sentezidir. Linux VST3 sürümünde ses ve hece göstergesi kullanılabilir. Fiziksel titreşim Mac’te, eklentide etkinleştirildiğinde çalışır.

### El kamerası ve mikrotonal akorlar

**Tihulu Hand Studio FX** editöründe **Play with** menüsünden düzeni seç. **Start camera** ile kamerayı başlatıp tarayıcıya izin ver. Melodi düzeninde açık elini kameraya göster, sonra başparmağınla işaret parmağını birleştirerek çal. Örneğin **Song presets → World → Turkish / Anatolian** altında makamı ve eseri seçip **Load preset**’e tıkla. Birden beşe kadar parmak gösterdiğinde ekrandaki karşılık gelen akor çalar. *Kimseye Etmem Şikâyet* için **Open full score** sahneyi açar. Kamera kapalıyken de buradaki beş akor düğmesini basılı tutarak seslerini deneyebilirsin.

Her akor sesinin kendi ince akordunu koruması için **MIDI tuning → Chords · automatic channels** seç. Tihulu Scale Piano’da **Pitch source → Incoming MIDI** kullan. Başka bir synth kullanıyorsan gelen nota kanallarını kabul etmesini sağla ve pitch bend aralığını **±2 yarım ses** yap veya RPN ile pitch bend hassasiyeti alımını aç. Böylece aynı akordaki iki nota farklı sent değerleriyle çalabilir. Düzenlediğin akor bankasını **Song presets → Save this setup** ile adlandırarak **My presets** içine kaydet. Hand editörünün üstündeki davul ve kalem kamerası bağlantısından açılan sayfa, GM davul notalarını 10. kanala gönderir.

### Aynı ağda Pocket Studio ile DAW kanalına MIDI gönder

1. Telefonu ve bilgisayarı aynı Wi-Fi ağına bağla. Bilgisayarda **Tihulu Pocket Studio FX → Tarayıcıda aç → Telefonu eşleştir**’i seç. Gerekirse bir MIDI çıkışı seçip **Telefon bağla**’ya bas.
2. İki dakika içinde QR kodunu telefonun kamerasıyla tara ve bağlantıyı aç. Bilgisayarda MIDI alıcısının bağlandığını doğrula. İnternet erişimi yoksa önceden açtığın [Pocket Studio](https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/mobile-studio/) ile **İki QR veya kodla eşleştir** seçeneğini kullan.
3. Telefonda **Mikser → Parti çıkışları** içinde çalacağın her parti için **MIDI → Eşleşen MIDI alıcısı** seç. Bilgisayardaki alıcı MIDI’yi **DAW track** hedefine iletir. Bir pade dokun. Mikrotonal akorlar için partinin akort seçeneğini aç ve synth’i yukarıdaki gibi ayarla.
4. İki sayfayı ve DAW kanalını etkin tut. Telefonun kamerasını veya hareket sensörünü kullanırken cihazın istediği izni ver. Bağlantı doğrudan WebRTC üzerinden kurulur. Aynı ağdaki cihazları birbirinden ayıran misafir ağları eşleşmeyi engelleyebilir. Telefonun kendi sesi geliyor ama DAW sessizse hem bağlantı durumunu hem de çaldığın partinin çıkışını kontrol et. Projeyi yeniden açtığında telefonu yeniden eşleştir.

### Bluetooth MIDI ile DAW’a bağlanma

Logic’te bir yazılım enstrümanı kanalının MIDI FX yuvasına **Tihulu Pocket Studio FX** ekle ve düzenleyiciden **Bluetooth → DAW**’ı aç. Aynı eklenti kanalını çalmak için **Hedef çıkış → DAW track** seç. Bir test kanalı seçip **Test notası gönder**’e bas. Pocket, orta Do’yu çalar ve bırakır. Bu kanala yollamak istediğin partileri işaretleyip **Yönlendirmeyi uygula**’ya bas.

Başka bir Mac’e Bluetooth ile göndermek için alıcı Mac’te Ses MIDI Ayarları’nın Bluetooth MIDI penceresinde **Advertise (Yayınla)** seç. Gönderen cihazda **Bluetooth MIDI ayarlarını aç** ile Mac’e bağlan. **MIDI çıkışlarını etkinleştir / yenile**’ye bas, sistem çıkışında Mac’i seç ve **Bağlan**’a bas. Mac’in adını **Hedef çıkış** olarak seçip test notasını gönder. Aynı bağlantıyı harici bir BLE MIDI synth’le de kullanabilirsin. macOS’ta sistem düğmesi CoreMIDI’nin Bluetooth MIDI penceresini, Windows’ta Bluetooth ayarlarını, desteklenen Linux masaüstlerinde kurulu Bluetooth yöneticisini açar. Yayın yapan bir Mac veya standart BLE MIDI aygıtı, Web Bluetooth destekleyen harici tarayıcılarda **Bluetooth MIDI aygıtı bul** ile doğrudan da seçilebilir. Wi-Fi üzerinden telefonu eşleştirme seçeneği mikserde ayrıca bulunur.

Eşleştirme paneli bağımsız web sayfasında, Performance Stage'de, Electron Pocket pencerelerinde ve eski Mac uygulamasının tam ve kompakt Pocket görünümlerinde de bulunur. Kompakt Mac görünümündeki yerel test notası **TIHULU Instrument Builder** girişini kullanır. DAW’ında bu girişi seçebilir veya Pocket'tan bağlı bir harici MIDI hedefine gönderebilirsin. Eşleştirme kontrollerinde **English**, **Türkçe** ve **Deutsch** seçenekleri vardır.

### Enstrüman setini DAW’dan izle

**MIDI paneli → Kontroller → DAW enstrümanını izle** seç. Eklenti, DAW’ın paylaştığı kanal adından Mellotron, yaylı, flüt, bakır üflemeli, piyano, telli veya synth setini önerir. Örneğin “Vintage Mellotron” adını alan kanalda Mellotron düğmeleri gelir. Kaynağı panelde **DAW kanal adından** olarak görürsün. DAW MIDI Program Change gönderiyorsa seçili MIDI kanalının General MIDI ailesi de kullanılabilir.

Bu mod eşlenmiş telefonda açıkken bilgisayarın seçtiği set telefona da gelir. DAW tanınan bir ad veya program paylaşmıyorsa bilgisayarda **Mikser → MIDI alıcısıyla eşleştir → Alıcının enstrüman seti** bölümünden seti seç. Telefonun **Kontroller** menüsünden doğrudan bir aile seçerek kendi panelini sabitleyebilirsin. Harici enstrümanın düğmelerini **MIDI Learn** ile eşleştir. **↶** ilgili kontrolü panelde yazan başlangıç değerine döndürür. Dahili Mellotron kontrolleri sentezlenmiş bant flütü, yaylı ve koro katmanları üretir.

### Xbox ve diğer kumandalar

Kolu Bluetooth’la bilgisayara eşleştir veya USB ile bağla. **Tihulu Gamepad Studio FX → Tarayıcıda aç**’ı seç, sayfaya tıkla ve tarayıcının kolu tanıması için koldan bir tuşa bas. Tuşları bırak, oyuncu kartını seç, bağlı cihazı kontrol et ve **Start playing**’e bas. Oyuncunun eşleme ekranında **A** tuşuna hangi nota, pad veya kontrolün atandığını görebilirsin. Yeni oyuncuda MIDI hedefi **DAW track** gelir. Eski bir oturumu yüklediğinde o oyuncunun çıkışını ve hedefini kontrol et. Donanımı denemeden önce ekrandaki padlere basarak aynı MIDI yolunu sınayabilirsin.

Davul oyuncusunu seçip **Tuş atama preseti** menüsünden bir tarz aç. On hazır düzen, on dört tuşun atamasını ve dahili kitin tınısını birlikte değiştirir. Darbuka ve tef düzeninde A düm, B tek, X ka, Y tef çalar. Kendi değişikliklerini **Kiti kaydet** ile adlandırabilirsin. Dahili bankayı duymak için oyuncunun ses çıkışını aç. MIDI çıkışında tınıyı bağlı davul enstrümanı üretir.

Birden çok oyuncunun farklı enstrüman veya ifade ayarları kullanması için oyuncuların MIDI kanallarını ve synth’in alıcı kanallarını düzenle. Mikrotonal akorların kullandığı kanallar çakışıyorsa her enstrümanı ayrı DAW kanalı ve synth örneğinde çal. Mac trackpad’inin titreşimini çalmak için bağımsız Mac uygulamasındaki haptik hedefini ayarla. Bu MIDI FX kumandadan gelen performansı DAW enstrümanına gönderir.

Gamepad editöründe **Controller vibration** seçeneğini aç. Davul ve bas vuruşları çalan oyuncunun kolunu titreştirir. Hafif vuruşlar seçtiğin titreşim şiddetinin %20’sinin hemen üzerinde başlar. MIDI velocity 127, seçtiğin şiddetin tamamını kullanır. Şiddet sıfırsa kol sessiz kalır. Aynı dinamikleri birden fazla kola göndermek için paylaşımı açıp P1–P4 arasından seç. DAW’daki bir kalıbı hissetmek için stüdyoyu başlat, titreşim panelinden DAW davul/bas dönüşünü aç ve MIDI notalarını eklentiye seçtiğin kanallardan gönder. Varsayılanlar davul için 10, bas için 2. MIDI, kanaldaki sonraki enstrümana geçer. DAW dönüşü editör oturumu açıkken çalışır. Mac’te **Eklentide aç** seçeneği uyumlu kol motorlarını GameController üzerinden sürer. Haricî tarayıcıda motor desteği tarayıcıya, sürücüye ve bağlantıya bağlıdır.

### Touch Bar ve kapak pedalı

Logic’te Scale Piano’nun üstündeki iki MIDI FX yuvasına **Tihulu Touch Bar** ve **Tihulu Lid Pedal** ekle. Önce Touch Bar editörünün ekrandaki tuşlarını dene. Fiziksel Touch Bar varsa **Use physical Touch Bar**’a tıkla, eklenti penceresini odakta tut ve şeritte **Keys** veya **Controls** sayfasını kullan. **Hold** basılı tuttuğun sürece sustain uygular. **Latch** sustain’i açıp kapatır. **Controller** şeridin yöneteceği MIDI kontrolünü seçer. DAW fiziksel şeridi kendisi kullanıyorsa Mac uygulamasından kayıt için hazırladığın kanala Touch Bar MIDI gönderebilirsin.

Lid Pedal’da **Expression (CC11)** seç. **Channel** değerini nota kaynağının kanalıyla eşleştir (varsayılan 1). Bir notayı basılı tutup **Position**’ı hareket ettir. Uyumlu Mac’lerde **Start lid sensor** ile sensörü aç ve eklenti penceresini açık tut. **Closed angle** ile en küçük, **Open angle** ile daha büyük rahat açıyı ayarla. **Reverse lid direction** yönü ters çevirir. **Manual angle** aynı kalibrasyonu kullanır. Normalize edilmiş **Position** parametresine DAW otomasyonu yazabilirsin. Fiziksel Touch Bar’lı 13 inç M2 MacBook Pro (2022, `Mac14,7`) bu pedalda elle açı veya otomasyon kullanır. [Donanım kaydı](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/c4ee91aa7df133afc06651a93b78a91aad745038/docs/PRODUCT_ACCEPTANCE.md#L379-L382) · [Sam Gold’un LidAngleSensor uyumluluk araştırması](https://github.com/samhenrigold/LidAngleSensor/blob/8e023cefd1b707c008b876e203c6d3b540110915/LidAngleSensor/HardwareCompat.swift#L147-L154)

## Scale Piano, proje kaydı ve taşınabilir presetler

**Scale catalogue** içinde diziyi ve karar sesini seç. Kromatik düzende dizi dışı tuşları susturmak için **Scale lock**’u aç. Sık aralıklı akortlarda ardışık tuşlar ardışık dereceleri çalar. Sınırlı diziler belgelenen ses aralığının uçlarında durur. Hand Studio’nun otomatik kanalları gibi akortlu MIDI üreten bir kaynaktan çalarken **Incoming MIDI** seç. Synth; tuş şiddetini, pitch bend’i, bend hassasiyetini, expression ve sustain mesajlarını alır. **All notes off** Scale Piano’nun o andaki seslerini bırakır.

**Song presets** bölümünde eser adı, sanatçı veya makam ara; eseri seçip **Load song** düğmesine bas. Dizi ve karar sesi yüklenir; beş akor padi her notanın kendi sent değerini koruyarak çalar. Kayıt temposu bilgisi de gösterilir: örneğin Zombie için **83 BPM**. Eklenti, DAW’ın transport temposunu değiştirmez.

**Import chords…** bu eklenti örneğine ait içe aktarma sayfasını tarayıcıda açar. Ultimate Guitar/Akorlar bağlantısı ya da akor/ChordPro metni ekle, BPM, makam ve akor perdelerini kontrol edip kaydet. Metin içe aktarma çevrimdışı çalışır. Bağlantılar GitHub üzerindeki hazır sonuçlardan okunur; yeni bağlantı için **GitHub isteği aç** ile isteği gönderip işlem bitince **Sonucu kontrol et** kullan. GitHub hesabı gerekir; dış katkılarda proje yöneticisinin onayı beklenir. İçe aktarılan eserler eklentideki eser listesinde görünür; çalmak için seçip **Load song** kullan. Proje kaydı hem içe aktarılan eserleri hem seçili bankayı korur; projeyi açmak basılı notaları yeniden çalmaz.

DAW projesini kaydettiğinde enstrüman ve kontrolcü ayarları da saklanır. Her Hand, Pocket ve Gamepad FX örneği kendi editörünün verisini tutar. Bir ayarı başka projede kullanmak için eklentinin kendi penceresinde **Preset kaydet…** ile `.tihulu-preset` oluştur. Aynı türdeki başka bir eklentide **Preset yükle…** ile aç. Stüdyoların kendi adlandırılmış presetleri, aranjmanları ve tuş/pad düzenleyicileri de kullanılabilir. Pocket’a bağlanan telefonun kendi seçimleri telefonda saklanır. Projeye döndüğünde cihazlarını yeniden bağla ve kullanacağın kamera, kapak sensörü veya kumanda girişini başlat.

Bağımsız Mac uygulamasının Trackpad, Magic Mouse veya diğer MIDI çıkışlarından çalmak için ilgili Tihulu kaynağını DAW kanalının girişi olarak seç. Gamepad Studio’nun Mac portu **Tihulu Gamepad Studio Out** adındadır. Touch Bar’ın yalnızca MIDI gönderen yolu **NoSpeaker Touch MIDI Out**, trackpad ve MIDI’yi birlikte kullanan yolu ise **TIHULU Touch Bar** olarak görünür. Tek harekette iki nota tetiklenmemesi için her fiziksel kontrole bir giriş yolu seç. MIDI kanal numarası ile çıkış hedefi ayrı ayarlardır.

## Derleme ve doğrulama

CMake 3.22+, Python 3, Node.js ve C++17 destekli derleyici gerekir. Mac’te Xcode Command Line Tools kullanılır. Linux sistem bağımlılıkları CI iş akışında listelenir. Derleme, sabitlenen JUCE 8.0.14 arşivini ve kamera çalışma zamanı ile modelini doğrular. Editörler ve kamera modeli derlenen stüdyo eklentilerinin içine paketlenir.

```sh
cmake -S daw-plugins -B build-daw -DCMAKE_BUILD_TYPE=Release -DBUILD_TESTING=ON
cmake --build build-daw --config Release --parallel 3
ctest --test-dir build-daw -C Release --output-on-failure
bash daw-plugins/scripts/package.sh build-daw dist-daw
```

Ekransız Linux’ta CTest’i `xvfb-run -a` ile çalıştır. Steinberg doğrulayıcısı varsa CMake’e `-DTIHULU_VST3_VALIDATOR=/tam/yol/validator` ver. Test programı gerçek VST3 paketlerini yükler. macOS CI ayrıca `auval` ve paketlenmiş kurucuyu çalıştırır. Fiziksel kamera, telefon, kumanda, Touch Bar ve kapak kontrolü gerçek donanım ve kullanılan DAW ile denenmelidir.

Çevrimdışı derleme için `-DFETCHCONTENT_SOURCE_DIR_JUCE=/yol/JUCE` ve `-DTIHULU_HAND_VENDOR=/yol/vendor` ver. Vendor dosyaları bir stüdyo eklentisinin içindeki `Contents/Resources/tihulu-editor.zip` arşivinin `camera/vendor/` klasöründe de bulunur. Dağıtım proje ve JUCE kaynak arşivlerini, derleme revizyonunu, lisansları ve eser verisi atıflarını içerir.
