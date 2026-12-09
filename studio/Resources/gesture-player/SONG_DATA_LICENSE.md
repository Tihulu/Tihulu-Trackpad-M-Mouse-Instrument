# Song data attribution

The musical note data in `kimseye-score.mjs` and the song-specific arrangement
data in `kimseye-arrangement.mjs` are distributed under the Creative Commons
Attribution-NonCommercial-ShareAlike 4.0 International license.

The reusable player, tuning editor and performance controls follow the
repository's downstream AGPL-3.0-only licensing policy. Original upstream
material retains its applicable MIT notice.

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
