# Lid Tilt sample cost and calibration

2 December 2026, Europe/Berlin. Public engineering digest from the cloud Tilt checkpoint. Sources are the repository, coordination comments and Actions logs available for this change.

## Decision and scope

The owner asked for responsive concurrent input, explicit device roles, measurable performance and an installable evening Preview. [Claim on #172](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7342526943). Inspection found that the physical lid sensor and the on-screen simulator called the same angle mapper. Every sample rebuilt the entire Touch Bar profile, deduplicating zones and reconstructing lift overrides. Neither operation contributed to the mapped value.

[Draft #490](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/490) computes the validated lower and upper angles directly. Profile save, neutral restoration and sample mapping use that same range. This avoids cache invalidation when a player edits calibration. Curves, reversal, smoothing, controller ownership and routing retain their existing behavior.

```mermaid
flowchart TD
  A["Lid sensor"] --> C["Validate angle"]
  B["Simulator"] --> C
  C -->|Invalid| D["Ignore sample"]
  C -->|Valid| E["Clamp to calibrated range"]
  E --> F["Apply reversal and curve"]
  F --> G["Existing output path"]
  H["Profile editor"] --> E
```

[Editable calibration example](calibration.html). This HTML reconstruction illustrates the control response. It is not a screenshot or a sensor measurement. Its numeric UI script was checked with an offline Node fixture. Browser rendering was unverified because the local Chromium executable was unavailable.

## Player review and next evidence

- **First-time player.** A half-range bend still returns to its calibrated midpoint. Use the existing simulator to check endpoints before arming.
- **Working musician.** A simultaneous player benefits from less work per lid sample. Measure idle and playing CPU, UI frame rate and touch backlog on the real Mac with keyboard and Helpers active before claiming an end-to-end gain.
- **UI/UX designer.** The simulator, saved calibration and neutral position must agree, including reverse direction and curved response. The change adds no control or mode.

## Integration and failure history

The product draft began on #488 `831ccc2301aa3a3e34d1d6fa910ed16defb389df`. The first integrated head `29a0cb81d3a29ac6f95640f1e9f511bafc138ee0` included #489’s independent World receiver changes. Its [shared-core job](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46861757944/job/143392608285) failed the mobile pinch reacquisition expectation. The test advanced capture time from a delayed receipt as though delivery had remained monotonic. The interactive workstream supplied explicit capture and receipt timestamps, stale-frame rejection and a fresh open-then-pinch recovery. Integrated its #489 successor `25c56518b1e46e0c07dcfa731dbab53eab9d0995`. The corrected pinch test passed on Linux.

The earlier [#487 fallback](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7342251603) remains available. Independent device/receiver checks and evening staging stay with their existing owners. No installation, stable merge or release was performed.

## Verified checkpoint

Exact [#490 commit](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/69e6501486b3b06334d2b561ae00d773301dad0e) `69e6501486b3b06334d2b561ae00d773301dad0e`. Tree `4130a1e89f4623843cd543f26100cdf14c942302`. [Product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46862695424) and [retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46862695452) passed all four required jobs. Both experimental mobile jobs skipped for this branch. Linux Swift Testing passed 1,522 cases and hosted macOS passed 1,626. Hosted native fixtures passed. [Window audit](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46862695424/artifacts/15596802017) returned 48 scenarios, zero failures. Layout archive SHA-256 matched the download.

| Debug-run mapping fixture | Full profile | Scalar range | Samples |
|---|---:|---:|---:|
| Linux | 45.92 ms | 1.15 ms | 8,192 |
| Hosted macOS | 87.51 ms | 1.93 ms | 8,192 |

Each run compared the aggregate mapped value for the same angle stream. Separate assertions check invalid input, five calibration pairs, endpoints and neutral. Timing is descriptive and carries no latency threshold. No physical input backlog, frame-rate, thermal or acoustic measurements were made.

[Downloaded Preview](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46862695424/artifacts/15596234185), 9,938,959-byte DMG. ZIP SHA-256 `021821f29f36b76c16f4e9dccb1b1ba0fbb179edc1c481990417e3a227f32548`. DMG SHA-256 `ae2f70e806b8688b1b1b11feeec53cd07e76c3dc301b1172ca7af65b309ed408`. Checkout, head, tree, run and attempt 1 all matched. Lexical retrieval hit 10/10 cases. Semantic and hybrid were unmeasured.

During the runner wait the coordinator staged [#493 for the evening Preview](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7343342852). Its six-check package and installer remain the distribution checkpoint. #490 is a separately verified Tilt change. Carry its two-file delta onto the next integrated chain and verify all six checks before changing the evening pin.

Product 17/44 (38.6%), physical/DAW/first sound 0/12 and independent UX 0/53. This checkpoint earns zero additional acceptance points. The existing physical handoffs retain their owners.
