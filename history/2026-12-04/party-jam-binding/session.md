# Finding the four controller slots · 4 December 2026, Europe/Berlin

The [Party Jam guide](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/d961086a3077893239e55bf2961c8e14f756be0e/docs/MULTI_DEVICE_PARTY_JAM.md) previously described two native controllers and polling at 20 ms. The current Builder already supports four explicit device identities and installs native value-change callbacks. The inaccurate guidance could stop a third or fourth player before they tried the binding picker. This was an independent documentation pickup while the #563 product job was running. [Scoped claim](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7408253331) · [#564 checkpoint](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7408283120).

**Revision.** Draft [#564](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/564) `d961086a3077893239e55bf2961c8e14f756be0e` has parent [#563](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/563) `cccbbb98a382c5dfb8408a1dbea66b87c24ec3f8`. The only changed file is the player guide. It now names the two actual Builder controls, explains the neutral start and rebind sequence, and shows remaining mobile stream capacity for each number of mapped pads. The Party Jam preset still binds the lead on slot one and Helper on slot two. The Group editor was inspected separately. Its slot source also iterates the four gamepad identities.

| Consistency check | Parent guide | Revised guide |
|---|---|---|
| Four native slots | Missing | Matches `GamepadFrame.orderedSources` |
| Builder button and panel names | Missing | Both match |
| Distinct connected controller for every mapped slot | Missing | Matches identity check in bind |
| Callback delivery with watchdog fallback | Polling described alone | Both present |
| Five-local-reservation capacity for zero to four controllers | Counts end at two | 11, 10, 9, 8 and 7 stream sessions |
| Explicit two-controller preset alongside four-slot capacity | No distinction | Describes both |
| Group editor enumeration (context check) | Present in source | Present in source |

**Evidence.** A text-and-source consistency check read seven source files at the parent, including [Builder UI](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/d961086a3077893239e55bf2961c8e14f756be0e/studio/Sources/NoSpeakerStudio/InstrumentBuilderView.swift), [native adapter](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/d961086a3077893239e55bf2961c8e14f756be0e/studio/Sources/NoSpeakerMac/BuilderGamepadSource.swift), [router](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/d961086a3077893239e55bf2961c8e14f756be0e/studio/Sources/NoSpeakerCore/PhysicalPatchRuntime.swift) and [Party Jam preset](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/blob/d961086a3077893239e55bf2961c8e14f756be0e/studio/Sources/NoSpeakerCore/PartyJamPreset.swift). Parent 1/7, revised text fetched by commit 7/7. This checks guide accuracy. Runtime behavior comes from the product build. The product workflow filters out this guide-only change. The [retrieval workflow](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47312996428) covers docs. Use the #563 product run for software evidence and the existing rehearsal owner for physical quick taps and latency.

**Review.** First-time player: pair with the Mac, refresh, bind every mapped slot and release controls to arm. Working musician: after a disconnect, bind the replacement while stopped. Designer: the guide uses the same names as the controls and distinguishes mapped slots from connected mobile peers. [Editable reconstruction](binding.html).

```mermaid
flowchart TD
  A[Pair with Mac] --> B[Refresh and select]
  B --> C{Each slot has a distinct pad?}
  C -->|No| B
  C -->|Yes| D[Release controls to arm]
  D --> E[Play]
  E -->|Pad disconnects| F[Stop and rebind]
  F --> B
```

Project acceptance carried over: 17/44 overall, 0/12 physical/DAW/first-sound, 0/53 independent UX, all 0 percentage points of change. Existing 03:00 and 20:00 Berlin rehearsals retain their assignments.
