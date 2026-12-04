# Camera playing after a Beam calibration edit

2 December 2026, Europe/Berlin. Cloud input lifecycle and first-sound session. Source review at [#495](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/e01f300f2109a1068a6b0e607f3b627e1fde1010), following the [staged Preview](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7344767057). The [#172 claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7345445377) covers calibration scope and the separate XYZ boundary. This public record summarizes the technical work.

## Reproduction from source

On a LiDAR-capable iOS device, the Air screen allows Near = 0.80 m and Far = 0.40 m. Beam correctly refuses this inverted interval. Switching to a conventional camera hides the depth sliders. Previously both the Air view's setup guard and the underlying projection constructor still tested the interval for Pinch keys, strings, chords and camera helpers. This prevented local Start and also the camera-pairing path. The earlier warning mentioned a sensor, range and hand together.

The [draft fix](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/496) makes the selected mode determine whether the interval is relevant, using the existing volume validator for both Beam modes. SwiftUI uses the same range rule as its projection. The stored values are preserved so the player can repair them on returning to Beam. Manual touch pairing still bypasses camera setup. Android exposes three valid range presets in the current activity. Its projection contract now agrees with Swift; user entry of an inverted interval was observed in the iOS source only.

[Editable UI reconstruction](setup.svg) shows the existing controls and two setup states. Actual native screenshots and device traces are outside this source review.

```mermaid
flowchart TD
    M["Choose instrument"] --> D{"Beam notes or Beam helper?"}
    D -->|Yes| V{"Valid LiDAR and depth interval?"}
    V -->|No| R["Show sensor or range recovery"]
    V -->|Yes| P["Check remaining setup and assignment"]
    D -->|No| P
    P --> S["Enable Start when all gates pass"]
```

| Perspective | Observable change and remaining gate |
| --- | --- |
| First-time player | A Beam setup identifies the next action. For a camera-only handset the UI points to Pinch keys or a camera helper. First audible note still requires the output and receiver walkthrough in B4. |
| Working musician | Switching to horizontal helper can yield an active level after fresh hand acquisition even with an inverted stored Beam interval. Loss returns the helper to neutral. Receiver release and physical reacquisition remain H4/I4. |
| UI/UX designer | A disabled Start has a specific diagnosis for sensor, zoom, chord hand or Beam range. No additional settings page is introduced. Device reading order and physical rotation remain B3/UX-035. |

## Separate XYZ calibration audit

The dedicated iOS XYZ stage guards Start with `volume.isValid`, and `DepthXYZTracking.init` validates the volume again. Profile save/update also validate the volume. The Android measured XYZ activity requires a volume and an enabled axis before opening Camera2. Its volume retains the same 0.10–3.00 m endpoints and 0.10 m minimum span with floating-point tolerance. These checks serve measured XYZ and must continue to apply there. The change is confined to the Air mode projection and setup.

The portable Swift and Android regressions each exercise all eleven modes with reversed Near/Far: nine camera modes construct, both Beam modes refuse. Separate acquisition/loss assertions exercise a horizontal helper's actual output. CI and downloaded artifact receipts belong to the verification addendum. The earlier iOS geometry, Logic replay and physical rehearsal results retain their original scope.

## Verified Preview receipt

The two [mode regressions](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/496/files) passed all 22 mode/platform expectations for an inverted Beam range and checked a fresh horizontal gesture followed by loss. This is the first comparable calibration matrix. The [product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46881914316) passed three required jobs and both experimental mobile jobs. [Retrieval CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46881914325) passed its required job. No job was skipped. The portable suite passed 1,525 Swift Testing and 131 XCTest cases. Lexical retrieval hit 4/4 engine, 3/3 app and 3/3 docs cases. Semantic and hybrid were unmeasured.

| Independent download | Matched evidence |
| --- | --- |
| [Mac Preview](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46881914316/artifacts/15605440577) | 9940282 DMG bytes, SHA-256 `e1c6b2eaab7758eaf5318dd0df846fa68b62554851d2ec658e281c7137fc503d`. ZIP `sha256:f371170d823a04d711349cafb435000d5214eef03bb67fb463862e939c8403ba`. Manifest and embedded source/checkout `ae9f92db462551b79f892b7937d4eaa00d0ef6e5`, Git tree `ff0e8b907b5be0e2a295927cfb7ed415ae9234bb`, run 46881914316, attempt 1 all matched. |
| [Mac window audit](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46881914316/artifacts/15602892964) | 48/48 Basic/Pro geometry scenarios passed. |
| [iOS companion and simulator frames](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46881914316/artifacts/15604404685) | Unsigned package checksum matched. Both Start and Stop fit in all eight iPhone/iPad regular and maximum-text portrait/landscape cases. These measurements cover the transport layout. They do not exercise physical LiDAR or validate every new instruction with VoiceOver. |
| Android [diagnostic](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46881914316/artifacts/15604770280) and [paired](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46881914316/artifacts/15604170734) apps | Both inner APK checksums and commit matched. Only the paired app declared network permission. |

On a Mac with Python 3 and an authenticated GitHub CLI:

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/ae9f92db462551b79f892b7937d4eaa00d0ef6e5/install-preview.sh | TIHULU_PREVIEW_REF=ae9f92db462551b79f892b7937d4eaa00d0ef6e5 sh
```

[Fallback #495 installer](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7344767057) was independently redownloaded and verified. Formal closure remains 17/44 overall, 0/12 physical/DAW/first sound and 0/53 independent UX, all unchanged. The local tester can fold the invalid-range → camera → Beam transition into the existing physical camera rehearsal. Record whether the camera Helper releases when the hand disappears and whether returning to Beam requires correcting the retained interval. Receiver MIDI, audible response and latency/thermal data are separate observations.
