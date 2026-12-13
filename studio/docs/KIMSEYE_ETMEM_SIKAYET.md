# Kimseye Etmem Sikayet song performance

Hand Studio includes a playable Nihavend / Curcuna preset with the full expanded melody, three editable accompaniment styles, independent voice tuning, camera performance, note audition and phrase practice. Under **Song presets → World → Turkish / Anatolian**, select the Nihavend / Curcuna song, open its full score and choose **Play song** to hear the preset through the device synth. The initial setting uses Traditional / Makam accompaniment and the score's 53-EDO reference.

## Repertoire stage

Choose **Repertoire stage** in Basic or Pro. Open **World**, select a country or tradition, then optionally narrow the list by scale or makam. **Jazz → Microtonal jazz** includes tuned jazz studies. Open a piece on the stage to see its source and play its five finger cards with touch, mouse or keyboard. Each card lists the pitches and cent offsets of its own voices. Holding two cards preserves both sources. Release one to leave the other sounding.

The selected bank supplies the finger-to-chord mappings, camera melody tuning and device synth or MIDI output. A second hand can play a melody or send Helpers. Open **Choose repertoire** to change pieces. The stage releases the previous notes and controls, and closes an active camera before bringing up the new piece.

Kimseye includes its full transcribed score, accompaniment styles, section editor and practice controls. Other selections play a short identified practice phrase when one is available, or an original five-bar exercise using each pad in turn. Open **Edit accompaniment** to change a card's octave, notes or individual cents. **Song presets → Save new preset** saves the piece, five edited assignments, tempo, camera role and practice settings in this browser. The existing personal instrument banks and score presets use the same library.

## Score and source decisions

The melody follows the SymbTr TXT transcription maintained by the Music Technology Group at Universitat Pompeu Fabra. The collection credits M. Kemal Karaosmanoglu and contributors. The composition is attributed to Kemani Sarkis Efendi. The pinned source revision is `246bbe362ef17cf9d200b5296e06473f29768be3`. The TXT SHA-256 is `fa4f809bcfcb7af91b24198bd52b1f698af0932b046d208e89c39ed3451672d2`. [Source TXT](https://github.com/MTG/SymbTr/blob/246bbe362ef17cf9d200b5296e06473f29768be3/txt/nihavent--sarki--kapali_curcuna--kimseye_etmem--kemani_sarkis_efendi.txt) · [Collection description](https://compmusic.upf.edu/te/node/140)

The implementation retains 71 complete measures, 425 pitched events, two eighth-note rests, source note identifiers and source pitch spellings. Repeats are expanded in the transcription. The pitch events include three unmeasured grace notes. The default realization borrows 12 ticks from the following note for each grace, equivalent to a thirty-second note at 96 ticks per quarter. The saved preset supports 1 to 24 grace ticks. Every measure boundary and total duration remain exact.

The transcription uses Curcuna 10/8 and quarter-note tempo 102. One measure is 480 ticks. The whole score is 34,080 ticks and lasts approximately 208.824 seconds at that tempo. The converted MusicXML includes an empty trailing measure, which contributes no playback time. The TRT repertory 7241 scan provides a visual cross-check and uses a 10/16 notational version with a different layout of repeats and instrumental material. Playback follows the pinned expanded transcription throughout. [TRT score scan](https://notaarsivleri.com/NotaMuzik/kimseye_etmem_sikayet_aglarim_ben_halime.pdf)

The TXT supplies the quantitative pitches. Its `Koma53` and `KomaAE` integer columns agree for every pitched event. Two details of the converted MusicXML need the original text spelling. The B5 grace lacks an accidental despite its `B5b5` TXT spelling. Six one-comma-flat E notes use a `quarter-flat` / `alter=-0.5` conversion. Their score-reference offset is approximately -16.98 cents from E. These details are covered by independent numeric tests. [MusicXML](https://github.com/MTG/SymbTr/blob/246bbe362ef17cf9d200b5296e06473f29768be3/MusicXML/nihavent--sarki--kapali_curcuna--kimseye_etmem--kemani_sarkis_efendi.xml)

### Seyir and phrase boundaries

The tonal center is Rast G and the principal resting tone is Neva D. The general Nihavend reference combines a Buselik pentachord on Rast with upper Kurdi or Hicaz material on Neva. The song uses the Irak leading tone, a C-sharp approach to Neva, and a one-comma-flat E in the upper meyan. The source's phrase and cadence behavior determines the accompaniment changes. [Nihavend theory](https://islamansiklopedisi.org.tr/nihavend--musiki)

| Expanded measures | Displayed section | Melodic evidence and accompaniment decision |
| --- | --- | --- |
| 1-8 | Aranagme | Opens on upper E-flat, descends through Neva and the lower register, and resolves F-sharp to Rast. Traditional accompaniment begins with Neva dem and moves to Rast at the cadence. |
| 9-16 | Aranagme repeat | Repeats the instrumental phrase and its Rast close. |
| 17-23 | Zemin | Starts on G, approaches D through C-sharp, and uses Neva and Dugah resting points. The final descent reaches G at the eighth-note offset 7 of measure 23. |
| 24-30 | Zemin repeat | Repeats the opening material with a changed ending on Neva, preparing the upper phrase. |
| 31-37 | Nakarat | Rises from Neva toward Gerdaniye and upper A, then returns through Neva. |
| 38-44 | Nakarat cadence | Returns to Rast halfway through measure 43. Measure 44 connects to the upper-register meyan and includes the correctly flattened B5. |
| 45-51 | Meyan | Uses upper F/G/A and one-comma-flat E. The meyan bank makes the needed accompaniment material available. |
| 52-58 | Meyan repeat | Repeats the upper phrase and returns through E-flat toward Neva. |
| 59-65 | Nakarat return | Restores the main bank as the upper refrain returns. |
| 66-71 | Final karar | Descends through B-flat, A, G and F-sharp. The final G begins halfway through measure 71 and lasts to the score end. |

The three intrameasure cadence changes are retained in the progression. Measure 23 changes after seven eighth notes. Measures 43 and 71 change after five eighth notes. Section labels are structural cues. The app supplies phrase instructions alongside these labels.

### Curcuna strokes

The selected source specifies Kapali Curcuna. Its closed pattern divides the ten eighth notes into 5 + 2 + 3. The optional open pattern divides them into 2 + 1 + 2 + 2 + 2 + 1. Both occupy the same 480-tick measure. The diagram in the cited thesis gives the stroke durations and cites Ozkan's theoretical reference. [Curcuna diagram, PDF page 86](https://acikerisim.aku.edu.tr/server/api/core/bitstreams/dc75fb67-665d-4b73-823d-5bb31883ac6c/content) · [Research on the 5 + 2 + 3 structure](https://dergipark.org.tr/en/download/article-file/3884184)

| Pattern | Stroke labels | Tick onsets |
| --- | --- | --- |
| Closed | Dum, Dum, Tek | 0, 240, 336 |
| Open | Dum, Te, Ka, Dum, Tek, Tek | 0, 96, 144, 240, 336, 432 |

The metronome uses the local drum synth. Its accents follow the selected pattern. A delayed browser callback advances to the current musical position and emits at most the current eligible stroke, avoiding a burst of missed beats. The transport uses the audio clock for local synthesis and a monotonic clock for external MIDI.

## Independent tuning

Each chord voice stores its own MIDI note, octave and cent adjustment. Inversion raises the selected number of lowest voices by one octave. Validation covers 1 to 12 voices, distinct resulting pitches, the MIDI range and a final per-voice offset from -200 to +200 cents.

The score's pitch classes use the following references. The 53-EDO positions are measured from G. The Arel-Ezgi-Uzdilek alternative calculates its cents from the exact published ratios. Their small differences are preserved in both native World entries and the generated camera catalog. [AEU ratio comparison](https://www.ozanyarman.com/files/Abjad-JIMS-071119.pdf)

| Written key | 53-EDO position | Score offset in cents | AEU ratio from G | AEU offset in cents |
| --- | ---: | ---: | --- | ---: |
| G | 0 | 0.000000 | 1 | 0.000000 |
| A | 9 | +3.773585 | 9/8 | +3.910002 |
| B-flat | 13 | -5.660377 | 32/27 | -5.865003 |
| C | 22 | -1.886792 | 4/3 | -1.955001 |
| C-sharp | 26 | -11.320755 | 1024/729 | -11.730005 |
| D | 31 | +1.886792 | 3/2 | +1.955001 |
| E-flat | 35 | -7.547170 | 128/81 | -7.820003 |
| E with one-comma flat | 39 | -16.981132 from E | 32768/19683 | -17.595008 from E |
| F | 44 | -3.773585 | 16/9 | -3.910002 |
| F-sharp | 48 | -13.207547 | 4096/2187 | -13.685006 |

The supplied initial F-sharp proposal of +9.433962 cents corresponds to position 49. The source uses position 48, a difference of exactly 1200/53 cents. The named **Initial proposal** comparison retains that alternative. **12 equal divisions** provides a further editable reference. The score reference is the initial choice.

For a voice with MIDI key `m`, makam adjustment `c`, expressive bend `b` and vibrato `v(t)`, the internal oscillator follows

```text
frequency(t) = 440 * 2 ** ((m - 69) / 12 + (c + b + v(t)) / 1200)
```

Every carrier receives its own tuned frequency. Expressive detune and the vibrato oscillator are additive. As an example, the default Gm voicing has G3 at 195.997718 Hz, B-flat3 at 232.321050 Hz and D4 at 293.984994 Hz. D7 uses D3 at 146.992497 Hz, F-sharp3 at 183.591242 Hz, A3 at 220.480059 Hz and C4 at 261.340586 Hz.

External microtonal output assigns voices to independent melodic MIDI channels. The selected primary channel and percussion channel 10 are reserved, leaving 14 members with the default primary channel 1. Each member receives its own pitch bend before Note On. Receiver bend range is expected to be +/-2 semitones. Camera expression uses a common +/-150-cent range and retains 50 cents of headroom for the nearest-key tuning residual. A receiver must accept independent member bends for this route. Local synthesis is the ready-to-play default.

## Accompaniment styles and banks

The accompaniments are authored performance arrangements based on the transcribed melody, phrase resting tones and cadences. Their musical interpretation remains available for review and editing by a Turkish classical musician.

**Traditional / Makam** uses dem octaves, open fifths and an optional octave-below melodic doubling. Its progression is authored independently around Rast, Neva and Cargah resting tones. Long Neva notes keep Neva support. Rast closes switch the accompaniment at the actual melodic arrival. Melodic doubling follows individual score durations, ornaments and rests while shared drone notes keep sounding.

**Turkish Quartal Harmony** uses fourth-based voicings inspired by the documented work of Kemal Ilerici. Its preset provides a practical editable accompaniment. A formal Ilerici-system analysis of each connection remains a musical-review task. The lower G-C-F and A-D-G voicings keep the sustained upper accompaniment clear of the melody's low F-sharp approach. [Research on Ilerici harmony](https://dergipark.org.tr/tr/pub/amader/article/746879)

**Western Minor Harmony** begins with the requested Gm, Cm, D, E-flat and D7 assignments. In the meyan it uses a C voicing with the source's lowered E and includes F. This follows the changed written material at the section boundary.

| Fingers | Traditional main | Quartal main | Western main |
| --- | --- | --- | --- |
| 1 | G2, G3 | G2, C3, F3 | G3, B-flat3, D4 |
| 2 | C3, C4 | C3, F3, B-flat3 | C3, E-flat3, G3 |
| 3 | D3, D4 | D3, G3, C4 | D3, F-sharp3, A3 |
| 4 | G2, D3 | F3, B-flat3, E-flat4 | E-flat3, G3, B-flat3 |
| 5 | D3, A3 | A2, D3, G3 | D3, F-sharp3, A3, C4 |

| Fingers | Traditional meyan | Quartal meyan | Western meyan |
| --- | --- | --- | --- |
| 1 | G2, G3 | G2, C3, F3 | G3, B-flat3, D4 |
| 2 | C3, C4 | A2, D3, G3 | C3, E3 with one-comma flat, G3 |
| 3 | F3, C4 | F3, B-flat3, E-flat4 | F3, A3, C4 |
| 4 | C3, G3 | C3, F3, B-flat3 | C3, E-flat3, G3 |
| 5 | D3, D4 | D3, G3, C4 | D3, F-sharp3, A3, C4 |

All listed pitches receive their individual tuning. The bank changes at measure 45 and returns to main at measure 59. A bank update validates all five assignments atomically. A fresh camera observation applies the new bank. Replacing a bank during a missing-hand interval preserves the original tracking deadline.

### Editing and saving

1. Use **Stop & release**, then open **Tuning & accompaniment**.
2. Select the tuning reference and edit individual pitch-class cent values.
3. Open **Edit the five finger assignments**, select the section bank and finger count, then edit the name, individual notes, octaves, cents and inversion. Add or remove voices as needed.
4. Choose **Save my preset** to download the versioned JSON. **Load a song preset** restores all three styles, both banks, tuning adjustments and practice settings stored in the preset.

Editing a voice records its adjustment relative to the selected tuning and pitch-class adjustment. Changing the tuning reference subsequently preserves that voice's relative edit. Invalid numeric fields keep playback gated with a concrete message. Selecting another assignment discards unapplied invalid note rows and reports the decision. An invalid tuning field remains visible until corrected. Imports are bounded to 128 KiB and validated before replacing the current draft.

The Free play editor also supports individual notes and cents. Conversion among scale degrees, semitone intervals and absolute voices checks that the current pitches can be represented exactly. Unsupported conversions keep the previous valid definition and report the constraint.

## Playing and practising

| Performance setting | Automatic parts | Camera use |
| --- | --- | --- |
| Listen | Melody and accompaniment | Optional camera-free playback |
| Play melody | Accompaniment | Pinch the melody hand and move through the score's exact pitch collection |
| Play finger chords | Melody | One hand chooses 1-5 fingers. Other hand can be unused, Helpers, or melody |
| Play melody and chords | Score clock and cues | Chord hand plus pinched melody hand |
| Melody only | Melody | Listen, follow the sounding pitches and practise a phrase |

The current and next assignments display chord names and finger counts. Section buttons and the progression seek to the selected phrase or accompaniment change. The sounding-note readout shows the tuning of each voice. In Pro, expand **Tuning & accompaniment → Audition tuned notes**, add a pitch and hold its button to hear it. Chord pads and individual audition buttons support pointer, touch and Space/Enter. Each has its own audition source.

Practice tempo ranges from 30 to 180 quarter notes per minute. A selected phrase loop uses its exact start and end ticks. Pause retains position. Stop releases camera, song and audition ownership. Panic provides the same comprehensive owned-note release from the song panel. If MIDI releases fail, the panel exposes **Retry MIDI release** and gates fresh attacks until the original destination can be cleaned up.

The Free play setup is restored when leaving the song workspace. Opening a valid native keyboard-tuning handoff while the stopped song is selected switches to Free play and loads that tuning. Song edits remain available when the song workspace is selected again.

## Helpers and tracking continuity

Every Helper-capable layout offers independent checkboxes for Vibrato, Pitch Bend, Expression, Volume, Sustain, Portamento, Filter Cutoff, Wah and Modulation. A finger-chord hand can play and control several checked effects simultaneously. A second hand can receive its own selection. Each effect is assigned to one hand at a time.

In a camera performance mode, stop playback, check a Helper and use its gesture menu to assign a movement. For example, the chord hand can drive the filter with palm height and apply vibrato with a thumb-middle pinch. Several effects may share a movement. Each hand bank remembers its own choices for the selected layout in this browser. Choose the automatic option to restore a layout-dependent gesture.

| Helper | Automatic gesture | External message |
| --- | --- | --- |
| Vibrato | Palm proximity | CC76 rate and CC77 depth |
| Pitch Bend | Thumb-index pinch plus horizontal movement | Pitch bend added to each tuned member |
| Expression | Chord-hand height, with the displayed height/proximity assignment for other Helper modes | CC11 |
| Volume | Palm height | CC7 |
| Sustain | Thumb-middle pinch on a chord hand, fist on a dedicated Helper hand | CC64 |
| Portamento | Thumb-index aperture, returning off for a fist | CC5 time and CC65 enable |
| Filter Cutoff | Wrist rotation | CC74 |
| Wah | Horizontal palm position | CC4 |
| Modulation | Displayed height or proximity assignment | CC1 |

The local Vibrato Helper adds up to 40 cents of depth and 4 Hz above the sound settings. Modulation independently adds up to 42 cents of vibrato depth. Each bank has sensitivity from 0.25 to 4, smoothing from 0 to 0.95, Return on Lift or Keep Last Value, and optional sustain latch. Pitch returns to center under Return on Lift. The visible gesture instructions reflect the selected combination and ownership.

The default missing-hand grace is 250 ms, with 0, 120, 500 and 1,000 ms alternatives. Fresh video must continue during this interval. Finger-count confirmation defaults to two matching observations spanning at least 100 ms. Its controls accept 1-5 observations and 40-500 ms. A brief missing landmark result keeps the accepted chord within its original deadline. Reacquisition of the same voicing preserves held notes. Legato keeps common tones during a chord change. Optional non-legato rearticulates newly accepted changes once.

The chord hand keeps the accepted finger assignment while an enabled Helper uses a pinch. A deliberate fist releases the chord. Lost-hand observations release sustain latch ownership. The independent 150 ms stale-video protection neutralizes the camera source while the page remains visible. Automatic song sources and separate held auditions retain their own ownership during that camera-only cleanup. Camera track termination, page hiding and explicit Stop release the whole performance through the shared Stop path.

## Reusable implementation

| Module | Responsibility |
| --- | --- |
| `kimseye-score.mjs` | Pinned source facts, exact melody timing and pitch spellings |
| `kimseye-arrangement.mjs` | Song sections, style-specific progression, cadence changes and editable initial banks |
| `song-library.mjs` | Versioned song preset, tuning references, validation and compilation |
| `song-player.mjs` | Generic normalized score transport, timing, loops, ownership and metronome |
| `chord-note-editor.mjs` | Reusable independent note, octave, cent and inversion editor |
| `song-workspace.mjs` | Song controls, note auditions, bank display and validated editing |
| `music.mjs` and `expressive-helpers.mjs` | Gesture mapping, hand continuity and Helper ownership |
| `output.mjs` | Independent synth voices, MIDI members, sources, effects and release debt |

`createSongTransport` accepts normalized melody events, accompaniment events, section boundaries and a meter pattern. It supports injected clocks and schedulers for deterministic verification. `updateSources` applies multi-source changes atomically. `releaseSource` retires only that owner's notes. Shared pitches stay sounding until their final owner releases. New compositions can supply score and arrangement data to these shared components, then register their preset compilation and workspace metadata.

Local synthesis supports 24 distinct pitches across up to 64 sources. External channel capacity is reported through waiting-note state when all member channels are occupied. Existing members retain their pitch and release obligations. The local synth also exposes ADSR, filter type/cutoff/resonance, vibrato rate/depth, delay time/feedback/mix, compressor controls and arpeggiator mode/rate.

## Validation and musical review

The source-data tests independently fingerprint the numeric projection of the pinned TXT. They verify every melody pitch, all 71 measure boundaries, both rests, all three ornaments, section starts and cadence offsets. Bank tests cover three styles, two banks, five assignments and four tuning references. The finger transition matrix exercises 120 directed changes and 30 repeated holds across all styles and banks, including exact fractional MIDI pitches, shared-tone legato and final release. Voice-edit tests cover cent endpoints, inversion, immutable drafts and rejected malformed data.

The real Chromium audio test renders all 30 authored bank voicings and all 82 constituent voices. It measures each voice's frequency and compares simultaneous polyphony with the sum of independent voice renders. Additional rendered Gm and D7 checks combine bend, baseline vibrato, the separate Vibrato and Modulation Helpers, and sustain through gesture lift and pedal release.

Transport tests play the complete 425-event melody and 74 accompaniment events through a controlled clock, verify all ten sections and all 213 closed-pattern stroke onsets, and require complete ownership/timer cleanup at the end. Complete-score MIDI tests also play each of the three styles through 26 camera losses and reacquisitions, checking the exact union of owned notes, channel collisions, waiting notes and a 10 ms polling bound. MIDI tests inspect individual member bends, control messages, channel allocation/release, shared tones, scoped source retirement and simulated disconnection recovery.

Real-browser integration tests exercise editing and saved-preset round trips, local audio activation, current and next cues, tempo, loops, Pause, Stop, one-hand and two-hand gesture fixtures, live main/meyan changes, temporary landmark loss, camera-source isolation, sustain, non-legato transitions and visible MIDI retry. Responsive checks cover 320x568, 390x844, 768x1024 and 1280x900 viewports. Native build, packaging and actual camera/receiver rehearsal have separate evidence in the change report.

### Interface review

| Perspective | Implemented decision | Remaining rehearsal |
| --- | --- | --- |
| Turkish classical musician | Rast/Neva context, full written inflections, structural cues, dem/open fifths, exact Curcuna strokes and editable interpretation | Seyir phrasing, ornament duration, expressive intonation and accompaniment taste with a performer |
| Pianist | Familiar note/octave controls, inversion, sounding notes and individual cent values | Voicing balance and touch comfort during a sustained performance |
| First-time user | Device synth selected, ready song, first-screen Play, five visible finger assignments and current/next guidance | First-session usability with a new player and their browser permissions |
| UI/UX reviewer | Free play and Song workspaces, camera beside chord assignments, bounded progression, progressive disclosure and visible recovery | Physical phone/tablet orientation, screen reader flow and long-session interaction |

Automated gesture fixtures establish deterministic behavior for the tested landmarks. Physical verification still covers camera positioning, occlusion, lighting, hand crossing, actual latency, iOS/Android audio activation, trusted LAN certificates and the receiving instrument's bend/CC behavior. Native World tuning and the browser catalog share their audited data. The wider World review records all 80 references and their provenance. [World tuning audit](WORLD_TUNING_AUDIT.md)

## Attribution and distribution

The source-derived melody and song-specific arrangement data carry CC BY-NC-SA 4.0 with attribution. This includes the noncommercial and share-alike conditions for those data. The notice is served with the public site, included in the camera package and bundled in the native preview. The reusable implementation follows the repository's downstream AGPL-3.0-only policy, with applicable original upstream MIT notices retained. [Song data notice](../Resources/gesture-player/SONG_DATA_LICENSE.md) · [Repository licensing](../LICENSING.md)
