# Rear LiDAR pairing and calibrated release · 2 December 2026

22:33 Europe/Berlin. Cloud development session for the overnight playable Preview. Public engineering digest from inspected source, local synthetic replays and GitHub Actions. [Work claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7359297748) · [draft #512](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/512).

## Defect and decision

In parent #511 at `d3ed5a606c44beffa6030e7b1e123c0d4196396a`, the native iOS Air stage presents MobileDepthXYZStage. Its Connect action cleared the entered invitation and retained the socket when the volume was reversed or too narrow, or the device lacked rear scene depth. That locked the editable calibration while Start remained unavailable. The Android measured stage already checks the selected camera, calibration and mask before pairing.

Draft `823a04bb935327ba867b5dc3fb9159db3761a67b` (tree `57269cb5610e68578137140f36378ad836fa861b`) checks the same local setup for both buttons and both actions. It uses DepthXYZVolume.isValid and checks an axis mask only when the role uses controls. The view gives separate instructions for invalid bounds and an empty axis selection. Socket negotiation, host assignments and sensor permissions retain their existing checks. [Source diff](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/512/files)

```mermaid
flowchart TD
    A["Edit playing volume"] --> B{"Rear depth, bounds and role ready?"}
    B -->|No| C["Keep invitation and settings editable"]
    C --> A
    B -->|Yes| D["Connect to Mac"]
    D --> E{"Mac assigned selected role?"}
    E -->|Yes| F["Start paired capture"]
    E -->|Pending| G["Wait for assignment"]
```

- **First-time player.** A reversed or too-narrow volume gives a repair instruction while the invitation remains in the field.
- **Working musician.** A keys-only setup may pair with no control axes. Hybrid and Helper retain the selected lanes. During the synthetic host rehearsal the tablet kept its held note when the phone left the calibrated volume.
- **UI/UX designer.** Connect and Start share the local eligibility rule. The original sensor availability message still points the player back to the Air stage. [Editable comparison of two reconstructed states](calibration-states.html).

## Measured evidence

| Layer | Result |
| --- | --- |
| Connect action and recording socket | Extracted the actual action from each Git revision and linked its own Swift core. Replayed six setups in each of Helper, Instrument and Hybrid. Parent 9/18 passed. Draft 18/18 passed (+50.0 percentage points). The original nine failures all cleared the invitation and accepted an unusable setup. Valid setups selected the expected role and mask. |
| Calibrated hybrid capture and wire decoding | Three pitch axes × seven nonempty control masks × six volume faces plus a missing palm, 147/147 combinations. Every run decoded initial neutral, attack, loss release, reacquired attack and quiet-frame expiry. The test rejected a delayed pre-loss observation, required two fresh samples and decoded 735 protocol snapshots, including 294 active snapshots and 294 corresponding releases. The watchdog used a synthetic monotonic clock. |
| Receiver commands and independent owner | Three pitch axes × 16 note channels, 48/48. Real group routing received the phone frames and a second tablet's held note. Each run checked note 62 and CC11 on the configured channels, both releases, and the tablet's final independent note 55 release. Captured 384 lead and 96 tablet commands. |
| Shared core and SDK | Eight focused depth tests passed. The full portable verification passed, including 1,535 Swift tests in 22 suites, the external SDK consumer and exact-revision indexing. |
| Retrieval | 16 portable tests passed. Lexical file hits were 4/4 engine, 3/3 app and 3/3 docs. Semantic and hybrid were not run without an explicitly selected local model. |
| Hardware, MIDI and hearing | Observations, socket/clock inputs and host command sinks were synthetic. Actual LiDAR position, physical LAN latency, MIDI-port receipt, real Logic audio, thermal response and hands-on accessibility remain open. |

## Repeat the replays

Use a checkout of #512 at the exact revision with Swift on PATH. Set `record` to this archive folder and run from the product repository root. The parent comparison intentionally exits nonzero and prints its nine failures. Run the fixed revision separately to obtain a passing exit code.

```sh
python3 "$record/replay-pairing.py" "$PWD" d3ed5a606c44beffa6030e7b1e123c0d4196396a
python3 "$record/replay-pairing.py" "$PWD" 823a04bb935327ba867b5dc3fb9159db3761a67b
swift build --package-path studio --target NoSpeakerCore
build_dir=$(swift build --package-path studio --show-bin-path)
for replay in volume-replay receiver-replay; do
  swiftc -I "$build_dir/Modules" "$record/$replay.swift" "$build_dir"/NoSpeakerCore.build/*.o -o "/tmp/$replay"
  "/tmp/$replay"
done
```

## Acceptance and delivery

H2 and I2 gain reproducible calibration/preflight evidence. A4 and H4 need a real device. Overall 17/44 (38.6%, 27 remaining), physical/DAW/first sound 0/12 (12 remaining), independent UX 0/53 (53 remaining). Change from the previous comparable report is 0.0 pp for each inventory. Both replay matrices are newly measured.

[Product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46974780942) and [retrieval CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46974781008) belong to #512. At this checkpoint shared core and retrieval passed. The Apple and Android checks and final gate were still outstanding. The previously staged [#509 package](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7358861126) and [#506 fallback](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7358534419) were independently downloaded again. Both ZIP/inner hashes, sizes, declared source/checkout/tree/run and original pinned installer's artifact selections matched their handoffs. The release coordinator can stage the newest verified descendant once its own package passes these checks. The Mac/Logic and LiDAR device owners retain the pinned physical rehearsal order.
