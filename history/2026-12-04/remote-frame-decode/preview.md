## Verified #562 rehearsal Preview · 4 December 2026

Accepted remote frames are decoded once in the Builder host bridge. Expiry reconciliation uses direct peer lookup. The two-player receiver fixture preserves a shared note/pedal on the surviving player, and retries just the failed pedal-off after the last owner releases.

| Selection | Source and tree | Verified ZIP and DMG SHA-256 |
|---|---|---|
| [#562 primary](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47306954682/artifacts/15828532360) | 9fa2f3cddb4b3af0b3f789a38e22e88903e25556 / 17cea7c78ef5a81e81d29dd83fc318fa15e9c5af | ZIP 10094980 bytes `e079d994cad290cf27f5211cafad264279972d4007678312900e0ca382f3b7fd`; DMG 10251083 bytes `81c5f3bb76ad228ad6c2b6da1544233ac6a022f47fb924a7dacb66d704cbe001` |
| [#561 fallback](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47306572651/artifacts/15827117590) | 873931b5222203c208256089135e2fe9a9ff9353 / 96d2fda425aa6eea5afe84dd7b5ea0aba60bcaf1 | ZIP 10090722 bytes `700a117ad8f29367e68b2907fc1e9f8c511163cbc9ff1fd420573ac5bcc2308c`; DMG 10247499 bytes `6e89b118ae23a1b6fb7454ad996ba3727ddcab561c040acb18de9c53337afc32` |

Both downloads passed the pinned installer's successful-run and artifact selectors, exact ZIP byte count and hash, CRC, inner manifests and image hashes, source/run provenance, expected and built Git tree checks, and DMG trailer inspection.

**One-line Mac installer** (authenticated GitHub CLI required)

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/9fa2f3cddb4b3af0b3f789a38e22e88903e25556/install-preview.sh | TIHULU_PREVIEW_REF=9fa2f3cddb4b3af0b3f789a38e22e88903e25556 sh
```

[Product 47306954682](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47306954682) and [retrieval 47306954623](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47306954623) succeeded on the exact head; 6/6 checks. Linux 1,569/1,569 Swift tests and macOS 1,674/1,674. Both new Swift regressions passed on both hosts. Browser/layout 280/280; iOS, Android, native MIDI fixtures and all 48 window scenarios passed.

| Supporting download | Verified checksum |
|---|---|
| [TIHULU-Android-paired-experimental-debug-APK](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47306954682/artifacts/15827960572) | paired-debug.apk `055efda091a553f3e61b5c5a7b459a64c770fe59c7a77621f217543d37f13ee4` |
| [TIHULU-Android-native-transport-geometry](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47306954682/artifacts/15827771043) | ZIP `sha256:85d30b201f4defd6d010f8185ab90e9a73ad5850992e6a518fb03e5d7b41c050` |
| [TIHULU-Android-RGB-diagnostic-debug-APK](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47306954682/artifacts/15826194169) | preview-debug.apk `d372bcf501668bb702d79f2ed0a624dcb72de43b659ca5834514db103ce5d956` |
| [TIHULU-native-window-layout](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47306954682/artifacts/15826129950) | ZIP `sha256:82a8333cdc10601e2092cc8930d52c381de939253b26ef28eec6ba5fdb7416a7` |
| [TIHULU-iOS-unsigned-diagnostic-app](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47306954682/artifacts/15827183291) | TihuluAirPreview-unsigned.zip `fa305778b6c07987a84e6ae106305c78baeab8074b327fea255f0e04b03d4ae9` |

The [first attempt](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47306954682/attempts/1) failed only the Chrome process timeout in the resize test (34.765 s, 279/280 browser/layout). Replayed the unchanged three layout tests locally in Playwright Chromium with a DOM-dump adapter; all passed. [Attempt 2](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47306954682/attempts/2) retried only failed jobs on the same SHA and passed. No fixture assertions or timeouts changed. [English runtime trace](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/4df5323ec19bd19356e26581d65b2d299760238e/history/2026-12-04/remote-frame-decode/session.md); [verified fallback installer](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7407777463). Cloud pickup: check for existing coverage of losing a Helper source during a sustained World chord while the physical wheel and CC1 continue on the same receiver. Trace the active target and release-tail ownership before changing routing. The local embedding matrix was not refreshed. Hardware acceptance remains 0/12. Overall 17/44 (38.64% complete, 61.36% remaining); independent UX findings 0/53. All three inventories changed by 0 percentage points. The existing physical owner retains the Mac/Logic and device rehearsals. Native GUI-freeze reproduction, audible cents, pedal tails, Touch Bar, Xbox, real depth and latency still require physical evidence.