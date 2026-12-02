# CHIMERA · Aynı notada iki mikrotonal perde / Two tunings on one MIDI key

[CHIMERA-MPE-Rehearsal.mid](CHIMERA-MPE-Rehearsal.mid)

## Türkçe

Dosyayı tek bir CHIMERA Preview yazılım enstrümanı izine aktar. Olayların özgün MIDI kanallarını koru. CHIMERA’da **Sing** veya **Play**, **MPE** ve **±2 semiton** seç. Perdeyi karşılaştırırken vibratoyu sıfıra indir. Şarkı sözlerinin ilerleyişini denemek için Sing’de birkaç heceli bir metin gir. Dosya dört ölçü, 4/4 ve 60 BPM. Projen kendi temposunu korursa aşağıdaki olayları ölçü ve vuruştan takip edebilirsin.

| Konum | Duyulması beklenen |
| --- | --- |
| 1. ölçü | MIDI 60 önce +25, sonra −25 sentte duyulur. 3. vuruşta ilk tuş bırakılır. Ses −25 sentte sürmeli. |
| 2. ölçü | Aynı iki tuş. 3. vuruşta son basılan bırakılır. Ses +25 sente dönmeli. |
| 3.–4. ölçü | MIDI 60 (+25), 64, ardından 60 (−25) çalar. Son iki tuş sırayla bırakıldığında ses önce 64’e, ardından 60’ın +25 sentlik perdesine dönmeli. Dönüşte yeni hece başlamamalı. |

2 ve 3 numaralı MIDI kanalları aynı tuşa farklı perde verir. 4 numaralı kanal MIDI 64’ü çalar. CHIMERA her anda tek melodik ses üretir. Son tuş 4. ölçünün 2. vuruşunda bırakılır. Sonraki sessiz aralıkta takılı nota ve doğal bırakma kuyruğunu dinleyebilirsin.

## English

Import the MIDI file onto one software instrument track with the CHIMERA Preview AU. Preserve the region’s individual event channels. Set CHIMERA to **Sing** or **Play**, enable **MPE**, and select **±2 semitones**. Turn vibrato down for the pitch comparison. In Sing, enter a phrase with several syllables to check lyric advancement. The file lasts four bars in 4/4 at 60 BPM. Use bar and beat positions if your project retains its own tempo.

| Position | Expected performance |
| --- | --- |
| Bar 1 | MIDI 60 sounds at +25 then −25 cents. Releasing the older key on beat 3 should leave −25 cents sounding. |
| Bar 2 | The same two attacks. Releasing the newer key on beat 3 should restore +25 cents. |
| Bars 3–4 | MIDI 60 (+25), 64 and 60 (−25) enter in order. The last two releases should return the voice first to 64, then to 60 at +25 cents. Neither return should start a new syllable. |

Channels 2 and 3 supply the two tunings of MIDI 60. Channel 4 plays MIDI 64 at concert pitch. One melodic voice sounds at a time. The final key lifts on beat 2 of bar 4. The remaining silence lets you hear the release tail and check for a stuck note.
