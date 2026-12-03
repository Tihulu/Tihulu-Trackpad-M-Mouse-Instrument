# Two remote players holding one group note

3 December 2026, Europe/Berlin. Cloud development, [draft #536](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/536) at `d4f52e3ce79af5bf86dfadee3ce896c1b8b50591`, parent #535 `1eb1456fa93e42c1c616853d923abf7609563bb2`. [Receiving-side claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7381408659) and [CI pickup](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7381473280).

The native MIDI service passes paired group events into PerformanceGroupRemoteBridge, which supplies the session with validated frames. Piano and drum snapshots previously inspected every slot, including 26 positions for a piano release with a zero mask. The candidate visits each set bit once, in ascending order, using the existing signal arrays. It preserves the mapped-signal check before producing a snapshot. The zero mask immediately produces an empty snapshot. XY, hybrid depth and continuous pedals use other paths.

The [algorithmic comparison](masks.py) covers 391 cases across the two families including neutral, full, every one-bit mask and every two-bit pair. Expected signals matched in 391/391 cases; visited positions fell from 9,482 to 774. This counts loop iterations, not elapsed time or CPU. The production Swift test compares actual snapshots for both full and alternating-slot maps (782 decisions). A second regression drives the real group bridge with a recording command sink: phone first or tablet first, either leaves first, by lift or disconnect. Both map key 0 to MIDI note 60 within the same group. Expect one attack and one final release, including a final bridge stop.

```mermaid
stateDiagram-v2
  Idle --> One: first attack
  One --> Two: second owner joins
  Two --> One: either lifts or disconnects
  One --> Idle: last owner lifts
```

| Perspective | Observable criterion |
| --- | --- |
| First-time player | Both paired surfaces use their assigned key; an unmapped key cannot activate the note. |
| Working musician | One player ending a part must preserve the other's hold until the final lift. |
| UI/UX designer | No new controls are needed. Receiver proof and the [editable reconstruction](ownership.html) explain why two pressed surfaces can represent one sounding note. |

Separate [source-loss rehearsal](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7381481611): [loss.cjs](loss.cjs) drives the production browser controllers with simulated host acknowledgments. Chord, custom arpeggio and step sequencer × before/after attack ACK × network close, explicit disconnect and page hidden = 18/18 on both checkouts. Across eight further ticks there were no stale frames on the departed transport; the survivor continued its hold and sent zero on its own lift. Run `node loss.cjs <checkout>`.

Lexical retrieval 10/10; optional semantic and hybrid unmeasured. [Product](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47126821643) and [retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47126822057). Swift is unavailable on the local Linux executor; the hosted jobs own compilation and execution. [#535](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7380117766) was independently downloaded again and matched its previously staged digest. Physical Mac/Logic rehearsals own actual MIDI output, sound, touch freezes and latency. Ledgers 17/44, 0/12 and 0/53.
