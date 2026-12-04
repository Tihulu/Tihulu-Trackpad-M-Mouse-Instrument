# Two World receivers with overlapping member addresses

2 December 2026, Europe/Berlin. Cloud rehearsal at integrated [#501](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/501), `a4d8b6f5fcad2c74b86276ca569f8133b5a2c12c`. The existing jam and split-keyboard replays use one Scripter host each. This checkpoint exercises the reset boundary between two concurrent host instances. The archived replay adds evidence without changing the product build.

Run `node receiver-pair.cjs /path/to/studio/logic/Tihulu-World-Live.js` at the pinned product revision. The source script SHA-256 is `3ba17e06059b52ed93bed542dd5ef9fe4a15ab0d1a50169c0f04f18851039200`.

Both reset orders passed. Each host receives pitch 60 on channels 2, 8 and 16. The two hosts use opposite tuning offsets and different wheel, CC1 and sustain values. Reset releases three remapped notes and neutralizes all three controls on all 15 members. Repeating reset emits nothing. The second host suppresses repeat controls, retains its notes, then releases the correct output pitches after the first host restarts. The two cases account for 14 attacks and 14 releases. A temporary mutation that released the input pitch instead of the remapped output failed on all three channels on the first reset (60 instead of 59).

```mermaid
sequenceDiagram
    participant A as Receiver A
    participant H as Replay host
    participant B as Receiver B
    H->>A: Chord and pedal
    H->>B: Same keys, different tuning and pedal
    H->>A: Reset twice
    A-->>H: Mapped releases and neutral controls once
    H->>B: Repeat controls
    H->>A: Restart and restrike
    H->>B: Release held chord
    B-->>H: Original mapped releases
```

Basic user: the replay assumes the correct receiver is selected. Routing discoverability still requires the installed UI. Musician: a second simulated instance kept its held chord while the first restarted. Designer: no UI changed. The displayed receiver identity and status still require rehearsal. The simulation assumes isolated host routing and cannot establish actual DAW targeting, physical controller behavior, acoustic sustain tails, pitch accuracy or processing load.

Rechecked [product jobs](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46904211256) (three required plus two experimental) and [retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46904211542) (one required), all successful. Fresh download of [artifact 15618767148](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46904211256/artifacts/15618767148) matched the published 9,950,917-byte DMG and SHA-256 `5c397c7357a7e6fb32415b34364599652faf350145ff94b5a570af2b4f1c7b81`. Checkout and head matched #501, tree `3e0cb762386d8e2420b621a2d819ee9c66c60243`, run attempt 1. The [installer and fallback](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7349899675) remain available in the staging record.

Product acceptance 17/44, physical/DAW/first sound 0/12, independent UX findings 0/53. The local Logic musician owns receiver selection, recorded MIDI and audible comparison at the pinned rehearsal. No additional device request.
