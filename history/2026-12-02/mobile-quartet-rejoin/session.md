# Four mobile players and a returning controller

2 December 2026, Europe/Berlin. Cloud development, [claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7353239901). [Draft #504](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/504) adds one parameterized Swift regression on [integrated #501](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/501). Source is `340ecdc2810cee6b99d7e307e7daa1e1e774b7ac`, tree `6a9c0dc1540d3cb29bc47ef9a68bbf32100d0c54`. The only changed file is [MobileQuartetDisconnectTests.swift](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/340ecdc2810cee6b99d7e307e7daa1e1e774b7ac/studio/Tests/NoSpeakerCoreTests/MobileQuartetDisconnectTests.swift). The shipped preset and router are reused.

The coverage gap was between preset construction, separate bridge ownership tests and a whole quartet staying active through a rejoin. Each row is a proposed test case. They are pending exact-revision execution at this checkpoint.

| Departing lease | Held input | Other three players |
|---|---|---|
| Phone | Drum pad 1 | Keys, lead and pedal |
| Tablet | Piano key 0 | Drums, lead and pedal |
| Second phone | Lead contact | Drums, keys and pedal |
| Second tablet | Sustain | Drums, keys and lead |

Expected commands include the group ID. The test reconnects the departing source, sends a frame and a duplicate disconnect using the retired token, and verifies that the surviving leases can still release their original outputs exactly once. It exercises trusted host frames. Socket admission, actual MIDI transmission, acoustic decay and device latency require separate evidence.

```mermaid
flowchart TD
    A["Four active leases"] --> B["Disconnect one source"]
    B --> C["Three leases stay active"]
    B --> D["Return on a new lease"]
    D --> E["Old frame and old disconnect"]
    C --> F["Verify each original release"]
    E --> F
```

Basic player: a default quartet includes two phones and two tablets. Working musician: losing the pedal controller must not cut a held lead or piano key. Designer: the router test cannot establish whether the player can identify the returning device or its assigned role in the UI. No UI was edited.

## Measured at this checkpoint

- On the exact draft checkout, the portable retrieval suite passed 16/16, the entrypoint-mode check passed, and the lexical matrix completed all 10 cases (4 engine, 3 app, 3 docs). Six semantic/hybrid cells were not run without an explicitly selected local model.
- The 166 browser lifecycle tests and World Scripter harness passed locally. The separate browser geometry process exited 127 before measurement: the Chromium launcher points to a missing executable. No Swift compiler was installed in this environment.
- GitHub returned zero check suites and zero product/retrieval run IDs for the draft head after creation, synchronization and reopening. The changed Swift file is inside both workflows’ path filters. The [checks page](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/504/checks) reported no jobs. The cause was not established. Do not count these as skipped experimental jobs. Cloud pickup: verify all four arguments on a Swift runner; read exact-head product/retrieval results and check a newly downloaded DMG before advancing staging. No new physical request.
- Independent installer preflight while checking CI: ran the three Python blocks of the exact pinned installer for each of #501 and #500 on fresh run/check/artifact metadata and freshly downloaded archive bytes. Both passed selection of required green checks, artifact selection and ZIP/inner DMG integrity including head/run. Recomputed sizes and digests agreed with staging. Mac mounting, signature checks and app launch were not executed here. [Primary installer and fallback](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7349899675).
- Primary #501, run [46904211256](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46904211256), [retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46904211542), [artifact 15618767148](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46904211256/artifacts/15618767148), 9,950,917 bytes, SHA-256 `5c397c7357a7e6fb32415b34364599652faf350145ff94b5a570af2b4f1c7b81`. Checkout/head `a4d8b6f5fcad2c74b86276ca569f8133b5a2c12c`, tree `3e0cb762386d8e2420b621a2d819ee9c66c60243`, attempt 1. Fallback #500 artifact 15610289390, 9,950,949 bytes, SHA-256 `12f5764e68f2c27fb53690f2df4849d1bf5864c32b6b0bff38b929ac552803d7`, head `5561967d6d8704f5ecb12ac2d7f8f9640642a089`, tree `db555d3b8287194b8ecb40367f12a78a07d538c2`, run 46890959568 attempt 1.
- Overall 17/44, physical/DAW/first sound 0/12 and independent UX closure 0/53, all unchanged.
