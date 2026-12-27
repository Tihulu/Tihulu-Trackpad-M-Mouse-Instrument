# Tihulu Instrument

**[Desktop Studio 0.1.26][desktop]** · [Mac · Apple Silicon (M series)](https://github.com/Tihulu/Tihulu-Web-Studio/releases/download/desktop-v0.1.26/Tihulu-Desktop-Studio-0.1.26-Mac-AppleSilicon.zip) · [Mac · Intel](https://github.com/Tihulu/Tihulu-Web-Studio/releases/download/desktop-v0.1.26/Tihulu-Desktop-Studio-0.1.26-Mac-Intel.zip) · [Windows x64](https://github.com/Tihulu/Tihulu-Web-Studio/releases/download/desktop-v0.1.26/Tihulu-Desktop-Studio-0.1.26-Windows-x64.exe) · [Linux x64](https://github.com/Tihulu/Tihulu-Web-Studio/releases/download/desktop-v0.1.26/Tihulu-Desktop-Studio-0.1.26-Linux-x64.AppImage)

<details>
<summary><strong>Türkçe</strong></summary>

[English](#guide-english) · [Türkçe kılavuzun doğrudan bağlantısı](README.tr.md)

USB MIDI klavyenle makam çalabilir, telefonunu davula çevirebilir ya da klavyede bir akor tutarken Mac’in trackpad’iyle sese vibrato ekleyebilirsin. Tihulu’da tarayıcıdan çalabileceğin altı web stüdyosu, Mac, Linux ve Windows için Desktop Studio ve DAW içinde bir yazılım enstrümanı çalmak için kullanabileceğin eklentiler var.

**[Web stüdyolarını aç][catalog] · [Desktop Studio’yu indir][desktop] · [macOS DAW eklentileri için hızlı kurucuyu indir][mac-quick] · [Linux VST3 paketini indir][linux-plugins]**

[Web stüdyoları](#guide-tr-web-studios) · [Telefondan DAW’a MIDI](#guide-tr-phone-to-daw) · [Mac uygulaması](#guide-tr-native-mac) · [DAW eklentileri](#guide-tr-daw-plugins) · [Logic Pro kurulumu](#guide-tr-logic-plugins) · [REAPER kurulumu](#guide-tr-reaper-plugins) · [Hızlı başlangıç](#guide-tr-tr-start)

| Ne yapmak istiyorsun? | Nereden başlamalısın? |
| --- | --- |
| Elindeki cihazla hemen çalmak | [Web kataloğunu aç][catalog], bir çalgı seç ve kendi sesini etkinleştir. |
| Telefonda pad çalarken el hareketlerini, oyun kolunu ve klavyeyi aynı anda kullanmak | [Performance Studio’yu][performance] veya doğrudan [Stage görünümünü][stage] aç. |
| Trackpad veya Magic Mouse ile çalmak ya da notaları Force Touch trackpad’de titreşim olarak hissetmek | [Desktop Studio][desktop] → Mac çalgıları → Mini Map |
| Logic Pro’da makam çalmak ve sese Touch Bar ya da pedalla ifade katmak | [Apple Silicon hızlı kurulum paketini indir][mac-quick] ve içindeki **Install Tihulu.command** dosyasına çift tıkla. |
| Üç eklentiyi VST3 destekleyen başka bir DAW’da kullanmak | [Apple Silicon Mac][mac-plugins] veya [Linux x86_64][linux-plugins] paketini indir. Her iki ZIP’te de kurulum rehberi, lisanslar ve o sürüme ait kaynak kod var. [Sürüm notları ve sağlama toplamları][plugin-release] |

<a name="guide-tr-web-studios"></a>

## Web stüdyoları

| Stüdyo | Neler çalabilirsin? | İlk deneme |
| --- | --- | --- |
| [Performance Studio][performance] · [Sahne görünümü][stage] | Pocket, Hand, Gamepad ve Scale Piano aynı tarayıcı penceresinde birlikte çalışır. Çalarken kullanacağın düzeni **Grid** (ızgara), **Windows** (pencereler) veya **Focus** (odak) seçeneklerinden belirleyebilirsin. | Bir ritim partisi ve bir melodi partisi aç. Pocket, Hand ve Gamepad eşlikleri için ortak tempoyu (BPM) belirle. Her partinin ses veya MIDI çıkışını seç ve çalmayı o partinin kendi oynatma düğmesiyle başlat. |
| [Pocket Studio][pocket] | Telefonda veya tablette akor pad’leri, davul, perdeli ya da perdesiz trackpad, Y ekseninde vibrato, havada hareketle çalınan enstrüman, MIDI Helper, eşlik ve döngüler kullanabilirsin. Mikserde her partinin çıkışını ayrı seçebilirsin. | Sesi başlatıp bir pad’e dokun. Yalnızca telefonla çalmak için dahili sesi kullan. Notaları DAW’a göndermek için telefonu bilgisayarla eşleştir. |
| [Hand Studio][hand] | Başparmakla işaret parmağını birbirine yaklaştırarak nota çalabilir, parmak şekilleriyle atadığın akorları tetikleyebilirsin. El hareketini expression, perde veya sustain kontrolüne atayabilirsin. **Basic** ve **Pro** aynı enstrümanın iki görünümüdür. Şarkı önayarları arasında *Kimseye Etmem Şikâyet* için düzenlenebilir akor seslendirmeleri bulunur. | Kamerayı başlat, açık elini kadraja getir ve iki parmağını birleştirerek bir nota çal. Parmakların bu konumdayken etkinleştirdiğin yardımcı kontrole atanan hareketle sesi şekillendir. |
| [Drum Pads & Air Drums][drums] | Ekrandaki davul setini dokunarak veya bilgisayar klavyesiyle çalabilirsin. Kameranın izlediği iki renkli kalem ucunu ya da hareketini algılayan telefonu baget olarak kullanabilirsin. Setin çıkışını dahili sese, MIDI’ye veya ikisine birden yönlendir. | Önce bir pad’e dokun. Kamerayla çalmak için kalem uçlarının renklerini kameraya tanıt, ardından vuruş şeritlerini veya davul setini istediğin yere yerleştir. |
| [Gamepad Studio][gamepad] | Xbox uyumlu en çok dört oyun koluyla farklı partiler çalınabilir. Düğmelere, analog çubuklara ve tetiklere melodi, akor, davul ya da sürekli MIDI kontrolü atayabilirsin. Eşlik için adım dizileyicilerini ve mikseri kullan. | Bir oyun kolu bağla, üzerindeki bir düğmeye bas ve ilgili oyuncuya bir parti ata. Birinci oyuncu akor çalarken ikinci oyuncu davula geçebilir. |
| [Scale Piano][piano] | Ekrandaki tuşlarla, bilgisayar klavyesiyle veya USB MIDI klavyeyle katalogdaki 113 dizi ve akordu çalabilirsin. Toniği belirle ve makamları da içeren dünya müziği, caz veya klasik müzik koleksiyonlarından bir akort seç. Tuşların sent değerlerini inceleyebilir, dizi dışındaki notaların dizi kilidi açıkken nasıl davranacağını belirleyebilirsin. | Bir makam seçip **Instrument only** ile çal. MIDI enstrümanı kullanacaksan **Connect MIDI** düğmesine bas, bir hedef seç ve alıcıya göre **Per-note chords (MPE)** veya **Single-channel melody (CH 1)** ayarını kullan. |

Performance Studio ilk açılışta İngilizcedir. Dili değiştirmek için **Türkçe** seç. Birden fazla stüdyoyu aynı anda çalarken sayfalarını açık tut ve her partinin kullandığı cihazı etkinleştir. Kamera modları, takibi yapan cihazda kameraya erişim izni ister. Dahili sesle çalmak için DAW gerekmez. Tarayıcıdan MIDI göndermek için stüdyoyu Web MIDI destekli bir tarayıcıda açıp MIDI erişimine izin ver. [Altı stüdyonun tümünü gör][catalog]

<a name="guide-tr-phone-to-daw"></a>

### Pocket Studio ile telefondan DAW’a MIDI gönderme

Pad’leri telefondan çalarsın, aynı Wi-Fi ağına bağlı bilgisayar da notaları seçtiğin MIDI portundan DAW’a gönderir. İki cihazda da [Pocket Studio][pocket] açık olmalı.

1. **Bilgisayarda** **Mixer → Connect MIDI → Pair with a MIDI receiver** panelini aç. **Receiver MIDI output** alanında DAW’ın giriş olarak kullanabileceği bir hedef seç. Mac’te etkinleştirilmiş bir IAC veri yolunu kullanabilirsin. **Create invite** düğmesine tıkla.
2. **Telefonda** aynı eşleştirme panelini aç, daveti yapıştır ve **Reply to invite** seç. Yanıtı bilgisayardaki panele yapıştırıp **Accept reply** düğmesine tıkla. Bilgisayardaki alıcı sayfasını açık tut.
3. Telefonda **Mixer → Part outputs** bölümünü aç. Çalacağın partinin çıkışını **MIDI** veya **Both** olarak ayarla ve **MIDI port** altında **Paired MIDI receiver** seç. DAW’da bir yazılım enstrümanı kanalının girişini aynı MIDI portuna ve kanalına ayarla, ardından giriş izlemeyi aç. Telefondaki bir pad’e dokunduğunda enstrüman çalar.

<a name="guide-tr-native-mac"></a>

## Mac uygulaması

Hand, Gamepad, Pocket ve Scale Piano’da 75 özgün rock ve metal paleti var. **The Unforgiven**, **AC/DC**, **Iron Maiden** veya **Cambaz** diye aratabilirsin. Her palette düzenlenebilir beş akor bulunur. Parça adları çalışmaya ilham veren kayıtları gösterir.

**[Desktop Studio 0.1.26][desktop]** için macOS 13 Ventura veya üzeri gerekir. **Apple menüsü → Bu Mac Hakkında** bölümünde çip bilgisine bak. **M2** için diğer M serisi Mac’lerle aynı Apple Silicon paketini indir.

| Mac’in | Doğrudan indir |
| --- | --- |
| Apple Silicon (M1, M2, M3, M4 veya başka bir M serisi çip) | [Apple Silicon ZIP · arm64](https://github.com/Tihulu/Tihulu-Web-Studio/releases/download/desktop-v0.1.26/Tihulu-Desktop-Studio-0.1.26-Mac-AppleSilicon.zip) |
| Intel işlemci | [Intel ZIP · x64](https://github.com/Tihulu/Tihulu-Web-Studio/releases/download/desktop-v0.1.26/Tihulu-Desktop-Studio-0.1.26-Mac-Intel.zip) |

[Windows ve Linux paketleri][desktop] · [SHA-256 değerleri](https://github.com/Tihulu/Tihulu-Web-Studio/releases/download/desktop-v0.1.26/SHA256SUMS) · [Desktop Studio kılavuzu](https://github.com/Tihulu/Tihulu-Web-Studio/blob/main/desktop/README.md)

**Terminal’den kur veya güncelle.** Önce Desktop Studio’dan **⌘Q** ile çık. [Kurucu](install-studio.sh) Rosetta altında da doğru paketi seçer, indirilen dosyanın SHA-256 değerini ve uygulama imzasını kontrol eder, ardından `~/Applications/Tihulu Desktop Studio.app` uygulamasını açar. Mac paketleri yerel imzalıdır ve Apple noter onayı yoktur.

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/main/install-studio.sh | sh
```

### Logic Pro öndeyken çalma

1. **Mac çalgıları → Mini Map** bölümünü aç. **Arka plan → Çalgılar + MIDI** varsayılan seçimdir. **Donanımı başlat** düğmesine bas.
2. Yalnızca Logic’i duymak için **Çıkış → MIDI**, dahili sesi de duymak için **İkisi** seç. **MIDI ve titreşim → MIDI Out** alanını **Tihulu Mac Studio** olarak ayarla. Logic’te yazılım enstrümanının bu portun tüm kanallarından MIDI almasını sağla.
3. Logic’e geçip çal. Trackpad ve Magic Mouse çalışmaya devam eder. Mac’in kapak açısını okuyabiliyorsa **Kapak pedalı** bölümünde atadığın işlev de etkin kalır. Durdurmak için **Mac çalgıları** penceresine dönüp **Esc** tuşuna bas.

**Trackpad → Aralık, akort ve dokunma → Dokunma kaynağı** bölümünde **Multitouch** seç. Aygıt algılanıyorsa **Otomatik** de çalışır. Touch Bar, AppKit ve elle pedal kontrolü için pencerenin önde olması gerekir. Uygulama değiştirince tıklama kilidi açılır. Normal dokunuşların nota üretmesini istemiyorsan **Yalnızca MIDI girişi**, pencere değişince oturumu bitirmek istiyorsan **Durdur** seç.

### Önceki Swift uygulaması

**[Swift v0.2.3][stable-dmg]**, macOS 13 ve sonrasında çalışan, SwiftUI ile yazılmış bağımsız bir müzik uygulaması. Trackpad ve Magic Mouse’u birbirinden bağımsız kullanabilirsin. Örneğin birinde melodi, diğerinde General MIDI (GM) davulları çalabilirsin. Notaları CoreMIDI’ye gönderebilir, uyumlu bir Force Touch trackpad’de hissedebilir veya iki çıkışı aynı anda kullanabilirsin. **MIDI Helper** ile bir elinle klavyeyi çalarken diğer elinle vibrato, pitch bend, expression ve sustain kontrolü yapabilirsin. Uygulamada ayrıca **Voice** modu, nota ve davul adım dizileyicileri (step sequencer) ve ses dosyası ya da sistem sesini trackpad titreşimine dönüştürme seçenekleri var. Finder’da Swift uygulamasını **Tihulu Trackpad & M. Mouse Instrument** adıyla görürsün. [Swift DMG’yi indir][stable-dmg] · [Swift sürümünün tüm özellikleri](#guide-tr-stable-features)

**Swift Studio önizlemesinde** dört çalgıyı birlikte açmak için **Play Setup → Open Stage → Swift instruments → All four** yolunu izle. Pocket, Hand, Gamepad ve Scale Piano’yu boyutunu ayarlayabileceğin tek bir Stage penceresinde çalabilir veya **Studio → Instrument windows** menüsünden her birini ayrı pencerede açabilirsin. Ek hazır ayarlar, mikserler ve çalma modları için çalgıların tam düzenleyicilerine de erişebilirsin. Trackpad, Magic Mouse, Touch Bar, MIDI Helper ve kapak kontrolleri **Mac controls** bölümünde. [Test edilen önizleme DMG paketi][native-preview] `c1a87c4` revizyonuna ait. Bu GitHub Actions paketini indirmek için GitHub’da oturum açman gerekiyor. [Önizleme rehberi ve cihaz bağlantıları][native-guide] · [Geliştirme dalı][native-pr]

| Swift önizlemesindeki çalgı | Nasıl çalınır? | DAW kanalında seçilecek MIDI girişi |
| --- | --- | --- |
| Pocket Studio | Mac uygulamasının gösterdiği davetle telefon veya tabletini eşleştir. Mobil yüzeyde nota, davul veya pedal çalabilir, ortak 16 adımlı davul desenini düzenleyebilirsin. | Eşleştirilmiş yüzey için **TIHULU Instrument Builder** |
| Hand Studio | Kamera parmaklarını takip eder. Başparmağınla işaret parmağını birleştirerek nota çalabilir, el hareketinle theremin veya wah kontrolü yapabilirsin. Kök notayı ve MIDI kanalını seçebilir, gelen hareketleri izleyebilirsin. | **TIHULU Native Hand Studio** ve çalgıda seçtiğin MIDI kanalı |
| Gamepad Studio | Oyun kolunu melodi, davul veya expression/pedal kontrolü için ata. | **TIHULU Native Gamepad Studio**. Melodi kanal 4’ü, davul kanal 10’u, pedallar ise seçtiğin kanalı kullanır. |
| Scale Piano | Ekrandaki klavyeyi kendi sesiyle ya da seçtiğin akortla MIDI üzerinden çal. Harici MIDI klavyesi için fiziksel klavye düzenleyicisini aç. | **Tihulu Scale Piano Out**. Notaların bağımsız pitch bend değerlerini korumak için 2–9 arasındaki kanalları açık bırak. |

### Trackpad titreşimi için hangi MIDI portunu seçmeliyim?

**Desktop Studio** kullanıyorsan **MIDI ve titreşim → MIDI In** alanında **Tihulu Haptic In** seç. **Notaları hisset** seçeneğini aç ve DAW’dan bu porta nota gönder. Trackpad ile DAW’da çalmak için **Tihulu Mac Studio** portunu kullan.

**Swift uygulamasının portları**

- **Mac trackpad’i veya Magic Mouse → DAW’daki synth.** Bağımsız uygulamanın **Touch Instrument** bölümünde MIDI çıkışını etkinleştir. DAW’da bir yazılım enstrümanı yükle, kanalın MIDI girişi olarak **NoSpeaker Touch MIDI Out** seç ve giriş izlemeyi aç.
- **DAW’daki MIDI notaları → Mac trackpad’i.** Bağımsız uygulamada MIDI/titreşim girişini etkinleştir. DAW’daki MIDI kanalının çıkışını **NoSpeaker Haptic MIDI In** portuna yönlendir. Önce portu, sonra o porttaki MIDI kanalını seç. Menüde yalnızca 1–16 görüyorsan bu menü mevcut bağlantının kanalını belirler.
- **Swift önizlemesinde Pocket veya Xbox → Mac trackpad’i.** **Live Routes** bölümünü aç. Pocket girişi etkinleştirildiğinde notaları **TIHULU Pocket Haptics** portundan alır. Oyun kolunun kendi etkinleştirme düğmesi ve **Test trackpad** kontrolü vardır. Titreşimi kontrol etmek için elini Force Touch trackpad’e koy. [Önizlemede yönlendirme ve donanım testi][native-guide]
- **Kaydedilmiş ses → Mac trackpad’i.** Ses dosyaları ve sistem sesi için bağımsız uygulamadaki **Audio File** veya **Trackpad Speaker** modunu kullan. Aşağıdaki DAW eklentileri ise DAW içinde MIDI notalarını ve kontrol mesajlarını iletir, enstrüman sesi üretir. [Kararlı uygulamanın özellikleri](#guide-tr-stable-features)

<a name="guide-tr-daw-plugins"></a>

## DAW eklentileri

**Kamera, telefon ve Xbox önizlemesi.** Hand Studio FX, Pocket Studio FX ve Gamepad Studio FX, çaldığın notaları DAW kanalındaki enstrümana MIDI olarak gönderir. Altı eklentilik pakette Scale Piano, Touch Bar ve Lid Pedal da var. [Altı eklentinin Türkçe kılavuzu](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/agents/hand-pocket-gamepad-midi-fx/daw-plugins/README.tr.md) · [Apple Silicon AU ve VST3](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/48073846705/artifacts/16173838191) · [Linux VST3](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/48073846705/artifacts/16174951423)

### 0.1.0 Preview 1 indirmeleri

**[Mac için hızlı kurucu][mac-quick] · [Apple Silicon için elle kurulum paketi (AU ve VST3)][mac-plugins] · [Linux x86_64 için VST3 paketi][linux-plugins] · [GitHub ön sürümü ve SHA256SUMS][plugin-release]**

**0.1.0 Preview 1** paketinde bir enstrüman ve iki MIDI denetleyicisi bulunur. Üçünü aynı kanala ekleyebilir veya denetleyicilerden herhangi birini başka bir synth ile kullanabilirsin. Eklentileri doğrudan DAW içinde çalabilirsin. Bağımsız Mac uygulaması isteğe bağlıdır.

| Eklenti | DAW’daki yeri | Çalım ve kontroller |
| --- | --- | --- |
| **Tihulu Scale Piano** | Yazılım enstrümanı | 32 sesli synth, 113 dizi ve akort düzeni sunar. Her nota bağımsız akort edilir. Toniği seçebilir, dizi kilidini açabilir ve ekrandaki klavyeden çalabilirsin. MIDI tuş vuruş şiddeti (velocity), expression, sustain ve pitch bend sese yansır. Standart MIDI klavyenin notalarını seçtiğin diziye göre akort etmek için **Pitch source → Scale catalogue** seç. Kaynak zaten akort edilmiş notaları her kanala ayrı pitch bend göndererek çalıyorsa **Incoming MIDI** seç. |
| **Tihulu Touch Bar** | Enstrümandan önceki MIDI FX yuvası | **Keys** sayfasında sekiz nota çalabilirsin. **Controls** sayfasındaki **Ribbon**, seçilen MIDI CC mesajını veya pitch bend’i gönderir. **Hold** dokunduğun sürece sustain’i etkin tutar, **Latch** ise her dokunuşta sustain’i açıp kapatır. Touch Bar’lı Mac’te **Use physical Touch Bar** düğmesine tıkla ve eklenti penceresini odakta tut. Ekrandaki kontrolleri fareyle de kullanabilirsin. |
| **Tihulu Lid Pedal** | Enstrümandan önceki MIDI FX yuvası | Uyumlu bir MacBook’un kapak açısını expression (CC11), modülasyon (CC1), filtre (CC74), wah (CC4), sustain (CC64) veya pitch bend’e atayabilirsin. **Start lid sensor** ile sensörü başlat, ardından **Closed angle / Open angle** ile hareket aralığını ayarla. 13 inç M2 MacBook Pro’da (`Mac14,7`) Touch Bar vardır, ancak kapak açısını sürekli ölçen sensör bulunmaz. Bu modelde **Manual angle** sürgüsünü kullanabilir veya **Position** parametresine otomasyon yazabilirsin. |

<a name="guide-tr-quick-install"></a>

### Apple Silicon Mac’te hızlı kurulum

1. [Hızlı kurulum ZIP’ini indir][mac-quick] ve Finder’da aç. **Tihulu Logic Quick Install** klasöründe **Install Tihulu.command** dosyasına çift tıkla. Çevrimdışı kurulum için **Payload** klasörünü bu dosyanın yanında bırak.
2. Terminal’de paket kontrolünün, kurulumun ve eklenti doğrulamasının sonuçlarını göreceksin. Kurucu, paketin SHA-256 değerini yayımlanan sürümün sağlama toplamıyla karşılaştırır. Üç Audio Unit’i ve üç VST3 eklentisini kullanıcı hesabındaki Library klasörüne kopyalar, ardından Apple’ın `auval` aracıyla üç Audio Unit’i de test eder. Her eklentinin yanında **OK** yazdığını kontrol et. Kurulum için kendi macOS hesabın yeterlidir.
3. Logic Pro kurulu ve kapalıysa Finder’dan çalıştırdığın kurucu doğrulamadan sonra Logic’i açar. Logic zaten açıksa projeni kaydedip uygulamayı yeniden aç. Bir yazılım enstrümanı kanalında **Instrument** yuvasına **Tihulu Scale Piano**’yu, **MIDI FX** yuvasına da **Tihulu Touch Bar** veya **Tihulu Lid Pedal**’ı ekle.

Kurucuyu tekrar çalıştırdığında mevcut kopyaları kontrol eder. Bir Tihulu eklentisini yenilemesi gerekirse önceki kopyasını `~/Library/Application Support/Tihulu/DAW Plug-in Installer/Backups` klasörüne kaydeder. Audio Unit doğrulama kayıtlarını `~/Library/Logs/Tihulu` içinde bulabilirsin. macOS indirilen betiği açmak için onay isterse Apple’ın güvenilen bir indirmeyi açma yönergelerini izleyebilirsin. [Apple’ın yönergeleri](https://support.apple.com/en-us/102445) · [Kurucunun kaynak kodu](installers/macos/Install%20Tihulu.command)

### Elle kurulum klasörleri

| Program ve platform | ZIP’ten kopyalanacak dosyalar | Kullanıcı hesabındaki eklenti klasörü |
| --- | --- | --- |
| Logic Pro, Apple Silicon, macOS 13 veya üstü | **Components** klasöründeki üç `.component` paketi | `~/Library/Audio/Plug-Ins/Components` |
| REAPER veya başka bir VST3 uyumlu program, Apple Silicon, macOS 13 veya üstü | **VST3** klasöründeki üç `.vst3` paketi | `~/Library/Audio/Plug-Ins/VST3` |
| REAPER veya başka bir VST3 uyumlu program, Linux x86_64 | Linux sürümünün (Ubuntu 24.04) **VST3** klasöründeki üç `.vst3` paketi | `~/.vst3` |

Elle kurulum için DAW’ı kapat, elle kurulum ZIP’ini aç ve eklenti paketlerini bütün hâlinde ilgili klasöre kopyala. Finder’da klasör yolunu girmek için **⌘⇧G** tuşlarına bas. DAW’ı yeniden aç ve gerekirse eklentileri yeniden tarat.

Mac önizlemesi ad hoc imzalıdır. Üç Audio Unit de Apple’ın `auval` doğrulamasından geçti. VST3 testlerinde üç eklenti hem macOS’ta hem de Linux’ta aynı DAW kanalında birlikte çalıştırıldı. Logic’te fiziksel Touch Bar’ın eklenti penceresine odaklanması ve kapak açısının canlı okunması, kullanılacak Mac’te ayrıca denenmelidir. [Eklenti rehberi ve kaynak kod][plugin-guide] · [Derleme ve doğrulama sonuçları][plugin-tests]

<a name="guide-tr-logic-plugins"></a>

### Logic Pro’da eklentilerle çalma

1. Bir **Software Instrument** kanalı oluştur. Kanalın **Instrument** yuvasında **AU Instruments → Tihulu → Tihulu Scale Piano → Stereo** seç. Eklentinin ekran klavyesinde bir tuşa tıkla. Harici denetleyici bağlamadan da notayı duyman gerekir.
2. Enstrümanın üstündeki bir **MIDI FX** yuvasına **Tihulu Touch Bar** ekle. Ekrandaki tuşlardan çalabilir veya **Use physical Touch Bar** düğmesine tıklayabilirsin. Mac’inde Touch Bar yoksa ekrandaki tuşlarla başla.
3. İkinci **MIDI FX** yuvasına **Tihulu Lid Pedal** ekle. **Controller** ayarını **Expression (CC11)** olarak bırak ve MIDI kanalını çaldığın notaların kanalıyla eşleştir. MIDI klavyede bir tuşu basılı tutarken **Position** sürgüsünü hareket ettir. Tuttuğun notanın ses şiddeti değişir. Pedalı sustain için kullanmak istersen **Sustain (CC64)** seç.
4. Kendi synth’inle çalmak için iki MIDI FX eklentisini yerinde bırakıp **Instrument** yuvasındaki Scale Piano’yu değiştir. Gerekirse seçtiğin MIDI kontrolünü synth’in ilgili parametresine ata. Listede bir Tihulu eklentisi eksikse **Logic Pro → Settings → Plug-in Manager** bölümünü aç ve **Reset & Rescan Selection** seçeneğini kullan.

<a name="guide-tr-reaper-plugins"></a>

### REAPER’da VST3 eklentileriyle çalma

Bir kanalın FX zincirini aç. Sırayla **Tihulu Touch Bar**, **Tihulu Lid Pedal** ve **Tihulu Scale Piano** ekle. İlk iki eklenti MIDI’yi zincirdeki bir sonraki eklentiye gönderir ve gelen sesi geçirir. Duyduğun sesi Scale Piano üretir. Harici klavye, trackpad veya Xbox ile çalmak için kanalda o cihazın MIDI kaynağını seç, kanalı kayda hazırla ve giriş izlemeyi aç. Başka bir VST3 uyumlu program kullanıyorsan MIDI yönlendirmesinde denetleyici eklentisinden çıkan notaları ve CC mesajlarını enstrümana gönder. [Denetleyiciler için yönlendirme rehberi][controller-guide]

<a name="guide-tr-tr-start"></a>

## Türkçe hızlı başlangıç

- **Tarayıcıda çalmak için** [stüdyo kataloğunu aç][catalog]. Telefonda pad veya davul için [Pocket Studio][pocket], kamerayla nota ve akor için [Hand Studio][hand], iki kalemle davul için [Air Drums][drums], Xbox için [Gamepad Studio][gamepad], makamları klavyeden çalmak için [Scale Piano][piano] var. Dört ana çalgıyı aynı pencerede kullanmak için [Performance Studio Stage][stage] seç.
- **Logic Pro için** [Mac hızlı kurucusunu indir][mac-quick]. ZIP’i açıp **Install Tihulu.command** dosyasına çift tıkla. Üç eklentinin yanında **OK** göründüğünde kurulum tamamdır. Logic zaten açıksa projeni kaydedip Logic’i yeniden aç. Bir **Software Instrument** kanalı aç. **Instrument** yuvasına **Tihulu Scale Piano**, üstündeki **MIDI FX** yuvalarına **Tihulu Touch Bar** ve **Tihulu Lid Pedal** ekle. Bir notayı basılı tutarken Lid Pedal'daki **Position** sürgüsünü oynatınca ses şiddeti değişir.
- **Trackpad ve Magic Mouse** · [Desktop Studio][desktop] → **MIDI ve titreşim**. DAW’dan titreşim için **Tihulu Haptic In**, DAW’da çalmak için **Tihulu Mac Studio** kullan.

## Kaynak kodu ve lisanslar

Web çalgılarının yayımlanan sürümleri [Pages kaynak ağacında](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/tree/gh-pages/docs), hepsini bir araya getiren dizin ise [katalog deposunda](https://github.com/Tihulu/Tihulu-Web-Studio) bulunur. [Desktop Studio kaynak kodu ve derleme adımları](https://github.com/Tihulu/Tihulu-Web-Studio/blob/main/desktop/README.md#build-from-this-checkout) Web Studio deposundadır. Aşağıdaki başvuru kılavuzu önceki Swift uygulamasını anlatır. DAW eklentilerinin her ZIP paketinde o sürüme karşılık gelen Tihulu ve JUCE kaynak kodları bulunur. Tihulu’nun eklediği AGPL-3.0-only kapsamındaki kod ve korunan özgün lisanslar için [eklenti sürümünün lisans ve atıf bilgilerine](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/daw-plugins-v0.1.0-preview.1/LICENSING.md) bakabilirsin.

## Bağımsız Mac uygulaması için başvuru kılavuzu

Aşağıdaki kurulum komutları, özellik listesi, MIDI ayarları ve tanılama adımları önceki Swift uygulaması içindir.

> Uygulama, **Cody Collier** tarafından MIT lisansıyla yayımlanan [os6/nospeaker](https://github.com/os6/nospeaker) projesine dayanır. Özgün kaynak kodu ve geliştirici atfı korunmuştur. TIHULU eklemelerinin sorumluluğu bu projeye aittir. Özgün geliştiricinin bu eklemeleri onayladığı anlamı çıkarılmamalıdır.

## Kurulum

[Sürümler sayfasından](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/releases/latest) **macOS DMG dosyasını indir**, aç ve **Tihulu Trackpad & M. Mouse Instrument.app** dosyasını Uygulamalar klasörüne sürükle.

**Tek komutla kurulum.** Aşağıdaki komut yayımlanan en son DMG’yi kullanır. DMG’ye erişilemezse uygulamayı kaynak koddan derler.

```bash
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/main/install-studio.sh | TIHULU_INSTRUMENT_CHANNEL=release sh
```

Komutla kurduktan sonra uygulamayı şöyle açabilirsin.

```bash
open "$HOME/Applications/Tihulu Trackpad & M. Mouse Instrument.app"
```

Doğrudan `main` dalının güncel sürümünü derlemek için aşağıdaki komutu kullan.

```bash
TIHULU_INSTRUMENT_CHANNEL=source sh -c 'curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/main/install-studio.sh | sh'
```

Kaynak koddan derleme için Xcode veya Apple Command Line Tools gerekir. Simgeyi yerel olarak oluşturmak için ayrıca `librsvg` gerekir (`brew install librsvg`). Yayımlanan DMG’nin içinde hazır simge bulunur. Kurucu uygulamayı kendi hesabındaki `~/Applications` klasörüne yerleştirir. `sudo` gerekmez.

Aşağıdaki komut yalnızca önceki Swift uygulamasını ve onun komut satırı aracını kaldırır. Desktop Studio kurulumunu korur.

```bash
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/main/uninstall-studio.sh | sh
```

<a name="guide-tr-stable-features"></a>

## Özellikler

| Mod veya özellik | Kullanımı |
| --- | --- |
| **Voice** | İngilizce, Türkçe veya Almanca konuşmayı Mac’te üretip Force Touch titreşim motoruna gönderir. macOS’ta `say` için yüklü sesleri ve varsa Apple Speech’in geliştirilmiş ve premium seslerini listeler. |
| **Touch Instrument** | **Fretted** modunda nota seçili diziye oturur. **Fretless** modunda perdeyi kesintisiz değiştirebilirsin. Canlı parmak haritası çalmayı başlatmadan da görünür. Dizi, kök nota ve bölge genişliği ayarlanabilir. Her iki modda da boyutu **0.50×–2.00×** aralığında ayarlayabilirsin. Notaları dokunarak veya bastırarak tetikleyebilirsin. Nota vuruş şiddeti sabit kalabilir veya temas alanından hesaplanabilir. Çoklu dokunma ve isteğe bağlı yerel haptik ses desteklenir. |
| **Bağımsız yüzeyler** | Trackpad ve Magic Mouse için ayrı ayrı **Melodic** veya **GM Drums** seçebilirsin. Her yüzeyin çıkışını trackpad’in titreşim motoruna, MIDI üzerinden DAW’a veya ikisine birden gönderebilirsin. |
| **MIDI ifade kontrolleri** | CoreMIDI giriş ve çıkışı, basılı tutulan notalar, sustain (CC64), pitch bend, modülasyon tekerleği (CC1), expression (CC11), kanal ses seviyesi (CC7), aftertouch ve her parmağa ayrı MPE kanalı desteklenir. GM davul padleri **MIDI kanalı 10** üzerinden çalar. |
| **MIDI Helper** | **Vibrato**, **Pitch Bend**, **Expression** ve **Sustain** kutularını birbirinden bağımsız açıp birlikte kullanabilirsin. Ayrı bir klavyede akor basarken yardımcı yüzey olarak **Trackpad**, **Magic Mouse** veya **Both** seç. CC64’ü istediğin MIDI kanalına yönlendirebilirsin. |
| **Sustain** | Trackpad için **Touch Hold**, **Tap Toggle**, **Click Hold**, **Click Toggle** veya **Contact Threshold** seçilebilir. Son seçenekte eşik, temas alanına (**Contact Size**) veya deneysel tıklama basıncına (**Click Pressure**) göre çalışır. Magic Mouse’ta dokunma ya da tıklama ile basılı tutma (**Hold**) veya açıp kapatma (**Toggle**) vardır. **Touch Instrument** içinde sustain hem haptik hem MIDI çıkışına uygulanabilir. |
| **Global Capture** | Tek bir tuşu veya tuş birleşimini kaydedebilirsin. Etkinleştirdiğin kısayol **tüm modlarda** sistem işaretçisini yakalar veya serbest bırakır. Acil durumda **Esc** işaretçiyi bırakır ve **Panic Stop** uygular. |
| **Sequencers** | Nota ve davul için temposu ayarlanabilen adım dizileyicileri sunar. |
| **Audio File** | Bir ses dosyasını sürükleyip bırak. Uygulama melodi, ritim, insan sesi veya tüm miksi yerel olarak analiz edip trackpad üzerinde titreşimle çalar. |
| **Trackpad Speaker** | Ses dosyalarını titreşime dönüştürür. İstersen ScreenCaptureKit ile sistem sesini de dönüştürebilirsin. Bu işlem için sanal ses çıkış sürücüsü kurulmaz. |
| **Diagnostics** | Belirli bir frekansı test etme, frekans taraması, aygıta yeniden bağlanma ve çıkışı derhal durdurma araçlarını içerir. |

<a id="logic-pro-ayarları"></a>

## DAW MIDI ayarları

1. **Touch Instrument**’ı aç. **Trackpad**, **Magic Mouse** veya **Both** seçeneğini işaretle. Çıkış olarak `MIDI Instrument` veya `Both` seç.
2. DAW’ında bir enstrüman kanalı aç, giriş olarak NoSpeaker sanal CoreMIDI kaynağını seç ve giriş dinlemesini etkinleştir.
3. Perdesiz modda her parmağın ses perdesini bağımsız değiştirmek için **MPE** ve MPE uyumlu bir enstrüman seç.
4. Vurmalılar için **Drums** yüzey haritasını seç ve DAW’ında General MIDI uyumlu bir davul kiti yükle. Kick 36, Snare 38 ve Closed Hat 42 gibi GM davul notaları 10. kanaldan gönderilir. Davul kitini ayrıca seçmen gerekir.
5. Harici klavye çalarken yüzeyle ifadeyi kontrol etmek için **MIDI Helper**’ı aç, istediğin CC eşlemelerini etkinleştir ve hedef MIDI kanalını DAW’ındaki enstrümanın kanalıyla eşleştir.

[DAW ve Magic Mouse kılavuzu](studio/LOGIC_DRUMS_MAGIC_MOUSE.md) · [İfade kontrolleri kılavuzu](studio/EXPRESSIVE_CONTROLS.md)

## İşaretçiyi yakalama ve izinler

Tüm modlar üst çubuktaki aynı denetimi kullanır. **Record Shortcut**’a bas, istediğin tuşu tek başına veya değiştirici tuşlarla birlikte kaydet ve **Global Performance Capture**’ı etkinleştir. **Esc** acil durdurma için ayrılmıştır. Uygulama çalışırken kaydettiğin kısayol, işaretçiyi yakalama ve bırakma arasında geçiş yapar. **Esc** tüm çıkışları durdurur ve işaretçiyi serbest bırakır. Kısayol Mac’inde saklanır. Uygulama her açıldığında yakalama kapalıdır.

macOS, **Erişilebilirlik (Accessibility)** ve **Giriş İzleme (Input Monitoring)** izinlerini isteyebilir. Yakalama **kullanıcı oturumunun tamamında** çalışır ve Magic Mouse dâhil tüm işaretleme aygıtlarını etkiler. macOS giriş olaylarını izleyen mekanizmayı (*event tap*) devre dışı bırakırsa uygulamanın işaretçiyi otomatik olarak serbest bırakması gerekir. **Contact Size** temas alanını ölçer. Force Touch basıncının kalibre edilmiş bir ölçümünü sağlamaz. Deneysel **Click Pressure** her aygıtta kullanılamayabilir. Sistem sesini yakalamak için ayrıca **Ekran Kaydı (Screen Recording)** izni gerekir.

## Beklenmedik durmaları ve işaretçi yakalama sorunlarını giderme

**0.2.1 sürümünde** macOS giriş izlemesindeki kesintiler haptik motordan ayrı ele alınır. CGEvent izleyicisi zaman aşımına uğrarsa uygulama masaüstü işaretçisini serbest bırakır ve izleyiciyi yeniden çalıştırmayı dener. macOS izlemeyi açıkça devre dışı bırakırsa veya yeniden başlatma başarısız olursa **Global Capture** kapanır. Force Touch motorunu ve diğer enstrüman modlarını kullanmaya devam edebilirsin. **PANIC STOP** düğmesine bastığında ise sürücü kapanır ve **Stopped — press Reconnect to reopen the trackpad** iletisi görünür.

Kaydettiğin kısayol başka bir uygulamadayken çalışmıyorsa şu adımları izle.

1. DMG’deki uygulamayı Uygulamalar klasörüne kur veya yukarıdaki tek satırlık kurucuyu kullan. Farklı imzalarla derlenmiş kopyalar arasında sürekli geçiş yapmaktan kaçın.
2. İstendiğinde **Sistem Ayarları → Gizlilik ve Güvenlik → Erişilebilirlik** ve **Giriş İzleme** bölümlerinde kurduğun **Tihulu Trackpad & M. Mouse Instrument** uygulamasına izin ver. İngilizce sistemde bunlar **System Settings → Privacy & Security → Accessibility** ve **Input Monitoring** adıyla görünür. İzinleri değiştirdikten sonra uygulamadan çıkıp yeniden aç.
3. Üst çubukta **Shortcut**’ı seç. Bas-konuş kısayolu tanımlar gibi istediğin tuşa bas. İstersen **Command**, **Option**, **Control** veya **Shift** ile birleştir. Ardından **Global Capture**’ı aç. **Escape** bu kısayol için kaydedilemez.
4. Başka bir uygulama öndeyken kısayolu dene. Aynı kısayola tekrar bastığında işaretçi serbest kalır. Yakalama sırasında **Escape**, işaretçiyi bırakır ve acil durdurmayı tetikler.
5. macOS izleyiciyi kapatırsa durum iletisini kontrol et. İzinleri gözden geçirdikten sonra yakalamayı yeniden aç. Yalnızca giriş izleyicisi kesintiye uğradığında haptik motor için **Reconnect** kullanman gerekmemelidir.

**Global Capture** açıkken *tüm* fare ve trackpad’lerin masaüstü işaretçi hareketleri bastırılır. Sistem olay akışında Magic Mouse’u diğer işaretleme aygıtlarından güvenilir biçimde ayırmak mümkün değildir. Kısayol ve acil bırakma tuşu elinin altında olsun. Ekrandaki **Stop**, sürücüyü açık tutarak çalmayı durdurur. **Panic Stop**’tan sonra yeniden çalmak için **Reconnect** gerekir. Sürücü yine beklenmedik biçimde durursa modu, macOS sürümünü, kullandığın giriş yüzeyini ve giriş izleme durumunda değişiklik olup olmadığını not et. Bu davranışın fiziksel aygıtta doğrulanması hâlâ gereklidir.

## Global Capture tanılaması (v0.2.2)

Performans kısayolu başka bir uygulamada etkisiz kalıyorsa **Diagnostics → Global Capture → Refresh Snapshot** yolunu izle. Bu salt okunur denetim, yakalamayı açmaz veya izin istemez. Ham tuş verileri, yazdığın metin, özel kayıtlar, dosya yolların ve donanım kimliklerin kaydedilmez.

1. Üst çubukta macOS’un önceden ayırmadığı bir kısayol kaydet ve **Global Capture**’ı aç.
2. **Diagnostics** bölümünde **Refresh Snapshot**’a bas. **Accessibility**, **Input Monitoring** ön denetimi, **Event Tap Created/Enabled** ve etkin kısayolu kontrol et.
3. TextEdit gibi başka bir uygulamaya geç. Kaydettiğin kısayola **iki kez** bas ve iki basış arasında işaretçiyi hareket ettir. Yakalama çalışıyorsa ilk basıştan sonra masaüstü işaretçisi oynamamalı, ikinci basıştan sonra tekrar hareket etmelidir.
4. **Diagnostics**’e dönüp **Refresh Snapshot**’a tekrar bas. Tuşa basma (*key-down*), kısayol eşleşmesi (*shortcut-match*) ve işaretçi olayı (*pointer-event*) sayaçlarının artıp artmadığına bak. macOS’un *event tap* için zaman aşımı veya devre dışı bırakma bildirip bildirmediğini kontrol et.
5. **Copy Report**’a tıkla. Sorunu incelemek için kişisel bilgilerden arındırılmış metni GitHub’daki ilgili sorun kaydında paylaşabilirsin. Sayaçlar uygulama çalıştığı sürece birikir. Sıfırlamak için uygulamadan çıkıp yeniden aç.

*Event tap* oluşturulamıyorsa macOS izinlerini ve uygulamanın kod imzasını kontrol et. Tuşa basma sayısı artarken kısayol eşleşmeleri artmıyorsa başka bir tuş birleşimi kaydet. Eşleşme sayısı artarken yakalanmış işaretçi hâlâ hareket ediyorsa işaretçi sayaçlarını ve *event tap* zaman aşımlarını incele. İşaretçi yakalanıyor ancak **Touch Instrument** nota üretmiyorsa enstrümanı **başlattığını**, doğru trackpad veya fare yüzeyini seçtiğini ve MIDI ya da haptik çıkış yolunu etkinleştirdiğini kontrol et. **Global Capture** masaüstü işaretçi olaylarını bastırır. Çalmayı enstrümanın kendi denetiminden başlatırsın.

**Input Monitoring preflight**, işletim sisteminin izin durumuna ilişkin bir ipucudur. Olayların gerçekten filtrelenebildiğini test ederken **Event Tap Enabled** alanını ve değişen sayaçları da izle. Yakalama sırasında kısayol işaretçiyi serbest bırakır, **Escape** ise **Panic Stop** uygular. İşaretçinin kontrolünü kaybedersen *event tap* çalıştığı sürece klavyeden acil bırakma tuşunu kullanabilirsin.

## Yakalama zaman aşımları, Logic Pro MIDI ve kaynak derlemesinde simge (v0.2.3)

**Diagnostics**’te Erişilebilirlik ve Giriş İzleme izinleri tam görünse ve kısayol eşleşmeleri artsa bile sıkça **event tap timeout** görebilirsin. Arayüz işlemleri giriş olaylarının işlenmesini geciktirebilir. v0.2.3, sistem genelindeki filtreleme işlemini SwiftUI ana döngüsünden bu işe ayrılmış bir olay iş parçacığına taşır. Sorunu araştırmak için başka bir uygulamada işaretçi yakalama açıkken aynı hareketi tekrarla, tanılamayı yenile ve zaman aşımı sayaçlarını karşılaştır. macOS *event tap*’i devre dışı bırakırsa işaretçi güvenlik amacıyla bırakılır.

macOS ses aygıtını değiştirirken veya iPhone mikrofonunu kullanırken Logic Pro ya da sanal MIDI köprüsü **CoreMIDI OSStatus -2** hatasıyla bağlantıyı kaybedebilir. Bu sürüm, uygulama açık kaldığı sürece tek bir CoreMIDI istemcisi kullanır. MIDI modunu normal şekilde durdurduğunda sanal MIDI uç noktaları yayımlanmaya devam eder. Güncellemeden önce çalışan uygulamada OSStatus -2 oluşmuşsa **uygulamayı yeniden başlat**. Telefon mikrofonu Süreklilik (Continuity) ile bağlıyken MIDI yönlendirmesini gerçek aygıtla Logic’te ayrıca test etmek gerekir. Ses yakalama ve MIDI farklı alt sistemlerdir.

**Kaynak koddan kurulumda** SVG’yi `.icns` biçimine dönüştürecek araç eksik olduğunda Dock’ta genel bir boş simge görünebiliyordu. Kaynak derlemesi artık gerçek uygulama simgesini gerektirir. Homebrew varsa `brew install librsvg` komutunu çalıştırmayı dener. Simge oluşturulamazsa derleme açıklayıcı bir hatayla durur. Homebrew ve `librsvg` kurup tekrar dene veya Sürümler sayfasından simgeyi içeren hazır DMG’yi kullan. Dock eski simgeyi önbelleğinde tutuyorsa uygulamadan çıkıp yeni kurduğun kopyayı yeniden aç.

## Gereksinimler ve güvenlik

- Yerel SwiftUI uygulaması için macOS 13 veya üzeri gerekir.
- Yerel haptik çıkış için Force Touch trackpad gerekir. Magic Mouse hareketlerinin desteği macOS’un özel çoklu dokunma arayüzlerine bağlıdır.
- DAW kullanımı isteğe bağlıdır. Bir yazılım enstrümanından ses almak istediğinde DAW gerekir.
- Haptik çıkış, özgün projenin motor için belirlediği temkinli sınırlar içinde kalır. Acil durdurma için **Panic Stop** vardır.
- Özel `MultitouchSupport` API’leri macOS sürümleri arasında değişebilir. CI derlemesi başarılı olsa da gerçek Mac donanımında uyumluluğun ayrıca sınanması gerekir.
- Developer ID ve Apple’ın noter onayı için gereken kimlik bilgileri yapılandırılana kadar ilk herkese açık DMG **ad hoc imzalı ve noter onaysız** olabilir. Gatekeeper uygulamayı inceleyip açmaya elle onay vermeni isteyebilir. Güvenlik uyarılarını değerlendirmeden geçme.

## Derleme ve doğrulama

```bash
git clone https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument.git
cd Tihulu-Trackpad-M-Mouse-Instrument/studio
./scripts/verify.sh
./scripts/build-app.sh
open "dist/Tihulu Trackpad & M. Mouse Instrument.app"
```

Homebrew yüklü bir Mac’te `brew install librsvg` komutu, birlikte verilen **vektör yollarından oluşan SVG** dosyasından simgenin üretilmesini sağlar. GitHub Actions, macOS DMG’sini bir Apple makinesinde derler. Kod imzalama ve Apple’ın noter onayı için kendi Apple geliştirici kimlik bilgilerin gerekir.

## Özgün proje ve geliştirici

Özgün `nospeaker` v1.0, Cody Collier tarafından [MIT lisansıyla](LICENSE) yayımlandı. [Özgün proje: os6/nospeaker](https://github.com/os6/nospeaker) · [Katkı ve atıflar](studio/ATTRIBUTION.md) · [Bildirimler](studio/NOTICE) · [Lisans](studio/LICENSE)

</details>

<a name="guide-english"></a>

Play a makam on a USB keyboard, drum with a phone, or use the Mac trackpad to shape a note while your hands are on the keys. Tihulu has six browser instruments, Desktop Studio for Mac, Linux and Windows, and plug-ins for playing a software instrument inside your DAW.


**[Open the web studio catalog][catalog] · [Download Desktop Studio][desktop] · [Quick install for macOS DAW plug-ins (AU + VST3)][mac-quick] · [Download Linux VST3][linux-plugins]**

[Web studios](#web-studios) · [Phone to DAW](#play-pocket-studio-from-a-phone-into-your-daw) · [Native Mac app](#native-mac-app) · [DAW plug-ins](#daw-plug-ins) · [Logic setup](#play-the-plug-ins-in-logic-pro) · [REAPER setup](#play-the-vst3-plug-ins-in-reaper) · [Quick start](#quick-start)

| What would you like to do? | Start here |
| --- | --- |
| Play straight away with the equipment you have | Open the [web catalog][catalog], pick an instrument and enable its built-in sound. |
| Play phone pads, gestures, gamepad and keys together in a browser | Open [Performance Studio][performance] or go directly to [Stage][stage]. |
| Play the Mac trackpad or Magic Mouse, or feel notes through a Force Touch trackpad | [Desktop Studio][desktop] → Mac instruments → Mini Map |
| Play a tuned instrument and add Touch Bar or pedal expression in Logic Pro | Open **Install Tihulu.command** from the [Apple Silicon quick installer][mac-quick]. |
| Load the same three plug-ins in a VST3 host | Download for [macOS Apple Silicon][mac-plugins] or [Linux x86_64][linux-plugins]. Both ZIPs include installation notes, licenses and matching source. [Release notes and checksums][plugin-release] |

## Web studios

| Open the studio | What you can play | A first thing to try |
| --- | --- | --- |
| [Performance Studio][performance] · [Stage view][stage] | Pocket, Hand, Gamepad and Scale Piano share one browser workspace. Use **Grid**, **Windows** or **Focus** to arrange them for a performance. | Open a rhythm part and a melody part. Set the session BPM for the Pocket, Hand and Gamepad accompaniment. Start each part's transport and choose its sound or MIDI output. |
| [Pocket Studio][pocket] | Phone or tablet chord pads, drums, fretted or fretless trackpad, Y-axis vibrato, air instrument, MIDI Helper, accompaniment and loops. The mixer routes each part separately. | Start audio and tap a pad. Use built-in sound for a phone-only performance, or pair a computer to send the played notes into your DAW. |
| [Hand Studio][hand] | Play notes by pinching, trigger assigned chords with finger shapes, and map hand movement to expression, pitch or sustain. Basic and Pro views share the instrument. Song presets include editable voicings for *Kimseye Etmem Şikâyet*. | Start the camera, bring an open hand into view, then pinch to play. Hold the gesture and use an enabled helper to shape the sound. |
| [Drum Pads & Air Drums][drums] | Play an on-screen kit with touch or computer keys, use two coloured pen tips as camera drumsticks, or use a phone motion stick. Route the kit to internal sound, MIDI or both. | Try a pad first. For the camera kit, capture the pen colours and position the lanes or kit before playing. |
| [Gamepad Studio][gamepad] | Up to four Xbox-compatible controllers can play different parts. Map buttons, sticks or triggers to melodies, chords, drums or continuous MIDI controls. Use the sequencers and mixer for accompaniment. | Connect a controller, press a button and assign a part to its player. A second player can take drums while the first plays chords. |
| [Scale Piano][piano] | Play the 113-preset catalog on screen, on a computer keyboard or from a USB MIDI keyboard. Choose a tonic and a tuning from the world, jazz or classical collections, including makam presets. Inspect cents and choose how scale lock treats outside notes. | Choose a makam and play with **Instrument only**. For a MIDI instrument, choose **Connect MIDI**, a destination, and **Per-note chords (MPE)** or **Single-channel melody (CH 1)** to match the receiver. |

Performance Studio opens in English on first use. Select Türkçe to switch languages. For simultaneous playing, leave the studio pages open and enable the devices each part uses. Camera modes request camera access on the device doing the tracking. Built-in sound works without a DAW. To use a browser MIDI destination, open the studio in a Web MIDI-capable browser and grant MIDI access. [Browse all six studios][catalog]

### Play Pocket Studio from a phone into your DAW

The phone can play the pads while a computer on the same Wi-Fi supplies the MIDI port. Both devices use [Pocket Studio][pocket].

1. On the **computer**, open **Mixer → Connect MIDI → Pair with a MIDI receiver**. Under **Receiver MIDI output**, select a destination your DAW can receive, such as an enabled macOS IAC bus. Click **Create invite**.
2. On the **phone**, open the same pairing panel, paste the invite and choose **Reply to invite**. Paste that reply back on the computer and choose **Accept reply**. Keep the receiver page open.
3. On the phone, open **Mixer → Part outputs**. Set the part to **MIDI** or **Both**, then select **Paired MIDI receiver** under **MIDI port**. In the DAW, monitor a software-instrument track listening to that MIDI port and channel. Tap a pad to play it.

## Native Mac app

Hand, Gamepad, Pocket and Scale Piano include 75 original rock and metal palettes. Search for **The Unforgiven**, **AC/DC**, **Iron Maiden** or **Cambaz**. Each palette contains five editable chords. Track names identify the inspiration for each exercise.

**[Desktop Studio 0.1.26][desktop]** runs on macOS 13 Ventura or later. Check **Apple menu → About This Mac**. If **Chip** says Apple M2, choose the same Apple Silicon ZIP as other M-series Macs.

| Your Mac | Direct download |
| --- | --- |
| Apple Silicon (M1, M2, M3, M4 or another M-series chip) | [Apple Silicon ZIP · arm64](https://github.com/Tihulu/Tihulu-Web-Studio/releases/download/desktop-v0.1.26/Tihulu-Desktop-Studio-0.1.26-Mac-AppleSilicon.zip) |
| Intel processor | [Intel ZIP · x64](https://github.com/Tihulu/Tihulu-Web-Studio/releases/download/desktop-v0.1.26/Tihulu-Desktop-Studio-0.1.26-Mac-Intel.zip) |

[Windows and Linux downloads][desktop] · [SHA-256 checksums](https://github.com/Tihulu/Tihulu-Web-Studio/releases/download/desktop-v0.1.26/SHA256SUMS) · [Desktop guide](https://github.com/Tihulu/Tihulu-Web-Studio/blob/main/desktop/README.md)

**Install or update in Terminal.** Quit Desktop Studio with **⌘Q** first. The [installer](install-studio.sh) detects your processor, even under Rosetta, checks the download and app signature, then opens `~/Applications/Tihulu Desktop Studio.app`. The Mac builds use ad hoc signatures and have no Apple notarization.

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/main/install-studio.sh | sh
```

### Play while Logic Pro is in front

1. Open **Mac instruments → Mini Map**. Choose **Background → Instruments + MIDI** (the default) and click **Start hardware**.
2. Set **Output** to **MIDI** for Logic alone or **Both** to hear the built-in sound too. In **MIDI & haptics**, set **MIDI Out** to **Tihulu Mac Studio**. Let your Logic software instrument receive that port on all channels.
3. Switch to Logic and play. Native trackpad contacts, Magic Mouse and a configured lid sensor stay active. Return to **Mac instruments** and press **Esc** to stop.

Under **Trackpad → Range, tuning & touch → Touch input**, choose **Automatic** with a detected native device or **Multitouch**. Touch Bar, AppKit window input and the manual pedal need the panel in front. Switching apps restores clicks. Choose **MIDI In only** to receive DAW notes without playing from normal touches, or **Stop** to end the session on a window switch.

### Legacy Swift app

**[Swift v0.2.3][stable-dmg]** is a standalone SwiftUI workstation for macOS 13 and later. Play the trackpad and Magic Mouse as independent melodic surfaces or GM drum pads. Send notes to CoreMIDI, feel them on a compatible Force Touch trackpad, or use both outputs. MIDI Helper lets one hand add vibrato, pitch bend, expression or sustain while the other plays a keyboard. The app also includes Voice, note and drum sequencers, and audio-file or system-audio haptic playback. The Swift app appears in Finder as **Tihulu Trackpad & M. Mouse Instrument**. [Download the Swift DMG][stable-dmg] · [Swift feature list](#features)

**Swift Studio Preview** adds **Play Setup → Open Stage → Swift instruments → All four**. Pocket, Hand, Gamepad and Scale Piano share a resizable Stage, and each can open in a separate window under **Studio → Instrument windows**. The full editors remain available for their additional presets, mixers and playing modes. Use **Mac controls** for trackpad, Magic Mouse, Touch Bar, MIDI Helper and lid controls. The separate [tested Preview DMG artifact][native-preview] is from revision `c1a87c4`. GitHub sign-in is required for that Actions download. [Preview guide and device routes][native-guide] · [Development branch and progress][native-pr]

| Swift Preview room | Native performance controls | What to select on the receiving DAW track |
| --- | --- | --- |
| Pocket Studio | Pair a Mac-hosted phone or tablet surface to play notes, drums or pedals. Edit the shared 16-step drum pattern. This pairing uses the invitation shown by the native app. | **TIHULU Instrument Builder** for the paired surface |
| Hand Studio | Native camera tracking for pinch notes, theremin or wah, with root, channel and input monitoring. | **TIHULU Native Hand Studio** and the channel selected in the room |
| Gamepad Studio | Bind a controller to melody, drums or an expression/pedal role. | **TIHULU Native Gamepad Studio**. Melody uses channel 4, drums use channel 10 and pedals use their selected channel. |
| Scale Piano | Play the native manual with built-in sound or tuned MIDI. Open the physical-keyboard editor for the external keyboard workflow. | **Tihulu Scale Piano Out**, preserving channels 2–9 for independent pitch bends |

### Which MIDI connection do I use for trackpad haptics?

In **Desktop Studio**, choose **MIDI & haptics → MIDI In → Tihulu Haptic In**, turn on **Feel notes** and send DAW notes to this port. Use **Tihulu Mac Studio** in the other direction to play your DAW from the trackpad.

**Swift app ports**

- **Mac trackpad or Magic Mouse → DAW synth.** Enable MIDI output in the standalone Touch Instrument and select **NoSpeaker Touch MIDI Out** as the track input. Load a software instrument and enable input monitoring.
- **DAW MIDI notes → Mac trackpad.** Enable the standalone app's MIDI/haptic input and send a MIDI track's output to **NoSpeaker Haptic MIDI In**. Choose the port first, then the channel. A MIDI channel picker by itself only sets the channel for the current destination.
- **Pocket or Xbox → Mac trackpad in the Swift Preview.** Open **Live Routes**. Pocket receives notes on **TIHULU Pocket Haptics** when its input is armed. The controller route has its own enable control and **Test trackpad**. Touch the Force Touch trackpad to check the physical result. [Preview routing and hardware test][native-guide]
- **Recorded audio → Mac trackpad.** Use the standalone app's **Audio File** or **Trackpad Speaker** mode for recorded audio and system sound. The DAW plug-ins below exchange notes, controllers and instrument audio with their host. [Stable app features](#features)

## DAW plug-ins

**Camera, phone and Xbox preview.** Hand Studio FX, Pocket Studio FX and Gamepad Studio FX send MIDI to the instrument on your track. The six-plug-in build also includes Scale Piano, Touch Bar and Lid Pedal. [Six-plug-in guide](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/agents/hand-pocket-gamepad-midi-fx/daw-plugins/README.md) · [Apple Silicon AU and VST3](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/48073846705/artifacts/16173838191) · [Linux VST3](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/48073846705/artifacts/16174951423)

### 0.1.0 Preview 1 downloads

**[Mac quick installer][mac-quick] · [Apple Silicon manual AU + VST3 ZIP][mac-plugins] · [Linux x86_64 VST3 ZIP][linux-plugins] · [GitHub prerelease and SHA256SUMS][plugin-release]**

The **0.1.0 Preview 1** bundle contains one instrument and two MIDI controllers. Put all three on one track, or use either controller with another synth. The standalone app is optional when playing directly through the plug-ins.

| Plug-in | DAW slot | Controls |
| --- | --- | --- |
| **Tihulu Scale Piano** | Software instrument | A 32-voice synth with 113 scales and tunings, independently tuned notes, tonic, scale lock and an on-screen keyboard. MIDI velocity, expression, sustain and pitch bend shape the sound. **Pitch source → Scale catalogue** tunes ordinary keyboard notes. Choose **Incoming MIDI** when the source already sends tuned notes and per-channel bends. |
| **Tihulu Touch Bar** | MIDI FX before an instrument | **Keys** plays eight notes. On **Controls**, **Ribbon** sends the selected CC or pitch bend, **Hold** sustains while touched and **Latch** toggles sustain. On a Touch Bar Mac, open **Use physical Touch Bar** and keep the editor focused. The on-screen controls also work with a mouse. |
| **Tihulu Lid Pedal** | MIDI FX before an instrument | Map a compatible MacBook's hinge to expression (CC11), modulation (CC1), filter (CC74), wah (CC4), sustain (CC64) or pitch bend. Choose **Start lid sensor** and calibrate **Closed angle / Open angle**. On the 13-inch M2 MacBook Pro (`Mac14,7`), use **Manual angle** or automate **Position**. This model has a Touch Bar and lacks the continuous hinge-angle sensor. |

### Quick install on an Apple Silicon Mac

1. [Download the quick installer ZIP][mac-quick] and open it in Finder. In the **Tihulu Logic Quick Install** folder, double-click **Install Tihulu.command**. Keep the **Payload** folder beside it for offline installation.
2. Terminal shows the package check, installation and validation results. The installer checks the release's SHA-256, copies the three Audio Units and three VST3 plug-ins into your user Library, and tests all three Audio Units with Apple's `auval`. Look for **OK** beside each name. Your own macOS account is sufficient.
3. If Logic Pro is installed and closed, a Finder launch of the installer opens Logic after validation. If Logic is already open, save your session and reopen it. On a software instrument track, select **Tihulu Scale Piano** in **Instrument** and add **Tihulu Touch Bar** or **Tihulu Lid Pedal** in **MIDI FX**.

Running the installer again checks the existing copies. When it replaces a matching Tihulu bundle it saves the previous version in `~/Library/Application Support/Tihulu/DAW Plug-in Installer/Backups`. Audio Unit validation logs are in `~/Library/Logs/Tihulu`. If macOS requests approval to open the downloaded script, follow [Apple's instructions for opening a trusted download](https://support.apple.com/en-us/102445). [Inspect the installer source](installers/macos/Install%20Tihulu.command)

### Manual installation folders

| Host and platform | Copy from the ZIP | Personal plug-in folder |
| --- | --- | --- |
| Logic Pro on Apple Silicon, macOS 13+ | The three `.component` bundles in **Components** | `~/Library/Audio/Plug-Ins/Components` |
| REAPER or another VST3 host on Apple Silicon, macOS 13+ | The three `.vst3` bundles in **VST3** | `~/Library/Audio/Plug-Ins/VST3` |
| REAPER or another VST3 host on Linux x86_64 | The three `.vst3` bundles in **VST3** from the Linux build (Ubuntu 24.04) | `~/.vst3` |

For manual installation, quit the DAW, unzip the manual download and copy the complete bundles. In Finder, press **⌘⇧G** to enter the folder path. Reopen the DAW and rescan if needed. The Mac preview uses ad hoc signatures. Apple's `auval` passed for all three Audio Units. The VST3 tests loaded all three in one host on macOS and Linux. Physical Touch Bar focus in Logic and live lid capture still need hands-on verification with the target Mac. [Plug-in guide and source][plugin-guide] · [Build and validation results][plugin-tests]

### Play the plug-ins in Logic Pro

1. Create a **Software Instrument** track. In its **Instrument** slot choose **AU Instruments → Tihulu → Tihulu Scale Piano → Stereo**. Click the plug-in keyboard. You should hear a note before connecting an external controller.
2. In a **MIDI FX** slot above the instrument, insert **Tihulu Touch Bar**. Play its on-screen keys or click **Use physical Touch Bar**. On a Mac without the strip, start with the on-screen keys.
3. In a second **MIDI FX** slot, insert **Tihulu Lid Pedal**. Leave **Controller** on **Expression (CC11)** and set its channel to the notes' channel. Hold a note on a MIDI keyboard, then move **Position**. The held note changes volume. Choose **Sustain (CC64)** to use the pedal for sustain.
4. To play your own synth, replace Scale Piano in the **Instrument** slot and leave the two MIDI FX in place. Map the selected controller in that synth if required. If a Tihulu entry is missing, open **Logic Pro → Settings → Plug-in Manager** and use **Reset & Rescan Selection**.

### Play the VST3 plug-ins in REAPER

Open one track's FX chain. Insert **Tihulu Touch Bar**, **Tihulu Lid Pedal** and then **Tihulu Scale Piano**. The first two send MIDI downstream and pass incoming audio. Scale Piano produces the audible signal. For an external keyboard, trackpad or Xbox performance, select its MIDI source on the track, arm it, and turn on input monitoring. In another VST3 host, use its MIDI routing to send notes and CCs from the controller plug-in to the instrument. [Controller routing guide][controller-guide]

<a name="tr-start"></a>
<a name="türkçe-hızlı-başlangıç"></a>

## Quick start

[Türkçe hızlı başlangıç](README.tr.md#tr-start)

- **Play in a browser.** Open the [studio catalog][catalog]. Pick [Pocket Studio][pocket] for phone pads or drums, [Hand Studio][hand] for camera notes and chords, [Air Drums][drums] for two-pen drumming, [Gamepad Studio][gamepad] for Xbox or [Scale Piano][piano] for keyboard scales and makams. To use the four main instruments in one window, open [Performance Studio Stage][stage].
- **Play in Logic Pro.** [Download the Mac quick installer][mac-quick], unzip it and double-click **Install Tihulu.command**. Look for **OK** beside all three plug-ins. If Logic is already open, save your project and reopen it. On a **Software Instrument** track, put **Tihulu Scale Piano** in the **Instrument** slot and **Tihulu Touch Bar** and **Tihulu Lid Pedal** in the **MIDI FX** slots. Hold a note and move the lid pedal's **Position** slider to change its volume.
- **Trackpad and Magic Mouse** · [Desktop Studio][desktop] → **MIDI & haptics**. Send DAW notes to **Tihulu Haptic In** for vibration. Receive **Tihulu Mac Studio** in your DAW to play.

## Source and licenses

The web instrument pages are served from [the Pages source tree](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/tree/gh-pages/docs). The [catalog repository](https://github.com/Tihulu/Tihulu-Web-Studio) hosts their shared directory. The [Desktop Studio source and build instructions](https://github.com/Tihulu/Tihulu-Web-Studio/blob/main/desktop/README.md#build-from-this-checkout) are in Web Studio. The reference below covers the legacy Swift app. The plug-in release includes the corresponding Tihulu and JUCE sources in each ZIP. See the [plug-in revision's licensing and attribution](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/daw-plugins-v0.1.0-preview.1/LICENSING.md) for the AGPL-3.0-only downstream code and preserved upstream licenses.

## Standalone Mac app reference

The installation commands, feature list, MIDI setup and diagnostics below apply to the legacy Swift app.

> Based on [os6/nospeaker](https://github.com/os6/nospeaker) by **Cody Collier** under the MIT license. We retain the original attribution and upstream source. TIHULU additions are downstream work, not an endorsement by the upstream author.

## Install

**Download a macOS DMG** from [Releases](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/releases/latest) and drag **Tihulu Trackpad & M. Mouse Instrument.app** into Applications.

**One-line install** (latest published DMG, with source-build fallback if unavailable):

```bash
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/main/install-studio.sh | TIHULU_INSTRUMENT_CHANNEL=release sh
```

Open after installation:

```bash
open "$HOME/Applications/Tihulu Trackpad & M. Mouse Instrument.app"
```

To build the current `main` revision instead of installing a release:

```bash
TIHULU_INSTRUMENT_CHANNEL=source sh -c 'curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/main/install-studio.sh | sh'
```

The source-build fallback requires Xcode or Apple Command Line Tools. The local icon renderer additionally uses `librsvg` (`brew install librsvg`); published DMGs already contain the rendered icon. The installer never requires `sudo` and installs into `~/Applications`.

The following command removes only the Swift app and its command-line launcher. It leaves Desktop Studio installed.

```bash
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/main/uninstall-studio.sh | sh
```

## Features

| Mode | What it does |
| --- | --- |
| **Voice** | English, Turkish and German speech sent to the Force Touch haptic motor. Lists installed macOS `say` and additional Apple Speech enhanced/premium voices when available. Local voice generation. |
| **Touch Instrument** | Fretted (scale-quantized) or Fretless (continuous pitch) controller, live finger map even before starting, configurable scale/root/zone width. **Fretted and Fretless size use the same 0.50×–2.00× range**. Touch or press triggers, fixed/size-derived velocity, multi-touch and optional local haptic sound. |
| **Independent surfaces** | Trackpad and Magic Mouse can each play **Melodic** or **GM Drums** and route output to the trackpad haptic motor, DAW MIDI, or both. |
| **Expressive MIDI** | CoreMIDI in/out, held notes, MIDI sustain CC64, pitch bend, mod wheel CC1, expression CC11, channel volume CC7, aftertouch, MPE finger channels, and GM drum pads on **MIDI channel 10**. |
| **MIDI Helper** | Independently combine Vibrato, Pitch Bend, Expression and Sustain checkboxes; use Trackpad/Magic Mouse/Both while playing chords on a separate keyboard; route CC64 on a chosen MIDI channel. |
| **Sustain** | Switchable Trackpad Touch Hold, Tap Toggle, Click Hold, Click Toggle, or Contact Threshold (Contact Size vs experimental Click Pressure). Magic Mouse Touch/Click Hold or Toggle. Local haptic and MIDI sustain in Touch Instrument. |
| **Global Capture** | Record a user-defined key or key combination. Opt-in keyboard shortcut captures/releases the system pointer **in every mode**; Esc is an emergency release/Panic Stop. |
| **Sequencers** | Note and drum step sequencers with adjustable tempo. |
| **Audio File** | Drag/drop audio, locally analyze melody/rhythm/voice/full mix for haptic playback. |
| **Trackpad Speaker** | Audio-file haptics and optional ScreenCaptureKit system audio conversion; **not** a virtual audio output driver. |
| **Diagnostics** | Frequency test, sweep, device reconnect, hard stop. |

<a id="logic-pro-setup"></a>

## DAW MIDI setup

1. Open **Touch Instrument**; select **Trackpad**, **Magic Mouse** or **Both** and choose `MIDI Instrument` or `Both` output.
2. In your DAW, enable the NoSpeaker virtual CoreMIDI source as input to an instrument track and enable input monitoring.
3. For fretless independent multi-finger pitch, choose **MPE** and an MPE-compatible instrument.
4. For percussion, select the **Drums** surface map and a General MIDI-compatible drum kit. GM notes (Kick 36, Snare 38, Closed Hat 42, etc.) are sent on channel 10. Channel 10 alone does not select a drum kit.
5. For live expression alongside an external keyboard, open **MIDI Helper**, enable your desired CC mappings and set its target MIDI channel to your DAW instrument.

See [DAW & Magic Mouse guide](studio/LOGIC_DRUMS_MAGIC_MOUSE.md) and [Expressive Controls guide](studio/EXPRESSIVE_CONTROLS.md).

## Global capture and permissions

All modes share the same top-bar control. Press **Record Shortcut**, then any key or modifier combination (except reserved Esc), and enable **Global Performance Capture**. The shortcut toggles pointer interception while the app is running; **Esc** stops all outputs and releases the pointer. Your shortcut is stored locally; capture is OFF on launch.

macOS may require Accessibility and Input Monitoring grants. Pointer interception is **session-wide**, not limited to Magic Mouse; an event tap may be disabled by macOS and should release the pointer automatically. Contact Size is *not* calibrated Force Touch pressure; experimental Click Pressure may be unavailable. System audio capture separately requires Screen Recording permission.

## Troubleshooting unexpected stops and global capture

**Version 0.2.1** separates macOS input-monitor interruptions from the haptic engine. If a CGEvent monitor times out, the app releases the desktop pointer and attempts to restore the monitor. If macOS explicitly disables monitoring or recovery fails, Global Capture is safely turned OFF; the Force Touch motor and other instrument modes remain available. A deliberate **PANIC STOP** still closes the driver and shows **Stopped — press Reconnect to reopen the trackpad**.

If a recorded shortcut does not work outside the application:

1. Install the DMG to Applications (or use the documented one-line installer); avoid switching repeatedly between differently signed copies.
2. In **System Settings → Privacy & Security → Accessibility** and **Input Monitoring**, grant the installed **Tihulu Trackpad & M. Mouse Instrument** access when requested. Quit and reopen the app after changing permissions.
3. In the top bar, select **Shortcut**, press the desired key with optional Command/Option/Control/Shift modifiers (like a push-to-talk shortcut recorder), then enable **Global Capture**. Escape is reserved and cannot be recorded.
4. Test the shortcut while a different app is in focus. Press the same shortcut again to release the cursor. When captured, Escape releases the pointer and triggers the emergency stop.
5. If macOS disables the monitor, check the status text and re-enable the capture toggle after reviewing permissions. The haptic engine should not require Reconnect for a monitor-only interruption.

**Important:** Global Capture suppresses desktop pointer input from *all* mice/trackpads while active; the system event stream cannot safely distinguish Magic Mouse from other pointers. Keep the shortcut and emergency release accessible. On-screen Stop stops playback without closing the driver; Panic Stop intentionally requires Reconnect. If the driver still stops unexpectedly, note the mode, macOS version, which input surface was in use, and whether the input-monitor status changed. This behavior still needs physical-device acceptance testing.

## Global Capture diagnostics (v0.2.2)

If the recorded performance shortcut has no effect in another application, open **Diagnostics → Global Capture → Refresh Snapshot**. This is a read-only check: it never turns on capture or requests permissions, and it does not record raw keys, typed text, private recordings, user file paths or hardware IDs.

1. Record a shortcut in the top bar (avoid a key combination already reserved by macOS), then enable **Global Capture**.
2. Go to **Diagnostics** and **Refresh Snapshot**. Check Accessibility, Input Monitoring preflight, Event Tap Created/Enabled, and the active shortcut.
3. Switch to another application (for example TextEdit), press the recorded shortcut **twice**, and move the pointer between presses. If capture is working, desktop pointer movement should be suppressed after the first press and restored after the second.
4. Return to Diagnostics and **Refresh Snapshot** again. Check whether the key-down, shortcut-match and pointer-event counters increased, and whether macOS reported a tap timeout or disable.
5. Click **Copy Report** and share the sanitized text in the GitHub issue for troubleshooting. Counters are per process lifetime; quit and reopen the app to reset them.

**How to interpret the report:** If the event tap cannot be created, check the macOS permission and code-signing state. If key-down events increment but shortcut matches do not, try recording a different combination. If matches increment but the pointer still moves while captured, examine pointer counts and event-tap timeouts. If the pointer is successfully captured but Touch Instrument makes no notes, confirm Touch Instrument is **started** and the appropriate trackpad/Mouse surface and MIDI/haptic routes are selected: global capture only suppresses desktop cursor events, it does not automatically start musical playback.

The **Input Monitoring preflight** flag is an operating-system permission hint, not conclusive proof that an event tap can filter events. The **Event Tap Enabled** and observed counters are more useful when testing. While captured, the shortcut toggles release and **Escape** triggers Panic Stop. If you lose pointer control, the ordinary keyboard emergency release is available while the event tap is running.

## Capture timeouts, Logic Pro MIDI and source-build icon (v0.2.3)

If **Diagnostics** shows good Accessibility and Input Monitoring permissions and growing shortcut-match counts but frequent **event tap timeouts**, the input tap may be blocked by UI work. v0.2.3 moves the global filtering tap to a dedicated event thread, instead of the SwiftUI main run loop. Reproduce with the captured pointer active in another app, refresh diagnostics, and compare timeout counters. A pointer is intentionally released if macOS disables the tap; this remains a safety feature.

If Logic Pro or the virtual MIDI bridge drops with **CoreMIDI OSStatus -2** (for example while macOS changes audio devices or uses an iPhone microphone), the app now retains one CoreMIDI client for its lifetime. It also keeps the virtual MIDI endpoints published across normal MIDI mode stops. **Restart the app** if the process was already affected by OSStatus -2 before updating. When a phone microphone is connected through Continuity, real-device MIDI routing must still be tested in Logic; audio capture and MIDI are separate subsystems.

For **source installations**, a missing SVG-to-.icns renderer used to leave a generic blank icon in the Dock. Source builds now require a real icon and will attempt `brew install librsvg` when Homebrew is available. They stop with a clear error otherwise; install Homebrew/librsvg and retry, or use the prebuilt DMG from Releases (which already bundles the icon). If macOS retains a cached Dock icon, quit the app and reopen the newly installed bundle.

## Requirements and safety

- macOS 13 or newer; SwiftUI native app.
- A Force Touch trackpad for local haptic output; Magic Mouse gesture support depends on macOS private multitouch support.
- A DAW is optional, only required for software-instrument audio.
- Haptic output stays within the source project's conservative motor bounds. Emergency Panic Stop is available.
- Private `MultitouchSupport` APIs can change across macOS versions; Mac hardware acceptance is **not** implied by a passing CI build.
- The first public DMG may be **ad-hoc signed and not notarized** until Developer ID and Apple notarization credentials are configured. Gatekeeper may require a manual review/open; do not bypass security warnings blindly.

## Build / verify

```bash
git clone https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument.git
cd Tihulu-Trackpad-M-Mouse-Instrument/studio
./scripts/verify.sh
./scripts/build-app.sh
open "dist/Tihulu Trackpad & M. Mouse Instrument.app"
```

On macOS with Homebrew, `brew install librsvg` enables icon rendering from the supplied **true path-based SVG**. GitHub Actions builds the macOS DMG on an Apple runner; code signing/notarization requires your own Apple developer credentials.

## Upstream credit

Original `nospeaker` v1.0, Cody Collier · [MIT license](LICENSE), upstream [os6/nospeaker](https://github.com/os6/nospeaker). See [studio/ATTRIBUTION.md](studio/ATTRIBUTION.md), [studio/NOTICE](studio/NOTICE) and [studio/LICENSE](studio/LICENSE).

[catalog]: https://tihulu.github.io/Tihulu-Web-Studio/
[performance]: https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/
[stage]: https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/?view=stage
[pocket]: https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/mobile-studio/
[hand]: https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/camera/
[drums]: https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/camera/drums.html
[gamepad]: https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/gamepad-studio/
[piano]: https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/scale-piano/
[desktop]: https://github.com/Tihulu/Tihulu-Web-Studio/releases/tag/desktop-v0.1.26
[stable-dmg]: https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/releases/download/v0.2.3/Tihulu-Trackpad-M-Mouse-Instrument-macOS.dmg
[native-preview]: https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47900109229/artifacts/16098914726
[native-guide]: https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/c1a87c4329a3de7e1c5f445abf67d24c89137a75/docs/NATIVE_MAC_STUDIO_PARITY.md
[native-pr]: https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/585
[plugin-release]: https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/releases/tag/daw-plugins-v0.1.0-preview.1
[mac-quick]: https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/releases/download/daw-plugins-v0.1.0-preview.1/Tihulu-Logic-Quick-Install-macOS-arm64.zip
[mac-plugins]: https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/releases/download/daw-plugins-v0.1.0-preview.1/Tihulu-DAW-Plugins-macOS-arm64.zip
[linux-plugins]: https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/releases/download/daw-plugins-v0.1.0-preview.1/Tihulu-DAW-Plugins-Linux-x86_64.zip
[plugin-guide]: https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/tree/daw-plugins-v0.1.0-preview.1/daw-plugins
[controller-guide]: https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/daw-plugins-v0.1.0-preview.1/daw-plugins/controllers/README.md
[plugin-tests]: https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47921718007
