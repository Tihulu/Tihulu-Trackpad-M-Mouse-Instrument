# Yeni sohbet için Tihulu web stüdyoları

Tihulu Instrument'ın telefon/tablet, Xbox ve kamera web enstrümanlarını bu sohbette birlikte geliştirelim. Türkçe konuşalım. Arayüz ilk açılışta İngilizce olsun ve Türkçe seçimi hatırlansın.

Depo ve canlı uygulamalar

- Depo: https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument
- Xbox / Gamepad Studio: https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/gamepad-studio/
- Kamera / Hand Studio: https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/camera/
- Telefon ve tablet / Pocket Studio: https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/mobile-studio/
- Mac Preview entegrasyonu: https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/579

Önce güncel gh-pages dalında docs/gamepad-studio, docs/camera, docs/mobile-studio ve docs/shared kaynaklarını, testleri ve en son yayındaki sürümü karşılaştır. Mac Preview aynı Xbox arayüzünün uygulamaya paketlenmiş bir kopyasını kullanıyor. Web sürümüyle Mac paketinin hangi commitlerden geldiğini ayrı kaydet.

Benim jam örneğimde bir Xbox davul, diğeri akor veya DJ pad çalıyor. USB MIDI klavyeyi çalan kişi diğer kolu ya da telefonu synth için pitch, expression, vibrato, filtre ve sustain yardımcısı olarak kullanabiliyor. Kamera elde akor ve/veya ifade kontrolü yapabiliyor. Telefon ve tablet dokunma, cihaz eğimi, kamera ve uygun tarayıcıda ölçülen XR derinliğiyle çalınabiliyor. İç ses ve Logic'e MIDI çıkışı birlikte kullanılabilsin.

Pad veya Xbox tuşuna tek nota ya da istediğim çok sesli akoru atayabilmeliyim. Yerleşimler, oyuncu ayarları ve kalibrasyonlar tekrar açıldığında geri gelsin. Makam ve dünya dizilerinde Hand Studio'nun kaynak bilgili perde kataloğunu temel al. Bir akorun her sesinin ayrı cent değerini pad, arpejatör ve bas boyunca izle. Makam dizisi, seyir, esere ait eşlik ve armoni tercihini birbirinden ayır. Nihâvend'i Sol/Rast kararında deneyelim. Bir jam'de MIDI kanalları ve seslerin bırakılması için tuş bırakma, sustain, bağlantı kesme ve Panic davranışlarını dinleyip MIDI mesajlarıyla kontrol et.

Kaldığımız noktayı yeniden üretmek için Pocket Studio'da Chord pads → Scale → Turkish / Ottoman → Rast seç, Root ile karar sesini ve Voicing ile seslendirmeyi belirle. Edit pads ile bir pad'in her sesini ve cent değerini ayrı düzenle. Xbox'ta dördüncü oyuncuyu seç, Scales, makams & pad assignments panelinde kök ve seslendirmeyi ayarla, Assign to A–RT ile bankayı uygula. Tek tuş için kol çiziminde o tuşu aç. Harici MIDI’de çok sesli mikrotonaliteyi alıcı enstrümana özel MIDI kanallarıyla dene; kullanıcının diğer Logic izleri aynı kanallarda kalmasın.

Yeni isteğimle devam et. Çalışan sürümü, yeni değişikliği, tarayıcıda doğruladığını ve gerçek cihazla doğruladığını açıkça belirt. Her stüdyo için ilk kez açan müzisyenin neye dokunacağını ve hangi sesi duyması gerektiğini kısa bir örnekle anlat.
