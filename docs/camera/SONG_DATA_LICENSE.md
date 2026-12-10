# Song data attribution

The musical note data in `kimseye-score.mjs` and the song-specific arrangement
data in `kimseye-arrangement.mjs` are distributed under the Creative Commons
Attribution-NonCommercial-ShareAlike 4.0 International license.

The reusable player, tuning editor and performance controls follow the
repository's downstream AGPL-3.0-only licensing policy. Original upstream
material retains its applicable MIT notice.

## Score-based transitions

The same CC BY-NC-SA 4.0 attribution and source revision apply to SymbTr
adaptations in `makam-events.mjs`. Each entry identifies its source and
score rows. The short linking notes retain their individual durations and
tuning against original accompaniment voicings. Pad reductions omit parts
of the melody and may hold a drone across a rest. Timings follow the
identified edition or a studio arrangement. The web app identifies these
as studies, cycles or excerpts.

## Kimseye Etmem Şikâyet

Composition by Kemânî Sarkis Efendi (1885–1944).

The machine-readable melody is adapted from the SymbTr Turkish Makam Music
Symbolic Data Collection by M. Kemal Karaosmanoğlu and contributors, maintained
by the Music Technology Group at Universitat Pompeu Fabra. Cite M. K.
Karaosmanoğlu, “A Turkish Makam Music Symbolic Database for Music Information
Retrieval”, Proceedings of ISMIR, 2012.

The source revision is `246bbe362ef17cf9d200b5296e06473f29768be3`.
The original TXT SHA-256 is
`fa4f809bcfcb7af91b24198bd52b1f698af0932b046d208e89c39ed3451672d2`.

[Original transcription](https://github.com/MTG/SymbTr/blob/246bbe362ef17cf9d200b5296e06473f29768be3/txt/nihavent--sarki--kapali_curcuna--kimseye_etmem--kemani_sarkis_efendi.txt)

[SymbTr collection and license](https://github.com/MTG/SymbTr/tree/246bbe362ef17cf9d200b5296e06473f29768be3)

[CC BY-NC-SA 4.0 license](https://creativecommons.org/licenses/by-nc-sa/4.0/)

## Adaptations for Tihulu Instrument

Durations are converted from exact rational note values into integer ticks at
96 ticks per quarter. Repeats follow the expanded source. Source note identifiers,
spelling and 53-division pitch coordinates are retained. The source's three
unmeasured grace notes receive a configurable short duration borrowed from the
following note. The default is 12 ticks, preserving every measure boundary.

Lyrics are omitted. Structural phrase cues, accompaniment voicings, chord-bank
changes and practice annotations are authored for this implementation. The
three accompaniment styles are editorial performance arrangements. Their
voicings and transitions are editable.

The score-derived default uses the TXT pitch coordinates. This preserves the
one-comma-flat E and the B-flat grace note that a literal reading of the converted
MusicXML would misinterpret. The user's initial 49-division F-sharp proposal
is retained as a named comparison tuning. The score uses 48 divisions.

The song data license requires attribution, noncommercial use and share-alike
terms for adaptations of these data. Include this notice with redistributed
song data.

## Factory preset tempos

`song-repertoire.mjs` stores whole quarter notes per minute. A **recording tempo** is a representative pulse for the identified performance or the part the pads accompany. Musicians can change the tempo after loading. A fixed BPM does not reproduce rubato, sectional changes or pauses in a recording. A **score tempo** uses a specified edition. A **practice tempo** is the studio's editable setting for an exercise. The latter applies to pitch responses, drones and improvisations without a verified metronome setting.

### Rock, pop and electronic recordings

| Preset | BPM | Recording and tempo reference |
| --- | ---: | --- |
| Creep | 92 | Radiohead, studio recording issued on *Pablo Honey*. [Recording analysis](https://getsongbpm.com/song/creep/KZE3Vr) |
| Zombie | 83 | The Cranberries, *No Need to Argue* (1994). The four-bar exercise follows the verse pulse. The chorus is around 84. [Recording](https://songs.klang.io/en/s/The%20Cranberries/Zombie/6Ejga4kJUts) · [Section tempos](https://www.hooktheory.com/theorytab/view/the-cranberries/zombie) |
| Nightcall | 91 | Kavinsky, *Nightcall* EP (2010), original version. [Release and BPM](https://tunebat.com/Info/Nightcall-Kavinsky/0U0ldCRmgCqhVvD6ksG63j) |
| Pacific Coast Highway | 120 | Kavinsky, *Nightcall* EP (2010). [Release and BPM](https://tunebat.com/Info/Pacific-Coast-Highway-Kavinsky/5GDzL9A3IihC8zm00RlH6Q) |
| Within | 110 | Daft Punk, *Random Access Memories* (2013), chorus pulse. [Album tempo analysis, Table 9](https://dspace.udla.edu.ec/bitstream/33000/13298/1/UDLA-EC-TLMU-2021-03.pdf#page=47) |
| Giorgio by Moroder | 113 | Daft Punk, *Random Access Memories*, synth section. [Table 9](https://dspace.udla.edu.ec/bitstream/33000/13298/1/UDLA-EC-TLMU-2021-03.pdf#page=47) |
| Veridis Quo | 107 | Daft Punk, *Discovery* (2001). [Release and BPM](https://songdata.io/track/2LD2gT7gwAurzdQDQtILds/Veridis-Quo-by-Daft-Punk) |
| Take On Me | 169 | a-ha, 1985 hit recording. [Drum transcription](https://www.drumstheword.com/pdf/A-Ha_TakeOnMe.pdf) |
| Enjoy the Silence | 113 | Depeche Mode, *Violator* (1990). [Recording details](https://dmlive.wiki/wiki/Enjoy_The_Silence) |
| Get Lucky | 116 | Daft Punk with Pharrell Williams and Nile Rodgers, *Random Access Memories*. [Table 9](https://dspace.udla.edu.ec/bitstream/33000/13298/1/UDLA-EC-TLMU-2021-03.pdf#page=47) |

### Makam repertoire

The Turkish score defaults use the opening pulse in the pinned SymbTr TXT transcription. Divide the note's quarter-note length by its duration in minutes. For example, a quarter taking 588 milliseconds in *Kimseye Etmem Şikâyet* gives 102 BPM. Alternate tunings and the Kâtibim vocal phrase inherit the source work's tempo. The ten makam examples link to their individual transcriptions in the catalog. [SymbTr TXT collection](https://github.com/MTG/SymbTr/tree/246bbe362ef17cf9d200b5296e06473f29768be3/txt)

| Work | Quarter notes/min | Work | Quarter notes/min |
| --- | ---: | --- | ---: |
| Kimseye Etmem Şikâyet | 102 | Yine Bir Gülnihâl | 150 |
| Üsküdar’a Gider İken (Kâtibim) | 84 | Gamzedeyim Devâ Bulmam | 80 |
| Çeçen Kızı | 96 | Edâ ile | 60 |
| Hicazkâr Saz Semâisi | 80 | Şedaraban Saz Semâisi | 66 |
| Sûzidil Peşrevi | 72 | Sûzinak Peşrevi | 72 |
| Olmaz İlâç Sîne-i Sad Pâreme | 102 | Kürdîlihicazkâr Peşrevi | 72 |
| Nigâh-ı Mestine | 54 | | |

For Dede Efendi’s *Bir Sevdâ Geldi Başıma*, the reference is Dilek Türkan, Serkan Mesut Halili and Özgür Özgüler’s Hicaz köçekçe. Its 9/8 pulse in the sample is approximately 304 eighth notes (152 quarters) per minute. [Artists’ recording](https://www.youtube.com/watch?v=tbSxAdBYKxk)

### Jazz recordings and lead sheets

| Work | BPM | Preset reference |
| --- | ---: | --- |
| So What | 139 | Miles Davis, *Kind of Blue* (1959). The Weimar Jazz Database measured a mean of 138.5 during Davis’s solo. [Jazzomat](https://jazzomat.hfm-weimar.de/dbformat/synopsis/solo323.html) |
| Bags’ Groove | 175 | Milt Jackson, *Wizard of the Vibes* (1952). [Recording analysis](https://getsongbpm.com/song/bags-groove/kRQn1E) |
| Take the “A” Train | 169 | Duke Ellington Orchestra, 1941. [Recording analysis](https://cs.uwaterloo.ca/~dtompkin/music/track/POWERTRK_053/POWERTRK_053-17.html) |
| Inner Urge | 230 | Joe Henderson, quarter-note marking in Arthur White’s lead sheet. [Score, PDF page 111](https://youthjazz.us/wp-content/uploads/2019/02/umi-uncg-1618.pdf#page=111) |
| A Night in Tunisia | 178 | Charlie Parker, Dial session, March 28, 1946. [Herbie Hancock Institute of Jazz](https://jazzinamerica.org/Media/Audio/10) |
| Nica’s Dream | 194 | Art Blakey and the Jazz Messengers, *The Jazz Messengers* (1956). The fast 4/4 count places the two-beat pulse at 97. [Recording analysis](https://songdata.io/track/2rni8t97ifMgEyDrhc9w0z/Nicas-Dream-by-Art-Blakey-The-Jazz-Messengers) |
| Caravan | 115 | Barney Bigard and His Jazzopators with Duke Ellington, 1936. [Take 1](https://music.apple.com/us/album/caravan-with-duke-ellington-take-1/1727446259?i=1727446525) |
| JuJu | 178 | Wayne Shorter, August 3, 1964. [Jazzomat transcription](https://jazzomat.hfm-weimar.de/dbformat/synopsis/scores/WayneShorter_Juju_FINAL.pdf) |
| Ain’t Misbehavin’ | 82 | Fats Waller’s solo piano recording, August 2, 1929, Victor 22108. [Music Theory Online, Example 34](https://www.mtosmt.org/issues/mto.23.29.2/martin_examples.pdf#page=21) |
| St. James Infirmary Blues | 60 | Louis Armstrong and His Savoy Ballroom Five (1928), slow eight-bar phrasing, about 59–60 quarter notes per minute. [Recording](https://music.apple.com/us/album/st-james-infirmary/201274363?i=201280069) |
| When the Saints Go Marching In | 212 | Louis Armstrong Orchestra, 1938 Decca recording. Sixteen-bar choruses in 4/4, two-beat march pulse about 106. [Recording](https://music.apple.com/us/album/when-the-saints-go-marching-in/1632108651?i=1632109961) · [Chorus structure](https://storage.gmth.de/zgmth/pdf/1223#page=5) |

### Folk, classical and hymn references

- *Greensleeves* uses 120 quarters per minute. Daniel Savarese’s 6/8 setting marks 80 dotted quarters per minute. [Score](https://www.savarese.org/downloads/sheetmusic/Greensleeves.pdf)
- *Auld Lang Syne* uses the 72 BPM opening marking in the Brass Crest setting of the Scottish air. [Score](https://brasscrest.com/wp-content/uploads/2025/09/auldlangsyne.pdf#page=9)
- *Ode to Joy* uses Beethoven’s first orchestral statement of the theme in the finale of Symphony No. 9. The original marking of 80 half notes translates to 160 quarter notes for the 4/4 exercise. [Research on the symphony’s metronome marks](https://doi.org/10.1093/em/caab005)
- *Amazing Grace* uses the *New Britain* tune at 84 BPM in the Concordia edition, in 3/4. [Score](https://s3.amazonaws.com/cph-org-assets/media/pdf/983972.pdf)
- *Cherubic Hymn* (Grave Mode, Gregory) uses the pulse of 72 printed in the St Anthony’s Monastery chant score. [Score](https://music.samonastery.org/Chrys/b0500_Cherubic%20Hymn%20-%20Mode%207%20-%20Gregory.pdf)
- *Caboré* uses the 1976 Banda de Pífanos de Caruaru recording. The fast count is about 147 per minute, with the larger pulse at about 74. [Album credits](https://immub.org/album/banda-de-pifanos-de-caruaru) · [Recording](https://music.apple.com/us/album/cabor%C3%A9-banda-de-p%C3%ADfaros-de-caruaru/1661575936?i=1661575938)
- *La Bamba* uses Son de Madera’s *Son de Mi Tierra* performance cited by the Smithsonian lesson. The dance pulse of about 113–114 per minute falls on the two dotted-quarter beats in the preset’s 6/8 bar, giving approximately 170 quarter notes per minute. [Smithsonian reference recording](https://folkways.si.edu/son-de-madera/la-bamba-the-bamba/latin-world/music/track/smithsonian) · [Track tempo](https://api.deezer.com/track/4510767)
- *Sakura Sakura* uses the Victorian Folk Music Club’s quarter-note mark of 64. Its opening phrase covers four bars of 2/4, grouped as two bars of 4/4 in the pad exercise with the same note lengths. [Score](https://www.vfmc.org.au/FiresideFiddlers/SakuraAsSungNoFlatsSharps.pdf)

## Expanded named repertoire and provenance (December 2026)

The expansion adds 80 named accompaniment banks and 17 original dromos studies,
bringing the shared repertoire from 114 to 211 banks. The Ayrılıq correction
adds an explicitly labelled 12-TET comparison, making 212 banks. The named banks include
explicitly labelled notation variants; they are not 80
newly transcribed complete melodies. Every bank has five editable voicings
created for Tihulu Instrument. No lyrics, tablature or complete score charts are
embedded by this expansion. The existing score-data license above continues to
apply to score-derived musical material, including the Ayrılıq pitch-class
extraction. Source scores retain their own rights and are linked for study.

The stored `bpm` is always **quarter notes per minute**. `tempoKind: "score"`
follows a printed mark or documented score; `"recording"` refers to a particular
recording; `"arrangement"` is an explicit practice setting. Imported material
can use `"source"` only for an explicitly stated BPM: it does not assert an
original recording tempo. Traditional songs can have multiple rhythmic and
tempo interpretations; an unspecified original BPM is not invented.

### Ah Bir Ataş Ver: two documented notation variants

The main `ah-bir-atas-ver` entry follows **TRT 63 / İzmir**, identified as
**Nihavent, G, 9/4** in Table 4 of the MEB journal analysis (2024), printed p.803.
The [printed TRT 63 score](https://www.repertukul.com/AH-BIR-ATES-VER-SIGARAMI-YAKAYIM-63)
supplies the separate **quarter = 54** marking for this 9/4 version.
The voicings use the existing theoretical 53-EDO Nihavend model with the lower
leading tone; they are not a measurement of a particular singer.

[Academic source and table](https://dergipark.org.tr/tr/download/article-file/2839856#page=11)

The separate `ah-bir-atas-ver-score-10-4` entry follows the immutable SymbTr
transcription, whose header states **Ağır Aksaksemâî, 10/4, quarter = 54**. That
54 value remains attached to its notation variant. It is not presented as the
original tempo or meter of every rendition of the 9/4 folk song.

[10/4 source header](https://github.com/MTG/SymbTr/blob/246bbe362ef17cf9d200b5296e06473f29768be3/mu2/nihavent--turku--agir_aksaksemai--bir_ates_ver--.mu2)

### Ayrılıq: score-tuned default and an explicit 12-TET comparison

Fəthi Məhbub's *Əli Səliminin mahnı yaradıcılığı*, **Konservatoriya 2016/2**,
identifies Əli Səlimi's **Ayrılıq** as **Bayatı-Şiraz**, in **3/4**. That is the
main preset's composer and makam identity. It is not relabelled Arabic Bayati,
Persian Shur or Turkish Bûselik by a spelling match.

[Conservatory analysis](https://konservatoriya.az/?p=1592)

Hajibeyov's *Principles of Azerbaijani Folk Music*, example 161, provides a
written theoretical comparison around C: lower **G–A–B–C**, then upper
**D–E♭–F–G–A♭**. `az.bayati-shiraz` folds those pitch classes to
**0, 2, 3, 5, 7, 8, 9, 11 semitones** from the tonic. The two sixths and lower
leading tone are contextual and register-dependent; this is not an eight-note
ascending mugham prescription. The `ayriliq-bayati-shiraz-12tet` comparison uses a shared subset,
transposed to A. This **12-TET theoretical comparison is not measured
Azerbaijani intonation**.

[Hajibeyov text and example 161](https://musbook.musigi-dunya.az/en/line_sm_sekst.html)

The default `ayriliq` and compatible `ayriliq-buselik-score53` banks preserve the Koma53 pitch collection in
SymbTr's Turkish **Fikrimden Geceler Yatabilmirem** transcription, whose header
labels it Bûselik. Normalized to A (`Koma53 = 305`), its positions are
**0, 9, 13, 17, 22, 31, 35, 44, 48** in 53-EDO, including contextual C-sharp and
both G and G-sharp. It does not assert that Azerbaijani performers use this
Turkish grid. The transcription mislabels the composer anonymous; the catalog
uses the conservatory's explicit Əli Səlimi attribution. All three banks use the
transcription's **quarter = 132** as a labelled score reference. The 12-TET
comparison has a separate `tempoSource` link to keep this provenance explicit.

`ARANAĞME` labels the opening instrumental section. The same file continues
with vocal sections, the refrain and later `SAZ` passages; it is not an
instrumental-only score. C-sharp with four komas appears in instrumental
material, while the four-koma G-sharp occurs in both vocal and instrumental
material. Natural C and G remain available too. The five accompaniment pads
are Tihulu arrangements; the source itself contains a melody, not chord symbols.

With A fixed at zero offset, the numerical source gives:

| Note | Koma above A | Offset from the nearest 12-TET note (cents) |
| --- | ---: | ---: |
| A | 0 | 0.000000 |
| B | 9 | +3.773585 |
| C | 13 | -5.660377 |
| C-sharp (4 komas) | 17 | -15.094340 |
| D | 22 | -1.886792 |
| E | 31 | +1.886792 |
| F | 35 | -7.547170 |
| G | 44 | -3.773585 |
| G-sharp (4 komas) | 48 | -13.207547 |

These are source coordinates interpreted in 53 equal divisions, not measured
performance intonation. The MusicXML conversion uses an ordinary semitone
`alter` for a four-koma sharp, so the exact tuning is taken from the pinned
TXT's numeric `Koma53` column, not inferred from MusicXML sharps.

[Pitch columns](https://github.com/MTG/SymbTr/blob/246bbe362ef17cf9d200b5296e06473f29768be3/txt/buselik--turku--semai--fikrimden_geceler--.txt)
· [Tempo header](https://github.com/MTG/SymbTr/blob/246bbe362ef17cf9d200b5296e06473f29768be3/mu2/buselik--turku--semai--fikrimden_geceler--.mu2)

### Additional Turkish / Anatolian score references

All rows below use SymbTr revision
`246bbe362ef17cf9d200b5296e06473f29768be3`. Their entry links point to the exact
`.mu2` header used for the title, makam, usûl and metronome mark. In a code-52
metronome row, quarter BPM is `rate × 4 × numerator / denominator`; eighth = 150
becomes quarter = 75. Folk-song source/collector names are not automatically
promoted to composers. Original response banks use the existing sourced
53-EDO makam models with individual signed cents. They do not encode every
modulation or the full melodic seyir.

The anomalous **Nasıl Geçti Habersiz** header states quarter = 1150. That source
was excluded instead of silently correcting it to a guessed 150. Ambiguous
source title/composer data were also not promoted into new claims.

| Preset | Written metronome mark | Quarter BPM |
| --- | --- | --- |
| Ah Bir Ataş Ver · 10/4 score variant | quarter = 54 | 54 |
| Bir Demet Yasemen | eighth = 150 | 75 |
| Bir İhtimal Daha Var | eighth = 144 | 72 |
| Şarkılar Seni Söyler | eighth = 144 | 72 |
| Unutturamaz Seni Hiçbir Şey | eighth = 156 | 78 |
| Bekledim de Gelmedin | quarter = 132 | 132 |
| Hatırla Ey Peri | quarter = 162 | 162 |
| Anla Artık Anla Beni | quarter = 138 | 138 |
| Koklasam Saçlarını | eighth = 132 | 66 |
| Ben Gamlı Hazan Sense Bahar | eighth = 132 | 66 |
| Bir Bahar Akşamı | eighth = 156 | 78 |
| Gönül Penceresinden | quarter = 72 | 72 |
| Kırmızı Gülün Alı Var | quarter = 78 | 78 |
| Gemilerde Talim Var | eighth = 138 | 69 |
| Çayeli'nden Öteye | eighth = 240 | 120 |
| Erkilet Güzeli | quarter = 78 | 78 |
| Zülüf Dökülmüş Yüze | eighth = 96 | 48 |
| Akşam Oldu Hüzünlendim | eighth = 120 | 60 |
| Her Mevsim İçimden Gelir Geçersin | eighth = 132 | 66 |
| Bu Akşam Gün Batarken Gel | eighth = 240 | 120 |
| Kızılcıklar Oldu mu | eighth = 222 | 111 |
| Kadifeden Kesesi | quarter = 87 | 87 |
| Uzun İnce Bir Yoldayım | quarter = 72 | 72 |
| Drama Köprüsü | eighth = 168 | 84 |
| Evreşe Yolları | eighth = 180 | 90 |
| Adana'nın Yolları Taşlık | quarter = 72 | 72 |
| Beni Kör Kuyularda | quarter = 66 | 66 |
| Geçti Ömrün Nevbaharı | eighth = 120 | 60 |
| Hicrân Oku Sînem Deler | eighth = 132 | 66 |
| Bursa'nın Ufak Tefek Taşları | eighth = 180 | 90 |
| Yüksek Yüksek Tepelere | eighth = 216 | 108 |
| Çoban Kızı | eighth = 216 | 108 |
| Sarı Gelin · Erzurum Çarşı Pazar | eighth = 162 | 81 |
| Dere Geliyor Dere | eighth = 284 | 142 |
| Havada Bulut Yok | eighth = 180 | 90 |
| Hey Onbeşli Onbeşli | quarter = 78 | 78 |
| Keklik Dağlarda Şağılar | quarter = 84 | 84 |

### Greek / Bouzouki repertoire and dromoi

George Grifsas, *Athens to Adelaide 1950–2015* (University of Adelaide, 2016),
Table 1 (printed p.10), supplies the **17 named fixed-fret bouzouki reference
collections**. Appendix 1, p.44 identifies the dromoi used for Recital One;
pp.18–19 document the songs, attribution and dance meters. The twelve named
banks follow that recital's modal assignments, transposed to their stated
studio roots. The seventeen studies are original short response exercises.
Grifsas discusses why fixed-fret bouzouki adaptations cannot reproduce all
microtones of traditional violin, clarinet or vocal practice (p.23).

[Thesis and source tables](https://digital.library.adelaide.edu.au/server/api/core/bitstreams/2e7916b5-e538-495d-82ae-a9a7cd74215a/content)

The new `gr.*` IDs retain this source's terminology, including separate ascending
and descending Rast references. These 12-TET values do not replace the Turkish
53-EDO or Eastern Rome 72-EDO scales. No original recording BPM was verified for
these recital examples: **90 BPM is labelled Practice tempo** for every new
Greek bank. The five voicings per song are original responses, not copies of
the thesis's complete arrangements.

### Georgian examples and the limits of Western notation

Frank Scherbaum's *Yet another Georgian song collection* (University of Potsdam,
2024) provides the named source scores and printed tempo marks below. Original
response banks are placed within each cited score's diatonic pitch collection.
The root identifies that keyboard pitch reference, not a claim that the song
has Western major-key harmonic syntax. **`ge.score-diatonic` is explicitly an
approximation for comparing Western notation**. The source explains that
12-TET fails to capture Georgian vocal tuning and singers' adaptive pure
intervals. The app does not invent a universal Georgian cents table. The linked
harmonygrams and performances provide the cultural and intonation context.

[Collection and research explanation](https://www.uni-potsdam.de/en/soundscapelab/computational-ethnomusicology/from-western-scores-to-harmonygrams)
· [Referenced score pages](https://www.uni-potsdam.de/fileadmin/projects/soundscapelab/Harmonygrams/__OUT__Scores-Merge.pdf)

| Named example | Source page | Printed quarter BPM | Keyboard collection |
| --- | --- | --- | --- |
| Alilo · Imereti | 2 | 80 | F diatonic |
| Erekles Mravalzhamier | 14 | 80 | C diatonic |
| Iavnana · Kakheti | 20 | 80 | C diatonic |
| Lile · Svaneti | 28 | 60 | C diatonic |
| Shen Khar Venakhi / Shen Xar Venaxi | 39 | 60 | G diatonic |
| Tsmindao Ghmerto | 42 | 80 | C diatonic |

Scherbaum makes his source material available under CC BY-NC-SA 4.0 and notes
limits in transcription accuracy. This expansion links the originals and
records factual metadata; it does not redistribute score images, full
harmonygrams or song texts.

### Display names and compatibility

The catalog groups now display **Turkish / Anatolian** and **Eastern Rome**.
Existing `tr.*` and `byz.*` identifiers, saved preset IDs and tuning aliases
remain stable. Scholarly work titles and historical citations retain their
source wording. New groups are Greek / Bouzouki, Azerbaijan and Georgia.

### Additional jazz standards and pop songs

The further 22 named banks comprise **12 jazz standards and 10 pop songs**.
They use original keyboard voicings drawn from the harmonic vocabulary
identified by the linked teacher, publisher or score. They contain no copied
lyrics, tab, melody, ordered full chord chart or source fingering. Five pads
are a limited, editable palette; the source lesson remains the reference for
the complete work. An added inversion is an original playing option, not a
claim that the source recording contains that exact voicing.

The **12 jazz standards use 90 quarter notes per minute, labelled Practice
tempo**. Jazz standards may be played in multiple keys and at many tempos;
the table names the keyboard reference or teaching transposition used here.
The **10 new pop presets use the identified recording tempos in the table
below**, with an independent `tempoSource` link alongside the harmonic lesson.
No recording BPM is inferred from a title, meter, key or chord list. The
existing recording references remain intact, including Zombie at 83 BPM.
The selected melodic scale is a reference for the keyboard; secondary
dominants and borrowed chords retain their explicit concert pitches.

| Jazz standard | Composer | Keyboard reference | Work / harmony source |
| --- | --- | --- | --- |
| Autumn Leaves / Les Feuilles mortes | Joseph Kosma | G minor | [Learn Jazz Standards analysis](https://www.learnjazzstandards.com/blog/autumn-leaves-chords/) |
| Blue Bossa | Kenny Dorham | C minor | [Learn Jazz Standards](https://www.learnjazzstandards.com/jazz-standards/jazz-originals/blue-bossa/) |
| Fly Me to the Moon / In Other Words | Bart Howard | C major | [Learn Jazz Standards analysis](https://www.learnjazzstandards.com/blog/fly-me-to-the-moon-chords/) |
| All the Things You Are | Jerome Kern | A-flat major | [Concert-pitch reference chart](https://cdn.learnjazzstandards.com/wp-content/uploads/2015/11/All-The-Things-You-Are.pdf) |
| Summertime | George Gershwin | A minor teaching key | [Learn Jazz Standards analysis](https://www.learnjazzstandards.com/blog/summertime-chords/) |
| Take Five | Paul Desmond | E-flat minor; 5/4 | [Reference score](https://www.keymusiclessons.com/uploads/5/0/1/7/5017516/take_five.pdf) |
| All of Me | Gerald Marks / Seymour Simons | C major teaching transposition | [Concert-pitch teaching chart](https://www.learnjazzstandards.com/wp-content/uploads/chord_charts/All_Of_Me_C_Instruments.pdf) |
| Blue Monk | Thelonious Monk | B-flat blues | [Learn Jazz Standards](https://www.learnjazzstandards.com/jazz-standards/blue-monk/) |
| Satin Doll | Duke Ellington / Billy Strayhorn | C major | [Learn Jazz Standards](https://www.learnjazzstandards.com/jazz-standards/satin-doll/) |
| Misty | Erroll Garner | E-flat major | [Learn Jazz Standards](https://www.learnjazzstandards.com/jazz-standards/misty/) |
| Georgia on My Mind | Hoagy Carmichael | F major | [Concert-pitch teaching chart](https://cdn.learnjazzstandards.com/wp-content/uploads/chord_charts/Georgia_On_My_Mind_C_Instruments.pdf) |
| On Green Dolphin Street | Bronisław Kaper | C major reference | [Learn Jazz Standards](https://www.learnjazzstandards.com/jazz-standards/on-green-dolphin-street/) |

| Pop song | Artist | Keyboard reference / meter | Work / harmony source |
| --- | --- | --- | --- |
| Gülpembe | Barış Manço | E minor; 4/4 | [Musa Çetiner's lesson, based on the 1981 recording](https://www.gitaregitim.net/gulpembe-nota-tab/) · [Chord vocabulary](https://akor.gitaregitim.net/gulpembe-akor/) |
| Dönence | Barış Manço | E Phrygian reference; 4/4 | [Musa Çetiner's notation](https://www.gitaregitim.net/wp-content/uploads/2020/12/Donence_nota.pdf) |
| Ele Güne Karşı Yapayalnız | MFÖ | E minor; 9/8 | [Musa Çetiner's lesson](https://www.gitaregitim.net/ele-gune-karsi-yapayalniz-nota-tab/) · [9/8 notation](https://www.gitaregitim.net/wp-content/uploads/2019/04/Ele_Gune_Karsi_Yapayalniz_nota.pdf) · [Chord vocabulary](https://akor.gitaregitim.net/ele-gune-karsi-akor/) |
| Gülümse | Sezen Aksu; music by Arto Tunçboyacıyan | G minor; 4/4 | [Musa Çetiner's recording-key explanation](https://www.gitaregitim.net/sezen-aksu-gulumse-gitar-tab/) · [Teaching notation in A minor](https://www.gitaregitim.net/wp-content/uploads/2024/07/Gulumse_nota.pdf) |
| Bir Derdim Var | mor ve ötesi | B minor; 4/4 | [Musa Çetiner's notation](https://www.gitaregitim.net/wp-content/uploads/2020/04/Bir_Derdim_Var_nota.pdf) |
| Wonderwall | Oasis | Sounding F-sharp minor; 4/4 | [Fender Play chord vocabulary](https://www.fender.com/play/lessons/wonderwall-intro-verse) · [Guitar Social Club's capo-2 reference](https://guitarsocialclub.com/en/blog/songs/guitar-songs-with-capo/) |
| Nothing Else Matters | Metallica | E minor; 6/8 | [Justin Sandercoe's chord lesson](https://www.justinguitar.com/songs/metallica-nothing-else-matters-2-3-chords-tabs-guitar-lesson-bs-8212) · [Six-note fingerstyle introduction](https://www.justinguitar.com/songs/metallica-nothing-else-matters-1-3-chords-tabs-guitar-lesson-bs-821) |
| Let It Be | The Beatles | C major; 4/4 | [Justin Sandercoe's lesson](https://www.justinguitar.com/songs/the-beatles-let-it-be-chords-tabs-guitar-lesson-bs-910) |
| Everybody Hurts | R.E.M. | D major; 6/8 | [Justin Sandercoe's lesson](https://www.justinguitar.com/songs/r-e-m-everybody-hurts-chords-tabs-guitar-lesson-bs-920) |
| Yellow | Coldplay | Sounding B major; 4/4 | [Justin Sandercoe's tuning and chord explanation](https://www.justinguitar.com/songs/coldplay-yellow-chords-tabs-guitar-lesson-sb-124) |

#### Recording tempo references for the ten new pop presets

The values are fixed **quarter-note BPM** references for the stated recordings
or digital issues. They do not promise a sample-accurate tempo map through a
performance, and a live rendition or another mix may differ. The app preserves
the notation source's meter independently of automated beat-detection labels.

| Preset | Loaded BPM | Recording / issue identified by the source | Tempo source |
| --- | ---: | --- | --- |
| Gülpembe | 79 | Barış Manço, *Sözüm Meclisten Dışarı*, 4:48; the database catalogues this issue as 1991 | [GetSongBPM](https://getsongbpm.com/song/guelpembe/PZJkEn) |
| Dönence | 115 | Barış Manço, long studio version, 6:51 | [SongBPM's specific 6:51 entry](https://songbpm.com/%40baris-manco/donence-oyk79) |
| Ele Güne Karşı | 148 | MFÖ, *Ele Güne Karşı Yapayalnız*, 3:09; 2013 digital issue of the original album | [Tunebat](https://tunebat.com/Info/Ele-G-ne-Kar-MF-/3Sy3MuMeVhCd2QwDwy0W6Q) |
| Gülümse | 97 | Sezen Aksu, *Gülümse* (1991), 5:04 | [Tunebat](https://tunebat.com/Info/G-l-mse-Sezen-Aksu/46G2MhMAjdgds5K7iaQtQJ) |
| Bir Derdim Var | 119 | mor ve ötesi, *Dünya Yalan Söylüyor* (2004), 3:24 | [Tunebat](https://tunebat.com/Info/Bir-Derdim-Var-mor-ve-tesi/5oecOcmSEHs7MZiB0NPbFu) |
| Wonderwall | 87 | Oasis, *(What's the Story) Morning Glory?* (1995) | [GetSongBPM](https://getsongbpm.com/song/wonderwall/Jqn3VJ) |
| Nothing Else Matters | 71 | Metallica, *Metallica* (1991), 6:26 | [Klangio's recording analysis](https://songs.klang.io/en/s/Metallica/Nothing%20Else%20Matters/tAGnKpE4NCI) |
| Let It Be | 72 | The Beatles, *Let It Be* (1970), 4:03 album version | [GetSongBPM](https://getsongbpm.com/song/let-it-be/mwB9mO) |
| Everybody Hurts | 94 | R.E.M., *Automatic for the People* (1992), 5:20 | [GetSongBPM](https://getsongbpm.com/song/everybody-hurts/Nkvov) |
| Yellow | 87 | Coldplay, *Parachutes* (2000), original drum part transcribed by Brandon Toews | [Drumeo's recording transcription, printed quarter = 87](https://drumeoblog.s3.amazonaws.com/beat/wp-content/uploads/2021/11/08134404/7.-Yellow.pdf) |

**Beat unit and version checks:** the 142 count sometimes published for
Nothing Else Matters is the doubled count; the 71 quarter-note setting follows
the named recording analysis and [SongBPM's explicitly offered half-time
count](https://songbpm.com/%40metallica/nothing-else-matters). Yellow's printed
quarter-note mark is 87, rather than an automated doubled reading near 173.
Everybody Hurts keeps the lesson's 6/8 notation with 94 quarter notes per
minute; the original drum transcription's dotted-quarter mark of about 63 is
consistent with this pulse. [Drumeo / Jon Foster reference](https://d1923uyy6spedc.cloudfront.net/rem-everybody-hurts-1665646945.pdf)
Ele Güne Karşı keeps the teacher's 9/8 notation rather than an automated 3/4
classification; its recording's published quarter-note pulse is 148.

Dönence explicitly selects the long 6:51 recording entry at 115 BPM. The
generic [shorter 6:11 entry](https://songbpm.com/%40baris-manco/donence) gives
109 BPM and is not the selected version. The long version is also listed at
115 for the [6:50 V1 recording](https://trackify.am/track/2GwvHSFDFJLr5r3VvAXuhc/tempo);
the [original album's publisher-supplied listing](https://www.qobuz.com/de-de/album/sozum-meclisten-dsar-baris-manco/sucpvfpux5yib)
identifies Dönence at 6:50. Gülpembe's 1991 database issue date is not a claim
that the song first appeared then; the harmonic source identifies the 1981
recording. Let It Be selects the 4:03 album version rather than the shorter
single entry.

For **Gülümse**, the source's A-minor teaching notation is shifted down two
semitones to the G-minor recording key explicitly stated by its author. For
**Wonderwall**, the capo-2 shapes are converted up two semitones to sounding
pitch: the suspensions, seventh and added ninth are preserved. **Yellow** uses
keyboard notes for the lesson's B-major open-string colours rather than
imitating guitar tuning with a global pitch offset. **Dönence** uses an
E-Phrygian keyboard reference for the cited E-minor/F-major colour; this is not
a claim of a traditional Turkish makam or a measured microtonal performance.
