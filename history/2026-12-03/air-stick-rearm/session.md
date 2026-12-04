# Air Stick readiness after a stroke

3 December 2026, Europe/Berlin. Cloud performer review on the [Mac-to-browser kit transfer draft #524](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/524), exact `aa5acc9f3cf0be9b3e0df5b303f943788f44f852`. The [Air Stick task claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7371057156) is separate from kit import. [#525](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/525), `db9aafe77d44b8638968a8f15b1b6e1e5329ce3a`, retains that transfer and changes the message shown by the shipped browser motion handler. [Checkpoint and CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7371073598).

## What the player sees

On #524, a quiet sample armed the gesture. A strike consumed it, but the screen continued to say “Ready.” If a second attempted strike was suppressed while the previous one was being acknowledged, the same message remained visible. A player watching the screen had no indication that a fresh quiet sample was needed. Six hundred consecutive quiet samples also produced six hundred text writes.

Use the existing conditional text setter and give a consumed gesture a visible state. Keep pad selection, thresholds, strike suppression, cooldown and release behavior in the existing engine. The skipped message applies when an armed gesture crosses the strike threshold and the existing guards suppress it. [Editable reconstructed example](readiness.html).

```mermaid
stateDiagram-v2
    Waiting --> Armed: quiet sample
    Armed --> Rearm: accepted stroke
    Armed --> Skipped: stroke while busy or in cooldown
    Rearm --> Armed: quiet sample
    Skipped --> Armed: quiet sample
```

| Shipped-script observation | #524 | #525 |
| --- | ---: | ---: |
| Consumed/rearmed gesture and stationary-write regressions | 0/2 | 2/2 |
| Status writes during 600 consecutive quiet samples | 600 | 1 |

The focused test covers waiting for the first still sample, a dispatched stroke, a suppressed stroke during outstanding work, rearming, a second dispatched stroke, release and Stop. The full browser controller suite passed 250/250 locally. In the [independent kit selection replay](kit-intersection.cjs) the imported kit had exactly one visible part and the paired device had exactly one assigned pad. Across all 64 pairs, eight matching slots sent their correct attack and release. In the 56 other pairs the motion listener stayed off and the socket saw no performance frame. This tests browser behavior with a simulated host and motion source.

- First-time player: the status tells the player to hold still again after a stroke.
- Working musician: a skipped stroke can be distinguished from an accepted stroke without changing the selected drum.
- UI/UX designer: the status changes with the gesture state. Repeated quiet frames no longer replace the same text.

## Earlier combined package recovered

For [#523](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/523) at `7bcb339830662190a8fae7d7c3bc43832ce9c94c`, all four required jobs and both experimental mobile jobs passed. This run independently downloaded [artifact 15688380915](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47038461341/artifacts/15688380915). The original installer selected that run and artifact using live metadata. Its verification code confirmed the ZIP and DMG checksums and the archive provenance. The source and checkout agreed with tree `650657f7229dcd6c7167341a5d6df1ebdc589681`. ZIP: 9,989,278 bytes, SHA-256 `bc00796af2ab3d123fce2cbd6326ea423b06f92fd7005f0e7c80d999c7030b0e`. DMG: 10,126,269 bytes, SHA-256 `c6d600c55b42946974c06dfd0003b7d7f2767983ab7eeab074fd2910927ad816`. [Product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47038461341) · [retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47038461261).

The existing Mac/Logic and physical sensor owners retain the pinned rehearsals. Actual player motion, acoustic onset, sensor accuracy, thermal load, live MIDI receipt and the Helper/fretless stall have no new measurements in this replay. Overall acceptance stays 17/44, physical/DAW/first sound 0/12 and independent UX closure 0/53.
