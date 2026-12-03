# 03:00 Berlin staged Mac Preview

3 December 2026, 01:12 Berlin checkpoint. The combined #517 includes #518 first-play layout, #516 drum contact ownership and the #515 fretless/Helper fixes. On phone or tablet, choose Piano and enable the surface. Its first mapped playable key comes into view. If the host discloses a single note, the key face shows its pitch and octave. For example, MIDI 62 reads D4 in both the piano and strip layouts. Multiple or withheld destinations keep the applicable existing label.

| Candidate | Exact source | Source tree | Mac artifact | ZIP bytes / SHA-256 | DMG bytes / SHA-256 |
| --- | --- | --- | --- | --- | --- |
| Primary #517 | `7a69175950aa8fa547804fe0d8870fa190ff0642` | `772cadda2fe5e23ddc41131e9f86660997450160` | [15667884885](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46996445995/artifacts/15667884885) | 9861098 / `4419efb37fba531ad91230beca6498c08900629e853fe3d2fd2ed94511ea8a90` | 10011194 / `05adcbc20e7c24eb860aae4d52b9d8349f006a14724017501d4267ea5a8990c7` |
| Fallback #515 | `6d4b97cb1b4d9ef0e182ab157a38803e33c0d3e5` | `317900bcd932af3347c36aafd78ac22a58c33b38` | [15668581292](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46993253128/artifacts/15668581292) | 9860246 / `d90459ff732b38c0781332fb7ccc19cd25ca5d14b86aa881ce317a7da1e27048` | 10010513 / `5558553dcb9cce13b76e2b1d9297961775d52a90b7a2c442a768fd66b671f288` |

Both downloads passed archive length and SHA-256, CRC, inner image checksum and disk-image trailer checks. The archived checkout and head matched the requested commit, the Git tree matched both, and the producing run matched the receipt. Each commit's original installer selected the indicated workflow and artifact using its actual selection code and live GitHub metadata. Local verification stopped before mounting or installing on a musician's Mac.

Both builds passed all four required jobs (shared core, macOS, required gate and retrieval) and both experimental jobs (Android and iOS). Zero skipped. [#517 product](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46996445995) · [#517 retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46996445981) · [#515 product](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46993253128) · [#515 retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46993253296). The earlier label-only commit hit a [30-second Chrome process timeout](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46995652644/job/143874191325) during the geometry step. The final combined revision passed the same timeout and assertions. No release or hardware acceptance follows from that recovery.

On a Mac with Python 3 and authenticated GitHub CLI, use the primary installer:

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/7a69175950aa8fa547804fe0d8870fa190ff0642/install-preview.sh | TIHULU_PREVIEW_REF=7a69175950aa8fa547804fe0d8870fa190ff0642 sh
```

Fallback installer:

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/6d4b97cb1b4d9ef0e182ab157a38803e33c0d3e5/install-preview.sh | TIHULU_PREVIEW_REF=6d4b97cb1b4d9ef0e182ab157a38803e33c0d3e5 sh
```

## Verified layers

- Browser UI: 176/176 local cases. Normal-piano note agreement rose from 2/256 to 256/256 (+99.2 percentage points). Chromium D4 visibility on the same three viewports and two layouts rose from 3/6 to 6/6 (+50 points). All 512 logical press/release pairs survived both revisions.
- Portable host: [two-player shared gates](paired-owners.md) passed 256/256 with 512 correct disclosed rows. On each disconnect the surviving player's note continued and the final lift emitted one release.
- Portable product: 1,538 Swift Testing and 133 XCTest passed. Retrieval: 16 portable index tests and 10/10 lexical benchmark queries found the expected files. Six optional semantic/hybrid cells were not run without a selected trusted embedding model.
- Native macOS CI: 1,642 Swift Testing and 162 XCTest passed. Isolated CoreMIDI receiver and playback steps passed, including sustained fretless pitch between fingers. [Downloaded layout evidence](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46996445995/artifacts/15669066542) reported 48 scenarios and zero failures.
- Simulator/device-independent controls: iOS completed its iPhone and iPad rotation/text-size tests. Android completed all eight phone/tablet orientation and font-size geometries. Start and Stop fit, were separate and measured at least 44 dp. These mobile builds have separate distribution and signing requirements.
- Keyboard and Helpers: the exact-head portable replay passed all 16 inputs for each of Standard, World Logic and native MPE. A synthetic Scripter receiver matched 2,096 attacks with 2,096 releases and 3,360 control messages, ending at zero held notes. Maximum encoded tuning error was 0.01038 cents. The Xbox/camera isolation replay kept 144 camera commands off the held Xbox channel, across 16 channel choices. Audible cents, real device latency and thermal response remain unmeasured.
- Physical: the original intermittent GUI freeze remains open. The local Mac/Logic owner keeps the existing physical rehearsal order for rapid fretless/Helper input, wheels/CC1, sustained chords and pedal releases. Actual phone/tablet touch reach, Touch Bar, Xbox, camera loss/reacquisition and thermal measurements remain assigned in #172. The 03:00 delivery owner can use the staged one-line installer. The stable release decision stays with the maintainer.

| Downloaded companion | Artifact | Payload bytes | Payload SHA-256 |
| --- | --- | ---: | --- |
| TihuluAirPreview-unsigned.zip | [15669197551](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46996445995/artifacts/15669197551) | 3157148 | `cfc23b69cc5e9ede07bef5d4e5ab3ee264a8efcdc498e37101705d31fba9824a` |
| paired-debug.apk | [15668555745](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46996445995/artifacts/15668555745) | 21564268 | `d67e9ab26448f862f12c08769790ca1ca6bf800c43f557d57fab7f1bba30abf6` |
| preview-debug.apk | [15667975946](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46996445995/artifacts/15667975946) | 21564188 | `9bb674d6842281366ce20f083d5d821fc4b801cb77c6561fa8170987a9b381d5` |

The outer archives, internal checksums and provenance were verified. The paired Android APK declares Internet permission; the diagnostic APK is camera-only with respect to the network. [Android geometry receipt](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46996445995/artifacts/15668510801).

Project counts are unchanged: overall 17/44 (38.6%, 27/44 or 61.4% remaining), physical/DAW/first sound 0/12 (12/12 remaining), independently closed UX findings 0/53 (53/53 remaining). Change from the previous comparable report is 0 percentage points on all three.
