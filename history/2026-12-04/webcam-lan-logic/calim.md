# Mac kamerası veya telefonla Logic çalmak

4 Aralık 2026, [#573 Webcam Music Preview adayı](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/573). Düğme adları uygulamada göründüğü gibi İngilizce bırakıldı.

## Mac kamerasıyla Logic’te çal

1. Logic’te bir **Software Instrument** izi oluştur, bir enstrüman yükle ve izi kayda hazırla (**R**).
2. Tihulu Instrument’ta **Play Setup → Webcam Music** menüsünü aç. **Mac camera → Logic notes** seçersen, Builder nota gönderecek şekilde hazırlanır. **Start test** düğmesine bas ve Mac kamera izni isterse izin ver.
3. Logic izinde MIDI girişini **TIHULU Instrument Builder**, kanalı **1** seç. Parmaklarını kıstırınca MIDI nota 60 başlar, açınca susar. Yatay hareket perdeyi büker, dikey hareket expression gönderir. Perde bükme aralığını Logic’teki enstrüman belirler.

MIDI klavyende bir akor çalarken kamerayı **Helper** olarak kullanmak için **Mac camera → Logic keyboard Helper** seç ve **Start test** ile başlat. Logic izinin **MIDI In Port** seçimini **All** yap. Klavyeyi ve Builder’ı kanal 1’e yönlendir. Sağ elini dikey hareket ettirince modülasyon (CC1), sol elini yatay hareket ettirince pitch bend gider. Klavyede bir nota basılıyken hareket ettir ve seçtiğin enstrümanın CC1’e tepki verdiğini kontrol et.

## Mac’in tarayıcısında çal

- **Play on this computer** aynı Mac’te `http://127.0.0.1:<port>/` açar. Uygulama o oturumun portunu seçer. Eski dosya sekmesini kapatıp yeni Preview’daki menüden gir.
- **Synth** seçtiğinde ses tarayıcının kullandığı çıkıştan gelir. **Find keyboard inputs** burada fiziksel klavyenin aynı synth’i çalmasını sağlar.
- Tarayıcıdan doğrudan Logic’e göndermek için **Notes only** veya **Helper only**, ardından **Find MIDI outputs** seç. Listeleniyorsa **Logic Pro Virtual In** veya etkin bir **IAC** veri yolu seç ve kanalı Logic iziyle eşleştir. **Notes only** modunda **Send test note to MIDI output** düğmesine bas. Kamera kapalıyken duyulan kısa nota ses rotasını sınar. **Helper only** modunda kontrolü sınamak için notayı klavyede basılı tut. Kamera için **Start** düğmesine ayrıca bas.
- Tarayıcı Web MIDI çıkışı sunmuyorsa yukarıdaki iki yerel Mac modu çalışmak üzere hazırlanmıştır. Tarayıcıyı değiştirmeden Logic MIDI rotasını kurabilirsin.

## Telefon veya tablet kamerasını aynı ağdan kullan

1. Mac’te **Webcam Music → Phone or tablet → Logic over LAN** seç. Tek cihaz için **Phone** daveti kullanılır. Tablet de bu davetle çalabilir. İki oyuncu için **Webcam Music Duo** hazırla ve herkese kendi davetini ver.
2. **Phone & Tablet Connection** bölümünde cihazın zaten güvendiği bir kimlik varsa onu seç. İlk kurulumda **Prepare camera certificates…** ile Mac’in telefonla aynı ağdaki özel IP adresini seç. Parolayı belirle, **Create certificate files on this Mac** ve **Show certificate files in Finder** düğmelerini kullan.
3. **Mac’te** `Camera-Root.cer` dosyasını oturum açma anahtar zincirine ekle ve SSL için güvenilir yap. `Mac-Identity.p12` dosyasını seçtiğin parolayla aynı Mac’e içe aktar. **Telefona yalnız `Camera-Root.cer` dosyasını** aktar. Güvenmeden önce SHA-256 parmak izini Mac’te görünen değerle karşılaştır.
4. iPhone veya iPad’de sertifika profilini yükle, sonra **Ayarlar → Genel → Hakkında → Sertifika Güven Ayarları** altında bu kök için tam güveni aç. Android’de güvenlik ayarlarında **CA certificate / CA sertifikası yükle** seçeneğini bul. Kurum tarafından yönetilen bir cihazda bu işlem için yönetici gerekebilir.
5. Mac panelinde **Load Keychain identities** ile doğru adrese ait kimliği seç. **Start Mac-only listener → Run TLS + source diagnostic** ile kontrolü çalıştır. Geçince **Stop diagnostic instrument and set up LAN** düğmesini kullan. **Send paired controls to the DAW** seçili olsun. Özel ağ adresini ve doğru kimliği seç, telefondaki güveni onayla, LAN dinleyicisini başlat.
6. Telefonda uygulamanın gösterdiği **HTTPS Controller URL** adresini veya QR kodunu aç. Mac’te taze davet üret ve telefona 60 saniye içinde gir. Eşleşince **Play → Webcam Music** seç. **Notes only** ile nota gönderirsin. **Helper only** için klavyenin notalarını da aynı Logic izine yönlendir. **Synth** cihazın kendi ses çıkışını kullanır. Kamera çalışırken görüntü, durum ve **Stop** aynı çalım ekranındadır. **Stop** ile ayarlara dönersin.
7. Tek oyuncu için Logic’te **TIHULU Instrument Builder**, kanal **1** kullan. Klavye ayrıca fiziksel bir porttan geliyorsa ve kamerayı Helper olarak kullanıyorsan **MIDI In Port → All** ile iki kaynağı da al. Duo’da iki ayrı giriş açıldığında **TIHULU Jam Phone** ve **TIHULU Jam Tablet** ilgili izlere gider.

Telefon sertifika uyarısı verirse bağlandığı IP’nin hazırlanan kimlikteki adres olduğunu, sertifikanın süresini ve cihazın köke güvendiğini kontrol et. Sayfa açılıp eşleşme tamamlanmıyorsa davetin süresine ve cihazların aynı ağda birbirine erişebilmesine bak. Sayfa TCP 9444, müzikal kontrol bağlantısı TCP 9443 kullanır.

[İngilizce teknik kayıt, düzenlenebilir rota şeması ve prova sınırları](session.md)
