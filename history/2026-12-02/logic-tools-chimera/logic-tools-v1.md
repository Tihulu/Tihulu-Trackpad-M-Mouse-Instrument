# TIHULU Logic Tools — optional modular product plan

Status: DESIGN ONLY, 2026-12-02. Separate workstream requested by the owner; not a shipped feature, not a claim of Logic or hardware acceptance. This documentation-only branch starts from main so it does not depend on, change or merge the current Instrument drafts. Coordinate through #172. Read the current development branch's AGENTS.md and capability index before implementing; the current #473 CHIMERA draft is an integration reference, not an accepted dependency.

## Goals and boundaries

- Preserve Tihulu Instrument (Basic/Pro and standalone) as the complete product. Logic Tools is an optional install, not a required replacement.
- One shared implementation of scale tables, MIDI ownership, note lifetime, MPE, mapping, sequencer and relevant DSP algorithms. Adapt existing Swift/shared core APIs; extract only proven portable, dependency-safe parts and retain regression coverage. Do not fork the core or copy unstable drafts. Each plug-in has independent instance state, parameters, presets and a stable identity.
- Hardware-independent plug-ins work with the standalone app closed; a minimal optional Device Bridge owns hardware permissions, capture, network sessions and CoreMIDI endpoints. Reuse an existing single owner if Instrument is running; never enable two global capture drivers or silently intercept input. No camera, microphone, system audio or network activation by default.
- All existing product fixes, native macOS/Logic rehearsals and retrieval work continue independently. No production changes, releases, installs, upstream edits or hardware activation authorized by this plan.

## Proposed layout (only this README exists initially)

    tihulu_logic_tools/
      README.md
      shared_adapters/     # imports existing engines, not another engine copy
      midi_fx/
        helper/
        microtonal/
        router/
        mpe_tools/
        scale_assistant/
        midi_monitor/
        gamepad_mapper/
        drum_mapper/
        arpeggiator/
        chord_assistant/
        sequencer/
      instruments/
        world_keys/
        strings/
        drums/
        voice/
        choir/
        expressive_synth/
      audio_fx/
        wah/
        vibrato/
        expression/
        filter/
        haptic_send/
      device_bridge/
      scripter/            # generated / tested compatibility scripts
      presets/
      examples/
      tests/
      packaging/
      docs/

## Host integration strategy

1. Gating spike: build an Apple Silicon minimal pass-through Audio Unit MIDI processor (aumi), try AUv2 and/or AUv3 only as necessary. Confirm Logic lists it in MIDI FX, processes notes, note-off, CC and pitch bend in both live and recorded playback, bypasses correctly, and restores two independent instances after project reopen. An Audio Unit type existing in Apple's API is not proof Logic supports a particular wrapper. If unavailable, deliver each MIDI module as a named Logic Scripter setting / channel-strip preset with a documented native MIDI bridge when needed. Do not mislabel Scripter settings as independent native AU plug-ins. Scripter does not access arbitrary hardware or provide arbitrary native UI.
2. Instruments are aumu Audio Units, audio FX aufx, and MIDI-controlled audio FX may use aumf if the target host supports routing. Select native wrapper by host tests; AUv3 uses a containing application, AUv2 a .component. First support native Apple Silicon; validate minimum OS and actual Logic versions before declaring compatibility. Keep shared adapters host-neutral for potential future formats.
3. Device Bridge owns physical Trackpad/Magic Mouse/Touch Bar, Xbox, lid, phone/tablet/air input and permissions; ordinary keyboards connect directly through Logic or an explicitly chosen merged/translated port. Publish stable, named CoreMIDI endpoints with routing/ownership documentation. Multi-source tracks must preserve keyboard pitch wheel, CC1, sustain, aftertouch and helper controls. Merge only where needed; prevent duplicate note streams, cycles and double tuning; per-source and per-instance ownership and channel-aware cleanup. Never forward a global panic into unrelated tracks. Device Bridge does not need to be running for hardware-free MIDI region, keyboard or offline audio workflows. Live external control is not reproducible during offline bounce unless recorded as supported MIDI/automation.
4. Provide separate user-facing plug-in identities/manufacturer/subtypes and versioned presets. Use host MIDI timing, transport, sample offsets and automation as appropriate. Separate UI/control thread from render; no allocations, locks, logging, filesystem/network/model inference on the render callback; bound queues, release debt on disconnect, stop/bypass and reset. No cross-instance shared mutable note state. Preserve old projects, stable bundle IDs and parameter addresses.

## Module catalog and priority

P0 MIDI FX: Helper (sustain, vibrato, bend, wah/expression control); Microtonal (makam, coma, EDO, tuning presets); Router (keyboard and helpers, channels, provenance where available); MPE Tools (member/master bend ranges, expression, allocation); Scale Assistant (world and jazz scales, filter/quantize and allowed/non-scale switch); MIDI Monitor (bounded traces and scoped diagnostic reports).
P1 MIDI FX: Gamepad Mapper (buttons, sticks, triggers, role/slot quick setup); Drum Mapper (pads, air drums, GM and custom notes); Arpeggiator; Chord Assistant. P2: Sequencer and ready-song maps.
P1 instruments: World Keys (independent per-voice tuning and optional keyboard layout), Drums, Expressive Synth. P2: Strings (fretted/fretless, natural string selection, bend and glissando), Voice and Choir (review current CHIMERA draft #473; use verified native Turkish frontend and explicit language, optional independent choir instances; preserve upstream identity/licensing and existing project defaults). Do not promise polyphony or Turkish synthesis until verified; review source/model/sample rights before bundling.
P2 audio FX: Wah, audio Vibrato, Expression, Filter; Haptic Send experimental, requires opted-in Device Bridge and safe existing motor bounds, never perform capture from render callback. Avoid reimplementing Logic's commodity EQ/compression/reverb initially.

## Microtonal and helper contracts

Offer mutually exclusive modes: Off, native instrument per-voice tuning, direct MPE, and a compatibility receiver (Scripter). Explicitly display source/output and expected master/member channel and bend range. Ordinary non-MPE MIDI bend is channel-wide; if an external instrument cannot provide independent voice tuning, warn and select compatible fallback rather than silently claiming correct microtonal polyphony. Avoid double conversion or shared-channel conflicts. Keep pitch tuning offsets, expressive bend, vibrato and keyboard wheel ownership separate; test held bass note while other hand changes notes 128+ times. Define saturation/priority rules for absolute and relative controls, pedal and gain; apply neutral values once and retain failed-send cleanup debt. Reuse existing verified regressions. Confirm actual audible cents and note lifetime, not only emitted MIDI bytes.

## UX

Each module opens as a compact native plug-in or the documented Scripter panel. Default Basic view: source/status, preset, 3–6 relevant controls, bypass/reset/learn where applicable. Pro view: explicit routing, channels, scale and expression ranges, diagnostics and automation. Keep permissions/pairing in Bridge, with one-click navigation where feasible. Show whether external hardware is connected, mapped, blocked or optional. Standard Logic project save/reopen, preset export/import, automation, preset compatibility, keyboard navigation and readable narrow windows. Review from three perspectives: first-time user, working musician, UI/UX designer. Example patches: keyboard + Helper + Alchemy, World Keys direct native tuning, gamepad drums, independent voice tracks and MPE-compatible instrument.

## Parallel milestones and release gates (proposed, not measured progress)

L0 Design and inventory: map existing shared APIs, current #172 / active draft claims, license and host contracts; keep existing standalone code untouched. Define fixture and ownership test matrix.
L1 Host spike: native aumi discovery and MIDI test plus aumu test synth, and Scripter compatibility baseline. Real Logic verification is required; passing auval alone is insufficient. Choose native format only after observed evidence.
L2 MIDI foundation: Helper, Microtonal, MPE, Router, Scale Assistant, Monitor; preserve native keyboard CC and held notes. Test duplicate sources, channel collisions, missing output, sustain and cleanup debt; first minimal module pack.
L3 Bridge and performance: device connection/role assignment, gamepad/drums and controller mappings; physical keyboard, Trackpad, Magic Mouse, Xbox and relevant phone/Touch Bar/lid cases as supported. Record true observed UI/MIDI/audio/hardware evidence separately.
L4 Instrument pack: World Keys, Drums, synth, then Strings; optional Voice/Choir after isolated CHIMERA licensing/build/MPE/Turkish/physical audio acceptance. No dependency on unfinished voice features for basic pack.
L5 Audio FX/advanced MIDI and user-facing packaging. Optional selected modules, independent uninstall/rollback, no overwrite of official CHIMERA or stable Instrument. Separate signed/notarized artifacts, manifest and checksums; user-level installer where appropriate. AUv2 user components are usually under ~/Library/Audio/Plug-ins/Components; AUv3 containing app in Applications. Do not require sudo or weaken Gatekeeper/CI checks. Provide a pinned one-line installer only after exact required jobs/artifact/signature checks pass.
L6 Release candidate: Mac native build and auval where applicable, actual Logic plug-in manager scan, sample rates 44.1/48/96 kHz and buffer sizes 32–512 where supported, automation, save/reopen, multi-instance state, bypass/stop, offline bounce, idle/live profiling, 30+ minute rehearsal, physical input and independent audible microtonal checks. Measure latency/jitter/dropouts/CPU, compare to baseline, record the exact revision and test counts. Run affected standalone regressions, product CI and separate RAG workflow per agent guide, distinguish PASS/FAIL/HOLD/NOT_RUN. No stable merge or release without explicit approval and relevant gates.

## References

- Apple Audio Unit MIDI processor type: https://developer.apple.com/documentation/audiotoolbox/kaudiounittype_midiprocessor
- Apple AU plug-in APIs: https://developer.apple.com/documentation/audiotoolbox/auaudiounit
- Logic Scripter: https://support.apple.com/guide/logicpro/use-scripter-lgce728c68f6/mac
- Logic Audio Units: https://support.apple.com/guide/logicpro/lgcp22a0dab0/mac
- AUv3 extension packaging and real-time DSP example: https://developer.apple.com/documentation/avfaudio/creating-custom-audio-effects
- Coordination: #172, current #470–#473 draft chain; isolated voice integration reference integrations/chimera-preview/README.md. Recheck exact current heads and gates before implementation.
