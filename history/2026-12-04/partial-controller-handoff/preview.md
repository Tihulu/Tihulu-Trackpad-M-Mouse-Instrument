# Verified #567 rehearsal Preview · 4 December 2026, Europe/Berlin

The Touch Bar and gamepad can share modulation (CC1) and cutoff (CC74). In the two-control fixture on channel 5, lifting the Touch Bar restores modulation to the gamepad. If the second restoration loses admission or its send fails, the first edit remains committed and the undelivered cutoff intent is retained. The arbiter now checks the proposed winner before committing the destination without staging a full owner ledger. [Source discussion, diagram and editable example](session.md).

| Download | Checked source and built tree | SHA-256 |
|---|---|---|
| [#567 primary](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47325849789/artifacts/15838101026) | 557a7f67c354eecaadc7d7cca3cd12d3c47c91c0 / 7fe5ad16af4b4fdd4b25c0c6764d1f665b7caa66 | ZIP `a35f6e9f957adf174bfac1c854de46ecb6ae881faed37081a90ba8e9c3a7ebc2` · DMG 10253101 bytes `138425b70b44079c454b81ec13367b40159ddd86fa802a7a244259f1027f5230` |
| [#565 fallback](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47315420267/artifacts/15830489559) | 979e89879560e7bb4413a3e707cc943998b02b95 / d3cdd2c97737c5f8dbbf15d31c25c55b98ff8cb3 | ZIP `2f25971326c188e8227a0562753e5f9ad623c398f7648828049ee0c286db25b4` · DMG 10249625 bytes `740b1fa68d40674cefd747e5e4bcf6e6af097365326bba7edf133a2f00ffa4a5` |

Both downloads passed their respective pinned installer's successful-run and artifact selectors, ZIP digest and length, inner checksums, source/run metadata, built and expected tree equality, ZIP integrity and DMG trailer inspection. Primary source `557a7f67c354eecaadc7d7cca3cd12d3c47c91c0`, parent #566 `884a5c619fcc76a660d37ff34b02cb499f64b624`.

**One-line Mac installer** (authenticated GitHub CLI required)

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/557a7f67c354eecaadc7d7cca3cd12d3c47c91c0/install-preview.sh | TIHULU_PREVIEW_REF=557a7f67c354eecaadc7d7cca3cd12d3c47c91c0 sh
```

[Product workflow](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47325849789) and [retrieval workflow](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47325849898) passed 6/6 exact-head checks. Linux 1,573/1,573 and macOS 1,678/1,678 Swift tests. The partial-handoff regression passed both cases on both hosts. Browser lifecycle and geometry passed locally and in CI, 277 + 3 = 280/280. Native MIDI, 48/48 window scenarios, iPhone/iPad simulator and Android checks passed. Five-owner comparison matched 20,480/20,480 proposed winners.

| Supporting download | Verified checksum |
|---|---|
| [TIHULU-iOS-unsigned-diagnostic-app](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47325849789/artifacts/15839501397) | TihuluAirPreview-unsigned.zip `4fc47d65dfc3e4174e93c1db578ed6f911c9ad7a050da1306b407cabfeb6a3e5` |
| [TIHULU-Android-RGB-diagnostic-debug-APK](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47325849789/artifacts/15837880555) | preview-debug.apk `33cfaca81a923b8b0a21bc8090656aba8e4f26d3fbbacade702dc4aa2ac7d19b` |
| [TIHULU-native-window-layout](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47325849789/artifacts/15837790327) | ZIP `sha256:f6daa916756d538a7aa45570d49e9d2add327af6fba624b21131ef2cb91361d1` |
| [TIHULU-Android-native-transport-geometry](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47325849789/artifacts/15837660719) | ZIP `sha256:5f7c69308a3037160afe830636fb9f630578915473a21ff5a8d893fb32ac8c09` |
| [TIHULU-Android-paired-experimental-debug-APK](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47325849789/artifacts/15836833649) | paired-debug.apk `e1875cbd9e2fd1d784924f2c9ec555133ba158f1ae5dc04007699a66c403584a` |

**Handoff.** The active [Webcam Music owner](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7410311943) is handling the camera scope. Next independent cloud pickup: inspect Stop and retry after a mixed pitch-wheel and persistent CC11 handoff failure on the direct Helper route; check existing coverage before editing. The existing physical owner retains listening, Helper/fretless GUI freezes, Touch Bar, Xbox, depth and latency rehearsals. No extra physical test request. Overall 17/44 (38.64% complete, 61.36% remaining), physical/DAW/first sound 0/12 (0% complete, 100% remaining), independent UX 0/53 (0% complete, 100% remaining). All three changes 0 percentage points.
