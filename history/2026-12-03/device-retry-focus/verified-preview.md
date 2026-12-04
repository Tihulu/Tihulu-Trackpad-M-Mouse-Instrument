# Verified integrated Preview and fallback

3 December 2026, Europe/Berlin. Each revision passed its product and retrieval gates. I executed the three Python blocks from each pinned installer against its own current check, run and artifact metadata, downloaded the selected archive, and verified archive size, SHA-256, CRC, exact contents, inner image SHA-256, DMG trailer and checkout/tree identity against Git. GitHub Mac CI built, mounted and verified the Preview app signature and mounted image. No installation on a physical player Mac was performed.

### #543

Head and embedded checkout `02effea2db6d07351b4889b54580d54c3ecbff7e`, tree `db79f8fa71107ee253655b2b120f6f403c1c495d`. [Product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47179395883) · [retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47179396121) · [Mac artifact 15765086716](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47179395883/artifacts/15765086716). ZIP 10051854 bytes SHA-256 `4915aa0e4713f670312fda95c78c6fed4588be29d907a122f3b70f510308369f`. Inner DMG 10191802 bytes SHA-256 `f7408536de70c93f5ae61f20bf89e189cbeddd3d16cf7adb7f7c3e6ce9380082`.

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/02effea2db6d07351b4889b54580d54c3ecbff7e/install-preview.sh | TIHULU_PREVIEW_REF=02effea2db6d07351b4889b54580d54c3ecbff7e sh
```

### #539

Head and embedded checkout `39d8d4b26ba3197eed551dc5ee668fec66afba1d`, tree `592b7cc0ed4afcf941a3730726b5276847421a7a`. [Product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47163792777) · [retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47163792792) · [Mac artifact 15755902582](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47163792777/artifacts/15755902582). ZIP 10041407 bytes SHA-256 `1f9d7974e29df339902a4b4169532c20a0a29768f6231e038ad963f95b691a7e`. Inner DMG 10180287 bytes SHA-256 `91215b145de0674718ee7f5e9f2e5a9ed0c1d8cb2d40006b8131049a9b841d73`.

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/39d8d4b26ba3197eed551dc5ee668fec66afba1d/install-preview.sh | TIHULU_PREVIEW_REF=39d8d4b26ba3197eed551dc5ee668fec66afba1d sh
```

Post-20:00 cloud checkpoint. For the 20:00 delivery the prior [#539/#537 package record](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7388910929) remains the time-stamped handoff. This newer Preview integrates the scoped Builder output recovery in Gamepad and Performance home, the pairing keyboard interaction, and guidance for failed sustain, bend, CC1 and clock releases. Basic and Pro point to the original output. In the native fixture a failed retry retained focus, a successful retry did not begin pairing, and the next Space explicitly began pairing. Isolated native MIDI passed. The downloaded window artifact passed 7/7 focus assertions and 48/48 hosted Studio window scenarios, including explicit substitute frames where the runner screen was smaller. [Measured results and geometry boundaries](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/9c0312a9807a9ab17a37ed64b61b8a5e7ccc7cca/history/2026-12-03/device-retry-focus/native-result.md). Local portable regression: 1,562 Swift tests and 270 Chromium cases on #543. Android and iOS companion jobs were skipped on this desktop draft.

The newer [#544 iOS draft](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/544) changes idle Air/XYZ polling. Its separate [test and runner handoff](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7389106314) owns mobile verification. The physical Helper/fretless GUI freeze, receiver-specific audible microtonal pitch and chord tails in Logic, physical Xbox/Touch Bar and real sensor latency, depth and heat remain with the existing rehearsal owners. Project acceptance remains 17/44, physical/DAW/first sound 0/12, independent UX findings 0/53.

Historical [#539/#537 delivery pair](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7387091550) and [03:00 #519/#517 pins](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7363231334). Stable distribution and the existing rehearsal queue retain their separate owners. Ledgers 17/44, 0/12, 0/53.
