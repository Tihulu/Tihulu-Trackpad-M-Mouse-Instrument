# Verified Builder recovery Preview for 20:00 Berlin

3 December 2026. Each pinned installer's Python selections and archive verification ran on its own check/run/artifact metadata and freshly downloaded bytes. Both archives passed byte count, SHA-256, CRC, member list, inner image SHA-256, head and run checks. Extracted images had DMG trailers, exact checkout identities and Git trees matching the requested revisions. Mac CI built and packaged the app. No installation onto an owner's Mac was performed.

### Primary #539

Head and checkout `39d8d4b26ba3197eed551dc5ee668fec66afba1d`, tree `592b7cc0ed4afcf941a3730726b5276847421a7a`. [Product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47163792777) · [retrieval CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47163792792) · [artifact 15755902582](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47163792777/artifacts/15755902582). ZIP 10041407 bytes, SHA-256 `1f9d7974e29df339902a4b4169532c20a0a29768f6231e038ad963f95b691a7e`. Inner DMG 10180287 bytes, SHA-256 `91215b145de0674718ee7f5e9f2e5a9ed0c1d8cb2d40006b8131049a9b841d73`.

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/39d8d4b26ba3197eed551dc5ee668fec66afba1d/install-preview.sh | TIHULU_PREVIEW_REF=39d8d4b26ba3197eed551dc5ee668fec66afba1d sh
```

### Fallback #537

Head and checkout `81679a43680f7c6ab2f7e9e3f9964f2bc182fe4e`, tree `338be535123756636388ac05c32caf29638266ec`. [Product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47137900583) · [retrieval CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47137900629) · [artifact 15745511703](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47137900583/artifacts/15745511703). ZIP 10039656 bytes, SHA-256 `69d9ad83691cf6ce6f5a955a59f0b7ead88503df88b06e8526c917dd31757678`. Inner DMG 10179785 bytes, SHA-256 `4821c4d0b994b4d71b325b88f43bbff2b33b934844dc01def7d960bed1ea63eb`.

```sh
curl -fsSL https://raw.githubusercontent.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/81679a43680f7c6ab2f7e9e3f9964f2bc182fe4e/install-preview.sh | TIHULU_PREVIEW_REF=81679a43680f7c6ab2f7e9e3f9964f2bc182fe4e sh
```

The combined Preview includes #538's browser warning and #539's stopped Builder retry and clock status correction. [Shared core](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47163792777/job/144458188895) passed the new focused regression and its main Swift Testing pass of 1,560 tests. [Mac build](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47163792777/job/144458188142) passed unit tests, isolated native MIDI, actual window geometry and packaging. Required product gate and separate retrieval job passed. Two optional mobile companion jobs skipped. The earlier #538 Mac cancellations had no build steps; this integrated exact-head run completed. Local full verification passed (1,561 Swift tests); browser suite 267/267, lexical targets 10/10. Semantic and hybrid retrieval remain unmeasured.

[Three-perspective source review and 16-case release ledger replay](session.md) · [clock UI before/after reproduction](clock-status.md). The native CI window fixture does not inject the stopped Builder fault. Physical Helper/fretless freezing, Logic listening, physical Touch Bar/Xbox and device depth/latency remain with their current rehearsal owners. The cloud pickup is to exercise recovery visibility and focus with native UI automation after synthetic failure. Keep the existing physical rehearsal order. Ledgers 17/44, 0/12, 0/53. [Earlier #537/#536 staging](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7383604520) and [overnight #519/#517 pins](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7363231334) retain their original receipts.
