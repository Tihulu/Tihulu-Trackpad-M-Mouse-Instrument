# Updated overnight Mac Preview with the webcam fix

3 December 2026, Europe/Berlin. The primary and fallback images below were downloaded and independently verified before the 03:00 delivery. The previous selection was [#517 with #515 as fallback](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7362919302). #519 adds the independently measured Mac webcam correction to that complete build. #517 is the fallback for this selection. Both selected revisions passed all four required checks and both mobile jobs, with zero skipped jobs.

| Draft | Product revision | CI | Artifact | DMG bytes |
| --- | --- | --- | --- | ---: |
| [#519](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/519) | `43cc0feb297ddb798b1cbe9cc29118bb3e9cd329` | [Product](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47001779750) · [retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47001780083) | [Mac Preview](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47001779750/artifacts/15668574604) | 10,009,453 |
| [#517](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/517) | `7a69175950aa8fa547804fe0d8870fa190ff0642` | [Product](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46996445995) · [retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46996445981) | [Mac Preview](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46996445995/artifacts/15667884885) | 10,011,194 |

- **#519**. Tree `8588185ef23bc948810b95380041f66ff22c34ed`. ZIP SHA-256 `a650e47ff3ca3bf4a87dccd17339641a55dd0f97f06da4b4c77b7a99fee71056`. Inner DMG SHA-256 `8943530f581611dcdaa05e23ed71803e4462f6a12fe777ddb161c5bfa1cb473c`. The installer selected run 47001779750 and artifact 15668574604.
- **#517**. Tree `772cadda2fe5e23ddc41131e9f86660997450160`. ZIP SHA-256 `4419efb37fba531ad91230beca6498c08900629e853fe3d2fd2ed94511ea8a90`. Inner DMG SHA-256 `05adcbc20e7c24eb860aae4d52b9d8349f006a14724017501d4267ea5a8990c7`. The installer selected run 46996445995 and artifact 15667884885.

The downloaded ZIP CRC, size and digest, the inner disk image checksum and trailer, and the declared run, source, checkout and Git tree were checked. The Mac mounted the image and performed strict recursive signature and embedded build checks. The shipping installer chose each exact artifact using its own current check-run and workflow selection code.

## Install on macOS

The installer requires Python 3 and an authenticated GitHub CLI. It prints the installed application path under `~/Applications/Tihulu Previews`.

Primary

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/43cc0feb297ddb798b1cbe9cc29118bb3e9cd329/install-preview.sh | TIHULU_PREVIEW_REF=43cc0feb297ddb798b1cbe9cc29118bb3e9cd329 sh
```

Fallback

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/7a69175950aa8fa547804fe0d8870fa190ff0642/install-preview.sh | TIHULU_PREVIEW_REF=7a69175950aa8fa547804fe0d8870fa190ff0642 sh
```

## Rehearsal and evidence

- At the exact primary checkout, 1,538 Swift Testing plus 133 XCTest cases passed locally, along with 176/176 browser tests and 10/10 measured lexical retrieval cases. The World keyboard and Scripter produced 2,096 onsets and 2,096 releases with zero active notes after Stop. The regular and delayed 72-case mobile drum sequences each passed all 72 musical cases.
- At this same revision two separate Chromium performers each tapped 1,024 times. The 390×844 drum pad and the 1024×768 piano each sent all 2,048 expected press/release frames in order. Both ended at mask zero with no disconnect or browser long task. The 95th percentile from touch handler to browser send was 0.9 ms in each process. Real audio and network latency remain open.
- The 980-frame [webcam rehearsal](session.md) retained the same chords, hand samples, confidence values and timestamps. The combined two-hand path now requests one full joint map per recognized hand, with 216 repeated requests eliminated across the complete replay.
- The primary Mac job passed 1,642 Swift Testing and 162 XCTest cases. The separate CoreMIDI three-finger receiver verified independent bend and CC1, sustain held across finger changes and complete release. The [native window report](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47001779750/artifacts/15668743963) contains 48/48 actual window geometry cases.
- The [unsigned iOS companion](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47001779750/artifacts/15671082796), [Android RGB companion](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47001779750/artifacts/15670561657) and [paired Android companion](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47001779750/artifacts/15670532956) matched the primary revision, tree and run in their manifests and checksums. The iPhone and iPad simulators passed eight Start/Stop layouts covering both orientations, standard text and the largest accessibility text size. The [Android geometry report](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47001779750/artifacts/15670717636) confirmed Start and Stop fit separately with at least 44 dp on all eight phone/tablet, orientation and font-size combinations.
- [Playing replays](../fretless-preview/playing-rehearsal.md) cover the World receiver, native-style wheel, Helpers, sustain, virtual Touch Bar input and two headless mobile performers. [Session and UI views](../fretless-preview/session.md) include the bend endpoint and 32,768-position tuning regression, before-and-after mobile viewport tests and the normal/delayed drum matrix. [Turkish playing guide](../fretless-preview/calim.md).

Physical GUI freeze reproduction, first sound on the owner’s Mac, audible Logic tuning, real-device latency and LiDAR accuracy remain open. Formal acceptance is 17/44 (38.6% complete, 61.4% remaining, change 0 percentage points). The independent physical/DAW/first-sound receipts remain 0/12. The UX inventory remains 0/53 closed.

## Earlier integrated steps

- [#516 product run](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46994716236) and [retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46994716326) passed 6/6. [Independently downloaded DMG](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46994716236/artifacts/15668542394), inner SHA-256 `8ebd5e7d39fa32ca357e0e78118da2f513f30c8941d150cecf054e2fe1b06331`. The actual installer selected 15668542394.
- [#518 product run](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46995974856) and [retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46995974862) passed 6/6. [Independently downloaded DMG](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46995974856/artifacts/15669015592), inner SHA-256 `a2a2f9c737e242daee1a5ee2789c5796db91823e8da3243e7f5114cfa6ce4b6b`. The actual installer selected 15669015592.
