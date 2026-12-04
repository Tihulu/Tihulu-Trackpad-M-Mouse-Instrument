# First playable loop on phone and tablet

3 December 2026, Europe/Berlin. Cloud development, [draft #535](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/535) `1eb1456fa93e42c1c616853d923abf7609563bb2`, parent #534 `088ec9f72406e43f13b3b18104f36ba442796816`. [Claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7379777808) and [tested commit](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7379820610).

The browser's Start loop button was enabled for a sequence of eight rests and an arpeggio with neither selected notes nor a complete assigned chord. Pressing it left the transport off with no next action. Both source regressions failed on the parent. The transport now derives its readiness from the same note selection as the player. Step and chord selection changes refresh it; key selection already refreshed the piano. Playback still validates timing and assigned notes before sending. Selecting material does not start the clock.

| Perspective | Observable change |
| --- | --- |
| First-time player | The status gives a concrete action to create the first playable note. |
| Working musician | Removing the last note prevents an empty launch. Rest steps remain usable in a pattern with notes. |
| UI/UX designer | Button availability and the associated live status agree. [Editable reconstructed state example](example.html). |

```mermaid
stateDiagram-v2
  Empty --> Ready: select a note
  Ready --> Empty: remove last note
  Ready --> Playing: Start loop
  Playing --> Ready: Stop with selection retained
```

Focused controller tests: 0/2 → 2/2. Full controller and Chromium layout suite: 265/265. At 390×844, 768×1024 and 1024×768 the [viewport replay](viewport.py) checked both modes. Empty Start was blocked in 0/6 parent cases and 6/6 candidate cases. Adding, removing and reselecting a note produced no attack before explicit Start, then sent 16 and 0 in all six configurations. Run with Python Playwright, checkout, served Swift source path, Chromium executable and expected result (`pass` or `fail`).

Independent [two-player rehearsal claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7379846239): the [duet replay](duet.cjs) drove two isolated production browser controllers with simulated host acknowledgments. One held the same logical key while the other started and stopped a loop. Two modes × two mapped keys × 64 transport cycles gave 256/256 on each revision. All looping-client attack/release pairs were observed, with no release on the holding client's outgoing stream until its own lift. Host-side merging, physical MIDI ports and audible sustain were outside this test.

Nine tracked entrypoint modes passed. Exact-head lexical retrieval found 10/10 expected files; semantic/hybrid unmeasured without a selected embedding model. [Product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47115702394) and [retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47115702581). Keep the [#534 installer](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7378712696) available until package verification. No new physical, audible or device-profiling evidence. The existing rehearsal owners retain the real Helper/fretless freeze, Logic performance and hardware checks. Product 17/44, physical/DAW/first sound 0/12, independent UX 0/53.
