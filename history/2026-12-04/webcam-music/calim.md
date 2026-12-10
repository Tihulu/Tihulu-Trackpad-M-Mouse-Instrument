# Webcam Music ile ilk çalım

4 Aralık 2026 · [Sürüm kaynağı](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/f1a89a95d6399963404dd89bf9baa0aca4883e5e)

## Mac kamerasıyla ilk ses

**Play Setup → Webcam Music** düğmesini aç. **Synth** ve **One · full frame** seçiliyken flüt, bas veya lead sesini seç. Kamerayı sabitle, çalım alanını boş bırak ve **Start Webcam Music** düğmesine bas. **Ready** göründüğünde elini kadraja getir. Elini kaldırdıkça notalar yükselir, geri çektiğinde susar. **Two · left and right zones** seçeneğinde ekranın her yarısına bir el girer. Eller aynı notayı tutuyorsa, son el çekilince nota kapanır.

## İki kişi ve iki enstrüman

1. Mac’te **Play Setup → Instrument templates → Webcam Music Duo** ile düzeni hazırla. **Native inputs** ve Builder’ın MIDI çıkışını aç.
2. **Phone & Tablet Connection** içinde Mac bağlantı kontrolünü tamamla ve iki cihazın da güvendiği yerel HTTPS adresini aç. Oyuncular için ayrı davet oluştur. **Phone** birinci partiyi, **Tablet** ikinci partiyi seçer. İki telefon da kullanılabilir.
3. Ayrı MIDI giriş adları için dinleyiciyi başlatmadan önce **Separate DAW MIDI inputs for these players** seçeneğini aç. DAW’da birinci enstrüman izinin girişi **TIHULU Jam Phone**, ikincisininki **TIHULU Jam Tablet** olur. Ortak girişle çalışırken iki iz de **TIHULU Instrument Builder** kullanır. Lead için kanal 1, bas için kanal 2 seçilir.
4. Her konuk kendi tarayıcısında eşleşip **Play → Webcam Music** açar. **Notes only** seçen konuğun hareketleri Mac’teki enstrümana gider. **Synth** seçen konuk sesi kendi cihazından duyar. Herkes kendi el sayısını seçer ve kamerasını kendisi başlatır.

## Klavyeyi ellerinle kontrol etme

**Helper only** seç. Fiziksel klavyenin notalarını ve kameranın kontrollerini aynı enstrüman ve kanala yönlendir. İki elle iki ayrı kontrol seçebilirsin. Örneğin bir elle pitch bend, diğer elle modülasyon veya sustain. Duo şablonunda ilk üç kontrol modülasyon, bend ve filtredir. Doğrudan MIDI çıkışı kullanırken sustain de seçilebilir. El çekildiğinde doğrudan MIDI bend merkeze döner, sustain bırakılır. Eşleşmiş Helper’ın bırakma değeri Mac’teki atama tarafından belirlenir.

Yerel **Synth** seçiliyken **MIDI devices → Find MIDI devices** ile bir fiziksel ya da sanal **Keyboard input** seçersen o klavye aynı synth’i çalar. Sustain, pitch tekeri ve CC1 vibrato MIDI kanalına bağlıdır. Native el izleme uygulaması zaten kamerayı kullanıyorsa onun sanal MIDI kaynağını seçip **Play selected MIDI input without browser camera** düğmesine bas. Yerel MIDI seçimi Web MIDI destekli tarayıcı gerektirir. Telefon veya tablette bu seçenek yoksa Mac’e eşleşerek **Notes only** ve **Helper only** kullanabilir, **Synth** ile o cihazda ses üretebilirsin.

## Çalarken takip kaybolursa

Tarayıcı sabit bir arka plandan ayrılan şekilleri iki boyutta izler. Görüş alanına giren başka bir nesne ses tetikleyebilir. Eller orta çizgide birleşirse ilgili bölgeleri boşaltıp yeniden gir. Kamera veya pencere durursa açık notaların ve Helper’ın bırakılmasını kontrol et. Doğrudan MIDI çıkışında son bırakma başarısız olduysa ilk çıkışı yeniden bağla ve **Retry release on original MIDI output** düğmesini kullan.

Fiziksel prova için Logic’te World akordunda üç notayı basılı tut. Sustain, teker ve CC1 kullanırken kamera Helper’ını hareket ettir. İkinci oyuncu başka bir izde notayı tutmaya devam etsin. İlk oyuncu elini çekerken ve akoru yeniden basıp bırakırken Logic sesini, MIDI Note Off kayıtlarını ve ikinci izin durumunu birlikte kaydet. Derinlik ölçümü ayrıca kamera/LiDAR provası gerektirir.
