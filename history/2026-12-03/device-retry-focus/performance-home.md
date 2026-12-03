# A stopped Builder on the Performance home screen

3 December 2026, 19:37 Berlin. [Coordination](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7388389318) · [#542](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/542) · [checkpoint](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7388425786). Head `31004d8f2140d404382a246a8261ab9c6d7808cc`, parent #541 `0a50f90d0709f947f12fafd4eea00743ec7fd068`, tree `d68fb27b425eeac159eba70e3604771d4a798098`.

The same stopped Builder shown in device setup had no recovery state in the home session row. Basic omitted the row and Pro labeled it Idle. A keyboard Helper that did block workspace replacement was attributed to Custom Pad or Group MIDI. The change supplies the existing home row with the Builder's own release notice and scoped retry. An active Builder still gets its full session Stop. The sidebar can show a stopped Builder needing attention. The workspace eligibility conditions are preserved. In particular this change introduces no new gate for saving a workspace when only note or clock cleanup remains.

| Home state | Basic | Pro | Action |
|---|---|---|---|
| Idle | Hidden | Idle | Open |
| Running | Active | Active | Open or Stop |
| Stopped with outstanding output | Release pending and the previous output's reason | Release pending and the previous output's reason | Open or Retry Stop |

This table reconstructs the product states. [Executable Swift source replay](verify-home.py) calls the actual row declaration and relevant blocker expressions from a chosen revision, with a recording presenter, production density policy and production release notice. Run `python3 verify-home.py REVISION` from the repository with Swift 6. The 64 scenarios cross Basic/Pro, running/stopped, note, clock, retained Helper and independent pad/group recovery. Parent to draft: row visibility, reason and action 36/64 to 64/64; blocker attribution 48/64 to 64/64; existing workspace eligibility 64/64 to 64/64. This is a source/behavior replay. Native window and hardware results are separate.

- First-time player: Basic shows why the old output needs attention where players already look for active sessions.
- Working musician: Retry Stop calls the existing scoped operation while a running Builder still has its ordinary Stop action.
- UI/UX designer: both densities use the existing session component, including its accessible retry label. Existing keyboard Helper and pad/group conditions can be attributed independently.

[Product](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47175826464) · [retrieval](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47175826745). At this checkpoint staging still points to [verified #539/#537](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7388275785). Native focus/activation, physical GUI freezing, listening, physical Xbox/Touch Bar and measured depth/latency carry their existing boundaries. Inventory changes: 0/44, 0/12, 0/53 newly accepted.
