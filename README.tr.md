# Tihulu Instrument

**[Desktop Studio 0.1.26][desktop]** · [Mac · Apple Silicon (M serisi)](https://github.com/Tihulu/Tihulu-Web-Studio/releases/download/desktop-v0.1.26/Tihulu-Desktop-Studio-0.1.26-Mac-AppleSilicon.zip) · [Mac · Intel](https://github.com/Tihulu/Tihulu-Web-Studio/releases/download/desktop-v0.1.26/Tihulu-Desktop-Studio-0.1.26-Mac-Intel.zip) · [Windows x64](https://github.com/Tihulu/Tihulu-Web-Studio/releases/download/desktop-v0.1.26/Tihulu-Desktop-Studio-0.1.26-Windows-x64.exe) · [Linux x64](https://github.com/Tihulu/Tihulu-Web-Studio/releases/download/desktop-v0.1.26/Tihulu-Desktop-Studio-0.1.26-Linux-x64.AppImage)

[English](README.md#guide-english) | **Türkçe**

USB MIDI klavyenle makam çalabilir, telefonunu davula çevirebilir ya da klavyede bir akor tutarken Mac’in trackpad’iyle sese vibrato ekleyebilirsin. Tihulu’da tarayıcıdan çalabileceğin altı web stüdyosu, Mac, Linux ve Windows için Desktop Studio ve DAW içinde bir yazılım enstrümanı çalmak için kullanabileceğin eklentiler var.

**[Web stüdyolarını aç][catalog] · [Desktop Studio’yu indir][desktop] · [macOS DAW eklentileri için hızlı kurucuyu indir][mac-quick] · [Linux VST3 paketini indir][linux-plugins]**

[Web stüdyoları](#web-studios) · [Telefondan DAW’a MIDI](#phone-to-daw) · [Mac uygulaması](#native-mac) · [DAW eklentileri](#daw-plugins) · [Logic Pro kurulumu](#logic-plugins) · [REAPER kurulumu](#reaper-plugins) · [Hızlı başlangıç](#tr-start)

| Ne yapmak istiyorsun? | Nereden başlamalısın? |
| --- | --- |
| Elindeki cihazla hemen çalmak | [Web kataloğunu aç][catalog], bir çalgı seç ve kendi sesini etkinleştir. |
| Telefonda pad çalarken el hareketlerini, oyun kolunu ve klavyeyi aynı anda kullanmak | [Performance Studio’yu][performance] veya doğrudan [Stage görünümünü][stage] aç. |
| Trackpad veya Magic Mouse ile çalmak ya da notaları Force Touch trackpad’de titreşim olarak hissetmek | [Desktop Studio][desktop] → Mac çalgıları → Mini Map |
| Logic Pro’da makam çalmak ve sese Touch Bar ya da pedalla ifade katmak | [Apple Silicon hızlı kurulum paketini indir][mac-quick] ve içindeki **Install Tihulu.command** dosyasına çift tıkla. |
| Üç eklentiyi VST3 destekleyen başka bir DAW’da kullanmak | [Apple Silicon Mac][mac-plugins] veya [Linux x86_64][linux-plugins] paketini indir. Her iki ZIP’te de kurulum rehberi, lisanslar ve o sürüme ait kaynak kod var. [Sürüm notları ve sağlama toplamları][plugin-release] |

<a name="web-studios"></a>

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

<a name="phone-to-daw"></a>

### Pocket Studio ile telefondan DAW’a MIDI gönderme

Pad’leri telefondan çalarsın, aynı Wi-Fi ağına bağlı bilgisayar da notaları seçtiğin MIDI portundan DAW’a gönderir. İki cihazda da [Pocket Studio][pocket] açık olmalı.

1. **Bilgisayarda** **Mixer → Connect MIDI → Pair with a MIDI receiver** panelini aç. **Receiver MIDI output** alanında DAW’ın giriş olarak kullanabileceği bir hedef seç. Mac’te etkinleştirilmiş bir IAC veri yolunu kullanabilirsin. **Create invite** düğmesine tıkla.
2. **Telefonda** aynı eşleştirme panelini aç, daveti yapıştır ve **Reply to invite** seç. Yanıtı bilgisayardaki panele yapıştırıp **Accept reply** düğmesine tıkla. Bilgisayardaki alıcı sayfasını açık tut.
3. Telefonda **Mixer → Part outputs** bölümünü aç. Çalacağın partinin çıkışını **MIDI** veya **Both** olarak ayarla ve **MIDI port** altında **Paired MIDI receiver** seç. DAW’da bir yazılım enstrümanı kanalının girişini aynı MIDI portuna ve kanalına ayarla, ardından giriş izlemeyi aç. Telefondaki bir pad’e dokunduğunda enstrüman çalar.

<a name="native-mac"></a>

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

**[Swift v0.2.3][stable-dmg]**, macOS 13 ve sonrasında çalışan, SwiftUI ile yazılmış bağımsız bir müzik uygulaması. Trackpad ve Magic Mouse’u birbirinden bağımsız kullanabilirsin. Örneğin birinde melodi, diğerinde General MIDI (GM) davulları çalabilirsin. Notaları CoreMIDI’ye gönderebilir, uyumlu bir Force Touch trackpad’de hissedebilir veya iki çıkışı aynı anda kullanabilirsin. **MIDI Helper** ile bir elinle klavyeyi çalarken diğer elinle vibrato, pitch bend, expression ve sustain kontrolü yapabilirsin. Uygulamada ayrıca **Voice** modu, nota ve davul adım dizileyicileri (step sequencer) ve ses dosyası ya da sistem sesini trackpad titreşimine dönüştürme seçenekleri var. Finder’da Swift uygulamasını **Tihulu Trackpad & M. Mouse Instrument** adıyla görürsün. [Swift DMG’yi indir][stable-dmg] · [Swift sürümünün tüm özellikleri](#stable-features)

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
- **Kaydedilmiş ses → Mac trackpad’i.** Ses dosyaları ve sistem sesi için bağımsız uygulamadaki **Audio File** veya **Trackpad Speaker** modunu kullan. Aşağıdaki DAW eklentileri ise DAW içinde MIDI notalarını ve kontrol mesajlarını iletir, enstrüman sesi üretir. [Kararlı uygulamanın özellikleri](#stable-features)

<a name="daw-plugins"></a>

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

<a name="quick-install"></a>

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

<a name="logic-plugins"></a>

### Logic Pro’da eklentilerle çalma

1. Bir **Software Instrument** kanalı oluştur. Kanalın **Instrument** yuvasında **AU Instruments → Tihulu → Tihulu Scale Piano → Stereo** seç. Eklentinin ekran klavyesinde bir tuşa tıkla. Harici denetleyici bağlamadan da notayı duyman gerekir.
2. Enstrümanın üstündeki bir **MIDI FX** yuvasına **Tihulu Touch Bar** ekle. Ekrandaki tuşlardan çalabilir veya **Use physical Touch Bar** düğmesine tıklayabilirsin. Mac’inde Touch Bar yoksa ekrandaki tuşlarla başla.
3. İkinci **MIDI FX** yuvasına **Tihulu Lid Pedal** ekle. **Controller** ayarını **Expression (CC11)** olarak bırak ve MIDI kanalını çaldığın notaların kanalıyla eşleştir. MIDI klavyede bir tuşu basılı tutarken **Position** sürgüsünü hareket ettir. Tuttuğun notanın ses şiddeti değişir. Pedalı sustain için kullanmak istersen **Sustain (CC64)** seç.
4. Kendi synth’inle çalmak için iki MIDI FX eklentisini yerinde bırakıp **Instrument** yuvasındaki Scale Piano’yu değiştir. Gerekirse seçtiğin MIDI kontrolünü synth’in ilgili parametresine ata. Listede bir Tihulu eklentisi eksikse **Logic Pro → Settings → Plug-in Manager** bölümünü aç ve **Reset & Rescan Selection** seçeneğini kullan.

<a name="reaper-plugins"></a>

### REAPER’da VST3 eklentileriyle çalma

Bir kanalın FX zincirini aç. Sırayla **Tihulu Touch Bar**, **Tihulu Lid Pedal** ve **Tihulu Scale Piano** ekle. İlk iki eklenti MIDI’yi zincirdeki bir sonraki eklentiye gönderir ve gelen sesi geçirir. Duyduğun sesi Scale Piano üretir. Harici klavye, trackpad veya Xbox ile çalmak için kanalda o cihazın MIDI kaynağını seç, kanalı kayda hazırla ve giriş izlemeyi aç. Başka bir VST3 uyumlu program kullanıyorsan MIDI yönlendirmesinde denetleyici eklentisinden çıkan notaları ve CC mesajlarını enstrümana gönder. [Denetleyiciler için yönlendirme rehberi][controller-guide]

<a name="tr-start"></a>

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

<a name="stable-features"></a>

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
