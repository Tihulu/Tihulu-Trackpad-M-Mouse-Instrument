## Verified combined rehearsal Preview #559 · 4 December 2026, Europe/Berlin

Builder identifies the disconnected player and shows how to bind a replacement. A phone or tablet whose live connection errors or whose release message times out tells the musician that MIDI release is unconfirmed and directs them to check the Mac. Two-player simulated holds and lifts are documented in the [Builder](../xbox-disconnect/session.md) and [mobile](session.md) records. A successful cloud rehearsal cannot establish audible release, controller reconnect behavior or physical GUI responsiveness.

| Mac rehearsal build | Source / checkout tree | Downloaded ZIP SHA-256 | DMG bytes and SHA-256 |
|---|---|---|---|
| [#559 combined primary](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47290590244/artifacts/15820053850) | `315f0282f26f2048e4a6fb256a658af8a8deccfa` / `64c2084247321372f203b3fe0155604654da7853` | `8052724d08e47d64e680e0cfd2c97cac03ca8025576e20727cbc09a8fa50fdfc` | 10246889 · `38c1d9a00f42e9e81c99e437b782902f152fa844ab926f707ac83e820636df29` |
| [#558 fallback](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47290022386/artifacts/15818784697) | `7d6622adb0a98e1273a9a92a9d195b0477be538e` / `36513a537d7e2bba2dffaa978bb524e06061a110` | `84a2ef407bb5b9ee981d239a5f4de7d30659993a55f5fe52a1db0904ebdca8ad` | 10246893 · `01e32185024e87e6cd53c3267c6c4421459fdbf0de7d0242117b5ce42cb3243d` |

The [#559 product run](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47290590244) and [retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47290590208) succeeded, 6/6 checks. Git comparison places #559 48 commits ahead of the historical #519 pin, 0 behind. Both pinned Mac installers selected the expected pull-request runs and artifacts. The independently downloaded ZIP sizes (10090644 primary, 10090633 fallback), GitHub digests, CRCs, manifests, internal SHA-256 values, source checkouts and Git trees matched. The images carry the koly trailer. Native packaging, synthetic MIDI and the [48/48 general window scenarios](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47290590244/artifacts/15820291387) passed. The loss notice was not exercised with a real Xbox in this audit. [Fallback receipt](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7405035149).

**One-line primary Mac installer** (requires an authenticated GitHub CLI on the Mac)

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/315f0282f26f2048e4a6fb256a658af8a8deccfa/install-preview.sh | TIHULU_PREVIEW_REF=315f0282f26f2048e4a6fb256a658af8a8deccfa sh
```

| Independent exact-head mobile download | Inner payload SHA-256 |
|---|---|
| [TIHULU-Android-paired-experimental-debug-APK](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47290590244/artifacts/15820305542) | `a3a863841dc23b626669b6901da61099d298988081804bac05afb2c1a44070a8` |
| [TIHULU-Android-RGB-diagnostic-debug-APK](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47290590244/artifacts/15818769420) | `63c3b72d89db1ed57a650701bc0b781b2c4af3790d9c5a5778e221ec8bad169e` |
| [TIHULU-iOS-unsigned-diagnostic-app](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47290590244/artifacts/15820281975) | `cd0b3c59cbdceb661c631eaef80f48999521946c251c01942fbe742d42cc1063` |

All three downloaded mobile packages matched GitHub ZIP hashes, their inner manifests, the expected checkout and run, and the same source tree. The Android emulator [geometry report](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47290590244/artifacts/15820225605) covers eight phone/tablet, orientation and font-scale combinations. The hosted iPhone and iPad simulators each passed 3/3 tests. The iOS diagnostic package is unsigned. No device installation is claimed.

**Regression evidence.** The product jobs passed 1,567/1,567 Linux Swift tests, 1,672/1,672 macOS Swift tests and 279/279 browser/layout tests. Local browser lifecycle was 276/276. A missing release acknowledgement and a socket error were both red on the parent. See [the reproduction and three UX perspectives](session.md) for before/after details. RAG portable/corpus verification succeeded. A new semantic embedding matrix was not measured.

**Acceptance and pickup.** Overall 17/44 (38.64% complete, 61.36% remaining), physical/DAW/first sound 0/12, independent UX findings 0/53, all 0 pp change from the previous report. Physical owner retains the existing #172 Mac/Logic assignments, including actual Helper/fretless freeze, receiver-targeted bends and audible cents, pedal tails, Touch Bar, Xbox identity/rebind, camera depth and latency. Cloud owner: after checking live claims, exercise the synchronous WebSocket send exception during release of a held note; inspect the emitted recovery message and peer continuity. Keep the pinned rehearsals and delivery schedule.
