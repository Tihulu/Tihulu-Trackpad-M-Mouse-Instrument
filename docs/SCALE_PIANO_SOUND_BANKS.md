# Scale Piano sound banks

This Scale Piano preview has 96 built-in sounds in 14 banks. The browser, native Mac
player and Scale Piano AU/VST3 use one recipe catalogue,
`studio/Resources/scale-piano/sound-bank.json`. Tuning remains independent
of timbre: changing a sound does not change the selected scale, per-key
offsets or the tuned frequency of a new note.

## Available sounds

| Bank | Count | Sounds |
| --- | ---: | --- |
| Pianos & keys | 10 | Grand piano, Electric piano, Bright piano, Upright piano, Reed electric piano, Clavinet, Harpsichord, Felt grand piano, Tack piano, FM keys |
| Organs & reeds | 6 | Drawbar organ, Church organ, Reed organ, Accordion, Harmonica, Bandoneon |
| Turkish instruments | 16 | Bağlama, Oud, Kanun · recorded, Kanun · modeled, Ney, Tanbur, Kemençe, Mey, Cura, Divan sazı, Cümbüş, Kabak kemane, Yaylı tanbur, Kaval, Zurna, Tulum |
| Plucked strings | 5 | Nylon-string guitar, Steel-string guitar, Muted guitar, Harp, Mandolin |
| Bowed strings | 6 | Violin, Viola, Cello, String ensemble, Pizzicato strings, Bowed double bass |
| Woodwinds | 8 | Flute, Clarinet, Oboe, Bassoon, Piccolo, Alto saxophone, Tenor saxophone, Bass clarinet |
| Brass | 5 | Trumpet, French horn, Trombone, Muted trumpet, Tuba |
| Mallets & bells | 5 | Marimba, Vibraphone, Glockenspiel, Tubular bell, Celesta |
| Bass | 4 | Sub bass, Fingered electric bass, Picked electric bass, Acoustic bass |
| Synth leads & pads | 6 | Analog lead, Warm pad, Pulse keys, Glass pad, Soft lead, Saw ensemble pad |
| World strings | 8 | Sitar, Sarod, Warm bouzouki, Charango, Koto, Shamisen, Balalaika, Santur |
| Electric guitars | 6 | Clean electric guitar, Mellow jazz guitar, Funk guitar, Chorus guitar, Overdrive guitar, Fuzz guitar |
| Voices & choirs | 5 | Choir · Ah, Choir · Oo, Chamber choir, Breathy voice, Vocoder pad |
| Tuned percussion | 6 | Bright kalimba, Handpan, Steel pan, Music box, Wood block, Crystal bowl |

The recorded Kanun retains the existing 18 calibrated FLAC recordings, with
attribution in `studio/Resources/scale-piano/samples/CREDITS.md`. The other
95 sounds are synthesized instrument models. A model is not a multisampled
recording or a claim of acoustic indistinguishability from a real instrument.
The selectors describe recorded and modeled sounds explicitly.

## Finding a sound

On the web and in the embedded browser, search across banks by name in English
or Turkish, even without accents. The play button auditions one local voice
without changing the selection or sending MIDI. Closing the dialog cancels
pending sample playback. Stars persist with local keyboard preferences.
The native Mac selector uses bank submenus. Keyboard patch IDs stay distinct
from older chord-only sounds with similar names.

## Review of every Turkish sound

The focused review covers all sixteen Turkish choices at MIDI 53.17, 60.25 and
69.25. It measures rendered audio, including attack, held-note decay,
harmonic balance and broadband breath/bow energy. This distinguishes recipe
and label mistakes from the remaining limits of synthesized models.

| Stable ID | Displayed instrument | Behavior checked in actual audio |
| --- | --- | --- |
| `baglama` | Baglama | Bright paired-string attack, prominent upper harmonics and continuing plucked decay |
| `oud` | Oud / Ud | Lower high-harmonic energy and shorter, rounder plucked decay |
| `kanun-sampled` | Kanun recorded | Real short plucks; all 18 decoded recordings, calibrated fractional playback and wheel bend |
| `kanun` | Kanun modeled | Explicit model label, bright multi-string character and a longer tail than Oud |
| `ney` | Ney | Gradual breath attack, lower upper-harmonic energy and sustained air component |
| `tanbur` | Tanbur | Distinct plectrum spectrum and the longest held decay among the seven modeled Turkish plucks |
| `kemence` | Kemence | Sustained bowed character with even and odd harmonics and bow noise |
| `mey` | Mey | Sustained reed character with strong odd harmonics, distinct from Ney's airy tone |
| `cura` | Cura | Bright, short paired-string pluck with a faster decay than Divan sazı |
| `divan-sazi` | Divan sazı | Darker plucked body and a longer decay than Cura |
| `cumbus` | Cümbüş | Bright attack with more high-frequency energy than Divan sazı and a longer ring than Cura |
| `kabak-kemane` | Kabak kemane | Sustained bowed sound with a stronger third harmonic than Kemençe |
| `yayli-tanbur` | Yaylı tanbur | Sustained, gradual bow attack distinct from the plucked Tanbur |
| `kaval` | Kaval | Sustained air with a stronger second harmonic than Ney |
| `zurna` | Zurna | Fast reed attack and more high-frequency energy than Tulum |
| `tulum` | Tulum | Sustained paired reed tone with a prominent third harmonic |

The tests also compare the measured spectra instead of merely requiring
different catalogue arrays. The recorded and modeled Kanun have comparable
attack RMS at the middle test pitch; the recording's quieter late window is
its real short decay, so no blanket sample gain boost was applied.

All 18 recorded roots were recalibrated from the shipped PCM using the same
0.12-0.32 second Hann-windowed fundamental measurement. Thirty-six rendered
playbacks (fractional note, then the same note with pitch wheel) had a maximum
stable-body fundamental error below 0.16 cents in the measured browser.
The graph's measured look-ahead is compensated when locating that source
window. This does not claim that a real multi-string recording has perfectly
constant pitch throughout its decay. The calibration method and checks of
other windows are documented with the recording credits.

One remaining recording limit is measurable: `kanun-87.flac` has about
39.5 cents of late fundamental drift after its calibrated body. In the
measured default-gain playback its late RMS is about -58.3 dBFS, roughly
17.4 dB below the attack. It is not numerical silence, and the tail may be
audible when played alone. The recording is retained unchanged; this
limitation is not hidden by widening the stable-body tuning gate.

Reference work supports checking time envelopes, resonance and spectral
balance together: [Degirmenli's oud/tanbur/kanun study](https://dergipark.org.tr/tr/download/article-file/840569),
[the Qanun envelope and harmonic study](https://turkishstudies.net/turkishstudies?makale_id=21982&mod=makale_tr_ozet),
[the Ministry's description of Mey](https://yakegm.ktb.gov.tr/TR-259120/traditional-craftsmanship-and-performing-of-mey.html),
and [Yildiz Technical University's Kemence spectrum thesis](https://avesis.yildiz.edu.tr/yonetilen-tez/535e2ab1-bd11-4e76-9dc5-7fc8abd0f0c8/kemence-tinisinin-spektrum-analizi-yontemiyle-incelenmesi).
These are references for the review criteria; the fifteen synthesized Turkish
recipes are not measured replicas of the instruments in those studies.
They do not include measured body formants, alternate playing articulations
or recorded velocity layers. The Kanun recording has one short pluck per
anchor, with no alternate takes or velocity layers.

## Corrected sound behavior

Pianos and plucked strings previously reached a constant ADSR sustain level
while a key was held. They now continue to decay and lose attack brightness.
Organs, wind instruments, bowed strings and pads can keep sounding while a
key is held. Bells and struck bars use noninteger partial frequencies;
ordinary integer harmonics alone do not describe these timbres.

The recipe contains stable IDs, translated labels, group membership, partial
amplitudes and ratios, ADSR, natural decay, brightness decay, detuning, noise
and gain. Renderers share explicit L1 partial normalization and calibrated
sample anchors. They are separate audio implementations, so matching recipes
do not imply bit-identical output across browsers, AVAudioEngine and JUCE.

An asynchronous browser Kanun load is tied to both its audio context and
sound generation. Releasing a note, changing a sound, stopping playback or
replacing a closed context prevents an old completion from starting a stale
voice. A failed recording load reports the failure and offers the modeled
Kanun choice; it does not silently substitute a different sound.

## Selection, saved state and MIDI

The first 50 stable sound IDs and their catalogue order are retained.
New sounds append to the catalogue. Browser preferences, native preferences
and plugin state resolve stable IDs instead of relying on grouped menu row
positions. A missing or invalid saved sound recovers to Grand piano. An
inconsistent browser bank filter recovers to All sounds while preserving a
valid saved sound.

The browser's **Find a sound** panel searches across banks and lets a player
mark favorites. The **Built-in sound** selector controls its local audio. In
**MIDI only**, the receiving DAW instrument supplies the sound and the local
bank controls are disabled. **Built-in sound + MIDI** explains that the MIDI
destination chooses its own patch. Choosing a local sound sends no MIDI
Program Change or Bank Select. Existing explicit MIDI-panel program controls
remain a separate operation.

The native Mac player organizes sounds in bank submenus. The current
selection has a checkmark. Changing the sound preserves tuning and releases
only the notes belonging to the active session.

The plugin editor offers **All banks** and individual filters. Browsing a
bank leaves the current sound unchanged. A host choice outside the selected
filter restores the full list. Host programs 0–49 keep their previous order,
and programs 50–95 select the additions. Changes apply to subsequent notes.
Held voices keep their original sound. Selecting an instrument leaves
tuning and performance controls unchanged.

The **Instrument** parameter retains its original 50 choices. This preserves
the values stored in automation lanes, where choice `n` uses `n / 49`. The
appended **Expansion** parameter defaults to **Use Instrument**. It can
select one of the 46 new sounds while preserving the underlying original
choice. Select **Use Instrument** again to resume that choice. Project state
stores both IDs separately from the tuning ID. Old projects without a sound
parameter start on Grand piano.

## Actual consumers

| Surface | Sound implementation |
| --- | --- |
| Published standalone Scale Piano | `docs/scale-piano/` browser engine |
| Web Stage | Same Scale Piano page embedded in the workspace |
| Desktop dedicated window and Stage | Exact pinned web snapshot, packaged locally |
| Desktop Mac native editor | Full original-Mac Studio viewport and resources, including native and embedded-web Scale Piano |
| Full Mac web window | `studio/Resources/scale-piano/` and explicit loopback asset allowlist |
| Full Mac native card/window/Stage | `ScaleSoundBank`, `ScaleSoundVoice`, `ScaleSoundMixer`, native player/view |
| Scale Piano AU/VST3 | Generated C++ sound catalogue and JUCE renderer |

Hand, Pocket and Gamepad have separate synths; they can send MIDI to Scale
Piano without embedding this sound engine. Those independent engines are
not changed by this catalogue update. The Desktop Mac native editor opens
the full Studio page graph even when its initial selection is a physical
device. Its original-Mac source pin must therefore advance along with the
Desktop web snapshot so both native and embedded-web Scale stay current.

## Verification and release boundary

Generated outputs are checked against the JSON, including sample existence,
unique stable IDs, translated names and bounded parameters:

```sh
python3 studio/scripts/generate-scale-sounds-web.py --check
python3 studio/scripts/generate-scale-sound-bank.py --check
CHROME_BIN=/path/to/chrome node --test studio/scripts/test-scale-sounds.cjs
cd studio && ./scripts/verify.sh
```

The browser audio regression renders actual PCM for pitch, timbre,
decay/sustain, inharmonic modes, bounds and asynchronous cancellation. The
web bank UI regression checks all choices, filters, saved selections,
languages, MIDI routing and embedded Stage. Native Core and plugin tests
exercise their actual renderers; native Mac compilation and a real AU host
remain separate platform checks. Physical listening, hardware latency and
musician acceptance must be observed on the intended Mac/DAW setup.

Source updates and build previews do not replace the stable installed Mac
app or authorize a native release. Record the exact source, web snapshot,
Desktop pin and CI result in the corresponding change descriptions.
