# Tihulu Instrument product acceptance

Scope v1 was frozen on 2026-11-29 for the supplied continuation brief. It covers
the known A–K scope and the matching master-plan backlog. Recovering additional
approved requirements requires a new scope version. Treat the detailed
[master plan](../studio/docs/UNIVERSAL_INSTRUMENT_MASTER_PLAN.md) as the feature
backlog and the [regression ledger](REPORTED_PERFORMANCE_REGRESSIONS.md) as the
record of reported performance defects. This page tracks acceptance evidence.

## Source review coverage

| Source and date | Reviewed coverage | Still needed |
| --- | --- | --- |
| Maintainer continuation brief, 2026-11-29 | Mission, priorities, A–K scope, three review perspectives, progress rules and checkpoint constraints | Recover exact historical variants before closing disputed requirements |
| [Coordination #172](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172), 2026-11-26 to 2026-11-29 | PR description, early ownership/timing findings, selected later checkpoints including the Basic/Pro decision and R66–R75. The record contains 725 comments | Review older sections by module. Historical native timing failures and later passing runs both remain evidence |
| [R75 draft #427](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/427), 2026-11-29 | Exact head, MPE/Both/string changes and physical acceptance boundary | Instrument and receiver evidence |
| Current checkout, 2026-11-29 | Root guidance, README, capability/SDK maps, roadmap, regression ledger, R66/R68/R74/R75 notes, relevant native source and exact-R76 verification | Complete module-by-module source, design, and integration audit |
| ChatGPT project history and chat-linked files, 2026-11-23 to 2026-11-29 | Exhausted the active and archived history indexes and reviewed returned text from all 65 project-linked chats. The last chat opened in the browser after the native reader timed out. Preserved the recovered attachments privately, including all five design screenshots from the public handoff. The current project Instructions field and Sources tab were empty. Reconciled the recovered references with the R88 source and the [pinned public handoff](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/9d126e2158292e8a1a8e92e7b2987a4656c281e6/docs/CHATGPT_TRACKPAD_CONTEXT_HANDOVER_20261129.md) | Some older turns and in-chat widget source files remain unavailable. Four reply records remained unresolved at the Nov 30 retry. The private source inventory records coverage per item |
| Supplied continuation prompt and pasted brief, 2026-11-29 | Fully reviewed. Unchanged byte copies stored under the local ignored `.instrument-context/originals/` | Neither file contains a raw project conversation export |

The full R75 reply identifies 73.76% / 26.24% as a carried-forward engineering
estimate. It supplies no reproducible overall acceptance denominator. Its
R75-only 73.13% was a separate estimate. Both are non-comparable with v1. The earlier 28/34 roadmap tally
counts a legacy checklist and is retired as an overall product measure. Stable
release remains HOLD. Live native Sound/MIDI activation, physical acceptance,
merging, installing and publishing are separate decisions. Only three recurring
product perspectives apply. R76 clarifies the live label from **Contact Pressure**
to **Contact Size**. The stored Press value retains its behavior. The native
primary button stream remains an unscoped observation.

## Decisions recovered from direct user messages

| Source date and requirement | Decision and evidence boundary |
| --- | --- |
| Nov 29, review and progress | The UI/UX designer, musician and first-time user reviews supersede the earlier scientist/developer persona suggestion. The same messages require continued autonomous work and progress deltas. |
| Nov 29, B and F | Basic/Pro differ in workflow and density. Locked and manually allowed piano keys must look different and be selectable. Jazz practice needs optional scale locking. Validate against #417, #416, the recovered Scale Practice reference and the jazz regressions before closing native parity. |
| Nov 28, G, J and K | The Voice Market is optional, with installed system languages available and macOS say/AVSpeech retained for Turkish as a starting path. The requested Imperial March Ready Song is specifically played by trackpad sensor, with lawful local content required before playback can be accepted. Audit used sources and add readable credits in About. The recovered Voice references show missing optional Piper. |
| Nov 27, K and coordination | Retrieval and vector matrix work should progress alongside product work. Repository rules require explicit local embedding provenance for semantic/hybrid measurements. The older temporary staffing/posting protocol is historical; the current instruction is one session and authorized draft checkpoints. |
| Nov 23–29, B, F and K | The recovered physical keyboard design shows standard piano geometry, scale lock and a per-key permission editor. The later user correction requires distinct locked and manually allowed states and selectable exceptions. R88 has separate visual and accessibility states. Native USB-to-DAW behavior remains F3/F4. The recovered approved-era icon asset matches the tracked icon byte-for-byte. K3 covers ongoing identity and asset provenance review. |
| Nov 25–27, D, H and I | The user requested phone/tablet selection of XY, piano, drums, pedal, bend and gyro on the device, assignable Xbox joystick X/Y, and inverted-device hand control as an instrument or Helper. H2/H4 and I2/I3 cover measured-depth capability, mode transitions and mixed-device acceptance. |
| Nov 27, G | Bass grooves and solo riffs must follow the selected key and genre, with a randomize action and generation controls such as complexity. The R88 generator panel exposes these controls. Musical, live transport and broader composer acceptance remain under G3/G4. |

## Scope and evidence

Each numbered criterion has weight 1. Four criteria in each of eleven modules
give scope weight 44. Checked criteria passed at the named revision for their
stated evidence layer. Each unchecked criterion earns zero. Subfeatures listed
under a criterion retain scope and must meet the whole criterion before it earns
weight. The P1–P6 labels express execution priority, with P1 highest.

| ID / module and source | Priority and dependencies | Acceptance criteria and implementation evidence | Remaining work |
| --- | --- | --- | --- |
| A · Surfaces and expression. Brief A and R66–R75, Nov 29 | P3. C, D, E, F | **A1 ✓** Offline piano, string, drum and chord target selection with aim/held separation and release ([surface parity](../studio/docs/INSTRUMENT_SURFACE_PARITY_R66.md), NaturalSurfaceContact regressions). **A2 ✓** Native-compiled fretted/fretless string projection with per-contact bend, glide and tuned MPE/Both (R75 exact CI and pitch regressions). **A3 ○** Useful expressive piano/chord/arpeggiator, combined slide/bend/vibrato and configurable string selection across supported surfaces. **A4 ○** Physical musical acceptance for trackpad, mouse, camera, gamepad, phone and tablet routes. | Prove string transitions and combined controls on devices. Audit per-surface play/visual/animation parity and expressive piano. |
| B · Basic / Pro. Brief B and #417, Nov 29 | P4. A, C, E, K | **B1 ✓** Shared settings/density policy keeps active and recovery sessions visible (`interfaceDensityNeverHidesActiveOrRecoverySessions`). **B2 ✓** Incompatible saved MIDI split has a visible recovery and tuning guidance follows selected MIDI mode. R77 exact CI and focused regression passed. **B3 ○** Shared groups/layouts/presets survive view change and every core page passes resize/accessibility review. **B4 ○** Observed clean start to first sound in both Basic and Pro. | Run real-app first-note, VoiceOver, resize and active-session mode-switch acceptance. |
| C · Touch, capture and clicks. Brief C, R68/R75 and regression ledger, Nov 25–29 | P1/P2. D, E, native registration | **C1 ✓** Automated touch-size trigger, scoped sustain and stale/capture safety behavior (`activeTouchControlsKeepExplicitTriggerAndVelocityChanges`, `nativeTouchUnknownDevicesCannotReleaseOrTriggerTrackpad` and capture policy tests). **C2 ✓** Offline physical-edge note assignment and loss/ambiguity retirement, plus accurate threshold labels (R76 four named regressions and macOS build). **C3 ○** Native Play on Click through supported source evidence or explicitly approved association, ordered delivery, sustained holds and independent click pedals. **C4 ○** Physical trackpad/mouse and Logic rapid playing, multitouch, capture recovery/Escape and separate haptic/speaker proof. | Validate native source evidence before wiring the gate. Retest stalls, missed notes, pressure support and sustained retrigger with actual hardware. |
| D · Helpers and ownership. Brief D and #172, Nov 26–29 | P1/P2. C, E, H | **D1 ✓** Independent sustain/effects and scoped release with no CC7/CC11 gain spike (`helperGainReleaseNeverSendsMaximumAndDoesNotKeepOwnership`, `sharedTouchPedalOffKeepsIndependentHelperOwner`). **D2 ✓** Bounded local Relative clutch policy with explicit virtual/receiver evidence (`NativeHelperRelative*` tests, [acceptance boundary](../studio/docs/RELATIVE_SEQUENCER_NATIVE_ACCEPTANCE.md)). **D3 ○** Reconcile absolute/relative XY and XYZ, actual DAW feedback, latch/slide semantics and adapters across applicable sources. **D4 ○** Physical sustain-only wire/audio isolation and end-to-end relative handoff acceptance. | Check CC64-only with held keyboard notes and measured DAW levels, then trace camera/gyro relative paths. |
| E · Groups and DAWs. Brief E and #172, Nov 26–29 | P1/P2/P4. D, F, I | **E1 ✓** Independent group identity and scoped leases/cleanup in automated tests (`groupEndpointPlanIdentitySurvivesArchiveRenameAndReorder`, `groupPhysicalChordExpiryStopsSecondNoteAndRetainsIndependentEndpoint`). **E2 ○** Complete 4–6 instrument concurrency matrix with actual port/channel/MPE budget, safe stop/panic and cross-device ownership. **E3 ○** Real Logic notes, tails, expression, MPE and Continuity audio-route regression. **E4 ○** GarageBand and other DAW compatibility and validated routing recovery. | Validate admitted port budgets and real receivers, including collisions, disconnected clients and failed cleanup. |
| F · Scales and tuning. Brief F and #393–#416, Nov 29 | P3. A, E | **F1 ✓** Jazz presets plus tonic-aware exact key lock/highlight (`jazzScaleLockAcrossEveryTonicAndMIDIKey`, `jazzScreenPracticeLockHighlightsWithoutRemapping`). **F2 ✓** Exact cent/MPE projection for multiple string divisions and portable playback math (R75 pitch tests). **F3 ○** Native USB ingress and cross-surface permission/remap parity, source-reviewed Turkey/Iran/Levant and subsequent makam entries. **F4 ○** Physical/DAW verification of microtonal polyphony, receiver range and accepted musical usability. | Audit full library provenance and USB-to-DAW case, then exercise same tonic/exception across surfaces. |
| G · Sequencers, chords, songs and drums. Brief G, #172, master plan, Nov 26–29 | P3/P4. A, E, F | **G1 ✓** Bounded sequencer/Ready Songs import and scoped transport (`readySongTransportRepeatedNotesAndRetirementAreScoped`, `readySongImportRejectsChordsAndOverlapsRatherThanFlattening`). **G2 ✓** Offline generator styles, keys, bass/solo range and shared jazz presets (`melodicGeneratorRespectsKeyRegisterAndClipBounds`, `generatorSharesEveryJazzPresetAndPreservesLegacyScaleIdentifiers`). **G3 ○** Full chord/arpeggiator/JSON content and editable drum/cymbal reassignment with active-pad confirmation. **G4 ○** Physical tempo, live remap and arrangement acceptance with lawful song content. | Keep Imperial March as an unavailable named content request until authorized local MIDI is available. Verify transport/arp sync and snare-to-ride cleanup. |
| H · Sensors. Brief H and Air/mobile native docs, Nov 27–29 | P5. D, E, I | **H1 ✓** Offline camera gesture hysteresis, tracking-loss retirement and measured-vs-estimated depth policy (`airThereminPinchGateHysteresisAndLoss`, depth model tests). **H2 ○** Complete per-device camera/lens/zoom/orientation, two-camera/phone, gyro and calibration capability matrix. **H3 ○** Custom Touch Bar and calibrated lid controls verified with concurrent instruments. **H4 ○** Physical tracking, two-hand/phone Air Sticks, supported depth and recovery acceptance. | Probe available hardware under explicit permission. Verify front/rear/inverted behavior and simultaneous ownership. |
| I · Gamepad, mobile and Jam. Brief I and Mobile/Jam docs, Nov 26–29 | P5. D, E, H | **I1 ✓** Automated peer note isolation, disconnect fences and bounded local web ownership (`remotePeerReleasePreservesOtherPeerAndLocalOwners`, `remoteGroupBridgeDisconnectSuppressesQueuedOnsetAndPreservesOtherSource`). **I2 ○** Native iOS/Android and Web capability/transition parity, IP/QR/Wi-Fi/Bluetooth evidence separately. **I3 ○** Multi-controller, multi-phone and ready Jam combinations with truthful live/simulated roles. **I4 ○** Physical throughput, reconnection, held transitions and independent MIDI/haptics acceptance. | Verify platform matrix and three-device Jam, four gamepads and scoped stop. Treat Bluetooth as its own capability. |
| J · Audio, speech and models. Brief J and [offline voice](OFFLINE_VOICE_SETUP.md), Nov 26–29 | P5. C, E, K | **J1 ✓** Installed voice language mapping and validated optional model catalog/import (`voiceLanguageCatalogGroupsAllInstalledLocalesWithoutPrefixCollisions`, `voiceCatalogRejectsMalformedOversizedAndUnsupportedCatalogs`). **J2 ○** Complete Voice/market optional behavior and reconciled local/remote model decisions. **J3 ○** Complete PTT/record key, audio and live speaker profile and recovery acceptance. **J4 ○** Physical EN/TR/DE voice and Speaker intelligibility, permission, capture timing and audio-route checks. | Validate installed vs optional voices, authorizations and content provenance. Compare local speech profiles and conventional audio separately. |
| K · Presets, docs and distribution. Brief K and master plan, Nov 27–29 | P4/P6. All release-facing modules | **K1 ✓** Verifiable SDK, external consumer and lexical RAG provenance (R76 local verify and RAG CI). **K2 ○** Full Builder, workspace/preset portability, knobs/layouts, accepted CLI/agent options, diagrams/demos, Logic/GarageBand guides and EN/TR/DE coverage. **K3 ○** Branding, licensing attribution inventory, signing, notarization and candidate package approval. **K4 ○** Clean install, update, uninstall, rollback and release acceptance on physical systems. | Keep optional helpers off by default. Review licensing drafts #399/#400 separately from a release decision and audit compatibility identities. |

## Reproducible progress

The reconstructed R75 baseline credits A1–A2, B1, C1, D1–D2, E1, F1–F2,
G1–G2, H1, I1, J1 and K1. R76 closes C2. Verified v1 progress moves from
15/44 (34.1%) to 16/44 (36.4%), a gain of 2.3 percentage points. Overall
remaining is 28/44 (63.6%). No implementation estimate is used. Each module's
remaining contribution is `100 × unchecked criteria / 44`. Each module's own
completion is `100 × checked criteria / 4`. Calculate totals from counts
before rounding. The physical, DAW and observed first-sound subset comprises
A4, B4, C4, D4, E3, E4, F4, G4, H4, I4, J4 and K4. It is 0/12 accepted.
R77 closes B2 after product CI including packaging. Scope v1 now has 17/44
accepted, with 27/44 remaining. R78 is a partial H3 implementation slice and
does not accept the broader concurrent Touch Bar and calibrated lid criterion.

| Metric | Previous verified checkpoint | Current recorded | Change (pp) | Remaining |
| --- | ---: | ---: | ---: | ---: |
| Overall scope v1 | 36.4% (16/44, R76) | 38.6% (17/44, R77) | +2.3 | 61.4% |
| R76 click package | 0/6 before work | 66.7% (4/6) | +66.7 | 33.3% |
| R77 routing correction | 66.7% (2/3, local) | 100% (3/3) | +33.3 | 0% |
| Physical/DAW/first sound | 0/12 | 0/12 | +0 | 100% |

| Module | Weight | Complete | Remaining | Contribution to overall remaining |
| --- | ---: | ---: | ---: | ---: |
| A — Surfaces | 4 | 50% | 50% | 2/44 |
| B — Basic/Pro | 4 | 50% | 50% | 2/44 |
| C — Touch and capture | 4 | 50% | 50% | 2/44 |
| D — Helpers | 4 | 50% | 50% | 2/44 |
| E — Groups/DAWs | 4 | 25% | 75% | 3/44 |
| F — Scales/tuning | 4 | 50% | 50% | 2/44 |
| G — Sequencers/chords/drums | 4 | 50% | 50% | 2/44 |
| H — Sensors | 4 | 25% | 75% | 3/44 |
| I — Mobile/gamepad/Jam | 4 | 25% | 75% | 3/44 |
| J — Audio/voice | 4 | 25% | 75% | 3/44 |
| K — Presets/docs/distribution | 4 | 25% | 75% | 3/44 |
| Overall | 44 | 38.6% | 61.4% | 27/44 |

## Handoff and next action

- Last verified checkpoint at writing: `codex/r76-click-note-gating`,
  `7a664dd83496f00d85604cef7c0f24475e6cad97`, [product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46244368856)
  and [RAG](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46244368857) passed.
  Clean local source passed macOS test/build, CLI, SDK consumer and provenance
  checks (152 XCTest and 1,512 Swift Testing methods). Lexical matrices measured
  engine 3/4, app 3/3, docs 3/3, with the new click query at file rank 1.
  Semantic/hybrid cells were NOT_RUN. The Turkish tuned export query missed
  its expected file at k=8. Preserve this benchmark finding.
- R76 phase: 4/6 items complete (66.7%). Native adapter and physical acceptance
  remain open. R77 addresses B2. UI/UX: surface the disabled-start reason near
  Start. Musician: keep split/channel intent until explicit recovery and make
  tuning advice agree with MPE. First-time user: recover without opening Pro.
  R77 criterion gates are code review, focused regression/native compile, and
  exact candidate CI. Real-window and through-to-sound checks remain B3/B4.
- R77 `cdfa23470a6f8e998553cbe972f721d4ecddb494` is pushed. Clean exact local
  verification passed, including 152 XCTest and 1,513 Swift Testing methods,
  native compile, SDK, CLI and lexical provenance. The new channel conversion
  regression covers duplicate and out-of-range inputs. Product CI
  [46249436428](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46249436428)
  passed including packaging for that commit. Exact RAG
  [46249436383](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46249436383)
  passed. B2 is accepted at the automated layer. Gate K in the Mac checklist
  covers the first-time and musician flows still awaiting real-app evidence.
- Local host: MacBook Pro with Apple M2, macOS 26.3.1 (a), Xcode 26.6, Swift 6.3.3;
  `git`, `gh`, `node`, `python3`, and `xcrun` available. The original SSD
  generates AppleDouble metadata in SwiftPM source folders. An exact-commit
  temporary checkout on a local volume allows a clean verification run. Keep
  the user's working copy and sidecars intact. Three AppleMultitouchDevice
  registry entries were visible. Registry entries alone do not identify three
  independent usable devices. No physical devices or DAWs
  were exercised by these builds. Studio startup prepares the engine and can
  play the greeting, so this run did not launch the live application.
- Next P1/P2 package: inspect pointer-event provenance and define a scoped
  native click admission adapter with a common clock, complete contact
  evidence and a dedicated release path. Validate contact continuity and
  actual click source behavior before exposing Start on this mode. Existing
  [Mac acceptance](../studio/docs/MAC_HARDWARE_ACCEPTANCE.md) covers safe
  capture and Panic. Add a repeatable click/MPE hardware recipe with the adapter.

### Touch Bar and hardware phase (R78/R79)

- R78 changes native/onscreen gesture release, shared-MIDI scope and visual
  sustain state. Its four checks are scoped regression, native compile,
  isolated real-app launch, and exact GitHub product CI. Physical BAR and H3
  concurrent hardware acceptance remain separate.
- R79 acceptance has four equal checks: complete the Mac and optional-device
  evidence workflow, build and validate the inspection-bundle tool, observe
  Basic/Pro layout in the resulting app, and verify the exact candidate in CI.
- The [guided hardware session](../studio/docs/GUIDED_HARDWARE_SESSION.md) tracks
  per-device cases and prepares a short DAW pass. Mac model `Mac14,7` has a
  physical Touch Bar by Apple specification. Contacts and tactile reactions
  still need the user at the laptop. Trackpad, Magic Mouse, Touch Bar, lid,
  MIDI, camera, measured depth, gamepad and mobile gates remain NOT RUN.

### R78–R81 verification and next live gate

| Package | Evidence recorded before the R81 candidate | Open check |
| --- | --- | --- |
| R78 `f307445` | Local full verification passed with 152 XCTest and 1,514 Swift Testing methods. Scoped release regression passed. The native Studio window opened in an isolated debug bundle with startup hardware disabled. [Exact RAG](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46252274687) and [product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46252274774) passed. | Hardware BAR and grouped H3 remain open. |
| R79 `ef1e9d0` | Native build passed. Real window review showed the keyboard and scoped release in view before setup. Pro expanded setup and Basic collapsed it. The selected Trackpad output survived switching mode without arming. The signed bundle tool accepted the debug build and rejected a binary without its marker. Real-window R77 rerun recovered the disabled Start using **Use Shared MIDI Channel** while Advanced stayed closed. [Exact RAG passed](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46252720933). | [Exact product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46252721176) was still running at the evidence check. Broader B3 and first-sound B4 remain open. |
| R80 `c2817e3` | Native CLI built, black-box boundary tests passed, and the local snapshot found three anonymous matching service records with unavailable usage/element evidence. This is not click attribution. [Exact RAG passed](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46253013366). | [Exact product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46253013337) failed the same catalog assertion on core and macOS. R82 repairs it. A physical edge and registration match are still needed. |
| R81 `d9a1f5d` rapid native taps | Both focused rapid-repeat tests passed, as did local compilation and all 152 XCTest and 1,516 Swift Testing methods. The full verification script then caught a missing `pointer descriptors` claim in the SDK capability manifest. [Exact RAG passed](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46253269184). | Keep the failure and validate its R82 correction. [Exact product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46253269185) was still running at the evidence check. Physical same-key rearticulation remains BAR. |
| R82 `1336800d9038789e55a460829c93799a37e8a69a` | Aligned the capability catalog with executable help. Full exact local verification passed again with 152 XCTest, 1,516 Swift Testing methods, Studio build, CLI contract, external consumer, 15 repository index tests and source validation. [Exact RAG passed](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46253583780). | [Exact product CI passed](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46253583457), including 18 isolated native MIDI fixtures and Preview DMG packaging. The downloaded DMG also passed local checksum, signature and checkout verification. |

| Follow-up metric | Before | At handoff | Change (pp) | Remaining |
| --- | ---: | ---: | ---: | ---: |
| R78/R79 Touch Bar release and UI phase | 0/8 | 87.5% (7/8) | +87.5 | 12.5% |
| R81 tap work package | 0/4 | 75% (3/4) | +75 | 25% |
| R82 catalog work package | 66.7% (2/3 at handoff) | 100% (3/3 with product CI) | +33.3 | 0% |
| UI accessibility and first sound (B3/B4) | 0/2 | 0/2 | +0 | 100% |
| Stable acceptance (K3/K4) | 0/2 | 0/2 | +0 | 100% |

R82 was the tested runtime baseline at this handoff. The later notes
checkpoint adds evidence and scope documentation. Product branches and the
prior failed CI run are retained for comparison. The R77 continuation
addendum was preserved unchanged in the private local inventory. See the
post-R88 reconciliation for attachments recovered after this checkpoint.

The R80 lexical benchmark measured engine 3/4, app 3/3, docs 3/3 at k=8.
The historical Turkish export query remains missed. App MRR declined from
0.667 at R77 to 0.611 at R80 despite equal hit rate. Semantic/hybrid remain
NOT_RUN. Preserve the comparison and review ranking before stable acceptance.

Touch Bar UI reviews: the designer found the playable strip buried below setup
in Basic mode, the musician found a shared-route cleanup gap and masked rapid
same-pitch taps, and the first-time flow now puts output selection before play.
Hardware validation, resizing across the wider app, and first-sound studies
remain open. For stable readiness, K3 and K4 are still 0/2 accepted. Historical
source coverage carries forward with no newly recovered private project files.

Use the guided BAR, CL and LP cases next. Confirm native repeated taps and
deactivation cleanup before adding drum or transport zones. The click adapter
still needs proven per-device edges and explicit physical authorization for
the observation session. Keep model verification and physical acceptance
separate. Standalone Basic/Pro, trackpad/mouse, lid, instrument groups and other
performance work can continue independently on the draft branch.

### R82 batch acceptance follow-up · 2026-11-29

| Check | Result | Evidence |
| --- | --- | --- |
| Screen piano repeat | PASS | A pair of automated C4 presses produced Note On, Note Off, Note On, Note Off on channel 1. The onsets were 125.9 ms apart at the CoreMIDI monitor. |
| Touch Bar note ownership | PASS · automated core | Three focused cases passed, covering rapid rearticulation, shared or sustained pitch ownership, and scoped release with an independent note and tilt. |
| App deactivation and concurrent MIDI | NOT RUN · confirmed transition | The CI Preview sent C4 and sustain through the shared output while the separate sequencer sent notes. Activation markers never showed a Studio-to-other transition, so release and continuity at that boundary remain open. |
| USB MIDI keyboard availability | PASS · preflight | CoreMIDI detected the connected USB MIDI source. A 10-second receive-only monitor confirmed source presence and cleanup, with zero callbacks and packets. Played notes, pedal and disconnect remain open under USB. |
| Repeat UI review | BLOCKED · desktop approval | The inspection bundle built and its signature verified. Computer Use access to that bundle was declined by the desktop permission layer. Prior R79 and R82 screen evidence remains recorded. |

The fixture inventory guard was updated after the external checkout exposed
binary AppleDouble sidecars alongside Swift tests. It still compares every
Swift fixture declaration with the mandatory workflow schedule.

Overall verified acceptance stayed at 38.6% (17/44, +0 percentage points,
61.4% remaining). Physical, DAW and first-sound acceptance stayed at 0/12.
The separate BAR rapid-repeat, focus-release and concurrent-source checks
remain 0/3 physically verified. See the module table above for the remaining
scope. Device and packet records are retained locally.

R83 `dfd132fdcab7e6551d50431e52df24f664d7ee43` passed [product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46259079434)
and [RAG CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46259079503).
The downloaded Preview DMG passed checksum, signature, commit and read-only
mount cleanup checks. An offline six-channel playback run processed 48 note-ons
and 48 note-offs with zero outstanding notes. All 192 injected delivery-fault
scenarios cleared their owned notes. The R83 lexical benchmark measured
engine 3/4, app 3/3 and docs 3/3 at k=8. Semantic and hybrid remain NOT RUN.

### R84 screen piano accessibility

Each on-screen piano key exposes its own button, pitch and scale status.
Keyboard and assistive activation play a 180 ms tap through the selected
Touch Bar output. Pointer input continues to sustain a note until release.
The tap has independent ownership, so its release preserves the same pitch
when a native, pointer or ribbon owner is still holding it. Scale locking,
leaving the view, profile changes and scoped release retire pending taps.
Broader VoiceOver, minimum-window and first-sound acceptance remain B3/B4.

R84 `eb27d08ccd6a44e2042db74cd7edfe0b5ff46eb4` passed the complete local
suite (152 XCTest and 1,517 Swift Testing tests). The isolated macOS preview
exposed separate keys in Basic and Pro and disabled C-sharp under a C-major
scale lock. The [first product run](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46260598912)
reported a 576 ms MIDI gate against the 350 ms upper bound. An independent
[product run](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46261437716)
passed the same native fixture schedule on the unchanged commit and produced
a locally verified Preview DMG. [RAG CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46260598740)
passed. The lexical matrix remained engine 3/4, app 3/3 and docs 3/3 at k=8.
Semantic and hybrid remain NOT RUN.

### R85 on-screen sustain and controller feedback

Slide-to-lock sustain adds a focusable Lock sustain button. The button and
pointer pad share the screen's pedal owner. A keyboard unlock leaves a held
native pedal active. A button activation during a pointer slide leaves the
gesture in control. Existing page, focus and profile cleanup still apply.

The on-screen performance sliders expose their assigned control names to
assistive technology. Scoped release restores their resting display values
while a retired pointer edit remains fenced until release. Receiver and
physical BAR checks remain in the guided hardware session.

R85 `ca3b2cac3bb28c1bd59fbac340987e6d7b158018` passed [product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46262825983)
and [RAG CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46262825944).
Local verification ran 152 XCTest and 1,518 Swift Testing tests. The isolated
app showed the lock action and named sliders in Basic and Pro. Scoped release
returned the Vibrato display from 63% to 0%. The downloaded Preview DMG
passed signature, checksum and exact checkout verification.

### R86 simultaneous Hold sustain

Native and on-screen Hold now track separate owners through the same pedal
state machine as Slide to Lock. The routed pedal releases when the last
owner lifts or cancels. Hold ignores latch requests, and Toggle keeps its
separate explicit action. The screen Hold pad reports its own gesture state
and points keyboard users to the lock action in Slide to Lock. Focus, profile
and scoped stop still retire the applicable owners. Test the physical receiver
through BAR before closing the broader acceptance criteria.

R86 `f836cd1a05830cbe90dea69ff4aa48f19217c811` passed [product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46265228986)
and [RAG CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46265228924).
Local verification passed with 152 XCTest and 1,520 Swift Testing tests.
The isolated app retained Hold across Basic and Pro and showed the separate
Toggle action. The downloaded Preview DMG passed exact checkout validation.

### R87 ribbon and simulated lid handoff

A ribbon release on the shared pitch-bend target now lets an armed, idle
lid simulator wait for its first input while the ribbon returns to neutral.
After the simulator has attempted a value, a late release from the other
control leaves that value in place. Fresh Touch Bar input still takes over
the shared destination. Scoped release on the legacy MIDI route preserves
the simulator target after an output attempt. Physical receiver and live lid
checks remain part of hardware acceptance.

R87 `5926cb995994eaf2a4063143f842b9943abe514a` passed [product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46266615841)
and [RAG CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46266570753).
The full local suite passed with 152 XCTest and 1,522 Swift Testing tests.
The isolated app kept the simulator output idle while applying a preset and
releasing Touch Bar controls. The Preview DMG passed checkout verification.

### R88 scoped release on Trackpad and Both

Releasing Touch Bar notes and controls now leaves the lid simulator armed
on Trackpad and Both. Once the simulator has supplied a value, the scoped
release retains that value and clears manual notes, sustain and the other
controllers. With Both, the dedicated endpoint preserves only the selected
controller on its original channel. If cleanup fails, the simulator stops,
its target is neutralized where possible, and unconfirmed releases stay
pending for recovery. Disarm and Panic still clear the full output.

Automated regressions cover the exact MIDI target, failed cleanup and local
bend/expression. Physical BAR, concurrent receiver and live lid checks remain
open. Overall scope remains 17/44 accepted.

R88 `8a7a4b244a9f14f77fa1bde9d8b50ae60f7aaec1` passed [product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46279899995)
and [RAG CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46279914309).
Local verification passed with 152 XCTest and 1,525 Swift Testing tests.
The isolated UI retained the unarmed Both route across Basic and Pro, and
manual scoped release reset Vibrato. The native focus transition was
unconfirmed. The downloaded Preview DMG passed exact checkout verification.

### Project source reconciliation after R88

Five recovered design screenshots cover the Touch start state, Basic/Pro
workspace, standard piano geometry, guitar string selection and the original
failed bend display. The related answers explain nearest-string acquisition,
Lock/Glide, and signed displacement from the initial touch position. The
designs inform A3 and C3. Physical input and receiver checks stay open.
The separately recovered Voice captures show absent optional Piper with a
selectable Turkish system voice. R88 presents Piper as optional. Native
synthesis and Voice Market acceptance remain J2/J4. The historical 60, 30
and 4 haptic failures in one capture refer to separate negative-control
runs with a separate corrected-source result.

The recovered Nov 26 engineering brief records twelve workstream weights
and a reproducible 63.17% historical development estimate. The later R75
73.76% estimate lacks its own weighting inputs in the recovered record.
The source review updates the interpretation of existing criteria.
Verified acceptance v1 remains 17/44 (38.6%, +0 percentage points).

The recovered R23–R28 conversation reinforces the existing Relative Control
and Sequencer gates for scoped MIDI cleanup, loss of authorization, and
receiver recovery. Its historical acceptance checklist contains 24 physical
cases, all recorded as unexecuted. GitHub records the R23 queue-handoff
failure and a later async semaphore build failure on two successor drafts.
Use the [native acceptance procedure](../studio/docs/RELATIVE_SEQUENCER_NATIVE_ACCEPTANCE.md)
against the current candidate. [R23 macOS job](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/45960974232/job/140378442634) ·
[R27 test-isolation macOS job](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/45963590667/job/140386883627) ·
[R28 macOS job](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/45963782495/job/140387509506)

### R89 scoped live Tilt release

The Touch Bar release action and app deactivation use the same mapped target
policy for live and simulated Tilt. For Trackpad and Both, the local and
dedicated MIDI cleanup preserve the sampled controller while releasing Touch
Bar notes and the other controls. On shared MIDI, a mapping that has yet to
receive its first Tilt sample releases like a manual control. Disarm, Panic
and output failure retain their full cleanup behavior.

The offline regression exercises live, simulated and unsampled controller
states and confirms the retained controller returns to neutral on full stop.
Physical Touch Bar repetition, app focus changes with a concurrent source,
live lid movement and Logic receiver behavior remain open. Overall
acceptance remains 17/44 (38.6%, +0 percentage points).

### R90 live Tilt handoff and isolated receiver trace

Releasing a manual control on the same target as the live lid sensor now
restores the last sampled lid value if a manual value displaced it. Scoped
Touch Bar release follows the same policy. An unrelated manual controller
keeps its own release behavior. Another sensor sample supersedes the manual
value. Tilt stop and failure cleanup retain their normal neutral behavior.

The macOS CI fixture follows actual CoreMIDI receiver messages for a logical
C4 repeat and a modeled Touch Bar release. A second modeled source shares
a different held pitch and can start another note after that release. The
test uses a disposable virtual endpoint. Physical Touch Bar callbacks,
real app focus and device/DAW behavior remain open under C4 and H3.

The development Mac reports `Mac14,7`. Its read-only HID inventory returned
no matching lid-angle interface. The upstream compatibility source lists the
13-inch MacBook Pro variant as unsupported. Keep the simulator for this Mac
and collect live lid evidence on a compatible device. [Pinned upstream reference](https://github.com/samhenrigold/LidAngleSensor/blob/8e023cefd1b707c008b876e203c6d3b540110915/LidAngleSensor/HardwareCompat.swift#L138-L145)

### R91 pointer descriptor classification

The read-only pointer scan classifies advertised usage pairs when the
conformance queries cannot classify a row. On the development Mac, the same
three rows changed from unconfirmed to one mouse and two combined mouse
and touchpad descriptors. Button element lists remained unavailable for all
three. The scan produces no click edges and establishes no link to a Studio
touch registration. C3 and physical click provenance remain open.

### R92 shared Capture settings

Touch and MIDI Helper use the same toolbar recorder as every other mode.
Capture status and keyboard controls stay in one place when navigating or
switching between Basic and Pro. A recording keeps the panel visible while
the current shortcut is temporarily disarmed. Cancel keeps the saved
shortcut and restores its prior armed state. Escape and Panic cancel the
recording and revoke that armed state.

This addresses the duplication and recorder lifetime in UX-006. Global
capture permission, real pointer suppression, Escape in another app and
recovery under hardware input remain separate C4 checks.

### R93 first-run DAW connection

The MIDI / Logic page puts the bridge action and its local status at step
one of Quick connection. Step two names the virtual MIDI output and tells
the player where to look for incoming activity. Step three links to Touch
Instrument and names its Start button. The same path is available in Basic
and Pro. Opening the page keeps the existing draft and bridge state.

Local bridge status is only setup evidence. B4 still requires the first
note and its release at a DAW receiver and a separate local haptic run.

### R94 compact Touch Instrument

In the minimum-width Mac window, the full Start label and MIDI Multi Touch
label are visible. Instrument and output pickers identify their surface in
the accessibility tree. In the isolated UI, changing a valid two-surface
split to Trackpad alone disabled Start in Pro and Basic. Use Shared MIDI
Channel restored Start and kept the Trackpad MIDI Instrument route.
The MIDI / Logic page labels its inbound activity under Live MIDI In.

B3 still requires keyboard-only and VoiceOver coverage across the core
pages, including larger text and active session states. The split recovery
is setup evidence for B4.

### R96 MIDI bridge stop dependencies

The MIDI / Logic page names the running sessions that prevent the bridge
from being disabled and points to their scoped Stop buttons. The button
and controller guard use the same dependency check. A MIDI-routed Touch
session or MIDI Helper holds the bridge open. Haptic-only Touch leaves
the bridge control available.

The live cases in UX-019 still need receiver evidence for each sibling
after scoped Stop and after disabling the unused bridge.

### R97 compact Stop controls and bass MIDI rehearsal

Builder, Touch Instrument, MIDI Helper and System Audio use the shared
active-session Stop row. Its columns adapt to available width and text
size. Stop Playback and Panic keep their own full labels and keyboard
shortcuts in the transport.

The disposable CoreMIDI receiver fixture checks the eight events needed
for the first DW-303 bass rehearsal, including a repeated pitch at
velocities 99 and 100 and a different-pitch overlap with ordered release.
The Logic Audio Unit run, audible accents and slides, and physical
session isolation need separate evidence.

### R100 Logic / DW-303 receiver rehearsal · 2026-11-30

On R100 `cffcddb5c0576876babde29f790e352134486853`, the reported live
Logic receiver rehearsal passed MIDI delivery and scoped Stop. The
maintainer explicitly heard the accent difference and an upward slide
toward the end of the rehearsal phrase. This records the maintainer's
listening observation for that phrase and receiver configuration. The
handoff provides the pass results and listening observation, with no
raw trace, audio recording or timing measurements attached.

This adds specific receiver evidence for E3 and G4. Broader Logic MPE,
Continuity and routing recovery, other arrangements, tempo and loop
changes, and physical performance timing have their own acceptance
cases. Whole-product acceptance remains 17/44 (38.6%), with 27 open.
The designated physical, DAW and first-sound subset remains 0/12 accepted.

[Verified R100 draft and CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/430)
