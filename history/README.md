# Tihulu Instrument — conversation and design history

This is an append-only, public-safe engineering history. The owner requested retention of conversation decisions, UI examples, plans, diagrams, implementation records and test evidence on 2026-12-02. It complements the coordination thread [#172](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/issues/172); it does not replace source code, issue ownership, release gates, or a private chat export.

## Index

- [Earlier requirements and design baseline](project-baseline.md) — recovered project-context summary, explicitly not a complete transcript.
- [2026-12-02 session record](2026-12-02/session.md) — chronological public-safe conversation digest, implementation and CI checkpoints, exact revisions, known failures, decisions and unresolved work.
- [UI design board](2026-12-02/ui-design-board.svg) — editable vector reconstruction of the chat's UI examples and the target window layout. **Design illustration, not a screenshot of a passing app.**
- [MIDI and CHIMERA routing](2026-12-02/routing.md) — editable Mermaid diagrams and technical notes for the three World receivers, keyboard/Helper arbitration, Xbox hybrid and vocal synthesis.
- [Interactive microtonal comparison](2026-12-02/microtonal-comparison.html) — self-contained offline reconstruction of the chat's cent/bend-range calculator. Download and open locally; GitHub's file viewer does not execute HTML.
- [Acceptance and evidence ledger](2026-12-02/acceptance.md) — regression history, visual evidence descriptions, physical verification plan and boundaries.
- [Private evidence inventory](2026-12-02/private-evidence-index.md) — hashes and verified local Git bundle checkpoint; original files are not public.
- [Archive update protocol](ARCHIVE_PROTOCOL.md) — how future sessions, Codex and coordinators should append material.

## Source and privacy boundary

The repository is public. This branch stores engineering content in English; do not commit raw private chat exports, personal account identifiers, local user names or paths, unredacted desktop screenshots, credentials, or unrelated project conversations. Original chat attachments and full raw transcripts belong in the owner's private local archive. If an earlier source cannot be reopened, mark it unavailable or summarized and do not manufacture a verbatim transcript. UI sketches reconstructed from the visible chat are labeled as such. Test and build outcomes always carry their original scope; passing CI is not evidence that the owner's hardware or GUI is correct.

The historical record is not a request to merge or install anything. Preserve prior source attribution and existing license notices. The docs-only history branch is independent of working Preview branches.

## Logic Tools / CHIMERA Haptic Voice supplement

- [2026-12-02 Logic Tools and CHIMERA](2026-12-02/logic-tools-chimera/README.md) — technical conversation chronology, exact V1/V2 plan snapshots, interactive UI gallery (Logic channel, device assignments, installer, pitch composition, multiplayer Jam, Touch Bar, Air Drums, CHIMERA), editable routing diagrams, CI failures and acceptance evidence. The previous SVG design board remains unchanged. This is a separate public-safe supplement, not a raw transcript.

- [Bilingual CHIMERA rehearsal](2026-12-02/logic-tools-chimera/h5-bilingual-verification.md) — four voice renders, six measured notes, archived CI report and remaining physical checks.

## Native window audit follow-up

- [2026-12-02 native window audit](2026-12-02/native-window-audit-followup.md) — retained 16/48 result, exact screen-capacity diagnosis, native frame and title-bar verification plan, new regression and CI references, editable diagram and remaining physical gates.

## Multi-device playing and the Berlin Preview

- [Playing guide, routing diagram, regressions and package evidence](2026-12-02/berlin-playable-preview.md) for the World keyboard, Xbox, Touch Bar, phone, tablet and camera. Includes the 15-voice sustained-chord replay.

- [Lid Tilt sample cost and calibration](2026-12-02/tilt-sample-calibration/session.md) — synthetic mapping timings, camera CI repair, editable calibration example, source and Preview evidence.

- [Native Air transport and open rehearsal matrix](2026-12-02/native-air-transport/session.md) — phone and tablet accessibility geometry, first simulator build failure, editable reconstruction and hardware ownership.

- [Verified native Air simulator measurements and #495 Preview receipt](2026-12-02/native-air-transport/session.md#1302-berlin-verification-and-preview-receipt) — eight rotated phone/tablet configurations at two text sizes, package digests and installer.

- [Camera playing after a Beam calibration edit](2026-12-02/beam-range-recovery/session.md) — source reproduction, dedicated XYZ audit, three user perspectives and editable setup states.

- [#496 verification receipt](2026-12-02/beam-range-recovery/session.md#verified-preview-receipt) — 22 mode expectations, six exact-source jobs, native geometry and verified installer.

- [Playing a split keyboard with a microtonal scale](2026-12-02/split-keyboard-queue/session.md) — queue regression, Basic and Pro setup, native receiver fixture, and replay through the World Logic script.

- [Idle monitoring on the Android Air stage](2026-12-02/android-air-idle/session.md) — foreground polling, paired sensor pauses, worker retirement, and a deterministic scheduler rehearsal.

- [Rear-camera XYZ frame allocation](2026-12-02/rear-camera-depth-reader/session.md) — worker reuse, loss and reacquisition, editable timing example and pending physical evidence.

- [#500 allocation measurement and Preview receipt](2026-12-02/rear-camera-depth-reader/session.md#verified-500-preview-and-host-measurement) — host JVM allocation comparison, exact CI, package and fallback.

- [Split-keyboard receiver in the integrated Preview](2026-12-02/split-keyboard-queue/session.md#verified-integrated-preview) — exact CoreMIDI output, bundled Scripter replay, native geometry, the packaged receiver and [Android APK receipts](2026-12-02/android-air-idle/session.md#verified-android-packages).

- [Android native Air transport](2026-12-02/android-native-transport/session.md) — compact large-text control layout, native geometry matrix and pairing evidence boundary.

- [Android emulator observations](2026-12-02/android-native-transport/session.md#android-emulator-observations) — eight measured arrangements, text layout and emulator startup recovery.

- [#501 integrated Preview receipt](2026-12-02/android-native-transport/session.md#verified-integrated-preview) — exact product and retrieval results, independent downloads, installer and fallback.

- [Two concurrent World receiver instances](2026-12-02/world-receiver-pair/session.md) — opposite tuning, alternating resets and surviving chord releases.

- [Browser camera reacquisition](2026-12-02/browser-camera-reacquisition/session.md) — retired callbacks, three-lane restart and pending/acknowledged track loss.

- [Four-player scoped rejoin](2026-12-02/mobile-quartet-rejoin/session.md) — draft regression, exact-head local checks, CI handoff and two installer preflights.

- [20:00 delivery staging and measured Release geometry](2026-12-02/pre-delivery-geometry/session.md) — verified primary and fallback, six viewport steps and alternate layout runner.

- [Quartet rejoin and World trace formatting](2026-12-02/quartet-and-world-trace/session.md) — four host cases, Android rotation startup, measured Logic diagnostic work.

- [Android recovery and exact-head quartet/World evidence](2026-12-02/quartet-and-world-trace/session.md#exact-revision-recovery) — eight viewport results, four rejoin cases and unchanged Scripter event/trace hashes.

- [Android package checksums and final-head World stress replay](2026-12-02/quartet-and-world-trace/session.md#downloaded-android-artifacts-and-exact-head-stress-replay).

- [Overnight keyboard and camera rehearsal](history/2026-12-02/overnight-keyboard-camera/session.md) — #506 first controller recovery, measured camera analysis, six mobile viewport checks and the 03:00 Preview handoff.

- [Direct Touch Bar keyboard rehearsal](2026-12-02/touch-bar-keyboard/session.md) · [Turkish playing guide](2026-12-02/overnight-keyboard-camera/calim-rehberi.md) · [keyboard and camera baseline](2026-12-02/overnight-keyboard-camera/session.md).

- [Rear LiDAR pairing and calibrated release](2026-12-02/xyz-pairing-recovery/session.md) — exact Connect action comparison, six volume faces, reacquisition and tablet isolation.

- [#512 overnight Preview verification and portable rear-depth timings](2026-12-02/xyz-pairing-recovery/verification.md) — primary/fallback package provenance, simulator evidence and device handoff.

- [MIDI Helper preview during rapid touch input](2026-12-02/helper-preview-cadence/session.md) — measured contact identity work, 256 display decisions and 36 dispatch backlog cases.

- [#513 overnight Preview and Android recovery](2026-12-02/helper-preview-cadence/verification.md) — final exact-head CI, independently downloaded primary and fallback, and pinned installers.

- [Mobile synth dial and drum placement](2026-12-03/mobile-controls/session.md) — quick-drag regressions, outgoing expression values and a replay for phone and tablet viewports.

- [Mapped note labels on the paired piano](2026-12-03/mobile-piano-note-labels/session.md) — all 128 MIDI note numbers, two keyboard pages and three touchscreen viewport replays.

- [Fretless bend, mobile drum releases and first play](2026-12-03/fretless-preview/session.md) · [Türkçe çalım rehberi](2026-12-03/fretless-preview/calim.md) · [mobile UI before and after](2026-12-03/fretless-preview/session.md#first-playable-control-after-mobile-setup).

- [First playable key, visible note and shared-note ownership](2026-12-03/mobile-piano-note-labels/integration.md) — integrated #517/#518 Chromium and portable host replays.

- [03:00 Berlin staged Preview and verified fallback](2026-12-03/fretless-preview/verification.md) · [two simultaneous mobile performers, camera and MIDI rehearsals](2026-12-03/fretless-preview/playing-rehearsal.md).

- [#517 integrated Preview and fallback](2026-12-03/mobile-piano-note-labels/verification.md) — full hosted CI, Mac and mobile package digests, pinned installers and existing physical rehearsal owners.

- [Mac webcam chords and MIDI Helpers sharing one hand snapshot](2026-12-03/webcam-hand-frames/session.md).

- [Updated 03:00 Berlin Preview with the webcam correction](2026-12-03/webcam-hand-frames/verification.md) · [verified #517 fallback](2026-12-03/fretless-preview/verification.md).

- [Keyboard hold ownership and four-player pedal releases](2026-12-03/keyboard-hold-owners/session.md) — paired browser key lifetimes and 1,152 portable sustain cases.

- [#520 Mac verification and installer](2026-12-03/keyboard-hold-owners/verification.md) — four required jobs passed, two experimental companion jobs skipped.

- [Air Stick rearming and imported pad admission](2026-12-03/air-stick-rearm/session.md) — gesture feedback, 600 quiet samples, 64 kit intersections and independently verified #523 package.

- [Air Stick #525 Preview verification and three-viewport browser replay](2026-12-03/air-stick-rearm/verification.md) · 3 December 2026. Includes the independently checked #524 fallback and companion package receipts.

- [Stable drum labels and rotated World release replay](2026-12-03/kit-label-updates/session.md) · 3 December 2026.

- [Verified #526 Mac Preview, #525 fallback and mapping refresh replay](2026-12-03/kit-label-updates/verification.md) · 3 December 2026.

- [Combined Xbox and Air Drums patch, installer recovery and editable example](2026-12-03/combined-xbox-air-kit/session.md) · 3 December 2026.

- [Verified #530 combined Preview, #529 fallback and installer receipts](2026-12-03/combined-xbox-air-kit/verification.md) · 3 December 2026.

- [Browser camera restart and three-lane Helper recovery](2026-12-03/browser-camera-restart/session.md) · 3 December 2026.

- [#531 Mac runner pickup and verified #530 fallback](2026-12-03/browser-camera-restart/ci-pickup.md) · 3 December 2026.

- [Camera Helper restart after stalled zoom and three-lane replay](2026-12-03/camera-zoom-retry/session.md) · 3 December 2026.

- [Verified #532 Mac Preview and recovered #531 fallback](2026-12-03/camera-zoom-retry/verification.md) · 3 December 2026.

- [Camera Helper region compensation, browser video and numeric replay](2026-12-03/camera-region-compensation/session.md) · 3 December 2026.

- [Verified #533 camera region Preview and #532 fallback](2026-12-03/camera-region-compensation/verification.md) · 3 December 2026.

- [Playable chord assignments and same-pitch World receiver resets](2026-12-03/mobile-chord-admission/session.md) · 3 December 2026.

- [#534 Mac package, #533 fallback and held-note timing in Chromium](2026-12-03/mobile-chord-admission/verification.md) · 3 December 2026.

- [First playable loop, mobile viewport checks and two-client hold rehearsal](2026-12-03/first-loop/session.md) · 3 December 2026.

- [#535 verified first-loop Preview and #534 fallback](2026-12-03/first-loop/verification.md) · 3 December 2026.

- [Two paired players holding one group note and sparse receiver snapshots](2026-12-03/shared-remote-note/session.md) · 3 December 2026.

- [Verified #536 remote receiver Preview and #535 fallback](2026-12-03/shared-remote-note/verification.md) · 3 December 2026.

- [Failed final MIDI release and paired camera permission replay](2026-12-03/remote-release-failure/session.md) · 3 December 2026.

- [Final note-off A/B regression and four reconnect screen sizes](2026-12-03/remote-release-failure/reproduction.md) · 3 December 2026.

- [Four players on the same pitch with a failed group release](2026-12-03/remote-release-failure/four-player.md) · 3 December 2026.

- [Verified #537 Preview and re-downloaded #536 fallback](2026-12-03/remote-release-failure/verification.md) · 3 December 2026.

- [Builder remote release feedback and enlarged-text reconnect replay](2026-12-03/builder-output-recovery/session.md) · 3 December 2026.

- [Two-player browser release at the send backlog cutoff](2026-12-03/builder-output-recovery/buffer.md) · 3 December 2026.

- [#538 queued Mac build and verified #537/#536 staging receipt](2026-12-03/builder-output-recovery/ci-pickup.md) · 3 December 2026.

- [#538 cancelled Mac allocation and exact-head retry](2026-12-03/builder-output-recovery/mac-retry.md) · 3 December 2026.

- [Mac Builder output recovery at mobile setup and scoped retry replay](2026-12-03/builder-device-recovery/session.md) · 3 December 2026.

- [Builder Clock Stop status after retry and exact-head test](2026-12-03/builder-device-recovery/clock-status.md) · 3 December 2026.

- [Verified #539 Builder recovery Preview and #537 fallback](2026-12-03/builder-device-recovery/verification.md) · 3 December 2026.

- [Native pairing focus and scoped Gamepad release recovery](2026-12-03/device-retry-focus/session.md) · 3 December 2026.

- [Basic and Pro home recovery states and 64-case Swift replay](2026-12-03/device-retry-focus/performance-home.md) · 3 December 2026.

- [Native Android transport, downloaded companions and portable verification](2026-12-03/device-retry-focus/mobile-portable.md) · 3 December 2026.

- [Initial Mac focus failure and repaired AppKit fixture](2026-12-03/device-retry-focus/native-failure.md) · 3 December 2026.

- [Builder release advice for notes, sustain, bend, CC and Clock Stop](2026-12-03/device-retry-focus/output-advice.md) · 3 December 2026.

- [Key-window failure, retained native button and delivery handoff](2026-12-03/device-retry-focus/native-button.md) · 3 December 2026.

- [iPhone and iPad transport geometry and unsigned companion receipt](2026-12-03/device-retry-focus/ios-receipt.md) · 3 December 2026.

- [iPhone/iPad Air and measured XYZ idle subscriptions and 16-case replay](2026-12-03/ios-air-idle/session.md) · 3 December 2026.

- [Native keyboard recovery passes and Android companion evidence on #544](2026-12-03/device-retry-focus/native-result.md) · 3 December 2026.

- [Verified integrated Preview and fallback for device recovery](2026-12-03/device-retry-focus/verified-preview.md) · 3 December 2026.

- [iOS idle polling runner retry and exact pickup jobs](2026-12-03/ios-air-idle/ci-pickup.md) · 3 December 2026.

- [Native touch piano held labels, four display transitions and 4,101 transport offers](2026-12-03/native-touch-feedback/session.md) · 3 December 2026.

- [Assigned piano first-sound transport, grant recheck and paired simulator regression](2026-12-03/assigned-piano-transport/session.md) · 3 December 2026.

- [Paired piano byte comparison, 32 chord passages and Android #545 results](2026-12-03/native-touch-feedback/paired-replay.md) · 3 December 2026.

- [Verified #544 Preview, iOS evidence and #543 fallback](2026-12-03/ios-air-idle/verified-preview.md) · 3 December 2026.

- [Native piano #545 iOS receipt, #546 controls and exact Apple runner pickup](2026-12-03/assigned-piano-transport/ci-pickup.md) · 3 December 2026.

- [iOS QR denial, manual touch pairing and explicit permission retry](2026-12-03/qr-manual-pairing/session.md) · 3 December 2026.

- [Native pinned-transport compiler failure and typed action repair](2026-12-03/qr-manual-pairing/native-compile.md) · 3 December 2026.

- [Native QR selection, scanner lifetime and #547 package integrity](2026-12-03/qr-selection/session.md) · 3 December 2026.

- [Native QR selection regression and browser controller receipts](2026-12-03/qr-selection/verification.md)

- [Browser camera zoom capability and verified #547 rehearsal Preview](2026-12-03/browser-camera-zoom/session.md) · 3 December 2026.

- [Rendered zoom control and single-track stop checks on three viewports](2026-12-03/browser-camera-zoom/rendered.md) · 3 December 2026.

- [Live pedal label regression, sustained controller replay and verified #549/#548 pair](2026-12-04/live-pedal-labels/session.md) · 4 December 2026.

- [Rendered pedal text mutations on phone and tablet](2026-12-04/live-pedal-labels/rendered.md) · 4 December 2026.

- [Instrument-first Play Setup home, six design workstreams and verified #550 Preview](2026-12-04/play-setup-home/session.md) · 4 December 2026.

- [Air & Motion home entry, scoped Builder Stop and verified #551 Preview](2026-12-04/air-motion-session/session.md) · 4 December 2026.

- [Play Setup pad destinations and simultaneous browser input ownership](2026-12-04/pads-chords-home/session.md) · 4 December 2026.

- [Rendered mixed touch and keyboard ownership on phone and tablet](2026-12-04/pads-chords-home/rendered.md) · 4 December 2026.

- [Verified #553 Preview, #552 fallback and native pad chooser geometry](2026-12-04/pads-chords-home/preview.md) · 4 December 2026.

- [Devices and presets navigation and two-finger piano release](2026-12-04/devices-presets/session.md) · 4 December 2026.

- [Verified #554 Preview, #553 fallback and Devices & Presets window audit](2026-12-04/devices-presets/preview.md) · 4 December 2026.

- [Advanced Builder navigation and two-finger Release All rehearsal](2026-12-04/advanced-builder/session.md) · 4 December 2026.

- [Verified #555 Preview, #554 fallback and Advanced Builder geometry](2026-12-04/advanced-builder/preview.md) · 4 December 2026.

- [Xbox player selection and mobile re-arm with stale contacts](2026-12-04/xbox-slot-editor/session.md) · 4 December 2026.

- [Verified #556 Preview, #555 fallback and Xbox player isolation](2026-12-04/xbox-slot-editor/preview.md) · 4 December 2026.

- [Xbox copy confirmation and mobile sustain re-arm](2026-12-04/xbox-copy-review/session.md) · 4 December 2026.

- [Verified #557 Preview, CI timeout recovery and #556 fallback](2026-12-04/xbox-copy-review/preview.md) · 4 December 2026.

- [Builder Xbox disconnect and two-client mobile sustain](2026-12-04/xbox-disconnect/session.md) · 4 December 2026.

- [Mobile socket-error and missing release acknowledgement](2026-12-04/mobile-release-warning/session.md) · 4 December 2026.

- [Verified #558 Xbox disconnect Preview and #557 fallback](2026-12-04/xbox-disconnect/preview.md) · 4 December 2026.

- [Verified #559 combined Mac and mobile Preview and #558 fallback](2026-12-04/mobile-release-warning/preview.md) · 4 December 2026.

- [Mobile note-off send failure and peer sustain](2026-12-04/mobile-send-failure/session.md) · 4 December 2026.

- [Fresh mobile invitation with an old sustain contact](2026-12-04/mobile-send-failure/readmit.md) · 4 December 2026.

- [Verified #560 Mac and mobile packages with #559 fallback](2026-12-04/mobile-send-failure/preview.md) · 4 December 2026.

- [Shared remote piano lease expiry and release retry](2026-12-04/remote-expiry/session.md) · 4 December 2026.

- [Single decode for mobile performance frames and metadata replies](2026-12-04/remote-frame-decode/session.md) · 4 December 2026.

- [Verified #561 remote expiry Preview and #560 fallback](2026-12-04/remote-expiry/preview.md) · 4 December 2026.

- [Verified #562 single-decode Preview and #561 fallback](2026-12-04/remote-frame-decode/preview.md) · 4 December 2026.

- [Sustained World chord and duplicate controller admission](2026-12-04/world-helper-loss/session.md) · 4 December 2026.

- [Party Jam four-controller binding guide](2026-12-04/party-jam-binding/session.md) · 4 December 2026.

- [Verified World Helper chord Preview and receiver replay](2026-12-04/world-helper-loss/preview.md) · 4 December 2026.

- [4 December · Touch Bar lift and gamepad fallback](2026-12-04/attached-controller-fallback/session.md)

- [4 December · Controller fallback CI checkpoint](2026-12-04/attached-controller-fallback/ci-checkpoint.md)

- [4 December · Verified #565 Preview](2026-12-04/attached-controller-fallback/preview.md)

- [4 December · Partial two-control fallback](2026-12-04/partial-controller-handoff/session.md)

- [4 December · Webcam Music roles, independent Jam players and rendered synth audio](2026-12-04/webcam-music/session.md)

- [4 December · Verified partial controller handoff Preview](2026-12-04/partial-controller-handoff/preview.md)

- [4 December · Verified first Webcam Music Mac Preview and #567 fallback](2026-12-04/webcam-music/first-preview.md)

- [4 December · Webcam Music Turkish play guide and RGB tracker timing replay](2026-12-04/webcam-music/calim.md)

- [3 December · Berlin 20.00 window, Turkish owner report](2026-12-03/2000-owner-report/rapor-tr.md)

- [4 December · Verified separate Webcam Music DAW inputs, #569 Preview and #568 fallback](2026-12-04/webcam-music/jam-preview.md)

- [4 December · Webcam Music chooser and camera-loss recovery](2026-12-04/webcam-play-setup-recovery/session.md)

- [4 December · Verified Webcam Music Play Setup Preview](2026-12-04/webcam-play-setup-recovery/preview.md)

- [4 December · From paired controls to the first DAW note](2026-12-04/paired-first-note/session.md)

- [4 December · Verified paired first-note Preview](2026-12-04/paired-first-note/preview.md)

- [4 December · Webcam Music from local camera or private LAN to Logic, with Turkish playing instructions](2026-12-04/webcam-lan-logic/session.md)

- [4 December · Verified #573 Mac and private LAN Webcam Music Preview, native MIDI receiver and pinned installer](2026-12-04/webcam-lan-logic/preview.md)

- [4 December · Phone and tablet performance plan, private LAN setup and interactive design](2026-12-04/mobile-performance-plan/session.md)

- [10 December · Webcam Music MIDI input recovery](2026-12-10/webcam-midi-input-recovery/session.md)

- [10 December · Webcam Music input recovery CI pickup](2026-12-10/webcam-midi-input-recovery/handoff.md)
