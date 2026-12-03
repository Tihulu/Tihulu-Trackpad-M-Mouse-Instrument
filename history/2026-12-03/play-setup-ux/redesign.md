# Play Setup redesign — musician-first proposal (owner review, not implemented)

Date: 2026-12-03. Audit base: #522 `6fc64d472aeac0e08d37e4964dc002ea0e6570d0`. Owner reports Play Setup is too complicated, specifically Air Drums setup, miniature kit layout, Xbox presets and custom assignment. This proposal is an editable design discussion, not a feature or acceptance claim.

## Exact source evidence

- `studio/Sources/NoSpeakerStudio/InstrumentBuilderView.swift` lines 108–155: one ScrollView combines Connect a device, shared outputs, keyboard, templates, Instrument Groups, roles, custom editor and Builder; page buttons scroll to distant anchors. Lines 899–1028: gamepad preset choice, Prepare, prepared mapping, bindings, output and Start use multiple states. Lines 260–307: separate Air Drums route editor and mobile instrument add controls. Lines 1198–1228: another Quick Start picker.
- `studio/Sources/NoSpeakerStudio/PerformanceGroupEditorView.swift` lines 925–984: another preset catalog and replace/add workflow. `MusicianQuickStart.swift`: one-phone Air Drums is motion snare only; other ready-to-edit presets exist.
- `studio/Sources/NoSpeakerStudio/GamepadMappingPanel.swift` lines 223–352: visual map, copy, presets, action, MIDI channel, analog calibration and advanced route editing share one panel. `GamepadFrame.swift` lines 36–50: current factory drum, melody and helper assignments. `docs/GAMEPAD_CUSTOM_MAPPING.md`: four slots; 64 routes; scoped binding and output gates; local haptic sound is not a sampled kit.
- `studio/Sources/NoSpeakerMac/RemoteLoopbackPageServer.swift` lines 1378–1540: eight mapped kit nodes with drag/resize/hide and browser-local layout persistence; motion stick uses selected target, neutral rearm and pulse timing. Changing target does not infer a 3-D hit. `RemoteDrumPads.swift`: existing eight logical drum controls; host-authorized targets only.
- Existing UX ledger UX-005/007/008/013/017/021/043/044/046/047/049/050/051 remains open.

## Proposed information architecture

One entry called Play Setup in both Basic and Pro. Home asks what the musician wants to play: Air Drums, Gamepad, Keys & Strings, Touch Pads, Air & Motion, Jam. Devices displays available hardware, not the primary instrument catalog. My Presets contains factory and user copies. Advanced / Instrument Builder is a separate destination, never a long section below setup. Keep active session strip and scoped Stop always reachable; Panic separately available. Basic and Pro use identical session/mapping models and paths; Pro reveals advanced inspector, not an independent workflow. Use compact adaptive macOS sidebar; phones use Play, Setup, Connection; tablets side-by-side stage/inspector when space permits.

## Air Drums Studio concept

Choose playing mode: one-phone Air Stick, two independent sticks, or touch drum pads. Spatial Drum Kit is a separately labeled future experiment, not exposed as working position detection. Step 1 select kit: Mini (kick/snare/hi-hat/high tom/low tom/crash), full existing eight logical slots (closed and open hi-hat, ride), custom. Show top-view kit. Step 2 pair phones by explicit distinct player roles, show sensor permission, motion-neutral state and selected target. A phone in current motion mode plays selected target; two assigned sticks can select from their authorized group pads. Offer left/right role selection and optional explicit kick input (controller or compatible mapped pedal only; no fictitious foot sensor). Show clear role restrictions, availability, conflicts, and route validation. Step 3 choose output (DAW drum instrument, verified local kit only if implemented; haptics explicitly not sampled drums), test one hit, explicitly Start. Use actual MIDI note/channel details in an expandable inspector. Show status stages: disconnected, paired, permission needed, calibrating, ready, running, cleanup/recovery. Visually mark armed/current target and last observed hit only when appropriate; distinguish emitted MIDI from receiver/audible evidence.

Kit editor: select a drum element to map a logical pad, rename, assign hand/source and MIDI note; drag to rearrange, resize, hide/show, snap to grid, warn on overlapping hit regions, reset and save named copy. Structural edits idle only, and target changes during play wait for neutral/ack. Reuse existing eight pad IDs and validated group routing rather than new parallel engine. A future spatial mode must separately prove relative orientation/position classification, cross-stick isolation, tracking loss, neutral rearm, safe thresholds, and measured latency on real devices; no claim that accelerometer alone yields absolute XYZ.

## Xbox Studio concept

One controller slot card per connected/assigned device, with visible disconnected/ready/running state. Choose a factory preset using visual cards: Drums (A Kick, B Snare, X closed hat, Y open hat, LB Clap, RB Low-mid tom, D-pad Up Crash, Down Ride, channel 10); Melody (A C4, B D4, X E4, Y G4, LX bend, RY filter, RT sustain, channel 4); Helper (LX bend, RY modulation, LT filter, RT sustain on selected existing melodic target); Drums + Helper (separate drum and melodic targets); Duo/Jam; optional existing pedalboard and XY presets. Card selection shows proposed actual map immediately; does not activate or overwrite a running/saved session. Choose available controller/slot explicitly when ambiguous. Output and receiver status in one compact step. Start explicitly only when valid. Test input monitor and audible test are distinct.

Custom map: interactive controller silhouette with clickable A/B/X/Y, shoulder buttons, D-pad, axes, triggers; a selected control opens contextual inspector. Name-first choices Drum / Note / Chord / Pitch Bend / Sustain / Modulation / Filter / Custom CC / Unmapped; only legal choices for input type. Advanced expands channel, CC, curve, dead zone, return/keep, hold/toggle and conflict details. Save As creates an editable user preset; copy maps between distinct slots with confirmation and optional channel remap. A single preset catalog and state projection should serve both Quick Setup and group editor without duplicating engine logic.

## Safety and interaction requirements

No MIDI, haptic, camera, microphone, LAN listener or pairing initiated by previewing a preset. Keep explicit permission/connection/start and existing scoped Stop/Panic/cleanup debt. Never silently replace saved or running mappings. Existing channel/route limits and capability checks retained. Standard/MPE and port ownership distinguished. UI cannot infer hardware, DAW or audible success from ACK. Structural edits frozen during live use; explicit safe stop/rearm. Reuse existing session models and stable endpoint IDs. Avoid high-frequency entire-view updates; use existing display reader and bounded telemetry.

## Proposed acceptance (new design checks, not new accepted product criteria)

- First-time player: find Air Drums/Xbox without Builder; choose a preset, see missing prerequisite with direct action, reach first audible/observed hit in three conceptual stages (choose, connect, play); no raw CC knowledge required.
- Musician: set two sticks and kit; safely retarget; change a single Xbox button; preserve other roles/presets; scoped Stop and disconnect; no channel collision; explicit drum receiver; use actual MIDI and separate audible observations.
- UI/UX: no unrelated panels on quick setup; selected vs active preset always visible; 640/800/1200-point windows and enlarged text; keyboard/VoiceOver; narrow device layout; no scroll hunting for Start/Stop; pairing denial and stale ACK recovery; reduced-motion support. Measure step count, errors, focus, geometry and first sound. Actual hardware remains open.
- Suggested phased implementation: navigation/state projection + preset unification; Air Drums Studio using existing kit and transport; Xbox Studio visual presets/contextual custom map; responsive/accessibility and real device rehearsal; spatial R&D separately.

## Review decisions

This is a proposal, not a merge or release. Discuss whether instrument-first landing, a dedicated Air Drums Studio, and a preset-first Xbox editor fit the owner. Do not modify the live app or preview pins before the owner confirms the design direction. Keep current #522 and other independent engineering work intact. No acceptance count change.
