# CHIMERA listening rehearsal

## Türkçe

Tihulu Instrument'ta trackpad ile nota çalabilir ve MIDI'yi Logic'e gönderebilirsin. Logic Tools bu iş akışına isteğe bağlı müzik araçları ekleyen alt projedir. CHIMERA onun ses sentezi bölümüdür. Bu prova dört kaydı kulaklık veya hoparlörde dinlemek içindir. Türkçe ve İngilizcede aynı üç notalık melodi kullanılır.

1. Oluşturulan HTML dosyasını tarayıcında aç. Dört kayıt dosyanın içindedir.
2. Bir örneği çal. İlk heceleri karşılaştırırken **Baştan çal** ile kaydın başına dönebilirsin. Anladığın kelimeleri yaz. İstersen ardından **Kaynak metni göster** ile karşılaştır. Şarkıda ilk iki heceyi karşılaştırıp duyduğun perde yönünü işaretleyebilirsin. Ayırt edemediysen bunu da seçebilirsin.
3. **Notları indir (.json)** düğmesi yalnızca doldurduğun gözlemleri kaydeder. Her gözlemde kaydın özeti ve kaynak metni açıp açmadığın bulunur. Notları sayfayı kapatmadan indir. Sonraki provada **Dinleme notlarını aç** ile aynı WAV kayıtlarına dön. Dosyada yer almayan kartlardaki yanıtlar ve fiziksel prova alanları korunur. **Dinleme notlarını geri al** ile son içe aktarmanın değiştirdiği metin ve perde yanıtlarını geri getirebilirsin. Bir kartta metni veya perde yönünü değiştirirsen o karttaki iki yanıt da korunur. İçe aktarmanın değiştirdiği diğer kartlarda önceki yanıtları hâlâ geri alabilirsin. Kaynak metni daha önce açtığın bilgisi korunur. Bu bilgi, ilgili kartta dinleme yanıtının hemen üstünde görünür.

İlk iki hecenin perdesini karşılaştırmak için şarkı kartında **Yalnızca ilk iki hece** seçeneğini aç ve **Baştan çal** düğmesine bas. **Kaydı tekrarla** seçiliyken aynı 2,30 saniyeyi dinlersin. Öteki dilde aynı bölümü baştan dinlemek için **Aynı bölümü İngilizce dinle** veya **Aynı bölümü Türkçe dinle** düğmesini kullan. Her kart kendi tekrar ayarını ve dinleme notunu korur. Kısa WAV’ı Studio’da **Singing Voice** ile deneyebilirsin. Mac paketinde **Kısa kesitin prova notunu aç** bağlantısı, seçtiğin şarkının 2,30 saniyelik WAV’ını yeni sekmede hazırlar. Studio’da denedikten sonra gözlemini orada kaydet. Şarkı kartının fiziksel formu tam kayda aittir.

İndirmeden önce özette hangi kayıtlar için yanıt verdiğini görebilirsin. Yalnızca perde yönünü işaretlediğin bir şarkı da listelenir. Başka bir kartın sözlerini açıp yanıtını sonraya bıraktıysan, not dosyası bunu hatırlar. O kart ilk dinleme yanıtını girdiğinde özete eklenir. Bu bilgiyi içeren dosyaları açmak için güncel prova paketini kullan.

Doğrulanmış H5 kayıtlarında oynatma çizgisi titreşim planını izler. Her çubuğun başlangıcı ve genişliği darbenin zamanını ve süresini, yüksekliği planlanan düzeyi gösterir. Sayfa trackpad’i çalıştırmaz.

Fiziksel karşılaştırma için aynı kartta **WAV dosyasını indir** düğmesini kullan. WAV’ı indirince veya fiziksel prova notunu açınca tarayıcı referans kaydını duraklatır. Studio’da **Audio File** bölümünde konuşma için **Voice**, şarkı için **Singing Voice** profilini seç, ardından dosyayı aç. Her dosyada profil, çıkış aygıtı, duyduğun ses, hissettiğin titreşim ve Stop sonrası sonucu ayrı ayrı kaydet. Karttaki **Fiziksel trackpad prova notu** bölümünden tek kaydın sonucunu indirebilirsin. Alt kısımda kaç kartın indirilmeye hazır olduğunu ve bu kartların kaçında ses, titreşim veya Stop sonrası gözlem bulunduğunu ayrı ayrı görebilirsin. Örneğin “titreşim hissetmedim” de bir titreşim gözlemidir. Boş bıraktığın alan sayılmaz. **Fiziksel oturumu indir** geçerli kayıtların tamamını, ilgili WAV özetleri ve kaynak sürümleriyle tek JSON dosyasında saklar. Eksik veya hiç denenmemiş kartlar bu oturuma eklenmez.

Oturumu indirmeden önce yarım kalan kartları sayfanın altından kontrol et. Kart adına ve eksik alana ait düğme, seni doğrudan ilgili forma götürür. Çıkışı, profili ve en az bir gözlemi doldurduğunda kart oturuma eklenir.

Provayı sürdürmek için **Fiziksel oturum veya klip notunu aç** ile indirdiğin JSON dosyasını seç. Tek kliplik not yalnızca kendi kartındaki fiziksel prova alanlarını geri yükler. Diğer kartlardaki yarım kalmış notlar korunur. Birleşik oturum dört formun tamamını geri yükler ve dosyada bulunmayan kartların fiziksel alanlarını boşaltır. **Fiziksel içe aktarmayı geri al** düğmesi son içe aktarmadan etkilenen kartları, yarım notlarıyla birlikte önceki durumuna döndürür. Bir kartta fiziksel prova alanını düzenlersen o kart güncel haliyle kalır. Diğer kartlardaki değişiklikleri geri alabilirsin. Sonraki içe aktarma bir kartı değiştirirse düğme bu son değişikliği geri alır. Sayfa, değişiklik yapmadan önce dosya boyutunu (en fazla 160 KiB), kaynak sürümlerini, klip kimliklerini, WAV özetlerini, alanları ve yinelenen kayıtları denetler.

İndirilen fiziksel klip notunu veya birleşik oturumu, sayfayı oluşturan aynı H5 ZIP dosyasına karşı doğrula:

```sh
python3 tihulu_logic_tools/instruments/voice/rehearsal/validate_session.py path/to/rehearsal.zip chimera-trackpad-session.json
python3 tihulu_logic_tools/instruments/voice/rehearsal/validate_session.py path/to/rehearsal.zip tr-song-trackpad-note.json
```

İndirdiğin dinleme notunu aynı H5 kaydıyla eşleştirmek için şu komutu çalıştır.

```sh
python3 tihulu_logic_tools/instruments/voice/rehearsal/validate_listening_notes.py path/to/rehearsal.zip chimera-listening-notes.json
```

Doğrulama çıktısında `recordedByField` her gözlem alanını içeren kayıt sayısını gösterir. Doğrulayıcı kaynak sürümlerini, klip kimliklerini, WAV özetlerini, yinelenen kayıtları, alan sınırlarını ve gerçek bir gözlem alanının bulunmasını denetler. `PASS`, dosyanın doğru kaynağa bağlı ve yapısal olarak geçerli olduğunu gösterir. Duyma, titreşim veya Logic kabulünü kendi başına kanıtlamaz.

## English

Open the generated HTML file in a browser and play a clip through headphones or speakers. Use **Play from start** to compare the opening syllables of the recordings. Write what you heard before revealing the source text. Both songs use the same three pitches. Compare the first two syllables and optionally record the direction you hear. You can also choose “Could not tell”. Download the notes before closing the page. Next time, choose **Open listening notes** to restore the saved answers for the same recordings. Other cards and physical rehearsal fields keep their current values. **Undo listening note import** restores the previous text and pitch answers changed by the last import. Editing the text or pitch direction keeps both current answers on that card. You can still restore the earlier answers on the other cards changed by the import. If the source text was previously opened, a reminder appears above the listening answer on that card. A note or a pitch response is enough to include that recording in the export. Each carries its recording checksum, whether its source text was opened, and the synthesis and analysis revisions.

To compare the opening interval, select **First two syllables only** on either song and press **Play from start**. Enable **Loop recording** to repeat those 2.30 seconds. Choose **Hear this part in English** or **Hear this part in Turkish** to start the same range in the other language. Each card keeps its own loop setting and listening note. Download the short WAV for a Studio **Singing Voice** trial. In the Mac kit, choose **Open the trial note for this cut**. A new tab prepares that song’s 2.30-second WAV. After the Studio trial, save your observation there. The song card’s physical form refers to the full recording.

Before downloading, check the summary for the recordings you answered. A song with only a pitch choice appears there too. If you opened another recording’s words and left its answer for later, the file remembers that disclosure. The recording joins the summary once you answer it. Use the updated rehearsal kit to reopen files carrying this extra disclosure.

These are dry recordings from the synthesizer. Force Touch acoustics and live Logic routing each require their own rehearsal. The tool uses browser audio playback and keeps observations on the listener's device.

For the verified H5 recordings, a playhead follows the shared engine’s haptic plan. Each bar starts at the planned pulse time. Width shows duration and height shows level. Playing or seeking moves the cursor. The page uses speaker or headphone output only.

To compare the same take on a physical trackpad, use **Download WAV** on its card. Downloading the WAV or opening the physical note pauses reference playback. In Studio’s **Audio File** panel, choose **Voice** for speech or **Singing Voice** for a song, then open the file. For each file, record the profile, output device, words or notes heard, vibration felt, and what happens after Stop. Open **Physical trackpad rehearsal note** on that card to download one result. The footer shows how many cards are ready to export and how many of those contain a sound, vibration or after-Stop observation. A note such as “felt no vibration” counts as a vibration observation. An empty field contributes zero. **Download physical session** stores every valid record in one JSON file with its WAV digest and source revisions. Incomplete or untested cards are omitted.

Before downloading the session, check the unfinished cards at the foot of the page. Select a recording and its missing field to return directly to the form. Completing the output, profile and at least one observation adds that recording to the session.

To continue later, choose your downloaded JSON with **Open physical session or clip note**. A clip note restores the physical fields on its own card and keeps unfinished notes on the others. A combined session restores all four forms, clearing physical fields on cards absent from the file. **Undo physical import** returns the affected cards to their previous state, including unfinished notes. If you edit a physical field on one card, undo keeps that card as edited and restores the other affected cards. A later import that changes a card replaces the undo step. Before changing any form, the page checks the file size (up to 160 KiB), source revisions, clip IDs, WAV digests, fields and duplicates.

Validate a physical clip note or a combined session against the H5 ZIP that built the page.

```sh
python3 tihulu_logic_tools/instruments/voice/rehearsal/validate_session.py path/to/rehearsal.zip chimera-trackpad-session.json
python3 tihulu_logic_tools/instruments/voice/rehearsal/validate_session.py path/to/rehearsal.zip tr-song-trackpad-note.json
```

To check the downloaded listening notes against the same H5 source, run this command.

```sh
python3 tihulu_logic_tools/instruments/voice/rehearsal/validate_listening_notes.py path/to/rehearsal.zip chimera-listening-notes.json
```

The validator reports the number of records containing each observation in `recordedByField`. It checks source revisions, clip identities, WAV digests, duplicates, field bounds and the presence of an actual observation. `PASS` means the file is structurally valid and bound to the right source. It does not by itself establish listening, vibration or live Logic acceptance.

## Rebuild the page

Download the ZIP containing the four original WAVs and `report.json`. The builder verifies the recorded SHA-256, format and length of each clip. The four reference texts are bound to their known recordings. A later recording with a different checksum can be played and annotated without showing an older transcript. [Verified source artifact](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46855933077/artifacts/15591102919)

From the repository root, run these commands with Python 3.9 or later.

```sh
python3 tihulu_logic_tools/instruments/voice/rehearsal/build.py path/to/rehearsal.zip CHIMERA-Dinleme-Provasi.html
python3 -m unittest discover -s tihulu_logic_tools/instruments/voice/rehearsal
```

## Mac rehearsal kit

**Türkçe.** Paketi ayrı bir klasöre çıkarıp `START-HERE.html` dosyasını aç. Türkçe ve İngilizce örnekleri önce kulaklıkla dinleyebilir, ardından paketteki aynı sürüm macOS önizlemesiyle her bir WAV’ı Force Touch üzerinde deneyebilirsin. Sayfadaki adımlar profili dosyayı açmadan önce seçmeni sağlar. Duyma, titreşim ve Stop gözlemlerini aynı kartta kaydedebilirsin.

**English.** Extract the kit into its own folder and open `START-HERE.html`. The offline page, four original dry vocals in `WAV/`, and matching Studio preview travel together. You can compare the same take through headphones and the trackpad. The page lets you save or resume the subset you tried.

To rebuild, download the [H5 vocal ZIP](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46855933077/artifacts/15591102919) and the [matching Studio DMG ZIP](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46855932774/artifacts/15592149595). Pass the original ZIPs directly to the builder. Both are pinned to commit `1ccc9f47`; different downloads are rejected before the destination is replaced.

```sh
python3 tihulu_logic_tools/instruments/voice/rehearsal/build_kit.py vocals.zip preview.zip CHIMERA-Haptic-Voice-Mac.zip
```

Inside the extracted kit, run `shasum -a 256 -c SHA256SUMS` to check every payload.


### Own vocal / Kendi vokalin

Open **Prepare an excerpt from my vocal WAV** in the kit guide. Choose an isolated Logic bounce (standard RIFF WAV, mono/stereo, 16/24/32-bit integer PCM or 32-bit IEEE float, 8–192 kHz). Classic and WAVE_FORMAT_EXTENSIBLE headers are supported. For extensible WAV, use full container precision or 24-bit integer PCM left-aligned in 32-bit samples. The latter exports as packed PCM24 after checking the unused bits in the selected range. Use an unspecified or standard channel layout (mono center or stereo left/right). Enter a start time and up to 30 seconds. The excerpt ends at the earlier of the requested duration and the end of the file. Preview it, download the WAV, then open it in Studio with **Voice** or **Singing Voice**. Float input produces PCM24 at the original rate and gain. Samples outside ±1 or non-finite samples in the selected region stop the export. Personal excerpts stay outside the four reference receipts.

Pakette **Kendi vokal WAV dosyamdan kesit hazırla** bağlantısını aç. Klasik WAV ve WAVE_FORMAT_EXTENSIBLE dosyalarını açabilirsin. İkinci biçimde tam bit derinliği desteklenir. Ayrıca 32 bitlik örneğe sola hizalanmış 24 bit PCM kaydı açabilirsin. Seçilen aralıktaki kullanılmayan bitler sıfırsa kesit 24 bit PCM olarak indirilir. Kanal düzeni belirtilmemiş, mono merkez veya stereo sol/sağ olabilir. Başlangıç ve süreyi saniye olarak gir. Tamsayı PCM örnekleri aynen kopyalanır. 32 bit kayan noktalı WAV seçersen kesit aynı kanal sırası, kazanç ve örnekleme hızıyla PCM24 olarak hazırlanır. Seçim tam ölçeği aşıyorsa araç uyarı verir.


Dinleyerek kesit almak için kaynak oynatıcısında cümlenin başına gel ve **Buradan başlat** düğmesine bas. Son hecede **Burada bitir** ile süreyi ayarla, ardından **Kesiti hazırla** ile WAV dosyasını oluştur. Kesiti indirdikten sonra **Sonraki kesite geç** ile bitişinden devam edebilirsin. Aynı süreyle kesiti hazırla veya yeni bitişi işaretle. Son örneğe ulaştığında bu düğme kapanır. İndirme bağlantısının yanında Studio’da arayacağın dosya adını görebilirsin. Seçtiğin kaynaktan ilk indirdiğin kesit için araç `Vokal-excerpt.wav` gibi bir ad önerir. Sonraki farklı kesitlerde ada kaynaktaki gerçek başlangıç ve bitiş zamanı eklenir (örneğin `Vokal-excerpt-0.500s-0.800s.wav`).

For an audible cue, play or seek in **Listen to source**, choose **Set start here**, then **Set end here**. The second marker sets the duration in milliseconds, up to 30 seconds. Preparing the cut pauses the source. Manual time entry is also available. Download your cut, then choose **Start next excerpt** to continue from its end. Prepare another cut of the same duration or mark a new end. The control is available while source frames remain. The suggested download name beside the link helps locate the take in Studio. The first downloaded range from a selected source keeps the plain name, such as `Vocal-excerpt.wav`. Other ranges include their actual source times, such as `Vocal-excerpt-0.500s-0.800s.wav`. Preparing the same range again suggests the same name.

Bir heceyi veya cümleyi tekrar dinlemek için kesiti hazırla, **Kesiti tekrarla** seçeneğini işaretle ve kesit oynatıcısında Çal’a bas. Yeni bir kesit hazırladığında tekrar kapalı başlar. WAV’ı indirirken veya kesitin fiziksel prova notuna geçerken tarayıcı iki oynatıcıyı da duraklatır.

To rehearse a syllable or phrase on repeat, prepare the cut, select **Repeat excerpt** and press Play on the excerpt player. Each new cut starts with repeat off. Downloading the WAV or entering its physical trial note pauses both browser players.

Kesitteki telaffuzu cümlenin devamıyla karşılaştırmak için **Kaynağı kesitin başından çal** düğmesine bas. Kesit duraklar, özgün kayıt kesitin ilk örneğine karşılık gelen konumdan devam eder. Dosyanın sonuna tam 30 saniye kalmışsa **Burada bitir** ile son örneği de alabilirsin.

To hear how the phrase continues, choose **Play source from excerpt start**. The excerpt pauses and the original recording plays from the selected start. When exactly 30 seconds remain, **Set end here** at the end of the recording includes the final sample.

### Logic MPE rehearsal / Logic MPE provası

Add `--chimera-au path/to/au-artifact.zip` to the kit build command using the [verified #502 Apple Silicon AU artifact](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46904312667/artifacts/15617988267). START-HERE then includes four bilingual MIDI rehearsals with the component archive and MIDI files under Logic/. The H5 Studio preview handles audio-file haptics. The separate CHIMERA Preview AU receives the MIDI rehearsal in Logic.

Pakette START-HERE içinden **CHIMERA’yı Logic’te çal** bölümünü aç. CHIMERA Preview yazılım enstrümanı izine MIDI dosyasını doğrudan aktar ve iki farklı tuş bırakma sırasını karşılaştır.


**Basılı notada ifade / Held-note expression.** START-HERE içindeki bu MIDI provasını tek başına çal. İlk üç ölçüde sırasıyla master perde tekerini, CC1 vibratoyu ve CC11 ifadeyi dinle. Dördüncü ölçüde −25 sentlik son notanın bırakılmasını kontrol et. Fiziksel pedal ve klavye için ayrıca canlı prova gerekir.

The optional Logic kit generates a second four-bar region, `Logic/CHIMERA-Master-Expression.mid`. It isolates master pitch, modulation and expression across three held notes before checking a different member channel. Play the whole region with the AU configured as above. The file sends no sustain events.


**H5 referans melodisi / H5 reference melody.** Kör dinleme yanıtlarını kaydettikten sonra referans MIDI dosyasını CHIMERA Preview izine aktar. Projeyi 120 BPM’e ayarla. Aynı iki ölçüyü Türkçe ve İngilizce şarkı kartlarıyla ayrı ayrı karşılaştır. Sözcükleri kontrol etmek için ilgili kartın metnini aç. Prova notunda söylediğin dili seç. Böylece Türkçe ve İngilizce denemelerinin taslaklarına ayrı ayrı dönebilir ve her birini dil koduyla indirebilirsin.

After saving your blind listening answers, open **Play CHIMERA in Logic**. Import `Logic/CHIMERA-Reference-Melody.mid` onto the CHIMERA Preview track at 120 BPM. Use the same two bars for each language. Open each song card’s text when you are ready to compare lyrics. The MIDI carries pitch and timing. The reference WAV carries the sung words. Select the language you rehearsed in the Logic note. Each language has its own draft and download filename, regardless of the interface language. Earlier notes reopen with the song language empty.

Dinleme notu, iki şarkının ortak hedef notalarını açtığını veya referans MIDI bağlantısını kullandığını ayrı ayrı kaydeder. Bu bilgiler, yanıt vermediğin şarkı için de geçerlidir. Eski bir notu açmak veya yanıt değişikliğini geri almak bu bilgileri silmez. Alanı eksik olan bir dosyadan kör dinleme sonucu çıkarılamaz.

Listening notes record when the shared score was revealed and when the reference MIDI download was requested. Both cues apply to both song cards, including a card answered later. A MIDI request does not establish playback. A missing flag gives no assurance that the listener was blind to the score.

**İlk iki heceyi Logic’te karşılaştır / Compare the first two syllables in Logic.** İlk dinleme yanıtını kaydettikten sonra Logic bölümünde şarkının diline ait WAV + MIDI paketini indir. ZIP’i açınca kısa WAV ve ona eşlik eden MIDI aynı klasörde yer alır. İki bölgeyi 120 BPM’de ayrı izlerde aynı başlangıca yerleştir. Her seferinde bir izi soloya alarak karşılaştır.

After saving your listening answer, download the WAV + MIDI pair for that song language from the Logic section. Unzip it to find the short WAV and its matching MIDI together. Align both region starts on separate tracks at 120 BPM. Solo them in turn. Use the short region’s rehearsal note for this comparison.

**Logic prova notu / Logic rehearsal note.** Her MIDI provasında **Bu Logic provasını kaydet** bölümünü aç. Logic Pro sürümünü ve gözlemini girip JSON dosyasını indir. Dilersen denediğin **Sing** veya **Play** modunu seç ve çıkış aygıtını yaz. Modu seçersen indirilen notun dosya adında ve içeriğinde bu seçim yer alır. Her bölgede Sing ve Play taslakları ayrı tutulur. Modu ilk kez seçmeden yazdığın metni ilk seçiminle etiketleyebilirsin. Diğer moda geçtiğinde kendi gözlemini gir. Önceki moda dönünce taslağın geri gelir. AU yüklenmediyse veya ses duymadıysan bu sonucu kendi sözcüklerinle kaydet.

In each MIDI region's instructions, open **Record this Logic rehearsal**, enter the Logic Pro version and what happened, and download the note before closing the page. Optionally select the **Sing** or **Play** mode you tried. The downloaded filename and JSON then identify that mode. You can leave the mode empty to record a loading failure or an unknown setting. Each note identifies the bundled MIDI file and component archive by filename and SHA-256. Each region keeps separate mode drafts while the page is open. Your first mode selection can label an observation entered before choosing a mode. Switching to the other mode opens its own observation and carries over the setup fields on first use. Switching back restores the previous draft.

İndirdiğin JSON’u **Logic prova notunu aç** ile seç. Paket, AU arşivini ve MIDI dosyasını adları ve SHA-256 özetleriyle doğrular, ardından ilgili bölgenin notunu açar. **Logic notunu geri al** o bölgenin önceki alanlarını geri yükler. Eski notta mod bilgisi yoksa seçim boş açılır. Bölgenin notunu düzenlersen geri alma adımı kapanır.

Choose **Open Logic rehearsal note** to resume a downloaded JSON. The kit checks the AU archive and MIDI filenames and SHA-256 digests, then opens the matching region’s note. **Undo Logic note import** restores the previous fields for that region. Older notes without a mode reopen with the selector empty. Editing its fields clears the undo step.

Komut satırında notu doğrulamak için Logic klasörünü içeren Mac prova paketinin ZIP dosyasını kullan. Doğrulayıcı MIDI ve AU arşivinin özetlerini ZIP içindeki dosyalardan hesaplar. PASS, notun yapısının ve dosya eşleşmesinin doğrulandığını gösterir.

To verify a note from the repository root, supply the Mac kit ZIP containing Logic/. The command verifies the note’s structure and checks the actual MIDI and AU archive bytes. Playback and listening require a host observation.

```sh
python3 tihulu_logic_tools/instruments/voice/rehearsal/validate_logic_note.py path/to/mac-kit.zip path/to/CHIMERA-Master-Expression-logic-note.json
```


### Prova notlarını pakete göre doğrula / Check notes against the Mac kit

Bu sürümde dinleme ve fiziksel prova notlarını doğrulamak için elindeki Mac paketi yeterli. Proje kökünden aşağıdaki komutlarda kendi ZIP ve JSON dosya adlarını kullan. Eski paketlerde WAV/report.json yoksa H5 kaynak ZIP dosyasını kullan.

Use the same Mac kit ZIP you rehearsed with. Both commands check all four packaged WAVs against the pinned H5 report before validating a note. For older kits without WAV/report.json, use the original H5 ZIP.

```sh
python3 tihulu_logic_tools/instruments/voice/rehearsal/validate_listening_notes.py mac-kit.zip listening-notes.json
python3 tihulu_logic_tools/instruments/voice/rehearsal/validate_session.py mac-kit.zip chimera-trackpad-session.json
```


### Kişisel kesitle Force Touch provası / Force Touch trial with a personal cut

Kesit WAV’ını indir ve Studio’da aç. Denemeden sonra kesit aracında kullandığın çıkışı, profili ve gözlemini gir. Kişisel prova notunu WAV ile birlikte sakla. Notun hangi kesitle eşleştiğini aşağıdaki komutla doğrulayabilirsin.

After the Studio trial, enter the actual output, profile and what you heard, felt or observed after Stop in the excerpt tool. Save the personal note with the exported WAV. The validator matches the WAV bytes even if you rename the file. The personal note is separate from the four reference recordings.

Sonraki provada daha önce indirdiğin kesit WAV’ını seç. Başlangıcı 0, azami süreyi 30 saniye bırakıp kesiti hazırla. Fiziksel prova notu bölümünden kaydettiğin JSON’u aç. WAV’ın adı değişmiş olsa da ses dosyasının baytları eşleştiğinde alanlar geri gelir. Yeni gözlemlerini ekledikten sonra güncel notu indir.

To continue a trial later, select the previously downloaded excerpt WAV. Keep the start at zero and the maximum duration at 30 seconds, then prepare the excerpt. Open the saved JSON in the physical trial section. The fields are restored when the WAV bytes match, even if the file was renamed. Download the updated note after adding any new observations.

```sh
python3 tihulu_logic_tools/instruments/voice/rehearsal/validate_session.py take-excerpt.wav take-excerpt-trackpad-note.json
```
