# Air Stick performer feedback and installable Mac Preview

3 December 2026, Europe/Berlin. The [Air Stick draft #525](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/525) is a direct child of [the kit-transfer draft #524](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/524). This records a development candidate for the 20:00 work target. The overnight #519 and #517 pins are documented in the [original handoff](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7363231334).

## Independent package checks

| | Candidate #525 | Fallback #524 |
| --- | --- | --- |
| Source SHA | `db9aafe77d44b8638968a8f15b1b6e1e5329ce3a` | `aa5acc9f3cf0be9b3e0df5b303f943788f44f852` |
| Source tree | `9c66ea59476d1cfdf08e7e05de5cad765e5a4ffe` | `95ac97a6d3f930e9d36211e9f9f606b47d997007` |
| Artifact ID | `15696287447` | `15696970985` |
| Outer ZIP bytes | `9993594` | `9995331` |
| Outer ZIP SHA-256 | `bbf5baf86066521db07c377760a4044b8e5db3e2ef21a4e1b20166f8f80bdc2c` | `9649712c1e4fb37561e5a6002dba5001289b8dd74c3d798b1b1e953254efedfe` |
| DMG bytes | `10131197` | `10131520` |
| Inner DMG SHA-256 | `ee817333ff4bc9fc22874096bf27a3234c8e8bbc07f1303a1ba413f7d634b2c8` | `ad528df91dc4bd9bf47a5fcde4ee9bc10587a3ad4c723692b61cac0ce7fa4775` |
| Product CI | [Run 47058425569](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47058425569) | [Run 47057558653](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47057558653) |
| Retrieval CI | [47058425503](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47058425503) | [47057558632](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47057558632) |

Both heads passed the three required product jobs and the separate required retrieval job (4/4). Both experimental mobile jobs passed (2/2); none skipped. For each head the published installer selected the indicated successful product run and unique unexpired Mac artifact from live GitHub metadata. A fresh download passed the outer size/hash, ZIP integrity and member checks, inner DMG checksum, source SHA, run, checkout and Git tree checks. Both DMGs have the expected disk-image trailer. Actual application mounting, installation and player interaction on the owner’s Mac remain part of the local rehearsal.

### One-line Mac installer

Run on a Mac with Python 3 and an authenticated GitHub CLI. The first command selects #525. The second selects #524 if needed.

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/db9aafe77d44b8638968a8f15b1b6e1e5329ce3a/install-preview.sh | TIHULU_PREVIEW_REF=db9aafe77d44b8638968a8f15b1b6e1e5329ce3a sh
```

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/aa5acc9f3cf0be9b3e0df5b303f943788f44f852/install-preview.sh | TIHULU_PREVIEW_REF=aa5acc9f3cf0be9b3e0df5b303f943788f44f852 sh
```

## Exact-source musician and UI evidence

- The two source regressions passed 2/2 on #525 and 0/2 on #524. The complete local browser and Chromium layout suite passed 253/253 on #525. The [replay](chromium-stick.py) extracts the actual page and script from either Git revision. With Playwright and a Chromium executable, run `CHROME_BIN=/path/to/chrome python3 chromium-stick.py /path/to/checkout <sha> parent` on #524 or use `fixed` on #525.
- Chromium at 390×844, 768×1024 and 1024×768 showed the consumed and skipped strokes correctly on 3/3 sizes, up from 0/3. Each viewport produced one status mutation for 600 stationary simulated motion samples, down from 600. Selecting the upper of two overlapping imported pads by touch and choosing the obscured pad using the selector sent zero attacks. The 64-case kit/assignment replay and the three performer perspectives are in [the session record](session.md).
- Hosted shared core: 1,545 Swift Testing cases and 133 XCTest cases passed. Hosted macOS: 1,650 Swift Testing cases and 162 XCTest cases passed, including the native fretless sustained-pitch receiver test. The native window audit reported 48 scenarios and zero failures. These are separate platform runs.
- Android transport bounds were measured in all eight phone/tablet, orientation and font-scale emulator cases. The native iPhone and iPad simulator test for rotation and text resizing passed on both. The experimental Android RGB and paired APKs and unsigned iOS diagnostic payload were each independently downloaded. Their ZIPs, payload hashes and exact checkout/tree/run provenance matched.

| Companion payload | Artifact | Payload bytes | Payload SHA-256 |
| --- | --- | ---: | --- |
| preview-debug.apk | [15695689833](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47058425569/artifacts/15695689833) | 21564188 | `a037ca8052c1949936fc5716005ead049221021dcd97ea58e141977e566c2fd7` |
| paired-debug.apk | [15695893922](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47058425569/artifacts/15695893922) | 21564268 | `daa1988dc66b23b72b10733c36ccb15381dd5ce2d32e47e33816d70721abbbcf` |
| TihuluAirPreview-unsigned.zip | [15696998713](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47058425569/artifacts/15696998713) | 3176133 | `ec0ed57fb54d5896d975ac3d4c0f763632207777f51a0b9d2c72a5e79a42908c` |

## Retrieval quality and remaining rehearsal

The local lexical benchmark found the expected file within eight results in 9/10 cases on both heads. For `browser-tr`, the expected file was indexed in 35 chunks and its first result ranked ninth. The required retrieval coverage job passed. Semantic and hybrid quality were unmeasured.

Browser motion used synthetic inputs and a paired host fixture. No new physical sensor, external MIDI wire, audible pitch, CPU/thermal or human first-sound result was collected. The bookmarked real-phone, Mac/Logic, Helper/fretless stall, Touch Bar, Xbox and measured-depth rehearsals stay with their existing owners and sequence. Current acceptance stays at 17/44 overall, 0/12 physical/DAW/first sound and 0/53 independent UX closure.
