# Native keyboard focus and companion evidence

3 December 2026, after the 20:00 Berlin handoff.

## Mac pairing recovery

The [#543 Mac job](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47179395883/job/144514089284) at `02effea2db6d07351b4889b54580d54c3ecbff7e` passed isolated native MIDI, Studio build, window layout and the standalone engine/index steps. I downloaded [window artifact 15762947083](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47179395883/artifacts/15762947083), verified the ZIP checksum `5bff99e165ad300a5d5c4557ca1328b38f9c49d3d71205ba472cb0239a2eaa3d` and inspected both results. The native pairing fixture recorded all seven checks: active window, visible recovery button, current recovery reason, keyboard focus, focus after failed retry, focus after successful retry without starting pairing, and explicit pairing on the next Space. This follows the [earlier responder failure](native-button.md).

Studio produced 48 successful hosted-window scenarios. The runner substituted two smaller frames where the preferred sizes did not fit. Basic and Pro keyboard setup placed source before channel before start. The focus fixture used the production button in its own native window. A full Studio tab traversal, VoiceOver session and the reported physical fretless/Helper freeze remain separate observations.

## Android companion on the next draft

The [#544 Android job](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47180837454/job/144519343102) passed at `6478fe2aeb4f182af583aa08db49028913b5866d`, tree `bedc7abae7ae8955d122d0a9042951a60a33223e`. I downloaded all three archives, checked their GitHub digests and ZIP CRCs, then checked both APKs against their enclosed hashes and source receipts.

| Artifact | Inner payload | Bytes | Payload SHA-256 |
| --- | --- | ---: | --- |
| [15764105153](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47180837454/artifacts/15764105153) | paired-debug.apk | 21,564,268 | `6f2ea7bcaaa4a694aacf5c84da8fec77411efeb04c8a3e4775d6ad29aed34498` |
| [15762957269](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47180837454/artifacts/15762957269) | preview-debug.apk | 21,564,188 | `f29f3a363397252ee6f49bfbda5571f355f670648ae9fb981fb54d74e3561157` |

[API 35 geometry](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47180837454/artifacts/15761119586) includes eight distinct emulator cases covering phone/tablet, portrait/landscape, font scales 1×/2×. All sixteen Start/Stop targets were 48 or 55 dp high. At 2× font the two phone portrait controls occupied separate rows. This supplies Android evidence. The two changed views in #544 run on iOS, which has its own [simulator job](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47180837454/job/144519342602).

A first-time player can activate pairing explicitly after retry. A working player can retry through a keyboard while the window retains focus. For interface review the recovery message and focused native action refer to the same operation. The existing physical rehearsal owners retain device feel, audio, depth and latency. Ledgers 17/44, 0/12, 0/53.
