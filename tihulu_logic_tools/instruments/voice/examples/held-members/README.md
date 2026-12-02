# CHIMERA · Aynı notada iki mikrotonal perde / Two tunings on one MIDI key

[CHIMERA-MPE-Rehearsal.mid](CHIMERA-MPE-Rehearsal.mid)

## Türkçe

**İlk kurulum · Apple Silicon Mac**

1. Logic’i kapat. Paketin Logic klasöründe `Tihulu-CHIMERA-Preview-arm64.zip` dosyasını çift tıklayarak aç.
2. Finder’da ⇧⌘G tuşlarına basıp `~/Library/Audio/Plug-Ins/Components/` klasörüne git. `Tihulu CHIMERA Preview.component` dosyasını buraya kopyala. Aynı adlı bileşen zaten varsa onu koru. Bu paketi denemek için mevcut bileşeni önce ayrı bir klasöre taşı. Provadan sonra Logic kapalıyken geri yükleyebilirsin.
3. Logic’i yeniden aç. Bir yazılım enstrümanı izinde enstrüman yuvasından AU Instruments → Tihulu CHIMERA Preview → Voice seç. Voice görünmüyorsa Logic Pro → Settings → Plug-in Manager içinde CHIMERA’yı ara. Listeleniyorsa doğrulama durumunu kontrol et ve gerekirse Reset & Rescan Selection kullan.

**MIDI dosyasıyla prova.** Logic’te [#502 CHIMERA Preview AU](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/502) yüklü bir yazılım enstrümanı izine dosyayı aktar. Bu izde **Tihulu World Live** Scripter’ı atla. Klavyeden giriş açmadan bölgeyi çalabilirsin. Olayların özgün MIDI kanallarını koru. CHIMERA’da **Sing** veya **Play**, **MPE** ve **±2 semiton** seç. Perdeyi karşılaştırırken vibratoyu sıfıra indir. Şarkı sözlerinin ilerleyişini denemek için Sing’de birkaç heceli bir metin gir. Dosya dört ölçü, 4/4 ve 60 BPM. Projen kendi temposunu korursa aşağıdaki olayları ölçü ve vuruştan takip edebilirsin.

| Konum | Duyulması beklenen |
| --- | --- |
| 1. ölçü | MIDI 60 önce +25, sonra −25 sentte duyulur. 3. vuruşta ilk tuş bırakılır. Ses −25 sentte sürmeli. |
| 2. ölçü | Aynı iki tuş. 3. vuruşta son basılan bırakılır. Ses +25 sente dönmeli. |
| 3.–4. ölçü | MIDI 60 (+25), 64, ardından 60 (−25) çalar. Son iki tuş sırayla bırakıldığında ses önce 64’e, ardından 60’ın +25 sentlik perdesine dönmeli. Dönüşte yeni hece başlamamalı. |

2 ve 3 numaralı MIDI kanalları aynı tuşa farklı perde verir. 4 numaralı kanal MIDI 64’ü çalar. CHIMERA her anda tek melodik ses üretir. Son tuş 4. ölçünün 2. vuruşunda bırakılır. Sonraki sessiz aralıkta takılı nota ve doğal bırakma kuyruğunu dinleyebilirsin.

**Canlı klavye ve pedal.** Tihulu’da fiziksel klavyeyi ve World’ün yerel MPE çıkışını seç. Logic izinin tek canlı girişi **Tihulu World Keyboard MPE Out** olsun ve tüm MIDI kanallarını koru. Bu yolda Tihulu pedal basılıyken nota bırakmalarını bekletir. Master perde tekeri, vibrato (CC1) ve ifade (CC11) için Instrument tarafında **Native MPE + Helpers** destekleyen sürümü kullan. Bölgeyi durdurup canlı provaya geç. [Ayrıntılı AU ve yönlendirme kılavuzu](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/b6d6031fb36f69de4e268ab05a90c1b973830a6e/integrations/chimera-preview/README.md)

## English

**First-time setup · Apple Silicon Mac**

1. Quit Logic. In the kit’s Logic folder, double-click `Tihulu-CHIMERA-Preview-arm64.zip` to extract it.
2. In Finder, press ⇧⌘G and go to `~/Library/Audio/Plug-Ins/Components/`. Copy `Tihulu CHIMERA Preview.component` there. If a component with that name is already installed, keep it. To try the bundled build, first move the installed component to a separate folder. You can restore it after the rehearsal with Logic closed.
3. Reopen Logic. On a software instrument track, use the instrument slot to choose AU Instruments → Tihulu CHIMERA Preview → Voice. If Voice is missing, search for CHIMERA in Logic Pro → Settings → Plug-in Manager. If it is listed, check its validation status and use Reset & Rescan Selection if needed.

**Play the MIDI region.** Import the file onto one Logic software instrument track with the [#502 CHIMERA Preview AU](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/502). Bypass the **Tihulu World Live** Scripter on that track. You can play the region with the keyboard input disconnected. Preserve the region’s individual event channels. Set CHIMERA to **Sing** or **Play**, enable **MPE**, and select **±2 semitones**. Turn vibrato down for the pitch comparison. In Sing, enter a phrase with several syllables to check lyric advancement. The file lasts four bars in 4/4 at 60 BPM. Use bar and beat positions if your project retains its own tempo.

| Position | Expected performance |
| --- | --- |
| Bar 1 | MIDI 60 sounds at +25 then −25 cents. Releasing the older key on beat 3 should leave −25 cents sounding. |
| Bar 2 | The same two attacks. Releasing the newer key on beat 3 should restore +25 cents. |
| Bars 3–4 | MIDI 60 (+25), 64 and 60 (−25) enter in order. The last two releases should return the voice first to 64, then to 60 at +25 cents. Neither return should start a new syllable. |

Channels 2 and 3 supply the two tunings of MIDI 60. Channel 4 plays MIDI 64 at concert pitch. One melodic voice sounds at a time. The final key lifts on beat 2 of bar 4. The remaining silence lets you hear the release tail and check for a stuck note.

**Live keyboard and sustain.** In Tihulu, select the physical keyboard and the native World MPE route. Set the Logic track’s sole live input to **Tihulu World Keyboard MPE Out**, preserving all MIDI channels. Tihulu delays note-offs while the pedal is held on this route. For master pitch wheel, vibrato (CC1) and expression (CC11), use an Instrument build with **Native MPE + Helpers**. Stop the region before playing live. [AU and routing guide](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/b6d6031fb36f69de4e268ab05a90c1b973830a6e/integrations/chimera-preview/README.md)
