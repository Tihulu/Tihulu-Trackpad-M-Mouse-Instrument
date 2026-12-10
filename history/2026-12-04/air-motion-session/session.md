# Air & Motion setup and scoped Builder Stop

4 December 2026, Europe/Berlin. [Owner design scope](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7395815179) · [claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7397741993) · [#552](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/552). Base #551 `7e3f7486859d5d78e44fef96b3c618f98b805398`, tested product change `6284b48d97f9437f4706f921390af509481ada40`, current head with the native layout regression `2e6e066f16e4b5dd2a5214e50f414c549e91a2a8`.

**Player problem.** A musician looking for camera modulation had to scroll past the Builder editors to find the hand, axis, effect and channel controls. All three Builder Stop buttons also lived in scrolling content. The Outputs & session copy was enabled even with no Builder running. The invoked controller's broad teardown calls stopGroupGamepads when groupGamepadsRunning is true. This is a source-verified path; no physical rehearsal observed a group being cut off.

**Change.** The fifth instrument choice scrolls to the existing AirHandsHelperPanel without arming capture or applying assignments. One bar at the bottom of Play Setup replaces the three scrolling Stop buttons. A running Builder shows its instrument name and Stop Builder; group ownership excludes that Stop and the button rechecks the owner when invoked. After a failed release the existing notice and stopped-output retry appear instead. Idle without recovery takes no space. No other session callback or shutdown policy was changed. The navigation-away lifecycle remains separate. [Editable reconstructed examples](session-states.html).

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Builder: Explicit start
    Builder --> Idle: Stop and release confirmed
    Builder --> Recovery: Stop with release debt
    Recovery --> Recovery: Retry still pending
    Recovery --> Idle: Release confirmed
    Idle --> Group: Independent group starts
    Group --> Idle: Group owner stops
```

First-time player: Air & Motion opens a real setup panel. Working musician: inspect routes and still reach Stop for the active Builder without scrolling back. UI designer: the footer describes only the action supported by the current owner. Actual keyboard focus, clicks, physical camera/Logic sound and hardware release remain separate evidence.

**Evidence.** [Five direct navigation checks](home.py): parent 4/5, current head 5/5. [Five scoped session checks](stop.py): parent 0/5, current head 5/5. Run each with the path to InstrumentBuilderView.swift. During fixture development a call count initially included the existing simulation-on-disappear teardown. That separate lifecycle is deliberately excluded from the button count. Source checks do not substitute for AppKit playback or wire observation. The hosted regression now measures the Air & Motion button frame against the actual window content rectangle on the mapping page for both densities, two window styles and three sizes. It requires the marker on the production control. Its result was pending at this checkpoint.

**CI pickup.** [Product](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47243268828): [Shared core tests 144739163516](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47243268828/job/144739163516) in_progress · [macOS build 144739163725](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47243268828/job/144739163725) in_progress · [Android mobile sensor compile and unit tests (experimental) 144739165944](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47243268828/job/144739165944) skipped · [iOS mobile sensor compile (experimental) 144739166142](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47243268828/job/144739166142) skipped. [Retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47243269437). Inspect exact head before promoting. The first run 47243144447 belongs to the superseded source-only revision. [Verified #551 installer and #550 fallback](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7397783047). #551 native report: 48 window scenarios, zero failures. Physical rehearsal order and ledgers 17/44, 0/12, 0/53 stand.

The [six-workstream design reconciliation](../play-setup-home/session.md) remains active. Play Setup now has a draft Air & Motion destination and Builder-scoped footer. Pads/Chords, presets, Advanced Builder separation, broader group-session controls, spatial kit tracking and physical acceptance remain open. The next independent home slice can connect Pads/Chords to the existing playable surface without duplicating its engine.
