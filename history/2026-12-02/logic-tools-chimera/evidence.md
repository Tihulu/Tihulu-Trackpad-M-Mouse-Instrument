# Haptic Voice and modular Logic evidence

Historical checkpoint ledger, captured on 2026-12-02. This archive is not the latest release manifest. Check exact head, workflow job steps, physical tests and artifacts before installing.

| Workstream | Exact revision / PR | Observed outcome and scope |
|---|---|---|
| Logic Tools V1 | [#474](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/474), `becf830b78e8d39e8f05206cec801403339f318f` | Plan only, 22 visible candidates; superseded by V2 |
| Logic Tools V2 | [#474](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/474), `3b0ce1010f3cdff012090a3db1146d79c6aeeb35` | Plan only, six families; no host test |
| Native multilingual AU | [#473](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/473), `62387400d71f157c6b28c05919490638690867f1` | [46803619229](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46803619229) PASS including arm64 AU validation; previous lipo failure preserved in parent history; actual TR/EN audio open |
| H1 WAV adapter | [#476](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/476), `7da1570eafe5f7b802e86d0c5295d0e16f7ae741` | [Product](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46805474138) and [RAG](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46805474231) PASS. 9 local adapter tests reported; no hardware |
| H2 diagnostics | [#480](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/480), `40d2f5398f3253e202b2090f4b340f83eee23d3c` | [Product](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46817045538) and [RAG](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46817045239) PASS. 11 adapter tests. Actual old-estimator synthetic measurements below. |
| AU master CC | [#482](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/482), `7258f20ec1649a7287e3820d03310ee1ac39f3fe` | [46817457554](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46817457554) PASS incl AU validation; CC1/7/11/74 in opt-in mode; physical route remains HOLD |
| H3/H4 initial | [#484](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/484), `2758982bad332cd4114c81da8ef9f92d7465485b` | [Product 46822737171](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46822737171): four new XCTest methods passed, including 84 synthetic cases; one existing all-profiles DC expectation failed because new profile uses 40 ms. Initial CI not accepted. [RAG](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46822737096) PASS |
| H3/H4 successor | [#484](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/484), `40d540e87d35cc7bd54a515016014aedf81ff79f` | DC frame count 17 vs 18 legacy; retain silence check. [Product](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46823590676) in progress at archive read; [RAG](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46823590621) PASS |
| H5 real-source rehearsal | [#485](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/485), `dcb37d2508afe1a4f5846e86d7dd4a6753a50522` | [Bilingual run 46823600306](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46823600306) FAIL at dry audio → haptic plan; builds passed. Job 143263092124: Python subprocess.CalledProcessError, offline engine `voice analyze en-speech-pcm.json --include-analysis` exited 2. Child stderr/root cause not established by displayed traceback; artifact upload skipped. [Product](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46823600271) in progress, [RAG](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46823600300) PASS at archive read. Do not mark bilingual workflow accepted. |

## Baseline measurement

H2 shared-core run 46817045538, job 143241172390 printed:

| Input (Hz) | Legacy median estimate (Hz) | Error (cents) |
|---:|---:|---:|
| 160.000 | 160.000 | +0.00 |
| 220.000 | 73.394 | -1900.51 |
| 222.896 | 222.222 | -5.24 |
| 440.000 | 146.789 | -1900.51 |

New singing estimator local harness was reported as 84/84 synthetic rate/note/waveform cases within 15 cents; CI log confirmed four new XCTest methods passed, including the 84-case matrix. The chat also displayed individual new numerical values 160.008, 220.016, 222.914 and 440.072 Hz; retained as historical reported display values, not independently remeasured in this archival operation. Neither is an actuator sound measurement.

## Release / acceptance boundaries

- Physical TR/EN speech and singing pronunciation, actual CHIMERA dry-wave pitch and actuator intelligibility are NOT_RUN/HOLD. H5 fixture failed; do not infer dry audio or artifact availability.
- Actual Logic native MIDI FX discovery, multiple independent input ports, recording/playback, Touch Bar foreground behavior, one-/two-phone Air Drums, four-/six-player Jam, and latency are open host/physical gates.
- H4 app-only capture, simultaneous active Instrument input plus safe haptic output, Haptic Only routing, source-specific native Haptic Send and independent choir remain open. No automatic normal-audio muting.
- No stable merge, installer update, release, hardware activation or additional product acceptance credited by this archive.
- Prior audited product 17/44, physical/DAW/first sound 0/12, UX 0/53 at #479 record; historical, not recomputed. The 25% Haptic Voice work estimate was a proposed equal-weight milestone illustration, not audited project completion.

Provenance: [H1 coordination](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7334289795), [H2 coordination](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7335930789), [H3/H4 coordination](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7336746022), [H5 and DC correction](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7336870822).

## Bilingual rehearsal follow-up

The successor produced all four vocal fixtures and measured all six sung notes. The new record includes the original failure, both succeeding revisions and an independent spectral check of the dry WAV files. [H5 verification](h5-bilingual-verification.md) · [Archived CI report](h5-bilingual-report.json)
