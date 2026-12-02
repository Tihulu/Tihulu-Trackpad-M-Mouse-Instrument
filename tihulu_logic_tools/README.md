# TIHULU Logic Tools V2 — combined modules and multiplayer performance

The [CHIMERA listening rehearsal](instruments/voice/rehearsal/README.md) turns a bilingual rehearsal artifact into a page musicians can use offline. For a Force Touch trial, the [offline Mac rehearsal kit](instruments/voice/rehearsal/README.md#mac-rehearsal-kit) includes the matching Studio preview and the four WAVs. The following V2 design snapshot describes the wider Logic Tools suite.

Status: DESIGN ONLY, 2026-12-02. Owner revised the earlier 22-module proposal: combine related functions, support multiple simultaneous FX, explicitly include Touch Bar, and prioritize multiplayer jam and one-/two-phone Air Drums. This docs-only draft #474 remains independent of current Instrument and CHIMERA drafts; coordinate through #172. No claim of implementation, host acceptance, installation, or release.

## Product rules

- Keep Tihulu Instrument (Basic/Pro and standalone) as the complete product. Logic Tools is optional and usable without the full app. Do not fork existing scale, mapping, MIDI/MPE ownership, note lifetime, sequencing, or DSP engines; inventory and reuse compatible APIs with existing regression coverage. Keep internal feature modules composable but minimize visible plug-in families. Ship a useful small first pack before optional instruments or cosmetic FX.
- Six proposed product families, not six mandatory installations or a commitment to exactly six AU binaries. A family may need separate wrappers for MIDI FX and instruments because Logic distinguishes those plug-in types. Default to one combined UI per musical task, with individual enable/bypass and presets. Advanced tools (router, MIDI learn, monitor) are panels, not mandatory independent plug-ins.
- Optional lightweight Device Bridge owns hardware permissions, pairing, mapping, stable virtual MIDI ports and Jam routing. If Instrument is running, reuse the existing device owner or explicitly hand off; never run two capture drivers. Hardware-free region playback and ordinary MIDI keyboard workflows do not require Bridge. No microphone, camera, screen capture or network session starts by default.
- All existing product fixes, native macOS/Logic rehearsals and retrieval work continue independently. No production changes, merges, releases, installs, upstream edits or hardware activation authorized by this plan.

## Six product families and combinations

| Family | Host form | Combined features | Priority |
| --- | --- | --- | --- |
| Performance | MIDI FX, Scripter compatibility setting if needed | Scale lock, jazz/world scales, microtonal/EDO/custom tuning, MPE, keyboard wheel, bend, vibrato, sustain, expression, CC mapping/learn, router/monitor panels | P0 |
| Composer | MIDI FX | Chords, arpeggiator, step sequencer, ready songs, learning presets | P2 |
| Instruments | Software instrument | World Keys, synth, fretted/fretless strings, independent voice tuning; shared UI/preset family, separate AU only if engines or host constraints justify | P1 |
| Drums | Software instrument plus optional MIDI FX/Bridge mapper | Trackpad/Touch Bar/gamepad pads, one/two-phone Air Drums, velocity, custom kits, step sequencer, GM/custom output for existing Logic drum instrument | P0 |
| Voice | Software instrument | CHIMERA integration, language choice including Turkish after validation, independent voice/choir instances, microtonal expression | P2 |
| FX | Optional audio FX rack | Audio wah, vibrato, tremolo, expression and filter; optional experimental Haptic Send through Bridge | P3 |

MIDI wah/expression control in Performance is not an audio effect; map the control to a compatible instrument parameter or FX via verified host automation/sidechain/routing. Distinguish pitch vibrato (per-note MIDI or native voice) from audio-wide modulation. Do not duplicate standard Logic EQ/compression/reverb. Keep upstream attribution and existing license identities; verify rights for bundled samples, source and voice models. #473 remains an unaccepted CHIMERA integration reference; do not make first pack depend on it.

Recommended patches: keyboard -> Performance -> compatible Logic synth; gamepad -> Performance -> bass; keyboard -> Composer -> Performance -> MPE instrument; trackpad -> Drums; gamepad + phone -> Drums; Touch Bar -> Performance or Drums; Performance -> instrument -> FX. A user can use multiple family instances on independent tracks, or combine modules in one instance. Chain third-party FX only when their pitch/channel semantics are compatible; warn if a downstream MIDI processor destroys MPE, transposes after tuning, or rewrites pitch. Do not silently double-tune.

## Proposed folder tree (only README exists initially)

    tihulu_logic_tools/
      README.md
      shared_adapters/     # existing engine APIs, not duplicated engines
      midi_fx/performance/
      midi_fx/composer/
      midi_fx/drums_mapper/
      instruments/instruments/
      instruments/drums/
      instruments/voice/
      audio_fx/fx_rack/
      device_bridge/       # devices, Touch Bar, Air Drums, Jam
      scripter/            # tested compatibility settings
      presets/            # solo, hybrid, duo, four-/six-player jam
      examples/
      tests/
      packaging/
      docs/

## Pitch and expression contract (release-critical)

- Choose exactly one tuning owner per destination: native instrument independent voices, direct MPE, compatibility receiver, or off. Performance combines active contributions inside a single stateful pitch compositor: per-note microtonal tuning offset + optional per-note bend + vibrato + appropriate shared keyboard wheel/helper contribution. Master bend can be emitted separately only if receiver semantics and bend ranges are verified; never count it twice. Range/unit conversion, saturation policy and remaining headroom must be explicit, not silent.
- Preserve held-note tuning while other fingers play; turning off vibrato/bend returns to the note's tuned center, not 12-TET. Preserve keyboard pitch wheel, CC1, sustain, CC11, aftertouch and helper controls; define absolute-vs-relative arbitration, per-note/channel/source ownership, same-anchor overlapping notes, pedal and gain behavior, neutral/reset and cleanup debt.
- MPE lower zone example: master channel 1, members 2–16 (15 simultaneous member voices per zone). Match receiver bend ranges and master semantics; range is negotiated/configured, not assumed. Separate port/track for each MPE performer instead of partitioning one shared 16-channel port. Non-MPE channel bend affects all notes on that channel; warn and offer compatible synth/native engine rather than claim independent polyphonic tuning.
- Gate: keyboard + microtonal + physical helper + wheel simultaneously; held bass through 128+ other-hand attacks/releases; independently bend two voices; release vibrato without pitch drift; pedal held across changes; bypass/stop/reopen; inspect MIDI and measure audible cents separately.

## Device Bridge and Touch Bar (first-class)

One connection screen: Pair/Connect -> assign a device to a player/role -> choose destination -> Test Sound -> Ready. Store stable slot IDs and mappings (do not rely on Bluetooth discovery order or transient device names). Allow notes-only, helper-only, hybrid, pad, XY, pedals and split layouts. A device can control one track or explicitly send separate actions to multiple tracks. Show conflicts before enabling; no implicit duplicate note routes. Default routing is one device per role. Sharing one physical touch surface requires explicit non-overlapping zones or deliberate layered controls; release held actions before changing ownership.

Touch Bar modes: playable piano with scale-lock and microtonal keys, customizable pad/cymbal row, expression sliders, XY/strip pitch or vibrato, sustain and transport/scene controls via supported host commands. Support Touch Bar as its own instrument, helper to keyboard/gamepad, or drum/cymbal/pedal surface beside trackpad; show live geometry/hit targets and layout editor. AppKit NSTouchBar follows the focused responder chain. Test while Logic is foreground and plug-in window is focused, while switching tracks/windows, closing plug-in UI and opening the Bridge. Do not claim persistent global control or seize Logic's bar without verified supported mechanism. If unavailable, expose a focused companion window and phone/tablet alternative; no silent focus stealing. Test physical Touch Bar on compatible Macs, not a simulator alone.

Trackpad/Force Touch, Magic Mouse, Xbox 1–4, USB MIDI keyboard, phone/tablet, lid sensor, camera/LiDAR modes all remain device options as supported. Camera/D-Beam optional, not needed for Air Drums. Keep global pointer capture explicit with emergency release and only one hardware owner.

## Jam Mode — four to six musicians, one Mac and Logic project

Use independent, stable CoreMIDI virtual source ports for performer destinations (not one global MIDI channel pool). Normal keyboard can be direct or exclusively merged with helpers into its own port; never route both original and merged copies to same track. Bridge maps source IDs to output ports before host input filtering; ordinary MIDI bytes may not retain device identity after merging. Record enable / input monitor relevant Logic tracks with matching MIDI In Port and MIDI In Channel (All for verified MPE, explicit channel otherwise); do not use ambiguous All Inputs on all tracks. Logic can record several MIDI devices to separate tracks; simultaneous all-channel MPE routing across ports needs exact-version physical verification.

| Player / device | Virtual source / input | Logic track | Example |
| --- | --- | --- | --- |
| A / Xbox #1 | TIHULU Jam A | Bass | buttons = notes, stick = bend |
| B / Xbox #2 | TIHULU Jam B | Lead | scale/microtonal + vibrato |
| C / USB keyboard | direct port or TIHULU Jam C | Keys | chords, wheel, sustain, optional helpers |
| D / trackpad | TIHULU Jam D | Drums 1 | multitouch drum pads |
| E / phone 1 or phone 1+2 | TIHULU Jam E | Drums 2 | Air Drums (two phones may belong to one person) |
| F / Touch Bar, Magic Mouse or extra controller | TIHULU Jam F | Percussion / synth / assigned helper | independent pads, or control a chosen player's track |

Distinct output ports permit reuse of channel numbers across tracks; channel 10 can be a GM drum convention on independent ports, but does not choose a kit. Each destination's MPE allocator owns its own member zone. Same pitch on different tracks, simultaneous wheels/CC, two instances of same plug-in, independent tuning, disconnect and scoped Stop/Panic must not affect other players. Allow intentionally shared kit/track or a dedicated helper player, with explicit routing and ownership; never forward global panic to unrelated instruments. Provide project/patch templates for Solo, Duo, Four-player Jam and expanded six-player setup; do not claim automatic project creation/track assignment unless verified. Record each player to a separate region; distinguish raw input capture versus MIDI FX output. Verify host recording/replay, and provide explicit capture/print of transformed MIDI or audio where supported; preserve automation/tuning on save/reopen and offline bounce. No live hardware reliance for offline playback.

## TIHULU Drums and Air Drums

Drums family provides one compact pad editor with velocity curve, sensitivity, kit selection, note learn, kick/snare/toms, hats (open/closed with choke), cymbals and percussion. Select sound mode (internal licensed drum kit) or MIDI control mode (external Logic Drum Machine Designer/Sampler/other compatible instrument via mapped notes and host wrapper). Instrument and MIDI wrapper may be separate AU identities sharing mapping/preset schema; no duplicate triggering when both routes exist.

- Trackpad: physical 4x4 pad grid, touch or click trigger, velocity from supported input proxy or fixed velocity, customizable pad count, multi-hit and pressure/contact limitations documented; no false pressure calibration. Touch Bar: configurable pad/cymbal strip. Gamepad: buttons/drum notes, sticks/triggers as optional separate helpers or kick/hat pedal. Tablet/phone: screen pads or motion sticks. One controller can be hybrid drums + helper on a different explicit destination.
- Air Drums Solo: one iPhone/Android motion device as one virtual stick; choose hit zones/kit, optional onscreen kick or other device as pedal. Duo: two phones paired as independent left/right sticks in one kit, separate calibration and simultaneous hits; two separate players/kits also optional. Show handedness, zone, latency, battery/connection when available, test strike, sensitivity and velocity response. Use accelerometer/gyro and device motion via existing phone bridge; optional native companion if existing transport cannot meet reliable sensor permissions/rate/jitter requirements. IMU alone cannot track absolute 3D position reliably; use calibrated orientation/gesture zones and optional separately approved camera tracking rather than promise spatial accuracy.
- Pair via local LAN, explicit consent/QR or code, session-scoped auth, unique device identities, monotonic timestamps/sequence and bounded buffering. Reuse trusted transport, tolerate duplicate/out-of-order/late packets, avoid retrigger after reconnect, tune hysteresis/rearm for fast rolls and intentional flams, stop stale sessions, calibrate independently, no microphone or camera needed. Measure motion-to-MIDI and motion-to-audio latency/jitter separately under one and two phones, simultaneous local pads/gamepads, and network load. Physical tests include single strikes, rapid rolls, simultaneous left/right strikes, false swings, left/right remap, kick/hi-hat choke, loss/reconnect, no stuck note or impact on other players. Use safe grip/clear space; no striking objects with phones.

## Native integration and UX

1. Host gate: isolated Apple Silicon aumi passthrough (AUv2/AUv3 as necessary); confirm Logic discovery, MIDI events in/out, live/region playback, timing, bypass and two independent instances after reopen. Apple API type alone does not establish Logic compatibility. If not supported, ship Performance/Composer/Drums MIDI as named Scripter settings + Bridge where needed, clearly labeled with UI/host limitations. Scripter has no arbitrary hardware or native UI access. Instruments aumu; audio FX aufx; aumf only if verified MIDI-controlled audio routing works. AUv2 .component and AUv3 containing app packaging verified before claiming support.
2. Basic UI: device/source, preset, active module toggles, destination, Test Sound, bypass/reset. Pro expands tuning, MIDI learn, per-role assignments, channel/MPE/range, diagnostic and automation details; no separate window per helper. Device Bridge owns permission/pairing. Use host MIDI timing, sample offsets, transport, stable component identities/parameter addresses, versioned state and presets. Per-instance ownership; no shared mutable note state. No allocation, locks, logging, file/network/model work in audio render callbacks. Retain bound queues and cleanup debt.
3. UX review: first-time user, working musician, UI/UX designer; compact and narrow-window test, keyboard navigation, obvious blocked/optional states, Stop always available. Preserve existing stable app and native release identities.

## Parallel milestones and acceptance (not measured progress)

L0: inventory engine APIs and current #172 / active draft claims; document source/port ownership and shared pitch contracts. L1: Logic native host spike, Scripter fallback, minimal test synth, two simultaneous independent ports/instances. L2: Performance + Drums MIDI foundation; prove keyboard/Helper/MPE combination and basic pads. L3: Device Bridge/Jam priority: two Xbox + keyboard + trackpad on four tracks; Touch Bar focused/foreground cases; one-phone then two-phone Air Drums; extend to six performer slots. L4: native Drums and World Keys/synth, then strings; optional Composer and Voice after verified core use cases; existing CHIMERA draft remains isolated. L5: optional audio FX, selected-module installer, presets and documentation; signed/notarized artifacts, manifest/digests, safe rollback/uninstall; no overwrite of official CHIMERA or stable Instrument. L6: native build/auval where applicable plus physical Logic plug-in scan, recording, reopen, automation, offline bounce, idle/live profiling, 44.1/48/96 kHz and 32–512 buffer configurations where supported; 30+ minute four-player rehearsal and expanded six-player run. Measure latency/jitter/dropouts/CPU, compare baseline and report exact revision, test counts, PASS/FAIL/HOLD/NOT_RUN with separate UI/MIDI/audio/hardware evidence. Run affected standalone regressions, product CI and separate RAG workflow per current AGENTS.md. Do not weaken existing CI or preview installer gates; no stable merge, release or installation without explicit approval and relevant evidence.

First release target: Performance + Drums MIDI mapping + Device Bridge/Jam presets; native Drums/World Keys as validated follow-on. Not all six families must be finished to make the first package useful. Every other family optional.

## Verified technical references

- Logic MIDI FX chaining: https://support.apple.com/guide/logicpro/lgcef1c11e8f/mac
- Logic multi-device / multi-track recording: https://support.apple.com/guide/logicpro/lgcp8a4693ee/mac
- Logic MPE and receiver range: https://support.apple.com/guide/logicpro/lgcp8f599497/mac
- Audio Unit MIDI processor type (not proof of Logic discovery): https://developer.apple.com/documentation/audiotoolbox/kaudiounittype_midiprocessor
- Apple Touch Bar responder chain: https://developer.apple.com/documentation/appkit/nstouchbar
- Apple Core Motion: https://developer.apple.com/documentation/coremotion/cmmotionmanager
- Coordination: #172, draft #474; #472/#475 standalone and #473 CHIMERA remain independent. Recheck exact current heads/gates and read AGENTS.md before implementation.
