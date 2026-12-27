# Shared song presets and import

Scale Piano, Pocket Studio, Hand Studio and Gamepad Studio use the same song
catalogue and imported-preset format. The web studios, native Mac windows,
Electron bundle and studio VST3/AU editors package this shared data.

## Find and load a song

Open **Song presets**, search by title, artist, composer, alias, scale or
tradition, choose a bank and press **Load**. Searching and changing the
selection only preview the bank. Turkish and Azerbaijani diacritics are folded
for search, so plain `ayrilik` also finds **Ayriliq**.

### Choose the song's key and scale

The ready-preset preview includes **Root note** and **Scale**. A newly selected
song starts in its original preset key, shown with **(OG)**. For example,
choose **A** and **Major** to adapt a G-minor preset to A major. Changing only
the root transposes the existing voices and preserves their cent offsets;
changing the scale adapts the notes and chord qualities to its degrees. The
preview and loaded pads show the resulting chord names or, for an unusual
microtonal voicing, its actual notes.

**Original · … (OG)** restores the original key and scale. The OG label means
the catalogue preset's original arrangement; a separately documented recording
or notation variant can have its own original key. The catalogue itself is
never overwritten by the preview.

The selected key follows every song set, generated chord, arpeggio and bass
part in Pocket, Hand, Gamepad and Scale Piano. Tempo, meter, set order and drum
notes are retained. Pocket's Trackpad song picker and **Use pad notes** use the
same key, and Hand's full Kimseye score adapts its melody and accompaniment
together. Session recall and personal presets retain the selected key; choosing
another ready preset starts that song at OG again. A new scale is an automatic
arrangement: chromatic deviations are retained relative to nearby source
degrees, and finite measured scales use only their documented pitch range.

The December 2026 catalogue contains 212 five-slot banks: 62 Turkish, 83 world,
32 jazz, 15 experimental and 20 popular. The expansion adds 80 named banks
(including explicitly named notation variants) and 17 Greek dromos studies.
See the [source and arrangement notes](camera/SONG_DATA_LICENSE.md)
for the score, recording, lesson and tuning provenance of each group.

Each note retains its own MIDI pitch and cents offset. A song's tuning can
therefore include microtonal pitches without using a single pitch bend for a
whole chord. Makam and dromos reference scales are named according to their
source; the catalogue does not claim that a pitch collection alone describes
the complete melodic practice of a tradition. Visible group labels use
**Turkish / Anatolian**, **Eastern Rome** and **Greek / Bouzouki**. Stable IDs
and old aliases remain compatible with saved settings.

### Tempo and notation variants

- **Recording tempo** identifies a selected recording or edition. A separate
  tempo-source link is shown when its source differs from the harmonic lesson.
- **Score tempo** follows the cited notation's quarter-note tempo.
- **Practice tempo** is an editable default when a numerical source pulse is
  unavailable. It is not labelled as the original recording tempo.
- **Source BPM** on a personal import is a value reported by the pasted text
  or linked page, which the performer should review.

Loading a factory bank applies its BPM to studio transports and the shared
Stage tempo event. Scale Piano itself is a played keyboard, so it displays the
reference and publishes that event. Its native VST3/AU editor displays the
reference tempo; the DAW retains ownership of the project transport.

The Ah Bir Atas Ver main bank uses the documented 9/4 folk reference. Its
separate 10/4 score bank carries that notation's 54 BPM.

**Ayriliq defaults to the linked score's individual 53-EDO offsets.** The
factory ID `ayriliq` selects `az.ayriliq-symbtr53`; C and C-sharp, and G and
G-sharp, all remain available. Its source labels the Turkish transcription
Buselik; the song's Azerbaijani Bayati-Shiraz identity is retained in the
description. `ARANAĞME` marks the instrumental opening, followed by vocal and
later `SAZ` sections in the same source. The five pads are an accompaniment
arrangement, not a transcription player.

The zero-cent option is explicitly named **Ayriliq · Bayati-Shiraz · 12-TET
comparison**, with ID `ayriliq-bayati-shiraz-12tet`. The older
`ayriliq-buselik-score53` factory ID remains available for compatibility.
Old factory Ayriliq sessions in Scale Piano migrate their keyboard scale to
match the current score-tuned pads. Individual user tuning profiles stay
saved. Reload **Ayriliq · 53-EDO score tuning** to replace a previously copied
pad bank; saved or edited personal banks are not silently rewritten.

## Microtonal Cümbüş on Pocket Trackpad

Open **Trackpad → Songs** and search for **Cambaz**. The existing palette
keeps its natural minor setting. Choose **Cambaz · Microtonal Cümbüş** and
**Use notes and voice** for a separate F♯ Nihâvend layout with 53-EDO tuning.
This is an editable Tihulu interpretation of the palette. The tuning has not
been measured from a recording. The layout contains no automatic melody.

The preset selects Cümbüş for the Trackpad. Choose **Turkish Oud** for a
different attack. **Free play** restores the previous notes and voice.
**Built-in** or **Both** plays these sounds locally. For an external synth,
enable **Per-note MIDI tuning** in Mixer and set its bend range to ±2 semitones.

## Import a link or chord text

**Import song** opens an editable preview of the title, artist, chords, key,
capo, scale, BPM, meter and any reported rhythm. Plain chord lines, ChordPro
and supported chord-page HTML can be pasted offline. No source scripts run.
Select the scale explicitly when a source does not identify the makam.

URL import is hosted on GitHub. Supported public sources are Akorlar and
Ultimate Guitar. A previously processed link loads from a dedicated GitHub
result branch. For a new URL, **Open GitHub request** opens a prefilled issue
in `Tihulu/Tihulu-Web-Studio`; submit it, wait for its action, then use
**Check result**. A GitHub account is needed to submit a new request. Project
maintainers run automatically; an outside contribution requires the
`song-import-approved` label. The request contains the public URL and its
deterministic key. No access token is stored in the studio or its presets.

The workflow reads only supported public HTTPS pages and respects rejected
access. It publishes parsed chord symbols and explicit musical metadata,
without retaining page HTML or lyrics. Text import remains available when a
source blocks automated reading or provides no readable chords.

The preview creates original editable voicings. More than five distinct
symbols are split into selectable five-slot banks, while the full parsed
chord sequence and source rhythm remain in import metadata. Short banks fill
their remaining slots by repeating their existing symbols. The performer can
save one bank or all of its parts, then explicitly **Load** it.

Personal imports use whole-number 40-240 BPM, the common lossless range of all
studio transports. A reported decimal or out-of-range value stays in source
metadata and requires an explicit reviewed practice tempo before saving.
Up to 128 imported banks are retained; **Saved imports** provides deletion.

Imported banks share storage between browser studios on the same origin and
between native Mac studio windows. DAW editors save them with their own
project state. The native Scale Piano plug-in's **Import** button opens a
small browser companion using that same per-instance storage bridge; it
reuses the common importer and does not start browser audio.

## Integration and future hosts

| Component | Canonical implementation |
| --- | --- |
| Song banks and tempo metadata | `studio/Resources/gesture-player/song-repertoire.mjs` |
| Native scale definitions | `studio/Sources/NoSpeakerCore/WorldTuningLibrary.swift` |
| Generated browser scale data | `studio/Resources/gesture-player/scale-catalog.mjs` |
| Search and imported-preset UI | `studio/Resources/shared/song-search.mjs`, `song-import.mjs` |
| Bounded parser and record validation | `studio/Resources/shared/song-import-core.mjs` |
| Native Scale song data | `daw-plugins/scale/generate_songs.mjs`, generated at build time |
| Native Scale direct-pitch pads | `daw-plugins/scale/ScaleEngine.h` |
| GitHub import workflow | `Tihulu/Tihulu-Web-Studio/.github/workflows/song-import.yml` |

New hosts should consume these shared modules or the generated canonical
data. They must preserve explicit Load behavior, per-note cents, source tempo
classification, stable IDs, bounded imported records and independent note
ownership. Native Scale pads use lanes 17-21; host MIDI lanes 0-15 and the
editor keyboard on lane 16 remain independent.

Public Hand publication versions its complete shared-module graph. Pocket,
Gamepad and Scale Piano publication refresh their import-map hashes. Native
packagers enumerate the same shared resources and their MIME types. Existing
accepted Gamepad vibration strengths remain unchanged by this feature.
