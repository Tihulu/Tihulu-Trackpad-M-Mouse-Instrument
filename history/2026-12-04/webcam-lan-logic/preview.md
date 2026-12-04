# Webcam Music Preview verification

4 December 2026, Europe/Berlin. [Product draft #573](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/573) · [technical decisions and editable routing](session.md) · [Türkçe çalım ve eşleştirme rehberi](calim.md).

The final tested product revision is `8a14cc21062b55b52ee96620bf3adccb9118d120`, Git tree `457e8051b304d60fa9347332b7c1d275eae5b163`. It builds on #572 at `02b9f4f53717efc65fd7b1b0e4a6ad2820df6e10`. Opening **Play on this computer** uses a loopback web origin. A Mac camera can also send notes or keyboard Helper controls directly from Builder. One phone or tablet can use the trusted private HTTPS/WSS pairing route. The live phone camera view keeps the video, status and Stop on screen.

## What changed during verification

| Product revision | Observation and correction |
| --- | --- |
| `216a23c85ba7e48d92d1b6ee771bba4ccd15832a` | The first revision passed the macOS build and both mobile jobs. The hosted browser suite failed a mobile layout measurement. Full Chrome can clamp its outer window even when launched with a phone-sized window argument. The fixture now gives the actual player an explicitly sized child frame and checks that its internal viewport matches the requested size. The original video, Stop, feedback and setup-restoration checks are still required. [First product run](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47387622302). |
| `03ed617c0a7aea893f97bd5d67a3fd88bde6cace` | The revised viewport checks passed. The new native MIDI observer exposed a Swift Testing compilation issue on macOS when mutating the output ledger inside a `#require` expression. The next revision stores the delivery result first and then requires that value. [Product run](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47388291043). |
| `d3ee1679e925fc8a2928709c5e3783e3007c8960` | GitHub reported that a hosted macOS runner could not acquire the job after multiple attempts and cited arm64 runner capacity. A retry was requested. Separately, the iPad manual-pairing test could fall through while the expected denial button was absent. That path could assert against the app without having denied camera access. [Runner-capacity job](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47388371625/job/145234750478) · [iOS simulator job](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47388371625/job/145252017712). |
| `8a14cc21062b55b52ee96620bf3adccb9118d120` | The iOS simulator test resets camera authorization, opens the QR scanner and waits for the system denial action. Missing the prompt fails the test. It taps denial before checking the manual controller-address and invitation fields. The native MIDI observer also runs at this head. [Final product run](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47393660646) · [final retrieval run](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47393660484). |

## Native MIDI evidence

The hosted receiver fixture feeds synthetic hand observations into the same physical router used by the native camera and listens to **TIHULU Instrument Builder** from a separate CoreMIDI client. It checks the pinch’s MIDI note 60 on/off pair, right-hand CC1, and left-hand pitch bend. Lifting the left hand must recenter only the bend. Ending the camera releases CC1, and the ledger must show no outstanding output. These assertions exercise a native receiving endpoint. A physical camera, keyboard and audible Logic instrument still need a musician’s rehearsal.

## Verified package and checks

Six GitHub Actions jobs passed. The product workflow completed all five jobs, including both experimental mobile builds, and retrieval passed separately. Swift Testing reported 1,686 macOS tests and 1,579 Linux tests passing. The native CoreMIDI receiver fixture passed. The browser and layout suite passed 311/311, including the seven live-playing viewport and role rehearsals. The iPhone and iPad simulator each passed all three mobile UI tests, including the camera-denial path. Android build and checks also passed.

| Verified item | Result |
| --- | --- |
| [Download the #573 Mac Preview](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47393660646/artifacts/15872713213) | Artifact 15872713213 from product run 47393660646 |
| Downloaded ZIP SHA-256 | `9f69cfb2a828b20e4c17ac01e4e2878d4405b8343beb9506709fe528b2ac381f` |
| Extracted DMG SHA-256 | `84c4994f0d31f2674a466b9712724b5d7264a24da7fd7bdf844821e0f5735926` |
| Extracted DMG size | 10,337,066 bytes |
| Provenance | Product head, checkout, Git tree and build run matched. The raw installer at the pinned revision matched the repository copy, SHA-256 `48068200556fb60126843ef2e19609942506573a1cc5b8ec878a6bdec741c61e`. |

### Pinned installer for the Mac

The installer uses an authenticated GitHub CLI to download the matching Actions artifact. Run this on the Mac to install the verified Preview.

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/8a14cc21062b55b52ee96620bf3adccb9118d120/install-preview.sh | TIHULU_PREVIEW_REF=8a14cc21062b55b52ee96620bf3adccb9118d120 sh
```

Audited acceptance remains 17/44 (38.6%, 27/44 remaining). Physical/DAW/first-sound acceptance is 0/12 and independent UX closure is 0/53. All three changes are 0 percentage points. Real keyboard notes and simultaneous camera Helper on the owner’s Logic track, actual phone-to-Mac Wi-Fi pairing, first sound and latency are the next physical observations.
