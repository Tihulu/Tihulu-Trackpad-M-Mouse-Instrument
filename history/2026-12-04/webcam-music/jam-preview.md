# Verified Webcam Music with separate DAW MIDI inputs

4 December 2026, Europe/Berlin. The combined #569 Mac Preview includes all three one/two-hand roles from #568 and the independently selectable host sources TIHULU Jam Phone and TIHULU Jam Tablet. Both pull requests are open drafts. The standard shared Builder input remains available.

| Build | Source | Product CI | Mac installer package | DMG bytes | DMG SHA-256 |
|---|---|---|---|---:|---|
| #569 current | [f1a89a95d](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/f1a89a95d6399963404dd89bf9baa0aca4883e5e) | [47330192145](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47330192145) | [15838809674](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47330192145/artifacts/15838809674) | 10277922 | `cd6f52bd2398e5c64a4e8db986119c69afaef42e98c156b0136f31d8f784b016` |
| #568 fallback | [1651e903e](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/1651e903e44cd0064cfca37be6fbbd75e9f3010f) | [47328881083](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47328881083) | [15838657669](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47328881083/artifacts/15838657669) | 10272446 | `4e28e02d7464c8a248358da0fc85c40ef72041bc35c3c95aab6b1f7827c29a85` |

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/f1a89a95d6399963404dd89bf9baa0aca4883e5e/install-preview.sh | TIHULU_PREVIEW_REF=f1a89a95d6399963404dd89bf9baa0aca4883e5e sh
```

The three Python selection and validation blocks from each exact pinned installer ran against real GitHub checks and PR runs, unexpired artifact metadata and independently downloaded bytes. Both ZIP size/SHA-256, CRC, three expected entries, inner DMG checksum, run, source and checkout, Git trees and koly trailer matched. The hosted Mac verified and mounted the image and checked the app signature. Primary ZIP `dbb3ff4a179a3034fbcb3c5dbdd5026d55c91703fa6a44f1a37807af8ef21275` (10123553 bytes), checkout `f1a89a95d6399963404dd89bf9baa0aca4883e5e`, tree `9cf15eabd0263d834eb208e8c6c8e40f9e6a0780`. Fallback ZIP `b699f494b5604dd0bf26e0d109166a22ca2884f93ba6b5b1d4fc139066bb3659` (10118088 bytes), tree `37e898d8338bd0a3d24bab5fad15ce7d0f448a67`.

## Rehearsal evidence

- Candidate gates 4/4 including [retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47330192151). Native iOS and Android jobs skipped in both Webcam Music drafts. The mobile browser controls are in the Mac-hosted page.
- Hosted exact-head Swift Testing 1,576 on Linux and 1,681 on macOS, with 294/294 browser/controller/layout checks. The two new portable port tests enforce disjoint channel ownership and retry the failed release on its original named output. The Mac isolated CoreMIDI receiver received exactly 4/4 expected packets on TIHULU Jam Phone and 2/2 on TIHULU Jam Tablet, including independent note-offs and pitch centering; the unrelated channel sent nothing. The actual Mac window geometry audit passed 48/48 scenarios.
- Scope of the last port package: 2 portable regressions plus 1 real virtual CoreMIDI receiver = 3/3. The playback matrix is 6/6 one/two-hand × Helper/Notes/Synth cases, and 13/13 focused browser lifecycle checks passed. Three local roles can be used without pairing on compatible browsers. The local synth takes one explicitly selected physical/virtual MIDI input per player.
- Real Chromium with generated video produced audio with both zones and the remaining zone, then zero RMS after both left. Separate 48 kHz renders verified all three sounds and keyboard bend. See [measurements and replay](session.md). A classifier-only run over 16,384 synthetic frames per hand-count measured the 95th percentile of 128-frame block means at 0.0071 ms for one zone and 0.0094 ms for two (rounded upward). This excludes camera capture, MIDI transport, display, audio I/O and network time. [Timing replay](profile-zones.py).
- Independent physical USB keyboard, acoustic Logic listening, physical Touch Bar, Xbox, real hand tracking and measured LiDAR distances/latency still await device rehearsal. Formal acceptance 17/44 (38.6%), 27/44 pending (61.4%), 0.0 pp since 03:00 on 3 December. Independent physical/DAW/first-sound receipts 0/12. Independent UX closures 0/53.

[Turkish playing guide](calim.md) · [Port mapping and hosted job source](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/569) · [3 December 20:00 Turkish historical closeout](../../2026-12-03/2000-owner-report/rapor-tr.md).
