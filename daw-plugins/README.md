# Tihulu DAW plug-ins

<details>
<summary><strong>Türkçe</strong></summary>

[English](#guide-english) · [Türkçe bağlantısı](README.tr.md)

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

## Pocket telefonu tek QR ile eşleştirme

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

</details>

<a name="guide-english"></a>

Play a software instrument on a DAW track with your hands, phone, Xbox controller, trackpad, Magic Mouse, Touch Bar or lid pedal. Each Mac build contains nine Audio Units and nine VST3s for compatible DAWs. The Linux build contains the nine VST3s. The standalone Mac app and the public studios can also act as MIDI sources.

| Plug-in | Insert in | Performance |
| --- | --- | --- |
| **Tihulu Scale Piano** | Instrument | Play a 32-voice synth from the on-screen piano or MIDI. Choose among 133 scales and makams, or follow incoming tuned MIDI. |
| **Tihulu Hand Studio FX** | MIDI FX | Use a camera to play melody, finger chords and expression. Edit individual chord voices, choose a repertoire bank, save a setup or tap the drum pads. |
| **Tihulu Pocket Studio FX** | MIDI FX | Play the desktop Pocket editor or pair a phone as a wireless controller. Send pads, chords, sequencer parts, motion, hand-camera and touch controls to the track. |
| **Tihulu Gamepad Studio FX** | MIDI FX | Map up to four compatible gamepads to drums, notes, tuned chords and MIDI controls. Edit player mappings and use song banks or the sequencer. |
| **Tihulu Touch Bar** | MIDI FX | Play eight keys, a continuous control ribbon, momentary sustain or latched sustain. The editor has on-screen controls. |
| **Tihulu Lid Pedal** | MIDI FX | Convert supported lid-angle readings, a manual angle or DAW automation into expression, sustain, pitch bend or another selected control. |
| **Tihulu Touch Instrument** | MIDI FX | Send notes from the playing surface with a trackpad or Magic Mouse. |
| **Tihulu MIDI Helper** | MIDI FX | Add expression, pitch bend or sustain from the surface while playing a MIDI keyboard. |
| **Tihulu Vocal Haptics** | Instrument | Play synthetic syllables from typed or dictated text. Route words, notes or both to a compatible Force Touch trackpad. |

## Install

**Mac.** Quit the DAW, extract the complete macOS ZIP for your architecture and double-click **Install Tihulu.command** inside the extracted folder. Keep the installer alongside **Components**, **VST3** and the checksum manifest. It verifies the package, installs in your user Library and runs Apple's Audio Unit validation. Reopen your DAW. In Logic Pro, if an entry is missing, use **Logic Pro → Settings → Plug-in Manager → Tihulu → Reset & Rescan Selection**. Preview builds use ad hoc signatures.

For manual installation, copy the nine `.component` bundles from **Components** into `~/Library/Audio/Plug-Ins/Components` and the nine `.vst3` bundles from **VST3** into `~/Library/Audio/Plug-Ins/VST3`. Create the folders if needed. On Linux copy the nine bundles from the Linux ZIP into `~/.vst3` and rescan your host.

**Windows x64.** Copy the two `.vst3` folders from the Pocket and Gamepad package into `C:\Program Files\Common Files\VST3` and rescan VST3 in the host. Pair a Bluetooth MIDI device in Windows settings, then select its input or output in the Pocket mixer.

## Hear the first note

1. **Logic Pro**. Create a **Software Instrument** track. In its **Instrument** slot, choose **AU Instruments → Tihulu → Tihulu Scale Piano → Stereo**. Open the piano and click a key. Then choose a controller in a **MIDI FX** slot above it.
2. **REAPER**. Open the track's FX chain and place the desired Tihulu **VST3** controller before **VST3i: Tihulu Scale Piano** or another synth. When recording an external MIDI keyboard, choose the track input, arm the track and enable input monitoring. Other hosts need to forward plug-in MIDI, including CC and pitch bends, to the receiving instrument.
3. **Hand, Pocket or Gamepad**. Click **Hold test note** in the native FX panel and hold it. You should hear C4 from the downstream instrument. Release, then click **Open in browser** to open the full editor linked to this particular track. The editor's MIDI destination is **DAW track**. The MIDI **channel** controls which channel the receiving synth listens to.
4. On macOS, **Open in plug-in** also opens the editor within the DAW. Use **Open in browser** for camera, gamepad and phone pairing when the host's embedded browser has limited hardware support. Opening a new editor for the same instance transfers control to that editor. Keep the playing editor open. **Stop** in the native panel releases that instance's performance and disconnects its editor.

### First vibration with a trackpad, Magic Mouse or keyboard

1. Create a **Software Instrument** track in Logic. Select **Instrument → AU Instruments → Tihulu → Tihulu Vocal Haptics → Stereo**. Above it, insert **MIDI FX → Tihulu → Tihulu Touch Instrument**.
2. Hold the leftmost zone on the Touch Instrument pad for middle C (MIDI 60). Drag across the zones to change pitch. On macOS select **Trackpad finger contacts** and keep the pointer over the pad to play from physical finger positions. On a Magic Mouse select **Magic Mouse swipe** and slide a finger along its top while the pointer is over the pad. Horizontal swipes move up or down from the current note. Select **Pointer / click-drag** to play by clicking instead.
3. In Vocal Haptics select **Taptic source → Words + Notes**, then **Arm Force Touch**. Hold one note with the default “Merhaba” in the text field. The carrier keeps its pitch across changing syllables. Play a different note to change it. Adjust **Syllable length** to hear and feel the movement more slowly. A compatible Force Touch trackpad provides vibration. The Magic Mouse serves as a controller.
4. To play from a USB MIDI keyboard, insert **Tihulu MIDI Helper** in a MIDI FX slot. Match its output channel to the keyboard. Hold a keyboard note and move vertically on the Helper pad for expression (CC11). Other choices include modulation, filter, wah, sustain and pitch bend. **Hold sustain** acts while pressed. **Lock sustain** stays on until clicked again. Use a receiving synth that responds to the selected control. On a held Vocal Haptics note, expression scales both audio and tactile intensity. Pitch bend changes its pitch and sustain extends it.
5. For dictation, click **Focus for Dictation** in Vocal Haptics and use your configured macOS Dictation shortcut, or type or paste lyrics. **Copy text** copies the transcript. Select **Words → Play text** to hear and feel the syllables without a MIDI keyboard. **Notes** follows the notes alone. Turn off **Audible voice** to feel the result in silence.

To record the surface as editable MIDI in Logic, click the arrows on the right of the last MIDI effect you want to capture and choose **Record MIDI to Track Here**. Record your performance into a MIDI region to edit the resulting notes and controllers. [Apple’s MIDI effects recording guide](https://support.apple.com/guide/logicpro/lgcp423beea5/mac)

The project recalls your text and musical settings. The field stores up to 4096 characters and renders the first 128 syllables. The built-in formant synthesizer creates a CHIMERA-style vocal timbre. The Linux VST3 offers audio and the syllable monitor. Physical output requires an explicitly armed, compatible macOS trackpad.

### Hand camera and microtonal chords

Open **Tihulu Hand Studio FX**. Choose a layout in **Play with**, click **Start camera** and grant camera access to the browser. In the melody layout, show an open hand and pinch your thumb and index finger to play. For a tuned finger bank, choose **Song presets → World → Turkish / Anatolian**, select the scale and piece, and click **Load preset**. Show one to five fingers to play the displayed assignments. **Open full score** opens the *Kimseye Etmem Şikâyet* repertoire stage. Hold one of the five on-screen chord buttons there to hear its tuning even with the camera off.

Use **MIDI tuning → Chords · automatic channels** for independent pitch bends. On Tihulu Scale Piano select **Pitch source → Incoming MIDI**. On a third-party synth, accept the incoming note channels and set its pitch-bend range to **±2 semitones** or enable receiving pitch-bend sensitivity via RPN. Preserving channels lets two notes in a chord have different cent offsets. **Song presets → Save this setup** keeps the edited bank in **My presets**. The drum and pen-camera page is accessible from the Hand editor's header and sends GM drums on channel 10.

### Computer sound bank and Internet QR in Pocket Studio FX

In the editor open **Mixer → Pair phone · Wi-Fi / Internet QR**. Enable **Play through this computer’s sound bank** for local playback. Changing the instrument on the phone changes what the computer plays. Use **Also play on this phone** for dual monitoring. The bank plays through the editor’s audio output. For MIDI events in the DAW track, configure part routing as described below.

Choose **Connect phone** on the same network or **Internet QR · Beta** on separate networks. Scan the private QR and open it within two minutes. Internet QR keeps both devices connected to the public EMQX test broker for encrypted notes, instrument selections and controls. The editor generates the audio locally. Latency and availability can vary.

### Pocket MIDI on the same Wi-Fi network

1. On the same Wi-Fi network, open **Tihulu Pocket Studio FX → Open in browser → Pair phone**. If needed, select a MIDI output and click **Connect phone**.
2. Scan the private QR once with the phone camera, open the link within two minutes and wait for **Receiving MIDI** on the computer. Both devices need internet access to exchange the encrypted reply via ntfy.sh. MIDI travels directly between the devices. With [Pocket Studio](https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/mobile-studio/) already open, **Two QR codes or manual pairing** also works without that service. **Read QR image** accepts screenshots.
3. In the phone's **Mixer → Part outputs**, set the parts you want to send to **MIDI → Paired MIDI receiver**. On the computer the receiver feeds **DAW track**. Play a pad. For microtonal chords, turn on tuning for the part and use the synth settings above.
4. Keep both pages and the DAW track active. Enable camera or device-motion access on the phone when using those controls. The pairing uses a direct WebRTC data channel. Networks with client isolation can block it. If the phone can play locally but the DAW stays silent, check the pairing status and the selected output for that specific part. Re-pair after reopening the project.

### Pair Pocket with your DAW over Bluetooth MIDI

In Logic, add **Tihulu Pocket Studio FX** to the MIDI FX slot of a software instrument track and open **Bluetooth → DAW** in its editor. To play that plug-in track, choose **Destination → DAW track**. Pick a test channel and click **Send test note**. Pocket plays middle C and releases it. Select the Pocket parts you want on that track and click **Apply routing**.

For wireless MIDI to another Mac, choose **Advertise** in the receiving Mac’s Audio MIDI Setup Bluetooth MIDI window. On the sending computer, choose **Open Bluetooth MIDI setup** and connect to the Mac. Click **Enable / refresh MIDI outputs**, select the Mac as the system output and click **Connect**. Pick that Mac under **Destination** and send the test note. The same flow works with an external BLE MIDI synthesizer. The system button opens CoreMIDI’s Bluetooth MIDI window on macOS, Bluetooth Settings on Windows, or an installed Bluetooth settings application on supported Linux desktops. External browsers supporting Web Bluetooth can use **Find a Bluetooth MIDI device** to choose an advertising Mac or standard BLE MIDI peripheral directly. Wi-Fi phone pairing has its own mixer entry.

The pairing panel is also available in the standalone web page, Performance Stage, Electron Pocket windows, and the original Mac application's full and compact Pocket rooms. In the compact Mac room, the local test note uses **TIHULU Instrument Builder**. Select that input in your DAW, or choose a connected external MIDI destination in Pocket. The pairing controls offer **English**, **Türkçe**, and **Deutsch**.

### Follow the DAW instrument set

Select **MIDI panel → Controls → Follow DAW instrument**. The plug-in uses the track name supplied by the DAW to suggest Mellotron, strings, winds, brass, keys, plucked strings or synth controls. A host track named “Vintage Mellotron”, for example, opens the Mellotron controls with **From host track name** displayed as its source. Incoming MIDI Program Change can also supply the selected MIDI channel’s General MIDI family.

A paired phone follows the computer’s set while this mode is selected on the phone. When the DAW supplies an unrecognized name or no program, choose **Mixer → Pair with a MIDI receiver → Receiver instrument set** on the computer. Choose a family directly in the phone’s **Controls** menu to keep that panel selected. Assign the external instrument’s controls using **MIDI Learn**. **↶** returns one control to the starting value shown in the panel. The built-in Mellotron controls create synthesized tape flute, string and choir layers.

### Xbox and other gamepads

Pair the controller with the computer over Bluetooth or connect it by USB. Open **Tihulu Gamepad Studio FX → Open in browser**, focus the page and press a button to let the browser discover the controller. Release its controls, select the player card, check its device and click **Start playing**. Open the player's mapping to see which note, pad or controller is assigned to **A**. The MIDI route for a fresh player is **DAW track**. When opening an older saved session, check that player's output and destination. Use its on-screen pads to check the route separately from hardware detection.

Select a drum player and use **Drum pad preset** to load its fourteen button assignments and internal tone. In the Turkish darbuka kit, A plays dum, B tek, X ka and Y tambourine. Save your changes as a named kit for that player. Enable internal sound to hear the built-in bank. The MIDI destination renders its own drum sounds from the assigned notes.

To keep several players' instruments or expression controls independent, set their MIDI channels and the receiving instrument's routing accordingly. For simultaneous performances with overlapping microtonal channel allocations, use separate DAW tracks and synth instances. To play the Mac trackpad's haptics, configure that destination in the standalone Tihulu Mac app. The FX plug-in sends its performance to the DAW instrument.

Enable **Controller vibration** in the Gamepad editor. Each local drum or bass attack pulses the performing controller. Soft notes start just above 20% of the selected vibration intensity. MIDI velocity 127 reaches the selected intensity, and zero intensity silences the motors. Enable sharing and select P1–P4 to send the same dynamics to a group. To feel a DAW pattern, start the studio, enable the DAW drum/bass return in the vibration panel, and send MIDI notes into the plug-in on the selected drum and bass channels (defaults 10 and 2). MIDI continues to the downstream instrument. Drum/bass return works while the editor session is active. On Mac, **Open in plug-in** drives compatible controller motors through GameController. In the external browser, motor availability depends on the Gamepad API, driver and connection.

### Touch Bar and lid pedal

In Logic, insert **Tihulu Touch Bar** and **Tihulu Lid Pedal** in two MIDI FX slots above Scale Piano. In Touch Bar, try the on-screen keys. On a Touch Bar Mac click **Use physical Touch Bar**, keep the plug-in window focused and use **Keys** or **Controls** on the strip. **Hold** sustains while pressed and **Latch** toggles sustain. **Controller** sets the ribbon's destination. If the host owns the physical strip, the Mac app can send Touch Bar MIDI to the armed track.

In Lid Pedal, choose **Expression (CC11)**, match the note source's **Channel** (default 1), hold a note and move **Position**. Click **Start lid sensor** on compatible Macs. Keep the editor open and set **Closed angle** and **Open angle** to the lower and higher ends of your comfortable range. **Reverse lid direction** changes the direction. **Manual angle** follows the same calibration, and **Position** supports normalized DAW automation. The 13-inch M2 MacBook Pro (2022, `Mac14,7`) has a physical Touch Bar and uses manual angle or automation for this pedal. [Hardware inventory](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/c4ee91aa7df133afc06651a93b78a91aad745038/docs/PRODUCT_ACCEPTANCE.md#L379-L382) · [LidAngleSensor compatibility research by Sam Gold](https://github.com/samhenrigold/LidAngleSensor/blob/8e023cefd1b707c008b876e203c6d3b540110915/LidAngleSensor/HardwareCompat.swift#L147-L154)

## Scale Piano, recall and portable presets

Choose **Scale catalogue**, select the tuning and tonic, then enable **Scale lock** to mute out-of-scale keys in chromatic layouts. Dense tunings assign successive degrees to consecutive keys. Finite scales stop at the ends of their documented pitch set. Choose **Incoming MIDI** for a controller that already tunes the notes, including Hand Studio's automatic channels. The synth responds to velocity, pitch bend, bend sensitivity, expression and sustain. **All notes off** releases Scale Piano's voices.

Search **Song presets** by title, artist or makam, choose a bank and click **Load song**. Loading selects its scale and tonic. The five pads preserve each note’s exact cents and use independent ownership. The reference tempo is shown, including **83 BPM** for Zombie; the DAW transport keeps its own tempo.

**Import chords…** opens this plug-in instance’s shared importer in your browser. Paste a public Ultimate Guitar/Akorlar link or chord/ChordPro text, review the BPM, scale and pitches, then save. Text import works offline. Links read prepared results from GitHub; for a new link use **Open GitHub request**, submit the request, then **Check result** after the action completes. A GitHub account is required, and outside contributors need maintainer approval. Choose the saved bank in the native song list and click **Load song** to play. Project state includes imported banks and the selected song; restoring the project does not replay held notes.

Save the DAW project to recall instrument and controller settings. Each Hand, Pocket and Gamepad FX instance owns its editor's saved data. Use **Save preset…** in its native panel to export a `.tihulu-preset` file, then **Load preset…** in another instance of the same plug-in to reuse the setup. The studio's own named presets, arrangements and pad or mapping editors remain available. A phone that plays through Pocket retains its own phone-side selections. Reconnect physical devices and start camera, lid capture or controller input again when resuming.

For the standalone Mac app's Trackpad, Magic Mouse and other MIDI outputs, select the relevant Tihulu source as the armed track input. Gamepad Studio's Mac port is **Tihulu Gamepad Studio Out**. Touch Bar's MIDI-only route uses **NoSpeaker Touch MIDI Out**, and its combined trackpad/MIDI output uses **TIHULU Touch Bar**. Choose one input route for each physical gesture to avoid triggering duplicate notes. A MIDI channel and an output destination are independent controls.

## Build and test

Use CMake 3.22+, Python 3, Node.js and a C++17 toolchain. macOS builds use Xcode Command Line Tools. The Linux CI workflow lists system dependencies. The build verifies the pinned JUCE 8.0.14 archive and the camera runtime/model. The editors and the model ship inside the built studio effects.

```sh
cmake -S daw-plugins -B build-daw -DCMAKE_BUILD_TYPE=Release -DBUILD_TESTING=ON
cmake --build build-daw --config Release --parallel 3
ctest --test-dir build-daw -C Release --output-on-failure
bash daw-plugins/scripts/package.sh build-daw dist-daw
```

On headless Linux run CTest under `xvfb-run -a`. Configure `-DTIHULU_VST3_VALIDATOR=/absolute/path/to/validator` to include Steinberg's validator when available. The test host loads the VST3s. macOS CI also runs `auval` and checks the packaged installer. Physical camera, phone, controller, Touch Bar and lid interaction depend on the actual hardware and host.

For an offline build, supply `-DFETCHCONTENT_SOURCE_DIR_JUCE=/path/to/JUCE` and `-DTIHULU_HAND_VENDOR=/path/to/vendor`. The vendor directory is available inside a studio FX bundle's `Contents/Resources/tihulu-editor.zip`, under `camera/vendor/`. Distributions include the project and JUCE source archives, build revision, licenses and song-data credits.
