# Tihulu CHIMERA Preview — multilingual and microtonal AU

**Experimental, not a released or installed plugin.** The upstream CHIMERA project is MIT-licensed; credit remains with its authors. This repository carries a small, reproducible patch against upstream `9ce7771455630d616f29a4aa5cf1e152643ddb75`, not a copy of the whole third-party project. The upstream release `plugin-v0.2.1` is English-only for Latin-script native text and predates the newer MPE implementation. The exact newer source already contains English, Turkish and Finnish phonetic frontends. Do not overwrite or replace the official signed CHIMERA installation.

## Implemented in this patch candidate

- Per-instance saved language for Sing/Speak (EN/TR/FI); reuse the same Rust frontend as the web app. Switching preserves user words, resets both start cursors and prepares both plans outside the audio thread. IPA speech remains explicit. Legacy settings deserialize as English.
- Expose the language chooser in the real React plugin editor and restore it from native project state. The MPE host controls remain host-owned.
- Separate lower-zone member bend setting: normal MPE +/-48 (default) or Tihulu World +/-2 semitones. Master wheel stays +/-2. The member tuning and master performance bend multiply independently. **Set before playing**, not via automation during held notes.
- Unique experimental AU identity `aumu ThVo Tihu`, bundle `com.tihulu.chimera.preview.component`, separate CLAP ID (only AU is packaged). The original plugin is not modified. No Intel build in this slice.
- Four new Rust tests: member/master composition and unrelated channel isolation, 53-EDO quantized bend and legacy default, frontend/serialization/IPA parity, independent instances and stale-command rejection.

## Rehearsal after CI passes

1. In Tihulu, select World **native MPE / legacy receiver** (not the Logic Scripter route). Select the physical MIDI keyboard, then the desired makam/scale and edited cents.
2. In Logic use the isolated preview AU on one software instrument track. Set its input to only **Tihulu World Keyboard MPE Out** (verify exact port in Tihulu), all MIDI channels, no Scripter detune translation. Select MPE and +/-2 in Sing's Voice panel. Choose TR and enter original Turkish lyrics. Use one melodic line per instance; existing engine is monophonic. Try a Turkish phrase and hold a note while changing unrelated member bends. Record actual acoustic cents against a tuner, first without vibrato.
3. For choir, use separate tracks/instances, each with a distinct melodic part/routing, body and language. Do not claim polyphonic playback inside one instance. Legacy MPE sustain is owned by Tihulu (delayed note-offs). The dedicated Logic native-sustain/Scripter route and World Absolute/Relative Helpers are **not** accepted for this AU: CHIMERA's current event adapter does not process CC64, CC1 or CC11 as required for that route. Simultaneous raw Tihulu Helper/master integration and channel-aware same-anchor overlaps are separate open gates.
4. Save/reopen the Logic project, test independent TR/EN voices, Stop/Panic and output loss, change language while stopped, inspect real editor in narrow windows and run the actual AU at sample rates >=32k. Old upstream plugin projects retain original identity; users can explicitly add a new instance and copy settings, not silently migrate them.

## Build and evidence

GitHub CI checks the exact upstream commit and every original Git blob before applying unique anchors. It runs plugin and allocation tests, rebuilds wasm/editor, runs web tests, builds an arm64 AU, checks identity and ad-hoc signature, runs AU validation in an isolated CI account, and only then uploads the ZIP with patch provenance/checksums. No notarized distribution or one-line installer is provided until validated. The patch can also be inspected with `python3 integrations/chimera-preview/apply.py /path/to/clean/upstream --check`. The user must approve an actual installation. Full upstream host UI/REAPER and Logic listening acceptance remain open.

Sources: https://github.com/jamesondh/chimera-vocal-synth/tree/9ce7771455630d616f29a4aa5cf1e152643ddb75; https://github.com/jamesondh/chimera-vocal-synth/blob/plugin-v0.2.1/docs/plugin.md. Preserve upstream LICENSE and notices.
