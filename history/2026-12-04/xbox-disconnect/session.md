# Builder Xbox disconnect and peer sustain · 4 December 2026, Europe/Berlin

Cloud session for [draft #558](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/558), source `7d6622adb0a98e1273a9a92a9d195b0477be538e`, parent [#557](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/557) `4611fc33ac0e928b662f2d0ceffed53ec838e92f`. [Claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7404738643) and [tested-source checkpoint](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7404790173). This entry covers the source and tests inspected in this session.

## Decision and affected entry points

Builder freezes each player's controller identity at Start. The native adapter already detaches an absent controller and restores its handler queue. Previously the 20 ms Builder watchdog retained the detached slot and invoked the release path again on each subsequent tick. The live session bar gave the player no recovery instruction. A nil snapshot of a still-bound controller can be temporary. The poller now retires only identities the adapter has detached, records their slot labels once, and preserves retry for a still-bound slot. Queued callbacks check both the session token and the current binding. Stop clears the notice. The adapter is shared by Group and Builder. The change to the poll list and session bar is specific to Builder. The watchdog and existing command dispatch/cleanup engine continue servicing the surviving sources. No CPU, physical latency or native frame-rate measurement was taken.

```mermaid
flowchart TD
  A[Poll bound slot] --> B{Frame available?}
  B -->|Yes| C[Deliver timestamped sample]
  B -->|No| D[Queue scoped release]
  D --> E{Identity still bound?}
  E -->|Yes| F[Retry on next tick]
  E -->|No| G[Retire slot and show player label]
```

[Editable UI reconstruction](notice.html). First-time player: the notice names the missing slot and the recovery action. Working musician: another player can keep holding the shared note and pedal. Rebinding requires stopping the current Builder performance. UI designer: the notice sits next to the existing Stop Builder control and uses text as well as color. Readability with several disconnected slots and an actual Xbox unplug still need the existing Mac rehearsal.

## Evidence at the source checkpoint

- [Four source checks](check.cjs) returned 0/4 on the parent and 4/4 on the published head. They cover callback admission, poll retirement versus retry, stop/reset and visible recovery copy.
- Swift regression `disconnectWithSharedNoteAndPedalKeepsPeerUntilLastOwnerLifts` exercises the existing physical runtime with synthetic frames. Both players own C and sustain. The departing player owns G as well. Assertions cover the scoped G release, stale neutral/held frames, peer continuity and the final two releases. See the [product run](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47290022386) for compilation and execution. [Retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47290022094) passed.
- [Browser rehearsal](two_clients.py) passed 3/3 at 390×844, 768×1024 and 1024×768. Each used two independently admitted Chromium contexts, simulated WebSocket replies and two physical-touch-style CDP contacts per client. Closing one simulated transport surfaced the unconfirmed-MIDI-release warning. The peer submitted note, note+sustain, note and neutral masks `[2,33554434,2,0]`. This exercises outgoing UI frames and recovery copy. Mac admission, actual device loss and audible releases require hardware.
- The previous #557 artifact was independently downloaded and checked against its exact installer, run, Git trees and both hashes. [Known-good receipt](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7403758154). Keep its pin until the successor finishes verification.

Audited totals inherited from the preceding comparable report: 17/44 overall, 0/12 physical/DAW/first-sound, 0/53 independent UX findings. No physical criterion was reassessed. Physical owner retains the existing #172 Mac/Logic rehearsal. Cloud owner checks the exact-head product run and downloaded package next.
