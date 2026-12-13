# World tuning reference audit

Audited on 2026-12-05. The scope covers all 74 existing World records, six added Nihavend references, native per-note pitch application, and the camera catalog generated from the same Swift source.

## Result and evidence boundary

The 74 existing numeric recipes were checked against the selected tables, raw data rows and mathematical definitions listed below, with their finite or periodic treatment recorded explicitly. Existing presets retain their original numeric pitches. The changes expand the Nihavend vocabulary, separate 53-EDO from exact AEU ratios, and describe each source's evidence more precisely.

The catalog now contains 101 World records and the camera catalog contains 134 entries including classical and jazz scales. Eight references remain finite. The other 126 camera entries repeat at the octave. All degrees, including every degree of 128-EDO, are covered by independent reference fixtures and per-voice routing tests.

The checks establish numeric transcription and model implementation for the selected references. Performance interpretation also depends on melodic direction, tonal hierarchy, attraction, ornamentation and the intonation of a particular performer or ensemble. Those aspects require evidence beyond a fixed pitch collection. Approximate, theoretical, source-specific and mathematical records keep distinct labels.

## Furkan's Ney

`tr.furkans-ney` is a custom, theoretical Kız ney fingering collection. It uses 53-EDO positions `0,9,13,17,22,26,31,44` and repeats at the octave. With A4 (MIDI 69) as the root, the nearest piano keys are A, B, C, C♯, D, E♭, E and G. The preset leaves the player's root and concert pitch settings intact.

## Nihavend reference forms

The original `tr.nihavend` recipe is the seven-degree upper-Kurdi reference in Panteli's Table 2.3. It remains at `[0,9,13,22,31,35,44]` in 53-EDO steps. Its label now identifies that form. TDV describes both upper Kurdi and upper Hicaz, plus the Irak leading tone. The upper Hicaz variant changes both the sixth and seventh degrees of the upper-Kurdi collection. [N]

AEU's published ratio system and 53-EDO are separate choices. A 53-EDO step is exactly `1200/53` cents. The AEU references below calculate cents from their stated frequency ratios and retain the small numerical differences from 53-EDO. A 5-limit just-major or just-minor chord uses its own ratio recipe and remains a separate tuning choice. [Y]

| Added ID | Reference | Root-relative recipe |
| --- | --- | --- |
| `tr.nihavend-yeden53` | Upper Kurdi plus octave-equivalent Irak | 53-EDO steps `0,9,13,22,31,35,44,48` |
| `tr.nihavend-hicaz53` | Upper Hicaz | 53-EDO steps `0,9,13,22,31,36,48` |
| `tr.nihavend-aeu-yeden` | AEU ratios, upper Kurdi plus Irak | `1,9/8,32/27,4/3,3/2,128/81,16/9,4096/2187` |
| `tr.nihavend-aeu-hicaz` | AEU ratios, upper Hicaz | `1,9/8,32/27,4/3,3/2,6561/4096,4096/2187` |
| `tr.nihavend-song53` | The pitch classes in the SymbTr score of *Kimseye Etmem Sikayet* | 53-EDO steps `0,9,13,22,26,31,35,39,44,48` |
| `tr.nihavend-song-aeu` | The same score spellings mapped to AEU ratios | `1,9/8,32/27,4/3,1024/729,3/2,128/81,32768/19683,16/9,4096/2187` |

The eight-degree reference makes contextual alternatives available for selection according to the melodic phrase. The song collection documents the written pitch vocabulary of that particular piece. The presets remain transposable. Select G as the tonic for the written note names.

### Song pitch audit

The SymbTr text has 425 pitched events. Its `Koma53` and `KomaAE` columns contain matching integer coordinates on every row. Written G4 is 296 in these columns. Subtracting that reference and reducing by 53 gives the ten pitch classes below. Exact AEU frequencies use the separate ratio calculation described above. [S]

| Written pitch | 53-EDO step from G | Offset from the corresponding 12-TET key, cents | AEU ratio from G | AEU offset, cents |
| --- | ---: | ---: | ---: | ---: |
| G | 0 | 0.000000 | 1/1 | 0.000000 |
| A | 9 | +3.773585 | 9/8 | +3.910002 |
| B, five-comma flat | 13 | -5.660377 from B-flat | 32/27 | -5.865003 from B-flat |
| C | 22 | -1.886792 | 4/3 | -1.955001 |
| C, four-comma sharp | 26 | -11.320755 from C-sharp | 1024/729 | -11.730005 from C-sharp |
| D | 31 | +1.886792 | 3/2 | +1.955001 |
| E, five-comma flat | 35 | -7.547170 from E-flat | 128/81 | -7.820003 from E-flat |
| E, one-comma flat | 39 | -16.981132 from E | 32768/19683 | -17.595008 from E |
| F | 44 | -3.773585 | 16/9 | -3.910002 |
| F, four-comma sharp | 48 | -13.207547 from F-sharp | 4096/2187 | -13.685006 from F-sharp |

The supplied starting proposal's F-sharp `+9.433962` cents is step 49. The score uses step 48, exactly one 53-EDO step lower. The first seven supplied degrees match the upper-Kurdi reference. The piece additionally uses C four-comma sharp and E one-comma flat.

Two MusicXML conversion details require the text pitch columns. The B5 grace lacks an `<alter>` although its text row is `Si5b5 / B5b5`. The six E one-comma-flat events are encoded as `quarter-flat / alter=-0.5`. Their text coordinates resolve to -16.981132 cents from E in the selected 53-EDO model. The verified text pitch spelling supplies that quantitative tuning.

The verified SymbTr revision is `246bbe362ef17cf9d200b5296e06473f29768be3`. The source text SHA-256 is `fa4f809bcfcb7af91b24198bd52b1f698af0932b046d208e89c39ed3451672d2`. This audit records pitch facts and links to the full transcription. The SymbTr collection identifies its separate CC BY-NC-SA 4.0 license. [S]

## Existing-record audit

### Turkish / Ottoman: 17 existing records

The base step positions transcribe selected interval sequences in Panteli Table 2.3. The two lowered-second Ussak records are illustrative edits of that reference, with their adjustment stated explicitly. Saba preserves the finite excerpt. The source's Mahur and Huzzam rows remain outside the library pending further cross-source review. [P]

| ID | 53-EDO positions | Classification |
| --- | --- | --- |
| `tr.rast` | `0,9,17,22,31,40,48` | Theoretical grid reference |
| `tr.ussak` | `0,8,13,22,31,35,44` | Theoretical grid reference |
| `tr.ussak-lower1` | `0,7,13,22,31,35,44` | Illustrative second-degree adjustment |
| `tr.ussak-lower2` | `0,6,13,22,31,35,44` | Illustrative second-degree adjustment |
| `tr.huseyni` | `0,8,13,22,31,39,44` | Theoretical grid reference |
| `tr.buselik` | `0,9,13,22,31,35,44` | Theoretical grid reference |
| `tr.nihavend` | `0,9,13,22,31,35,44` | Upper Kurdi reference |
| `tr.hicaz-a` | `0,5,17,22,31,35,44` | One source variant |
| `tr.hicaz-b` | `0,5,17,22,31,39,44` | Alternate source variant |
| `tr.hicazkar` | `0,5,17,22,31,36,48` | Distinct modal identity |
| `tr.sedaraban` | `0,5,17,22,31,36,48` | Distinct modal identity |
| `tr.suzidil` | `0,5,18,22,31,36,48` | Theoretical grid reference |
| `tr.suzinak` | `0,9,17,22,31,36,48` | Theoretical grid reference |
| `tr.segah-a` | `0,5,14,22,31,36,45` | One source variant |
| `tr.segah-b` | `0,5,14,22,31,36,49` | Alternate source variant |
| `tr.kurdilihicazkar` | `0,4,13,22,31,35,44` | Theoretical grid reference |
| `tr.saba` | `0,8,13,18,31,35,44,49` | Finite source excerpt |

### Persian: seven research prototypes

These cents reproduce Abdoli Table 1 with an explicit zero and the repeated octave endpoint omitted. They are classification prototypes associated with the paper's stated sources. A particular gusheh or radif performance requires additional contextual evidence. The named modal identities remain distinct when their numeric prototypes coincide. [A]

| ID | Cents from the reference |
| --- | --- |
| `ir.shur` | `0,149,300,500,702,783,985` |
| `ir.nava` | `0,149,300,500,702,783,985` |
| `ir.segah` | `0,198,352,495,707,826,1013` |
| `ir.chahargah` | `0,134,397,497,634,888,994` |
| `ir.homayun` | `0,100,398,502,715,800,990` |
| `ir.mahur` | `0,208,397,497,702,891,994` |
| `ir.rast-panjgah` | `0,208,397,497,702,891,994` |

### Arabic: 14 idealized references

The ajnas and alternate upper forms were checked against MaqamWorld. These numbers encode explicit 24-EDO idealizations. Measured neutral thirds, second degrees and local performance intonation require performance-specific data. Jins Saba is labelled a four-note excerpt because the source describes an ambiguous jins size and multiple ghammaz possibilities. [M]

| ID | Cents from the reference | Scope |
| --- | --- | --- |
| `ar.rast` | `0,200,350,500,700,900,1050` | Upper Rast |
| `ar.bayati` | `0,150,300,500,700,800,1000` | Upper Nahawand |
| `ar.hijaz` | `0,100,400,500,700,800,1000` | Upper Nahawand |
| `ar.kurd` | `0,100,300,500,700,800,1000` | Kurd with Nahawand on fourth |
| `ar.nahawand` | `0,200,300,500,700,800,1100` | Upper Hijaz |
| `ar.ajam` | `0,200,400,500,700,900,1100` | Major-like upper Ajam |
| `ar.bayati-shuri` | `0,150,300,500,600,900,1000` | Hijaz on fourth |
| `ar.suznak` | `0,200,350,500,700,800,1100` | Hijaz on fifth |
| `ar.nikriz` | `0,200,300,600,700,900,1000` | Nahawand on fifth |
| `ar.nahawand-kurd` | `0,200,300,500,700,800,1000` | Alternate upper Kurd |
| `ar.rast-nahawand` | `0,200,350,500,700,900,1000` | Alternate upper Nahawand |
| `ar.huzam` | `0,150,350,450,750,850,1050` | Relative to the Sikah tonic |
| `ar.jins-sikah` | `0,150,350` | Finite trichord |
| `ar.jins-saba` | `0,150,300,400` | Finite four-note excerpt |

### Byzantine: eight 72-part references

The recipes retain the chosen chant-category models in Panteli Table 2.2. The fourth and grave entries keep their category qualifications. They provide fixed reference pitches. Modeling melodic attraction would require additional rules and evidence. [P]

| ID | 72-EDO positions |
| --- | --- |
| `byz.first` | `0,10,18,30,42,52,60` |
| `byz.first-plagal` | `0,10,18,30,42,52,60` |
| `byz.second` | `0,8,22,30,42,50,64` |
| `byz.second-plagal` | `0,6,26,30,42,48,68` |
| `byz.third` | `0,12,24,30,42,54,66` |
| `byz.grave` | `0,8,20,30,42,50,66` |
| `byz.fourth` | `0,8,20,32,42,50,62` |
| `byz.fourth-plagal` | `0,12,22,30,42,54,64` |

### Eight documented collections and the Thai model

All eight DaMuSc records were compared with the raw `measured_scales.csv` interval rows. Cumulative values below retain the original span. The three rows whose supplied intervals close at 1200 cents use octave repetition. The first stored pitch serves as the API reference. DaMuSc identifies tonic index 2 for the koto row, which remains documented separately from that API reference. [D]

The verified CSV revision is [`c5efe878075d872ca59437d9853cde7642f5ea7f`](https://github.com/jomimc/DaMuSc/blob/c5efe878075d872ca59437d9853cde7642f5ea7f/Data/measured_scales.csv). Its SHA-256 is `b697a951f603283eb876a72efda308380c96a8be33cb738bfd79a053b3f4f755`.

| ID / DaMuSc record | Cumulative cents | Treatment |
| --- | --- | --- |
| `asia.slendro-m0001` / M0001 | `0,263,486,739,975,1200` | Periodic secondary-source instrument, unspecified original instrument |
| `asia.pelog-m0002` / M0002 | `0,167,412,537,683,935,1100,1200` | Periodic secondary-source instrument, unspecified original instrument |
| `asia.koto-m0420` / M0420 | `0,683,868,1020,1366,1473,1883` | Finite historical instrument measurement |
| `asia.korea-m0240` / M0240 | `0,141,458,705,881,1208` | Finite recording-derived distribution |
| `americas.peru-m0153` / M0153 | `0,235,465,525,765,930,1215` | Finite secondary-source vocal collection |
| `africa.likembe-m0196` / M0196 | `0,149,361,538,674,851,1200` | Periodic instrument measurement with source-averaged matching lamellae |
| `americas.bolivia-m0045` / M0045 | `0,326,742,1046,1382,1739,2108,2394` | Finite secondary-source panpipe span |
| `americas.brazil-m0154` / M0154 | `0,180,350,590,810,1000,1120,1300` | Finite secondary-source flute data with original 1300-cent endpoint |

Slendro and Pelog use the label *documented reference*. DaMuSc marks their provenance as secondary and the original instrument as unspecified. The Brazilian raw interval row totals 1300 cents, while its narrative comment mentions 1200 cents. The preset retains the raw 1300-cent endpoint.

`asia.thai-7` remains the explicitly idealized formula `1200*n/7`, for `n=0...6`. Rahn's analysis of ensembles supports keeping this model separate from measured Thai tunings. [T]

### Mathematical and historical recipes: 19 records

These recipes were recalculated from their mathematical definitions. Historical spellings and cultural uses depend on the selected fifth chain and musical context. [H]

| IDs | Definition |
| --- | --- |
| `eu.pythagorean` | Twelve positions from fifth exponents -5 through +6, fifth ratio 3/2, reduced into one octave |
| `eu.meantone-quarter` | Same chain with fifth `1200*log2(3/2) - 1200*log2(81/80)/4` cents |
| `eu.meantone-third` | Same chain with one third of the syntonic comma removed from each fifth |
| `eu.ji-major` | Explicit 5-limit ratios `1,9/8,5/4,4/3,3/2,5/3,15/8` |
| `edo.5`, `edo.7`, `edo.12`, `edo.17`, `edo.19` | Exactly `1200*n/N` cents for all `n=0...(N-1)` |
| `edo.22`, `edo.24`, `edo.31`, `edo.36`, `edo.41` | Same equal-octave formula |
| `edo.53`, `edo.60`, `edo.72`, `edo.96`, `edo.128` | Same equal-octave formula |

## Application and camera parity

`WorldTuningLibrary` is the pitch source. `HandStudioScale.nativeCatalog` exports the same cents as fractional semitones, alongside source, scope, finite/periodic flags, and `equalDivisions`. The generated browser module is tested against every native entry. The equal-division count identifies the stored numeric grid. AEU ratio entries leave that field absent.

The native World keyboard maps each owned input to its own anchor and cent value. Applied cent overrides are per key and can differ by octave. `HandStudioKeyboardTuning` exports those resolved pitches and allowed keys, including dense and finite mappings. The existing version-1 JSON handoff remains supported. AEU snapshots carry their cent values with the ratio-reference metadata.

Each internal synth voice uses `440 * 2^((pitchMIDI - 69)/12)`. External microtonal notes receive independent member-channel tuning, preserving each chord voice's own offset. Native MPE performance controls use the master lane separately from member tunings. The camera reserves bend headroom while retaining the intervals between its owned members. Explicit receiver setup remains necessary for external audio.

## Regression coverage and limits

- `WorldTuningReferenceAuditTests` contains source fixtures independent of the catalog, checks all 80 records and their period/model metadata, and tests every degree in separately owned polyphonic native MPE chords. It checks bend, modulation and local sustain without overwriting member tunings.
- `HandStudioCatalogTests` checks every exported catalog degree and metadata field, every paired-camera mapping, and snapshots with finite/dense scales, permissions and nonperiodic per-key edits.
- `test-gesture-world-tuning.mjs` checks all World records through injected synth frequencies and captured independent MIDI members. The complete ten-note song references are also exercised under bend, vibrato and sustain.
- The score-reference fixtures reject the initial F-sharp step 49, a literal 50-cent E-flat conversion, and the dropped B-flat grace accidental.

The fixtures above check source data, engine behavior and MIDI messages. Acoustic acceptance requires testing the selected external plugin, synthesizer, physical controller and performance route. Mac-only compilation and native integration remain separate CI gates.

Refresh the camera data with `UPDATE_HAND_STUDIO_SCALES=1 swift test --filter handStudioCatalogMatchesNativeScales` from `studio/`. Run the same test without that variable to verify parity.

## Sources

[P]: https://mpanteli.github.io/pubs/thesis_2011.pdf
[N]: https://islamansiklopedisi.org.tr/nihavend--musiki
[Y]: https://www.ozanyarman.com/files/Abjad-JIMS-071119.pdf
[A]: https://ismir2011.ismir.net/papers/PS2-18.pdf
[M]: https://www.maqamworld.com/en/maqam.php
[D]: https://github.com/jomimc/DaMuSc
[T]: https://journals.sagepub.com/doi/10.1177/2059204318802505
[H]: https://www.huygens-fokker.org/microtonality/scales.html
[S]: https://github.com/MTG/SymbTr

- **P**: Maria Panteli, *Pitch Patterns of Cypriot Folk Music between Byzantine and Ottoman Influence* (2011), printed Tables 2.2 and 2.3, PDF pages 35 and 38.
- **N**: Ismail Hakki Ozkan, *Nihavend*, TDV (2007), describes the upper forms and Irak leading tone. The Turkish Ministry of Education also describes these forms in [its instructional text, printed page 34](https://kitap.eba.gov.tr/panel/dosyalar/upload/3528/0/U_0_24_03_2025_17_29_31_228.pdf#page=35).
- **Y**: Ozan Yarman (2007), *A Comparative Evaluation of Pitch Notations in Turkish Makam Music*, Tables 6, 10 and 11. The ratios are evaluated directly, without copying rounded printed cents.
- **A**: Sajjad Abdoli, *Iranian Traditional Music Dastgah Classification*, ISMIR 2011, Table 1, printed page 276.
- **M**: Johnny Farraj, MaqamWorld: [Rast](https://www.maqamworld.com/en/maqam/rast.php), [Bayati](https://www.maqamworld.com/en/maqam/bayati.php), [Hijaz](https://www.maqamworld.com/en/maqam/hijaz.php), [Kurd](https://www.maqamworld.com/en/maqam/kurd.php), [Nahawand](https://www.maqamworld.com/en/maqam/nahawand.php), [Ajam](https://www.maqamworld.com/en/maqam/ajam.php), [Bayati Shuri](https://www.maqamworld.com/en/maqam/bayati_shuri.php), [Suznak](https://www.maqamworld.com/en/maqam/suznak.php), [Nikriz](https://www.maqamworld.com/en/maqam/nikriz.php), [Huzam](https://www.maqamworld.com/en/maqam/huzam.php), [Jins Sikah](https://www.maqamworld.com/en/jins/sikah.php), and [Jins Saba](https://www.maqamworld.com/en/jins/saba.php).
- **D**: McBride, Passmore and Tlusty (2023), [DaMuSc paper](https://doi.org/10.1371/journal.pone.0284851) and the raw [measured scales](https://github.com/jomimc/DaMuSc/blob/c5efe878075d872ca59437d9853cde7642f5ea7f/Data/measured_scales.csv), with individual source IDs retained above.
- **T**: Jay Rahn (2019), *Equiheptatonic Tuning in Thai Classical Music: Strict Propriety and Step Sizes*.
- **S**: M. Kemal Karaosmanoglu (2012), SymbTr, and the [individual text score](https://github.com/MTG/SymbTr/blob/246bbe362ef17cf9d200b5296e06473f29768be3/txt/nihavent--sarki--kapali_curcuna--kimseye_etmem--kemani_sarkis_efendi.txt). The separate [MusicXML](https://github.com/MTG/SymbTr/blob/246bbe362ef17cf9d200b5296e06473f29768be3/MusicXML/nihavent--sarki--kapali_curcuna--kimseye_etmem--kemani_sarkis_efendi.xml) was compared for pitch-conversion differences.


## December 2026 repertoire extension

Twenty additional source-labelled records are covered by the same independent
native fixture and generated-camera parity checks:

- Seventeen `gr.*` records transcribe Grifsas (2016), Table 1, p.10, as fixed-fret
  12-TET bouzouki models. Distinct names and ascending/descending Rast forms are
  retained. Turkish makam and Eastern Rome chant models are unchanged.
- `az.bayati-shiraz` folds Hajibeyov example 161 to a contextual pitch-class
  collection. The lower leading tone and alternative sixths are explicitly
  documented; it is a theoretical comparison, not measured mugham tuning.
- `az.ayriliq-symbtr53` preserves Koma53 pitch classes from the immutable Turkish
  transcription of Ayriliq. The separate Bayati-Shiraz identity comes from the
  Azerbaijani conservatory analysis.
- `ge.score-diatonic` is an explicitly approximate 12-TET notation comparison
  for six named Georgian examples. No universal Georgian tuning is inferred.

Full provenance, exact tempo beat-unit conversions, variant handling and musical
limits are recorded in `Resources/gesture-player/SONG_DATA_LICENSE.md`. Group
labels changed to Turkish / Anatolian and Eastern Rome while all existing IDs
remain stable. These additions do not claim new physical-device validation.
