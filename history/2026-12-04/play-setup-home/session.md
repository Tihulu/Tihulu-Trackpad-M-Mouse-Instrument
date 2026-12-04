# Four direct instrument choices in Play Setup

4 December 2026, Europe/Berlin. [Claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7396851805) · [draft #551](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/551) · [checkpoint](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7396875009). Parent #550 `6866e2940b61f7e01d3a4fe2df99b4947e8b554f`, candidate `7e3f7486859d5d78e44fef96b3c618f98b805398`.

The [owner's design handoff](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7395815179), [original design proposal](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/9384f8c84c4953320ba4a20f20396bcb02b321d2/history/2026-12-03/play-setup-ux/redesign.md) and [portable design archive](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/tree/history/2026-12-03-play-setup-chat/history/2026-12-03/play-setup-chat) describe the full instrument-first scope. Transcript-02 and both interactive prototypes informed this slice. They represent design intent. The following status is about the named requirements, not closing UX ledger rows.

| Workstream | Verified implementation or new draft | Remaining |
|---|---|---|
| Play Setup home | #551 adds four first choices in the shared Basic/Pro view. Air Drums was already directly accessible. | Partial. Pads/Chords, Air/Motion, Devices/My Presets and Advanced Builder destinations, complete first-sound path and persistent scoped Stop remain to reconcile. The long Builder view still exists. |
| Air Drums | Existing [kit editor](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/6866e2940b61f7e01d3a4fe2df99b4947e8b554f/studio/Sources/NoSpeakerStudio/AirDrumStudioPanel.swift) and [per-part sound editor](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/6866e2940b61f7e01d3a4fe2df99b4947e8b554f/studio/Sources/NoSpeakerCore/AirDrumKitSoundEditor.swift); browser kit import is manual. | Partial. Authorized kit sync, distinct left/right sticks and optional mapped foot input remain to verify or implement. |
| Spatial Drum Studio | Current Air Stick plays a selected pad from neutral/strike motion. | No implementation of the proposed calibrated 3D kit was established. Placement guides, independent hands, confidence, tracking loss and latency remain open. |
| Xbox Studio | [Control callouts and preset mapping](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/6866e2940b61f7e01d3a4fe2df99b4947e8b554f/studio/Sources/NoSpeakerStudio/GamepadMappingPanel.swift) retained. #551 leads to the existing preset/recovery panel. | Partial. Per-slot live feedback, contextual inspector and named preset library remain open. |
| Virtual instruments | Paired piano, drums, pedals and browser modes exist; #550 includes measured pedal-label improvement. | Partial. Full-screen phone and split tablet designs and expressive instrument coverage remain open. |
| Motion Helper / D-Beam | Existing [hands helper](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/6866e2940b61f7e01d3a4fe2df99b4947e8b554f/studio/Sources/NoSpeakerStudio/AirHandsHelperPanel.swift) and separate native depth paths. | Partial. Axis map, recentering, Return/Keep and placement/calibration workflow need an integrated review; physical depth, loss and audible response remain open. |

**Source defect and decision.** Before the first device panel the home offered only Air Drums. Keyboard setup was a collapsed disclosure, the Xbox preset panel depended on the selected device and Jam was buried after the Builder editors. The shared view now puts four choices in an adaptive grid at the top. Air Drums opens its existing guarded sheet; Gamepad selects the existing gamepad device panel (including recovery), MIDI Keyboard expands its existing disclosure, and Jam takes the player to the ensemble templates. Scroll jumps use the existing setupJump counter, including repeated selections. No new catalog, patch, hardware binding or output action is created. Existing device-specific entry points and draft replacement confirmation remain in place.

First-time player: choose an instrument before choosing hardware. Working musician: inspect the selected setup without changing the saved patch or starting output. UI designer: the four controls share the existing Basic/Pro view; further destinations and persistent session controls are still missing. [Editable reconstructed layout](home.html).

```mermaid
flowchart TD
  Home[Play Setup] --> Air[Air Drums sheet]
  Home --> Device[Gamepad device panel]
  Home --> Keys[Expanded keyboard panel]
  Home --> Jam[Jam templates]
  Device --> Recovery{Pending release?}
  Recovery -->|Yes| Retry[Existing recovery action]
  Recovery -->|No| Setup[Preset and slot setup]
```

[Reproducible source check](check-home.py): pass the path to InstrumentBuilderView.swift. Parent 1/4 (Air Drums only), draft 4/4. It checks handlers and unique destination anchors, not native clicks or audio. [Product CI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47236937277), [retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47236937313). Native click-through on the complete view remains unverified. Next cloud owner inspects compilation and real-window CI before packaging. Hardware owners retain existing rehearsal order. Acceptance 17/44, 0/12 and 0/53.

[#550 verified installer and #549 fallback](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7396887504).
