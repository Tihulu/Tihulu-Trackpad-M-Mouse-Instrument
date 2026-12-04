# Overnight verified Mac Preview

3 December 2026, Europe/Berlin. The primary and fallback images below were downloaded and independently verified before the 03:00 delivery. The earlier baseline was [#513](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7361434025). The selected #517 revision incorporates #518, #516, #515 and #514. #515 is the previously delivered fallback with the independently verified fretless and Helper corrections. Both selected revisions passed all four required checks and both mobile jobs, with zero skipped jobs.

| Draft | Product revision | CI | Artifact | DMG bytes |
| --- | --- | --- | --- | ---: |
| [#517](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/517) | `7a69175950aa8fa547804fe0d8870fa190ff0642` | [Product](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46996445995) · [retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46996445981) | [Mac Preview](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46996445995/artifacts/15667884885) | 10,011,194 |
| [#515](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/515) | `6d4b97cb1b4d9ef0e182ab157a38803e33c0d3e5` | [Product](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46993253128) · [retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46993253296) | [Mac Preview](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46993253128/artifacts/15668581292) | 10,010,513 |

- **#517**. Tree `772cadda2fe5e23ddc41131e9f86660997450160`. ZIP SHA-256 `4419efb37fba531ad91230beca6498c08900629e853fe3d2fd2ed94511ea8a90`. Inner DMG SHA-256 `05adcbc20e7c24eb860aae4d52b9d8349f006a14724017501d4267ea5a8990c7`. The installer selected run 46996445995 and artifact 15667884885.
- **#515**. Tree `317900bcd932af3347c36aafd78ac22a58c33b38`. ZIP SHA-256 `d90459ff732b38c0781332fb7ccc19cd25ca5d14b86aa881ce317a7da1e27048`. Inner DMG SHA-256 `5558553dcb9cce13b76e2b1d9297961775d52a90b7a2c442a768fd66b671f288`. The installer selected run 46993253128 and artifact 15668581292.

The downloaded ZIP CRC, size and digest, the inner disk image checksum and trailer, and the declared run, source, checkout and Git tree were checked. The Mac mounted the image and performed strict recursive signature and embedded build checks. The shipping installer chose each exact artifact using its own current check-run and workflow selection code.

## Install on macOS

The installer requires Python 3 and an authenticated GitHub CLI. It prints the installed application path under `~/Applications/Tihulu Previews`.

Primary

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/7a69175950aa8fa547804fe0d8870fa190ff0642/install-preview.sh | TIHULU_PREVIEW_REF=7a69175950aa8fa547804fe0d8870fa190ff0642 sh
```

Fallback

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/6d4b97cb1b4d9ef0e182ab157a38803e33c0d3e5/install-preview.sh | TIHULU_PREVIEW_REF=6d4b97cb1b4d9ef0e182ab157a38803e33c0d3e5 sh
```

## Rehearsal and evidence

- On the exact primary checkout, 1,538 Swift Testing and 133 XCTest cases passed locally, plus 176/176 browser and layout tests and all 10 measured lexical retrieval cases. Six semantic/hybrid retrieval cells had no configured local embedding model. The two independent headless performers each played 1,024 taps without a lost press or release. The regular and delayed 72-case drum sequences both passed musically.
- The primary Mac job passed 1,642 Swift Testing and 162 XCTest cases. The separate CoreMIDI three-finger receiver verified independent bend and CC1, sustain held across finger changes and complete release. The [native window report](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46996445995/artifacts/15669066542) contains 48/48 actual window geometry cases.
- The [unsigned iOS companion](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46996445995/artifacts/15669197551), [Android RGB companion](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46996445995/artifacts/15667975946) and [paired Android companion](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46996445995/artifacts/15668555745) matched the primary revision, tree and run in their manifests and checksums. The iPhone and iPad simulators passed eight Start/Stop layouts covering both orientations, standard text and the largest accessibility text size. The [Android geometry report](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46996445995/artifacts/15668510801) confirmed Start and Stop fit separately with at least 44 dp on all eight phone/tablet, orientation and font-size combinations.
- [Playing replays](playing-rehearsal.md) cover the World receiver, native-style wheel, Helpers, sustain, virtual Touch Bar input and two headless mobile performers. [Session and UI views](session.md) include the bend endpoint and 32,768-position tuning regression, before-and-after mobile viewport tests and the normal/delayed drum matrix. [Turkish playing guide](calim.md).

Physical GUI freeze reproduction, first sound on the owner’s Mac, audible Logic tuning, real-device latency and LiDAR accuracy remain open. Formal acceptance is 17/44 (38.6% complete, 61.4% remaining, change 0 percentage points). The independent physical/DAW/first-sound receipts remain 0/12. The UX inventory remains 0/53 closed.
