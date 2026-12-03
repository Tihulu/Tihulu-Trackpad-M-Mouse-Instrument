# One webcam hand sample for chord and MIDI Helper

3 December 2026, Europe/Berlin. The verified overnight Mac Preview was [#517](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7362919302). The next task was the combined Mac webcam chord and Helper path in [#519](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/519). The camera already has a combined performance mode. Within each accepted frame, the chord hand's complete Vision joint dictionary was requested once for its Helper sample and again for the finger chord. Loss, swapping roles and playing a chord while the other hand moves a controller are musically relevant.

The callback now retrieves one snapshot for each unambiguously recognized hand. Chord classification and the Helper read the same snapshot. The existing camera queue, 15 Hz upper bound and capture timestamps are unchanged. Ambiguous chirality and missing points retain the same release/loss events. The change is isolated to the Mac callback.

| Exact-revision Swift replay | #517 | #519 |
| --- | ---: | ---: |
| Synthetic frames translated | 980 | 980 |
| Vision joint-map requests | 1,080 | 864 |
| Repeated requests for a hand in the same frame | 216 | 0 |
| Requests per complete chord-plus-Helper two-hand frame | 3 | 2 |
| Maximum requests for any one hand per frame | 2 | 1 |

All 980 translated output records matched byte for byte, including left and right hand samples, chord, confidence and capture timestamp. Trace SHA-256 `e5f6bf48f9dfd583754a2bafbd3106c8b555d93ae8e7b2ef45a4b6ea178aede8`. The inputs include reordered, absent, ambiguous and unknown hands, both role assignments, missing wrist and finger joints, low confidence and unreadable observations. The [Swift fixture](replay.swift) uses real shared gesture classification with synthetic Vision observations. The [runner](replay.py) compiles the helper-mode branch from each exact product revision. The count measures joint extraction calls. It does not measure optical recognition accuracy, hardware latency or an end-to-end CPU percentage.

```sh
swift build --package-path /path/to/instrument/studio --target NoSpeakerCore
bin=$(swift build --package-path /path/to/instrument/studio --show-bin-path)
python3 replay.py /path/to/instrument "$bin" 7a69175950aa8fa547804fe0d8870fa190ff0642 43cc0feb297ddb798b1cbe9cc29118bb3e9cd329
```

[Exact source](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/commit/43cc0feb297ddb798b1cbe9cc29118bb3e9cd329) · [product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47001779750) · [retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47001780083). The initial portable verification passed 1,538 Swift Testing + 133 XCTest and 176 browser/layout tests. The 03:00 coordinator retains the staged #517 until any completed successor has independently verified package evidence. This checkpoint contributes 0 percentage points to the 17/44 musical acceptance baseline. Actual webcam timing and the original physical GUI freeze remain open.
