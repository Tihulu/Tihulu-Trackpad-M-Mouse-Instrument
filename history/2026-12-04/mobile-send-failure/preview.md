## Verified #560 Mac rehearsal Preview · 4 December 2026

A paired player sees that MIDI release is unconfirmed if sending the release itself throws. The existing recovery flow clears local controls and offers a new invitation. In a separate two-player browser rehearsal a fresh same-pitch contact survived the lift of an old sustain contact after re-admission.

| Build | Source and tree | Verified outer ZIP and inner DMG |
|---|---|---|
| [#560 primary](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47297841264/artifacts/15823676673) | `91de2f0958bcb8855e557ef1514cd80454f1b25d`, tree `e9c080b9a16bc7b851fef5bfe4db4006827106fb` | ZIP 10090665 bytes, SHA-256 `72e1cd166148597d8761e8cc6f517031395d4f8d9195b710c24d20724cc65cbb`; DMG 10246780 bytes, SHA-256 `5430caeceb89d79baa7ec31bd68be4f0d292e31d9500d7f225ddadf5dcf46458` |
| [#559 fallback](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47290590244/artifacts/15820053850) | `315f0282f26f2048e4a6fb256a658af8a8deccfa`, tree `64c2084247321372f203b3fe0155604654da7853` | ZIP 10090644 bytes, SHA-256 `8052724d08e47d64e680e0cfd2c97cac03ca8025576e20727cbc09a8fa50fdfc`; DMG 10246889 bytes, SHA-256 `38c1d9a00f42e9e81c99e437b782902f152fa844ab926f707ac83e820636df29` |

Both downloads passed exact installer selection, outer size/SHA-256, CRC, inner manifest and DMG SHA-256, provenance run and head, built and expected tree equality, and DMG trailer inspection. #560 is 49 commits ahead of the historical #519 pin. [#559 receipt and installer](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7405176004).

**Pinned one-line Mac installer** (authenticated GitHub CLI required)

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/91de2f0958bcb8855e557ef1514cd80454f1b25d/install-preview.sh | TIHULU_PREVIEW_REF=91de2f0958bcb8855e557ef1514cd80454f1b25d sh
```

**Cloud evidence.** Six exact-head checks succeeded: [product 47297841264](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47297841264), [retrieval 47297841199](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47297841199). Shared Swift 1,567/1,567, macOS Swift 1,672/1,672, browser/layout 280/280. Native MIDI fixtures and all 48 window audit scenarios passed. The iPhone and iPad simulators passed three tests each; Android emulator geometry covered eight combinations.

| Independently downloaded supporting artifact | SHA-256 verified |
|---|---|
| [TIHULU-Android-paired-experimental-debug-APK](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47297841264/artifacts/15823481288) | paired-debug.apk `dd5d0685193b9925810104082a15f769946dc25deecb6386ed9c28ab8e511aeb` |
| [TIHULU-native-window-layout](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47297841264/artifacts/15823396905) | ZIP `sha256:338401d37378d8c26b250c9934aadb02aca0e3659960496d464db70c307e1626` |
| [TIHULU-Android-RGB-diagnostic-debug-APK](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47297841264/artifacts/15822669492) | preview-debug.apk `f9b408a5d84f09ff7601501bf744bf42dad4b813662cbdc239c31d592082fa48` |
| [TIHULU-Android-native-transport-geometry](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47297841264/artifacts/15822484823) | ZIP `sha256:050b59e86934980a85cab1319e5c5859a770bf5f463e46d55e772a051819412e` |
| [TIHULU-iOS-unsigned-diagnostic-app](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47297841264/artifacts/15823967885) | TihuluAirPreview-unsigned.zip `236209060fed5b89f78404fee57df21c0d568ec27c77bb4b24949bc9be91a093` |

Mobile packages matched the GitHub ZIP and inner checksums, source tree, checkout and run. The iOS diagnostic app is unsigned. Local browser regression 8/9 → 9/9 with two rendered exercises (three viewport pairs each). See [source and design](session.md) and [fresh invitation with stale sustain](readmit.md). Portable RAG/corpus passed; fresh semantic matrix not measured.

**Acceptance and next owners.** 17/44 overall, 0/12 physical/DAW/first sound and 0/53 independent UX, all 0 pp change. Physical owner retains existing #172 hardware rehearsals including Helper/fretless freeze, real receiver tuning and releases, Xbox, Touch Bar, measured depth and latency. Next cloud owner: trace the Mac-side lease expiry after a remote piano player disappears while another player owns the same note/pedal, including cleanup retries on a failed MIDI send. Check existing receiver fixtures and current claims first. Keep delivery and rehearsal pins.
