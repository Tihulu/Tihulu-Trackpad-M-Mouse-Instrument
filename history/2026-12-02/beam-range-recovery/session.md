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
